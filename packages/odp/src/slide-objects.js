// Reads one drawn slide as the objects a presentation program knows: outlines, text frames, lists, tables, pictures, clips
// and groups, in the order they stack. A file format writes each of them with a class of its own (see draw.js), which has:
//   outline({ kind, radius, even, commands, box, matrix, paint, text }), straightLine({ x1, y1, x2, y2, paint }),
//   textFrame({ box, matrix, presentation, paragraphs }), listFrame({ box, matrix, presentation, entries, looks, rtl, paragraphs }),
//   tableFrame({ box, matrix, xs, ys, grid, header }), pictureFrame(data, box, matrix, { crop, opacity }, alt),
//   clipFrame(clip, box, matrix, still), group(alt, objects), linked(target, objects) and above(heights, spacing).
import { commandsBox, GEOMETRY, outlineOf, transformCommands } from './geometry.js';
import { apply, color, descendants, IDENTITY, multiply } from './svg-tree.js';
import { anchorOf, hasInk, isTextOnly, linesOf, paragraphsOf, scaleOf, slack, stack, unscaled } from './text-lines.js';

const same = (a, b) => a.every((value, i) => Math.abs(value - b[i]) < 1e-6);
const REFERENCE = /url\(#([^)]+)\)/;

/** How a matrix turns what it draws: `{ angle }` for a move and a turn (radians, clockwise), else undefined. */
export function turnOf(matrix) {
  const [a, b, c, d] = matrix;
  return Math.abs(a - d) < 1e-6 && Math.abs(b + c) < 1e-6 && Math.abs(a * a + b * b - 1) < 1e-5 ? { angle: Math.atan2(b, a) } : undefined;
}
/** One slide's drawing. `heavier` is how much wider the program may draw a semibold than OPF does. */
/** Whether a text is the piece of a line that also holds a drawn equation (opf#509). Another font may be wider, and the piece must not break. */
const following = (node) => { const all = (node.parent?.children ?? []).filter((child) => child.name !== '#text'); return all[all.findIndex((child) => child.attributes === node.attributes) + 1]; };
const besideEquation = (node) => (node.parent?.children ?? []).some(isEquation);
const isEquation = (node) => node?.attributes?.['data-opf-segment'] === 'math';
/** The click a drawn group waits for, and how it arrives; undefined for one that is there from the start. */
export const waitOf = (node) => { const step = Number(node.attributes?.['data-opf-reveal']); return step > 0 ? { step, effect: node.attributes['data-opf-effect'] ?? 'fade' } : undefined; };

export class SlideObjects {
  heavier = 1.03;

  constructor({ tree, fonts, link, picture, sourceText, items, chart, clip, diagnose, named = (family) => family }) {
    Object.assign(this, { tree, fonts, link, picture, sourceText, items, chart, clip, diagnose, named });
    /** The clips asked for: a clip's picture has parts that name the same item. */
    this.clips = new Set();
  }

  // ── Looks ──────────────────────────────────────────────────────────────────────────────────────────
  /** An element's fill and line, or undefined when it needs a picture (a gradient, pattern, mask or filter). */
  paint(node) {
    const { style } = node, fill = style.fill ?? '#000000', stroke = style.stroke ?? 'none', scale = scaleOf(node.matrix), width = Number(style['stroke-width'] ?? 1) * scale;
    if (REFERENCE.test(fill) || REFERENCE.test(stroke)) return undefined;
    const fillOpacity = node.opacity * Number(style['fill-opacity'] ?? 1), strokeOpacity = node.opacity * Number(style['stroke-opacity'] ?? 1);
    const filled = fill !== 'none' && fillOpacity > 0 && node.name !== 'line', stroked = stroke !== 'none' && width > 0 && strokeOpacity > 0;
    const dash = stroked && style['stroke-dasharray'] && style['stroke-dasharray'] !== 'none' ? style['stroke-dasharray'].split(/[\s,]+/).filter(Boolean).map((value) => Number(value) * scale) : undefined;
    return {
      filled, stroked, width: stroked ? width : 0, fill: filled ? color(fill) : undefined, fillOpacity: filled ? fillOpacity : 1,
      stroke: stroked ? color(stroke) : undefined, strokeOpacity: stroked ? strokeOpacity : 1, dash, cap: style['stroke-linecap'] ?? 'butt', join: { round: 'round', bevel: 'bevel' }[style['stroke-linejoin']] ?? 'miter',
    };
  }

  // ── Outlines ───────────────────────────────────────────────────────────────────────────────────────
  /** One outline, with the text that sits in it when it holds any. */
  shape(node, paint, text) {
    const outline = outlineOf(node), turned = turnOf(node.matrix), straight = turned !== undefined;
    const commands = straight ? outline.commands : transformCommands(outline.commands, node.matrix), matrix = straight ? node.matrix : IDENTITY, box = commandsBox(commands);
    if (!box || !(paint.filled || paint.stroked)) return undefined;
    if (outline.kind === 'line' || (commands.length === 2 && commands[1][0] === 'L' && !paint.filled)) {
      const [[, x1, y1], [, x2, y2]] = transformCommands(outline.commands, node.matrix);
      return this.straightLine({ x1, y1, x2, y2, paint });
    }
    return this.outline({ ...outline, straight, commands, box, matrix, paint, text, alt: node.attributes['aria-label'] });
  }

  // ── Text ───────────────────────────────────────────────────────────────────────────────────────────
  /** The text under a node: `{ box, matrix, presentation, paragraphs }`, or undefined when it holds none. A piece of one line beside an
   * equation is `oneLine`, and `beforeEquation` when the equation follows it. */
  text(node, { presentation } = {}) {
    if (!hasInk(node)) return undefined;
    const lines = linesOf(node, this.fonts).filter((line) => line.runs.some((run) => run.text.trim()) || line.boundary);
    const a = node.attributes, boxed = a['data-opf-box-width'] !== undefined, scale = scaleOf(node.matrix), size = (name) => Number(a[name]) * scale;
    for (const line of lines) line.width ??= line.runs.reduce((sum, run) => sum + run.text.length * run.size * 0.6, 0);
    const area = this.areaOf(node), drawn = Math.max(...lines.map((line) => line.width));
    // Room for the program's own rounding, and for the bold it draws a semibold in, on the side the text does not start from.
    let width = boxed ? size('data-opf-box-width') : drawn;
    // The box: named by the drawing, else the one its widest lines span.
    const from = Math.min(...lines.map((line) => line.x)), to = Math.max(...lines.map((line) => line.x + line.width));
    const own = area ? { x: area.x * scale, width: area.width * scale } : boxed && lines.length > 1 && lines.every((line) => line.anchor === 'start') && Math.abs(to - from - width) <= 3 ? { x: from, width } : undefined;
    const heavy = lines.some((line) => line.runs.some((run) => run.weight === 600)) ? this.heavier : 1.004, room = Math.max(slack(width), boxed ? drawn * heavy - width : 3);
    const paragraphs = paragraphsOf(lines, { source: this.sourceText(a['data-opf-path']), width: boxed ? width + room : undefined, fonts: this.fonts }), usual = this.alignment(a['data-opf-path'], lines[0]);
    const anchors = paragraphs.map((paragraph) => {
      const found = anchorOf(paragraph.lines, own, usual);
      if (found && found !== 'start') for (const line of paragraph.lines) { line.x += found === 'middle' ? line.width / 2 : line.width; line.anchor = found; }
      return paragraph.lines[0].anchor;
    });
    const first = lines[0], left = Math.min(...lines.map((line) => line.x - { start: 0, middle: line.width / 2, end: line.width }[line.anchor])), mixed = anchors.some((anchor) => anchor !== anchors[0]);
    let x = !boxed ? left : a['data-opf-box-x'] !== undefined ? size('data-opf-box-x') : mixed ? own?.x ?? left : { start: Math.min(...lines.map((line) => line.x)), middle: first.x - width / 2, end: first.x - width }[first.anchor];
    const { top, bottom } = stack(paragraphs, this.fonts, this.above);
    if (!mixed) { width += room; if (first.anchor === 'middle') x -= room / 2; else if (first.anchor === 'end') x -= room; }
    for (const paragraph of paragraphs) {
      // Text set in from the frame's edge, as a heading beside its icon is.
      const indent = paragraph.lines[0].anchor === 'start' ? Math.min(...paragraph.lines.map((line) => line.x)) - x : 0;
      if (indent > 8) paragraph.indent = indent;
    }
    return { box: { x, y: top, width, height: bottom - top }, matrix: unscaled(node.matrix ?? IDENTITY), presentation, paragraphs, ...(lines.length === 1 && besideEquation(node) ? { oneLine: true, beforeEquation: isEquation(following(node)) } : {}) };
  }

  /** The box a text was set in: its own, else the nearest one around it. */
  areaOf(node) {
    for (let at = node, depth = 0; at?.attributes && depth < 4; at = at.parent, depth++) {
      const a = at.attributes;
      if (a['data-opf-box-x'] !== undefined && a['data-opf-box-width'] !== undefined) return { x: Number(a['data-opf-box-x']), width: Number(a['data-opf-box-width']) };
    }
    return undefined;
  }
  /** How OPF aligns the item a path is in, as an anchor. */
  alignment(path, line) {
    const rtl = line.runs.some((run) => run.direction === 'rtl');
    for (let at = String(path ?? ''); at.includes('.'); at = at.slice(0, at.lastIndexOf('.'))) {
      const item = this.items.get(at);
      if (item) return { center: 'middle', right: 'end', end: 'end' }[item.alignment] ?? (rtl ? 'end' : 'start');
    }
    return rtl ? 'end' : 'start';
  }

  // ── Pictures ───────────────────────────────────────────────────────────────────────────────────────
  image(node) {
    const a = node.attributes, data = this.picture.embedded(a.href), box = { x: Number(a.x ?? 0), y: Number(a.y ?? 0), width: Number(a.width ?? 0), height: Number(a.height ?? 0) };
    if (!data || !(box.width > 0 && box.height > 0)) return undefined;
    const [align, fit = 'meet'] = (a.preserveAspectRatio ?? 'xMidYMid').split(/\s+/), look = {};
    if (align !== 'none' && data.width && data.height) {
      const scale = (fit === 'slice' ? Math.max : Math.min)(box.width / data.width, box.height / data.height), part = { xMin: 0, xMid: 0.5, xMax: 1 }[align.slice(0, 4)] ?? 0.5, down = { YMin: 0, YMid: 0.5, YMax: 1 }[align.slice(4)] ?? 0.5;
      const w = data.width * scale, h = data.height * scale;
      if (fit === 'slice') {
        const across = Math.max(0, w - box.width), tall = Math.max(0, h - box.height);
        if (across > 0.05 || tall > 0.05) look.crop = { top: tall * down, right: across * (1 - part), bottom: tall * (1 - down), left: across * part, scale };
      } else { box.x += (box.width - w) * part; box.y += (box.height - h) * down; box.width = w; box.height = h; }
    }
    if (node.opacity < 0.995) look.opacity = node.opacity;
    return this.pictureFrame(data, box, node.matrix, look, a['aria-label']);
  }

  /** A clip whose file is at hand: an object that plays it, under the picture the slide shows of it. Without the file, that picture is drawn. */
  async video(node, item) {
    const clip = await this.clip(item);
    if (!clip) return undefined;
    // The clip's own shape in the middle of its frame; a clip of unknown size takes the whole frame.
    const { box } = item, scale = clip.width ? Math.min(box.width / clip.width, box.height / clip.height) : 1, size = clip.width ? { width: clip.width * scale, height: clip.height * scale } : { width: box.width, height: box.height };
    const at = { x: box.x + (box.width - size.width) / 2, y: box.y + (box.height - size.height) / 2, ...size };
    return this.clipFrame(clip, at, node.matrix, await this.picture.drawn([node], at));
  }

  /** What the file cannot say (a gradient, a pattern, a mask, a glow) as a picture of just that element. */
  async region(nodes) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    const add = (node, grow) => {
      const box = GEOMETRY.has(node.name) || node.name === 'image' ? commandsBox(transformCommands(node.name === 'image' ? outlineOf({ ...node, name: 'rect' }).commands : outlineOf(node).commands, node.matrix)) : undefined;
      if (!box) return;
      const edge = grow + (node.style?.stroke && node.style.stroke !== 'none' ? Number(node.style['stroke-width'] ?? 1) / 2 : 0);
      left = Math.min(left, box.x - edge); top = Math.min(top, box.y - edge); right = Math.max(right, box.x + box.width + edge); bottom = Math.max(bottom, box.y + box.height + edge);
    };
    for (const node of nodes) {
      if (node.name === 'svg') { add({ ...node, name: 'rect', matrix: node.parent.matrix, style: {} }, 0); continue; }
      const filter = REFERENCE.exec(node.attributes.filter ?? '')?.[1], region = filter && this.tree.definitions.get(filter)?.attributes, clip = REFERENCE.exec(node.attributes['clip-path'] ?? '')?.[1], outline = clip && this.tree.definitions.get(clip);
      if (outline) { for (const child of descendants(outline)) add({ ...child, matrix: multiply(node.matrix, child.matrix ?? IDENTITY) }, 0); continue; }
      if (region?.filterUnits === 'userSpaceOnUse') add({ name: 'rect', attributes: { x: region.x, y: region.y, width: region.width, height: region.height }, matrix: node.matrix, style: {} }, 0);
      else for (const child of [node, ...descendants(node)]) {
        const inner = REFERENCE.exec(child.attributes?.filter ?? '')?.[1], area = inner && this.tree.definitions.get(inner)?.attributes;
        if (area?.x !== undefined) add({ name: 'rect', attributes: area, matrix: child.matrix, style: {} }, 0);
        else add(child, 1);
      }
    }
    const page = this.page;
    left = Math.max(left, -page.width); top = Math.max(top, -page.height); right = Math.min(right, page.width * 2); bottom = Math.min(bottom, page.height * 2);
    if (!(right > left && bottom > top)) return undefined;
    const box = { x: left, y: top, width: right - left, height: bottom - top };
    const data = await this.picture.drawn(nodes, box);
    return data ? this.pictureFrame(data, box, IDENTITY, {}, nodes[0].attributes['aria-label']) : undefined;
  }

  needsPicture(node) {
    const a = node.attributes;
    return Boolean(a.filter || a.mask || a['clip-path'] || node.name === 'use' || (node.name === 'svg' && node.parent) || (GEOMETRY.has(node.name) && !this.paint(node)));
  }

  // ── What only some formats have ────────────────────────────────────────────────────────────────────
  /** An equation, as the program's own object. Undefined: it is its outline. */
  async equation(_node) { return undefined; }
  /** The pieces of a line of text that holds an equation, as one object where the program can keep them together. */
  sentence(_objects, _path) { return undefined; }
  /** The objects of a part that waits for a click: `step` from 1, `effect` how it arrives. */
  arrive(_step, _effect, objects) { return objects; }
  /** Draws what `path` names with the look that is its own, such as its lock. */
  within(_path, draw) { return draw(); }

  // ── The slide, in the order it stacks ──────────────────────────────────────────────────────────────
  /** The objects one drawn element is. */
  convert(node) {
    const path = node.attributes?.['data-opf-path'];
    return path === undefined ? this.objectsOf(node, '') : this.within(path, () => this.objectsOf(node, path));
  }

  async objectsOf(node, path) {
    if (['defs', 'title', 'desc', 'style', '#text', 'metadata'].includes(node.name)) return [];
    const wait = waitOf(node);
    if (wait) return this.arrive(wait.step, wait.effect, await this.children(node));
    if (node.name === 'a') {
      const inner = await this.children(node), target = this.link(node.attributes.href);
      // A text run's own link is written in its paragraph; a linked object is wrapped.
      return target && inner.length && !isTextOnly(node) ? this.linked(target, inner) : inner;
    }
    if (this.needsPicture(node)) return some(await this.region([node]));
    if (isEquation(node)) { const equation = await this.equation(node); if (equation) return [equation]; }
    if (GEOMETRY.has(node.name)) return some(this.shape(node, this.paint(node)));
    if (node.name === 'image') return some(await this.image(node));
    if (node.name === 'text') { const text = this.text({ ...node, children: [node] }); return text ? [this.textFrame(text)] : []; }
    if (node.name !== 'g' && node.name !== 'svg') return [];
    const item = this.items.get(path);
    if (node.attributes['data-opf-chart'] !== undefined && item) {
      const chart = await this.chart(this, node, item);
      if (chart) {
        const rest = async (children) => { const was = this.grouped; this.grouped = true; const found = await this.children({ ...node, children }); this.grouped = was; return found; };
        const under = await rest(chart.under), over = await rest(chart.over);
        const objects = [...this.together(under), chart.frame, ...this.together(over)];
        return chart.wait ? this.arrive(chart.wait.step, chart.wait.effect, objects) : objects;
      }
    }
    if (item?.type === 'video' && !this.clips.has(item)) { this.clips.add(item); const clip = await this.video(node, item); if (clip) return [clip]; }
    if (/\.table$|\.rows$/.test(path) || item?.type === 'table') { const table = this.table(node, path); if (table) return table; }
    if (item?.type === 'list' || /\.(list|bullets)$/.test(path)) { const list = this.list(node); if (list) return list; }
    if (isTextOnly(node) && (node.attributes['data-opf-box-width'] !== undefined || node.children.filter((child) => child.name !== '#text').every((child) => child.name === 'text' || child.name === 'a') && node.children.filter((child) => child.name === 'text').length === 1)) {
      const kind = /^slides\.\d+\.(title|subtitle)$/.exec(path)?.[1], text = this.text(node, { presentation: kind });
      return text ? [this.textFrame(text)] : [];
    }
    const inner = await this.children(node), parts = this.parts;
    if (parts > 1 && node.children.some(isEquation) && node.children.some((child) => child.name === 'text')) { const line = this.sentence(inner, path); if (line) return line; }
    // One item's drawing moves as one object, unless its parts arrive one at a time: only the outermost objects can.
    return item && parts > 1 && !this.grouped && ![...descendants(node)].some(waitOf) ? [this.group(node.attributes['aria-label'], inner)] : inner;
  }

  /** The parts of a chart that stand under or over its object; a format may group them. */
  together(objects) { return objects; }

  /** The objects of a node's children; an outline and the outline of its line are one object, and hold the text over them. */
  async children(node) {
    const wasGrouped = this.grouped;
    if (this.items.has(node.attributes['data-opf-path']) || node.attributes['data-opf-chart'] !== undefined) this.grouped = true;
    const list = node.children.filter((child) => child.name !== '#text'), out = [];
    let parts = 0;
    for (let i = 0; i < list.length; i++) {
      const child = list[i];
      const merged = this.within(list[i + 1]?.attributes['data-opf-path'] ?? '', () => this.framedText(child, list[i + 1]));
      if (merged) { out.push(merged.object); i += merged.used - 1; parts++; continue; }
      const pair = this.pair(child, list[i + 1]);
      if (pair) { out.push(...some(this.shape(child, pair))); i++; parts++; continue; }
      const found = await this.convert(child);
      if (found.length) parts++;
      out.push(...found);
    }
    this.grouped = wasGrouped;
    /** How many of the children drew something, for the group that `convert` makes of them. */
    this.parts = parts;
    return out;
  }

  /** The joint paint of a fill and the same outline's line, drawn as two elements. */
  pair(first, second) {
    if (!second || first.name !== second.name || !GEOMETRY.has(first.name) || this.needsPicture(first) || this.needsPicture(second) || !same(first.matrix, second.matrix)) return undefined;
    if (JSON.stringify(outlineOf(first).commands) !== JSON.stringify(outlineOf(second).commands)) return undefined;
    const fill = this.paint(first), line = this.paint(second);
    if (!fill.filled || fill.stroked || line.filled || !line.stroked) return undefined;
    return { ...line, filled: true, fill: fill.fill, fillOpacity: fill.fillOpacity };
  }

  /** A shape's outline group followed by its text group, as one shape that holds the text. */
  framedText(outline, textNode) {
    if (outline.name !== 'g' || waitOf(outline) || !textNode || textNode.name !== 'g' || outline.attributes['data-opf-path'] || textNode.attributes['data-opf-box-x'] === undefined || !isTextOnly(textNode) || this.needsPicture(outline)) return undefined;
    const parts = outline.children.filter((child) => child.name !== '#text');
    if (parts.length < 1 || parts.length > 2 || parts.some((part) => !GEOMETRY.has(part.name) || part.name === 'line' || this.needsPicture(part))) return undefined;
    const paint = parts.length === 2 ? this.pair(parts[0], parts[1]) : this.paint(parts[0]);
    if (!paint || !(paint.filled || paint.stroked) || !same(parts[0].matrix, textNode.matrix) || !turnOf(textNode.matrix)) return undefined;
    const text = this.text(textNode), box = commandsBox(outlineOf(parts[0]).commands);
    if (!text) return undefined;
    // The text keeps to its shape: over an edge it stays a frame of its own.
    if (text.box.x < box.x - 1 || text.box.y < box.y - 1 || text.box.x + text.box.width > box.x + box.width + 3) return undefined;
    return { object: this.shape(parts[0], paint, text), used: 2 };
  }

  // ── Lists ──────────────────────────────────────────────────────────────────────────────────────────
  /** A list drawn as entries under one another: one frame, with real bullets and numbers and their levels. */
  list(node) {
    if (node.attributes['data-opf-arrangement'] || turnOf(node.matrix)?.angle !== 0) return undefined;
    const entries = [], rest = [];
    let marker, wait;
    const visit = (children) => {
      for (const child of children) {
        if (child.name === '#text') continue;
        if (child.name === 'g' && !wait && waitOf(child)) { wait = waitOf(child); const read = visit(child.children); wait = undefined; if (!read) return false; continue; }
        if (child.name === 'text' && child.attributes['data-opf-path'] === undefined) { marker = child; continue; }
        const path = child.attributes['data-opf-path'];
        if (child.name === 'g' && child.attributes['data-opf-box-width'] !== undefined && path && isTextOnly(child)) {
          const id = path.replace(/\.(text|description|label|heading)$/, ''), open = entries[entries.length - 1];
          if (open?.id === id && !marker) open.groups.push(child);
          else entries.push({ id, marker, groups: [child], wait });
          marker = undefined;
        } else if (GEOMETRY.has(child.name) && child.attributes['data-opf-generated']) rest.push({ child, wait });
        else return false;
      }
      return true;
    };
    if (!visit(node.children) || marker || !entries.length) return undefined;
    const marked = entries.filter((entry) => entry.marker);
    if (marked.length && marked.length !== entries.length) return undefined;
    // One column of text: every entry under the one before it.
    const read = entries.map((entry) => {
      const paragraphs = entry.groups.flatMap((group) => paragraphsOf(linesOf(group, this.fonts), { source: this.sourceText(group.attributes['data-opf-path']), width: Number(group.attributes['data-opf-box-width']), fonts: this.fonts }));
      const mark = entry.marker && linesOf(entry.marker, this.fonts)[0];
      const rtl = paragraphs.some((paragraph) => paragraph.lines.some((line) => line.direction === 'rtl')), found = paragraphs.flatMap((paragraph) => paragraph.lines);
      // Right to left, the list runs from its right edge: places count from there.
      const edge = rtl ? -Math.max(...found.map((line) => line.runs[0].x + (line.width ?? 0))) : Math.min(...found.map((line) => line.runs[0].x));
      return { paragraphs, wait: entry.wait, mark, rtl, x: edge, markX: mark && (rtl ? -(mark.anchor === 'end' ? mark.x : mark.x + (mark.width ?? 0)) : mark.x), width: Number(entry.groups[0].attributes['data-opf-box-width']) };
    });
    const paragraphs = read.flatMap((entry) => entry.paragraphs), lines = paragraphs.flatMap((paragraph) => paragraph.lines);
    if (lines.some((line, i) => line.anchor !== 'start' || line.width === undefined || (i && line.y <= lines[i - 1].y))) return undefined;
    const rtl = read[0].rtl;
    if (read.some((entry) => entry.rtl !== rtl)) return undefined;
    const { top, bottom } = stack(paragraphs, this.fonts, this.above);
    if (paragraphs.some((paragraph) => paragraph.squeezed)) return undefined;
    const left = Math.min(...read.map((entry) => entry.markX ?? entry.x)), right = Math.max(...read.map((entry) => entry.x + entry.width));
    const box = { x: rtl ? -right - slack(right - left) : left, y: top, width: right - left + slack(right - left), height: bottom - top };
    let looks;
    if (!marked.length) {
      if (read.some((entry) => Math.abs(entry.x - left) > 2)) return undefined;
    } else {
      const levels = [];
      for (const x of read.map((entry) => entry.x).sort((a, b) => a - b)) if (!levels.length || x - levels[levels.length - 1] > 3) levels.push(x);
      if (levels.length > 10) return undefined;
      looks = levels.map(() => undefined);
      const counts = levels.map(() => 0);
      for (const entry of read) {
        entry.level = levels.findIndex((x) => Math.abs(x - entry.x) <= 3);
        entry.x = levels[entry.level];
        counts.fill(0, entry.level + 1);
        const run = entry.mark.runs[0], numbered = markerFormat(run.text.trim());
        const look = { ...numbered, x: entry.markX - left, indent: entry.x - entry.markX, size: run.size / entry.paragraphs[0].runs[0].size, color: run.color, families: run.families, weight: run.weight };
        if (numbered.format) {
          counts[entry.level] += 1;
          const value = numberValue(run.text.trim(), numbered);
          if (value !== counts[entry.level]) { entry.start = value; counts[entry.level] = value; }
        }
        const known = looks[entry.level];
        if (known && (known.bullet !== look.bullet || known.format !== look.format || known.color !== look.color || Math.abs(known.x - look.x) > 3)) return undefined;
        looks[entry.level] ??= look;
      }
    }
    const outline = marked.length && !this.outlined ? 'outline' : undefined;
    if (outline) this.outlined = true;
    return [this.listFrame({ box, matrix: node.matrix, presentation: outline, entries: read, looks, rtl, paragraphs }), ...rest.flatMap(({ child, wait: own }) => { const drawn = some(this.shape(child, this.paint(child))); return own ? this.arrive(own.step, own.effect, drawn) : drawn; })];
  }

  // ── Tables ─────────────────────────────────────────────────────────────────────────────────────────
  /** A table drawn as cells: a native table, its columns and rows at the sizes OPF gave them. */
  table(node, path) {
    if (turnOf(node.matrix)?.angle !== 0) return undefined;
    const cells = new Map(), rules = [];
    let order = 0;
    for (const child of node.children) {
      if (child.name === '#text') continue;
      const key = child.attributes['data-opf-path'];
      if (child.name === 'rect' && key?.startsWith(`${path}.`)) {
        if (cells.has(key) || this.needsPicture(child)) return undefined;
        cells.set(key, { box: commandsBox(outlineOf(child).commands), paint: this.paint(child), order: order++ });
      } else if (child.name === 'g' && key && cells.has(key) && isTextOnly(child)) {
        if (cells.get(key).text) return undefined;
        cells.get(key).text = child;
      } else if (child.name === 'line' && !this.needsPicture(child)) rules.push(child);
      else return undefined;
    }
    if (cells.size < 1) return undefined;
    const edges = (from, size) => {
      const values = [...cells.values()].flatMap(({ box }) => [box[from], box[from] + box[size]]).sort((a, b) => a - b), out = [];
      for (const value of values) if (!out.length || value - out[out.length - 1] > 0.6) out.push(value);
      return out;
    };
    const xs = edges('x', 'width'), ys = edges('y', 'height'), at = (list, value) => list.findIndex((edge) => Math.abs(edge - value) <= 0.6);
    const grid = ys.slice(1).map(() => xs.slice(1).map(() => undefined));
    for (const [key, cell] of cells) {
      const c = at(xs, cell.box.x), r = at(ys, cell.box.y), c2 = at(xs, cell.box.x + cell.box.width), r2 = at(ys, cell.box.y + cell.box.height);
      for (let row = r; row < r2; row++) for (let column = c; column < c2; column++) { if (grid[row][column]) return undefined; grid[row][column] = { covered: true, cell }; }
      grid[r][c] = { key, cell, columns: c2 - c, rows: r2 - r };
    }
    if (grid.some((row) => row.some((cell) => !cell))) return undefined;
    // Rules along the cells' edges are borders; any other stays a line over the table.
    const borders = new Map(), loose = [], close = (a, b) => Math.abs(a - b) <= 1.5;
    for (const rule of rules) {
      const n = ['x1', 'y1', 'x2', 'y2'].map((name) => Number(rule.attributes[name])), paint = this.paint(rule), flat = close(n[1], n[3]);
      const row = flat ? ys.findIndex((y) => close(y, n[1])) : -1, column = flat ? -1 : xs.findIndex((x) => close(x, n[0]));
      if ((row < 0 && column < 0) || !paint.stroked || paint.dash) { loose.push(rule); continue; }
      const [low, high] = flat ? [Math.min(n[0], n[2]), Math.max(n[0], n[2])] : [Math.min(n[1], n[3]), Math.max(n[1], n[3])];
      (flat ? xs : ys).slice(1).forEach((edge, i) => {
        const start = (flat ? xs : ys)[i];
        if (start < low - 1.5 || edge > high + 1.5) return;
        const before = flat ? [row - 1, i, 'bottom'] : [i, column - 1, 'right'], after = flat ? [row, i, 'top'] : [i, column, 'left'];
        for (const [r, c, side] of [before, after]) if (grid[r]?.[c]) borders.set(`${r}/${c}/${side}`, paint);
      });
    }
    const header = [...cells.keys()].some((key) => key.startsWith(`${path}.columns.`));
    for (const [r, row] of grid.entries()) for (const [c, entry] of row.entries()) {
      if (entry.covered) continue;
      const { cell } = entry, side = (name) => borders.get(`${name === 'bottom' ? r + entry.rows - 1 : r}/${name === 'right' ? c + entry.columns - 1 : c}/${name}`) ?? (cell.paint.stroked ? cell.paint : undefined);
      Object.assign(entry, { box: cell.box, paint: cell.paint, text: cell.text && this.text(cell.text), borders: { top: side('top'), bottom: side('bottom'), left: side('left'), right: side('right') } });
    }
    const box = { x: xs[0], y: ys[0], width: xs[xs.length - 1] - xs[0], height: ys[ys.length - 1] - ys[0] };
    return [this.tableFrame({ box, matrix: node.matrix, xs, ys, grid, header }), ...loose.flatMap((rule) => some(this.shape(rule, this.paint(rule))))];
  }
}

const some = (object) => (object === undefined ? [] : [object]);

const ROMAN = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
const roman = (value) => { let out = '', rest = value; for (const [size, text] of ROMAN) while (rest >= size) { out += text; rest -= size; } return out; };
const fromRoman = (text) => { for (let value = 1; value < 200; value++) if (roman(value) === text) return value; return undefined; };
/** How a drawn marker counts: a number format (`1`, `a`, `A`, `i`, `I`) with what stands around the number, or a bullet. */
function markerFormat(marker) {
  const match = /^([([]?)(\d+|[a-z]+|[A-Z]+)([.):\]]?)$/.exec(marker);
  if (!match || (!match[1] && !match[3] && !/^\d+$/.test(match[2]))) return { bullet: [...marker][0] ?? '•' };
  const [, prefix, value, suffix] = match, lower = value.toLowerCase();
  if (/^\d+$/.test(value)) return { format: '1', prefix, suffix };
  const kind = fromRoman(lower) && (lower.length > 1 || lower === 'i') ? 'i' : 'a';
  return { format: value === lower ? kind : kind.toUpperCase(), prefix, suffix };
}
function numberValue(marker, { format }) {
  const value = /\d+|[A-Za-z]+/.exec(marker)?.[0] ?? '1', lower = value.toLowerCase();
  if (format === '1') return Number(value);
  if (/i/i.test(format)) return fromRoman(lower) ?? 1;
  return [...lower].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 96, 0);
}

