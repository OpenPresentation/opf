// Drawn elements as OpenDocument objects: outlines, text frames, pictures, lists and tables.
import { cm, color, element, escapeXml, percent } from './odf.js';
import { commandsBox, commandsData, GEOMETRY, outlineOf, transformCommands } from './geometry.js';
import { apply, descendants, IDENTITY, multiply } from './svg-tree.js';
import { anchorOf, hasInk, isTextOnly, linesOf, paragraphsOf, paragraphXml, scaleOf, slack, stack, unscaled } from './text-write.js';

const NO_PADDING = { 'fo:padding-top': '0cm', 'fo:padding-bottom': '0cm', 'fo:padding-left': '0cm', 'fo:padding-right': '0cm' };
const PLAIN = { 'draw:stroke': 'none', 'draw:fill': 'none', ...NO_PADDING };
const same = (a, b) => a.every((value, i) => Math.abs(value - b[i]) < 1e-6);
const REFERENCE = /url\(#([^)]+)\)/;

/** How a matrix turns what it draws: `{ angle }` for a move and a turn (radians, clockwise), else undefined. */
function turnOf(matrix) {
  const [a, b, c, d] = matrix;
  return Math.abs(a - d) < 1e-6 && Math.abs(b + c) < 1e-6 && Math.abs(a * a + b * b - 1) < 1e-5 ? { angle: Math.atan2(b, a) } : undefined;
}
/** A box's place on the page as attributes; under a turn, by OpenDocument's `rotate() translate()` of its corner. */
export function place(box, matrix = IDENTITY) {
  const size = { 'svg:width': cm(Math.max(box.width, 0)), 'svg:height': cm(Math.max(box.height, 0)) }, [x, y] = apply(matrix, box.x, box.y), turn = turnOf(matrix);
  if (!turn || Math.abs(turn.angle) < 1e-6) return { ...size, 'svg:x': cm(x), 'svg:y': cm(y) };
  return { ...size, 'draw:transform': `rotate (${Number((-turn.angle).toFixed(6))}) translate (${cm(x)} ${cm(y)})` };
}

/** Everything one slide's conversion needs; `out` receives its objects in the order they stack. */
export class SlideDrawing {
  constructor({ tree, styles, fonts, link, picture, sourceText, items, chart, clip, diagnose }) {
    Object.assign(this, { tree, styles, fonts, link, picture, sourceText, items, chart, clip, diagnose });
    /** The clips asked for: a clip's picture has parts that name the same item. */
    this.clips = new Set();
  }

  // ── Looks ──────────────────────────────────────────────────────────────────────────────────────────
  /** An element's paint as graphic properties, or undefined when it needs a picture (a gradient, pattern, mask or filter). */
  paint(node) {
    const { style } = node, fill = style.fill ?? '#000000', stroke = style.stroke ?? 'none', scale = scaleOf(node.matrix), width = Number(style['stroke-width'] ?? 1) * scale;
    if (REFERENCE.test(fill) || REFERENCE.test(stroke)) return undefined;
    const fillOpacity = node.opacity * Number(style['fill-opacity'] ?? 1), strokeOpacity = node.opacity * Number(style['stroke-opacity'] ?? 1);
    const filled = fill !== 'none' && fillOpacity > 0 && node.name !== 'line', stroked = stroke !== 'none' && width > 0 && strokeOpacity > 0;
    const dash = stroked && style['stroke-dasharray'] && style['stroke-dasharray'] !== 'none' ? this.dash(style['stroke-dasharray'], style['stroke-linecap'], scale) : undefined;
    return {
      filled, stroked, width: stroked ? width : 0,
      properties: {
        'draw:fill': filled ? 'solid' : 'none', 'draw:fill-color': filled ? color(fill) : undefined, 'draw:opacity': filled && fillOpacity < 0.995 ? percent(fillOpacity) : undefined,
        'draw:stroke': stroked ? (dash ? 'dash' : 'solid') : 'none', 'draw:stroke-dash': dash, 'svg:stroke-width': stroked ? cm(width) : undefined, 'svg:stroke-color': stroked ? color(stroke) : undefined,
        'svg:stroke-opacity': stroked && strokeOpacity < 0.995 ? percent(strokeOpacity) : undefined,
        'draw:stroke-linejoin': stroked ? { round: 'round', bevel: 'bevel' }[style['stroke-linejoin']] ?? 'miter' : undefined, 'svg:stroke-linecap': stroked ? style['stroke-linecap'] ?? 'butt' : undefined,
      },
    };
  }

  /** The line of an outline alone. */
  strokeLook(node) { return Object.fromEntries(Object.entries(this.paint(node).properties).filter(([name]) => /stroke/.test(name))); }

  dash(list, cap, scale = 1) {
    const lengths = list.split(/[\s,]+/).filter(Boolean).map((value) => Number(value) * scale);
    const [on, off] = [lengths[0] || 1, lengths[1] ?? lengths[0] ?? 1], second = lengths.length >= 4 ? lengths[2] : undefined;
    const values = { 'draw:style': cap === 'round' ? 'round' : 'rect', 'draw:dots1': '1', 'draw:dots1-length': cm(on), 'draw:dots2': second === undefined ? undefined : '1', 'draw:dots2-length': second === undefined ? undefined : cm(second), 'draw:distance': cm(off) };
    return this.styles.add('Dash_', (name) => element('draw:stroke-dash', { 'draw:name': name, ...values }), JSON.stringify(values), true);
  }

  graphic(properties, extra) { return this.styles.style('gr', 'graphic', { graphic: { ...NO_PADDING, ...properties } }, extra); }

  // ── Outlines ───────────────────────────────────────────────────────────────────────────────────────
  /** One outline, with the text that sits in it (`{ xml, box }`) when it holds any. */
  shape(node, paint, text) {
    const outline = outlineOf(node), turned = turnOf(node.matrix), straight = turned !== undefined;
    const commands = straight ? outline.commands : transformCommands(outline.commands, node.matrix), matrix = straight ? node.matrix : IDENTITY, box = commandsBox(commands);
    if (!box || !(paint.filled || paint.stroked)) return '';
    if (outline.kind === 'line' || (commands.length === 2 && commands[1][0] === 'L' && !paint.filled)) {
      const [[, x1, y1], [, x2, y2]] = transformCommands(outline.commands, node.matrix);
      return element('draw:line', { 'draw:style-name': this.graphic(paint.properties), 'svg:x1': cm(x1), 'svg:y1': cm(y1), 'svg:x2': cm(x2), 'svg:y2': cm(y2) });
    }
    const inner = text ? {
      'fo:padding-left': cm(Math.max(0, text.box.x - box.x)), 'fo:padding-right': cm(Math.max(0, box.x + box.width - text.box.x - text.box.width)), 'fo:padding-top': cm(Math.max(0, text.box.y - box.y)), 'fo:padding-bottom': '0cm',
      'draw:textarea-vertical-align': 'top', 'draw:textarea-horizontal-align': 'justify', 'draw:auto-grow-height': 'false', 'draw:auto-grow-width': 'false', 'fo:wrap-option': 'wrap',
    } : {};
    const values = { 'draw:style-name': this.graphic({ ...paint.properties, ...inner }), ...place(box, matrix) }, content = text?.xml ?? '';
    if (text) {
      // Text wraps in a custom shape only: LibreOffice runs a path's text on in one line.
      const viewBox = `0 0 ${Math.round(box.width * 100)} ${Math.round(box.height * 100)}`, type = outline.kind === 'ellipse' ? 'ellipse' : outline.kind === 'rect' && !outline.radius ? 'rectangle' : 'non-primitive';
      return element('draw:custom-shape', values, content + element('draw:enhanced-geometry', { 'svg:viewBox': viewBox, 'draw:type': type, 'draw:text-areas': viewBox, 'draw:enhanced-path': `${commandsData(commands, box, ' ')} N` }));
    }
    if (straight && outline.kind === 'rect' && (outline.radius === 0 || outline.even)) return element('draw:rect', { ...values, 'draw:corner-radius': outline.radius ? cm(outline.radius) : undefined }, content);
    if (straight && outline.kind === 'ellipse') return element('draw:ellipse', values, content);
    // An outline of no width or height (a route that runs straight) still needs a box to be measured in.
    const width = Math.max(box.width, 1), height = Math.max(box.height, 1), viewBox = `0 0 ${Math.round(width * 100)} ${Math.round(height * 100)}`;
    Object.assign(values, { 'svg:width': cm(width), 'svg:height': cm(height) });
    return element('draw:path', { ...values, 'svg:viewBox': viewBox, 'svg:d': commandsData(commands, box) }, content);
  }

  // ── Text ───────────────────────────────────────────────────────────────────────────────────────────
  /** The text under a node, ready to write: `{ xml, box }`, or undefined when it holds none. */
  text(node, { presentation } = {}) {
    if (!hasInk(node)) return undefined;
    const lines = linesOf(node, this.fonts).filter((line) => line.runs.some((run) => run.text.trim()) || line.boundary);
    const a = node.attributes, boxed = a['data-opf-box-width'] !== undefined, scale = scaleOf(node.matrix), size = (name) => Number(a[name]) * scale;
    for (const line of lines) line.width ??= line.runs.reduce((sum, run) => sum + run.text.length * run.size * 0.6, 0);
    const area = this.areaOf(node), drawn = Math.max(...lines.map((line) => line.width));
    // Room for LibreOffice's own rounding, and for the bold it draws a semibold in, on the side the text does not start from.
    let width = boxed ? size('data-opf-box-width') : drawn;
    // The box: named by the drawing, else the one its widest lines span.
    const from = Math.min(...lines.map((line) => line.x)), to = Math.max(...lines.map((line) => line.x + line.width));
    const own = area ? { x: area.x * scale, width: area.width * scale } : boxed && lines.length > 1 && lines.every((line) => line.anchor === 'start') && Math.abs(to - from - width) <= 3 ? { x: from, width } : undefined;
    const heavy = lines.some((line) => line.runs.some((run) => run.weight === 600)) ? 1.03 : 1.004, room = Math.max(slack(width), boxed ? drawn * heavy - width : 3);
    const paragraphs = paragraphsOf(lines, { source: this.sourceText(a['data-opf-path']), width: boxed ? width + room : undefined, fonts: this.fonts }), usual = this.alignment(a['data-opf-path'], lines[0]);
    const anchors = paragraphs.map((paragraph) => {
      const found = anchorOf(paragraph.lines, own, usual);
      if (found && found !== 'start') for (const line of paragraph.lines) { line.x += found === 'middle' ? line.width / 2 : line.width; line.anchor = found; }
      return paragraph.lines[0].anchor;
    });
    const first = lines[0], left = Math.min(...lines.map((line) => line.x - { start: 0, middle: line.width / 2, end: line.width }[line.anchor])), mixed = anchors.some((anchor) => anchor !== anchors[0]);
    let x = !boxed ? left : a['data-opf-box-x'] !== undefined ? size('data-opf-box-x') : mixed ? own?.x ?? left : { start: Math.min(...lines.map((line) => line.x)), middle: first.x - width / 2, end: first.x - width }[first.anchor];
    const { top, bottom } = stack(paragraphs, this.fonts);
    if (!mixed) { width += room; if (first.anchor === 'middle') x -= room / 2; else if (first.anchor === 'end') x -= room; }
    return { box: { x, y: top, width, height: bottom - top }, matrix: unscaled(node.matrix ?? IDENTITY), presentation, xml: paragraphs.map((paragraph) => {
      // Text set in from the frame's edge, as a heading beside its icon is.
      const indent = paragraph.lines[0].anchor === 'start' ? Math.min(...paragraph.lines.map((line) => line.x)) - x : 0;
      return paragraphXml(paragraph, { styles: this.styles, link: this.link, indent: indent > 8 ? indent : undefined });
    }).join('') };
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

  /** A text frame. `presentation` makes it the slide's title, subtitle or outline. */
  frame({ xml, box, matrix, presentation, name }) {
    const style = this.graphic({ ...PLAIN, 'draw:auto-grow-height': 'true', 'draw:auto-grow-width': 'false', 'draw:textarea-vertical-align': 'top', 'fo:min-height': cm(box.height), 'fo:wrap-option': 'wrap' });
    return element('draw:frame', { 'draw:style-name': style, 'draw:name': name, ...place(box, matrix), 'presentation:class': presentation, 'presentation:user-transformed': presentation && 'true' }, element('draw:text-box', { 'fo:min-height': cm(box.height) }, xml));
  }

  // ── Pictures ───────────────────────────────────────────────────────────────────────────────────────
  image(node) {
    const a = node.attributes, data = this.picture.embedded(a.href), box = { x: Number(a.x ?? 0), y: Number(a.y ?? 0), width: Number(a.width ?? 0), height: Number(a.height ?? 0) };
    if (!data || !(box.width > 0 && box.height > 0)) return '';
    const [align, fit = 'meet'] = (a.preserveAspectRatio ?? 'xMidYMid').split(/\s+/), clip = {};
    if (align !== 'none' && data.width && data.height) {
      const scale = (fit === 'slice' ? Math.max : Math.min)(box.width / data.width, box.height / data.height), part = { xMin: 0, xMid: 0.5, xMax: 1 }[align.slice(0, 4)] ?? 0.5, down = { YMin: 0, YMid: 0.5, YMax: 1 }[align.slice(4)] ?? 0.5;
      const w = data.width * scale, h = data.height * scale;
      if (fit === 'slice') {
        // `fo:clip` cuts in the picture's own size.
        const over = [(h - box.height) * down, (w - box.width) * (1 - part), (h - box.height) * (1 - down), (w - box.width) * part].map((value) => cm(Math.max(0, value / scale * data.unit)));
        if (w - box.width > 0.05 || h - box.height > 0.05) clip['fo:clip'] = `rect(${over.join(', ')})`;
      } else { box.x += (box.width - w) * part; box.y += (box.height - h) * down; box.width = w; box.height = h; }
    }
    const opacity = node.opacity < 0.995 ? { 'draw:image-opacity': percent(node.opacity) } : {};
    return this.pictureFrame(data, box, node.matrix, { ...clip, ...opacity }, a['aria-label']);
  }

  pictureFrame(data, box, matrix, look, alt) {
    return element('draw:frame', { 'draw:style-name': this.graphic({ ...PLAIN, ...look }), ...place(box, matrix) },
      element('draw:image', { 'xlink:href': data.path, 'xlink:type': 'simple', 'xlink:show': 'embed', 'xlink:actuate': 'onLoad', 'draw:mime-type': data.type }) + (alt ? element('svg:title', {}, escapeXml(alt)) : ''));
  }

  /** A clip whose file is at hand: an object that plays it, under the picture the slide shows of it. Without the file, that picture is drawn. */
  async video(node, item) {
    const clip = await this.clip(item);
    if (!clip) return undefined;
    // The clip's own shape in the middle of its frame; a clip of unknown size takes the whole frame.
    const { box } = item, scale = clip.width ? Math.min(box.width / clip.width, box.height / clip.height) : 1, size = clip.width ? { width: clip.width * scale, height: clip.height * scale } : { width: box.width, height: box.height };
    const at = { x: box.x + (box.width - size.width) / 2, y: box.y + (box.height - size.height) / 2, ...size };
    const still = await this.picture.drawn([node], at), link = { 'xlink:type': 'simple', 'xlink:show': 'embed', 'xlink:actuate': 'onLoad' };
    const param = (name, value) => element('draw:param', { 'draw:name': name, 'draw:value': String(value) });
    return element('draw:frame', { 'draw:style-name': this.graphic(PLAIN), 'xml:id': clip.id, 'draw:id': clip.id, ...place(at, node.matrix) },
      element('draw:plugin', { 'xlink:href': clip.path, ...link, 'draw:mime-type': clip.type }, param('Loop', clip.loop) + param('Mute', clip.muted) + param('VolumeDB', 0)) +
      (still ? element('draw:image', { 'xlink:href': still.path, ...link, 'draw:mime-type': still.type }) : '') + (clip.alt ? element('svg:title', {}, escapeXml(clip.alt)) : ''));
  }

  /** What OpenDocument cannot say (a gradient, a pattern, a mask, a glow) as a picture of just that element. */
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
    if (!(right > left && bottom > top)) return '';
    const box = { x: left, y: top, width: right - left, height: bottom - top };
    const data = await this.picture.drawn(nodes, box);
    return data ? this.pictureFrame(data, box, IDENTITY, {}, nodes[0].attributes['aria-label']) : '';
  }

  needsPicture(node) {
    const a = node.attributes;
    return Boolean(a.filter || a.mask || a['clip-path'] || node.name === 'use' || (node.name === 'svg' && node.parent) || (GEOMETRY.has(node.name) && !this.paint(node)));
  }

  // ── The slide, in the order it stacks ──────────────────────────────────────────────────────────────
  async convert(node) {
    if (['defs', 'title', 'desc', 'style', '#text', 'metadata'].includes(node.name)) return '';
    const path = node.attributes['data-opf-path'] ?? '';
    if (node.name === 'a') {
      const inner = await this.children(node), target = this.link(node.attributes.href);
      // A text run's own link is written in its paragraph; a linked object is wrapped.
      return target && inner && !isTextOnly(node) ? element('draw:a', { 'xlink:type': 'simple', 'xlink:href': target }, inner) : inner;
    }
    if (this.needsPicture(node)) {
      // Text stays text: only the drawing around it becomes a picture.
      if (node.name === 'g' && [...descendants(node)].some((child) => child.name === 'text')) return await this.region([node]);
      return await this.region([node]);
    }
    if (GEOMETRY.has(node.name)) return this.shape(node, this.paint(node));
    if (node.name === 'image') return this.image(node);
    if (node.name === 'text') { const text = this.text({ ...node, children: [node] }); return text ? this.frame(text) : ''; }
    if (node.name !== 'g' && node.name !== 'svg') return '';
    const item = this.items.get(path);
    if (node.attributes['data-opf-chart'] !== undefined && item) {
      const chart = await this.chart(this, node, item);
      if (chart) {
        const rest = async (children) => { const was = this.grouped; this.grouped = true; const xml = await this.children({ ...node, children }); this.grouped = was; return xml; };
        const under = await rest(chart.under), over = await rest(chart.over);
        return under + chart.frame + over;
      }
    }
    if (item?.type === 'video' && !this.clips.has(item)) { this.clips.add(item); const clip = await this.video(node, item); if (clip) return clip; }
    if (/\.table$|\.rows$/.test(path) || item?.type === 'table') { const table = this.table(node, path); if (table) return table; }
    if (item?.type === 'list' || /\.(list|bullets)$/.test(path)) { const list = this.list(node); if (list) return list; }
    if (isTextOnly(node) && (node.attributes['data-opf-box-width'] !== undefined || node.children.filter((child) => child.name !== '#text').every((child) => child.name === 'text' || child.name === 'a') && node.children.filter((child) => child.name === 'text').length === 1)) {
      const kind = /^slides\.\d+\.(title|subtitle)$/.exec(path)?.[1], text = this.text(node, { presentation: kind });
      return text ? this.frame(text) : '';
    }
    const inner = await this.children(node), parts = this.lastCount;
    // One item's drawing moves as one object.
    if (item && parts > 1 && !this.grouped) return element('draw:g', {}, (node.attributes['aria-label'] ? element('svg:title', {}, escapeXml(node.attributes['aria-label'])) : '') + inner);
    return inner;
  }

  /** The objects of a node's children; an outline and the outline of its line are one object, and hold the text over them. */
  async children(node) {
    const wasGrouped = this.grouped;
    if (this.items.has(node.attributes['data-opf-path']) || node.attributes['data-opf-chart'] !== undefined) this.grouped = true;
    const list = node.children.filter((child) => child.name !== '#text'), out = [];
    for (let i = 0; i < list.length; i++) {
      const child = list[i];
      const merged = this.framedText(child, list[i + 1]);
      if (merged) { out.push(merged.xml); i += merged.used - 1; continue; }
      const pair = this.pair(child, list[i + 1]);
      if (pair) { out.push(this.shape(child, pair)); i++; continue; }
      out.push(await this.convert(child));
    }
    this.grouped = wasGrouped;
    const kept = out.filter(Boolean);
    this.lastCount = kept.length;
    return kept.join('');
  }

  /** The joint paint of a fill and the same outline's line, drawn as two elements. */
  pair(first, second) {
    if (!second || first.name !== second.name || !GEOMETRY.has(first.name) || this.needsPicture(first) || this.needsPicture(second) || !same(first.matrix, second.matrix)) return undefined;
    if (JSON.stringify(outlineOf(first).commands) !== JSON.stringify(outlineOf(second).commands)) return undefined;
    const fill = this.paint(first), line = this.paint(second);
    if (!fill.filled || fill.stroked || line.filled || !line.stroked) return undefined;
    return { filled: true, stroked: true, width: line.width, properties: { ...line.properties, 'draw:fill': 'solid', 'draw:fill-color': fill.properties['draw:fill-color'], 'draw:opacity': fill.properties['draw:opacity'] } };
  }

  /** A shape's outline group followed by its text group, as one shape that holds the text. */
  framedText(outline, textNode) {
    if (outline.name !== 'g' || !textNode || textNode.name !== 'g' || outline.attributes['data-opf-path'] || textNode.attributes['data-opf-box-x'] === undefined || !isTextOnly(textNode) || this.needsPicture(outline)) return undefined;
    const parts = outline.children.filter((child) => child.name !== '#text');
    if (parts.length < 1 || parts.length > 2 || parts.some((part) => !GEOMETRY.has(part.name) || part.name === 'line' || this.needsPicture(part))) return undefined;
    const paint = parts.length === 2 ? this.pair(parts[0], parts[1]) : this.paint(parts[0]);
    if (!paint || !(paint.filled || paint.stroked) || !same(parts[0].matrix, textNode.matrix) || !turnOf(textNode.matrix)) return undefined;
    const text = this.text(textNode), box = commandsBox(outlineOf(parts[0]).commands);
    if (!text) return undefined;
    // The text keeps to its shape: over an edge it stays a frame of its own.
    if (text.box.x < box.x - 1 || text.box.y < box.y - 1 || text.box.x + text.box.width > box.x + box.width + 3) return undefined;
    return { xml: this.shape(parts[0], paint, text), used: 2 };
  }

  // ── Lists ──────────────────────────────────────────────────────────────────────────────────────────
  /** A list drawn as entries under one another: one frame, with real bullets and numbers and their levels. */
  list(node) {
    if (node.attributes['data-opf-arrangement'] || turnOf(node.matrix)?.angle !== 0) return undefined;
    const entries = [], rest = [];
    let marker;
    const visit = (children) => {
      for (const child of children) {
        if (child.name === '#text') continue;
        if (child.name === 'text' && child.attributes['data-opf-path'] === undefined) { marker = child; continue; }
        const path = child.attributes['data-opf-path'];
        if (child.name === 'g' && child.attributes['data-opf-box-width'] !== undefined && path && isTextOnly(child)) {
          const id = path.replace(/\.(text|description|label|heading)$/, ''), open = entries[entries.length - 1];
          if (open?.id === id && !marker) open.groups.push(child);
          else entries.push({ id, marker, groups: [child] });
          marker = undefined;
        } else if (GEOMETRY.has(child.name) && child.attributes['data-opf-generated']) rest.push(child);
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
      return { paragraphs, mark, rtl, x: edge, markX: mark && (rtl ? -(mark.anchor === 'end' ? mark.x : mark.x + (mark.width ?? 0)) : mark.x), width: Number(entry.groups[0].attributes['data-opf-box-width']) };
    });
    const paragraphs = read.flatMap((entry) => entry.paragraphs), lines = paragraphs.flatMap((paragraph) => paragraph.lines);
    if (lines.some((line, i) => line.anchor !== 'start' || line.width === undefined || (i && line.y <= lines[i - 1].y))) return undefined;
    const rtl = read[0].rtl;
    if (read.some((entry) => entry.rtl !== rtl)) return undefined;
    const { top, bottom } = stack(paragraphs, this.fonts);
    if (paragraphs.some((paragraph) => paragraph.squeezed)) return undefined;
    const left = Math.min(...read.map((entry) => entry.markX ?? entry.x)), right = Math.max(...read.map((entry) => entry.x + entry.width));
    const box = { x: rtl ? -right - slack(right - left) : left, y: top, width: right - left + slack(right - left), height: bottom - top };
    const written = (entry, indent) => entry.paragraphs.map((paragraph) => paragraphXml(paragraph, { styles: this.styles, link: this.link, indent, align: rtl ? 'end' : undefined })).join('');
    let xml;
    if (!marked.length) {
      if (read.some((entry) => Math.abs(entry.x - left) > 2)) return undefined;
      xml = read.map((entry) => written(entry)).join('');
    } else {
      const levels = [];
      for (const x of read.map((entry) => entry.x).sort((a, b) => a - b)) if (!levels.length || x - levels[levels.length - 1] > 3) levels.push(x);
      if (levels.length > 10) return undefined;
      const looks = levels.map(() => undefined), counts = levels.map(() => 0);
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
      const style = this.styles.add('L', (name) => element('text:list-style', { 'style:name': name }, looks.map((look, i) => this.listLevel(look, i + 1)).join('')), JSON.stringify(looks));
      xml = nestedList(read, style, written);
    }
    const outline = marked.length && !this.outlined ? 'outline' : undefined;
    if (outline) this.outlined = true;
    return this.frame({ xml, box, matrix: node.matrix, presentation: outline }) + rest.map((child) => this.shape(child, this.paint(child))).join('');
  }

  listLevel(look, level) {
    const position = element('style:list-level-properties', { 'text:space-before': cm(look.x), 'text:min-label-width': cm(look.indent) });
    const text = element('style:text-properties', { 'fo:font-family': look.families[0] && `'${look.families[0]}'`, 'fo:color': look.color, 'fo:font-size': percent(look.size), 'fo:font-weight': look.weight === 400 ? undefined : String(look.weight) });
    return look.format
      ? element('text:list-level-style-number', { 'text:level': String(level), 'style:num-format': look.format, 'style:num-prefix': look.prefix || undefined, 'style:num-suffix': look.suffix || undefined }, position + text)
      : element('text:list-level-style-bullet', { 'text:level': String(level), 'text:bullet-char': look.bullet }, position + text);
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
      const n = ['x1', 'y1', 'x2', 'y2'].map((name) => Number(rule.attributes[name])), paint = this.paint(rule), look = `${cm(paint.width)} solid ${paint.properties['svg:stroke-color']}`, flat = close(n[1], n[3]);
      const row = flat ? ys.findIndex((y) => close(y, n[1])) : -1, column = flat ? -1 : xs.findIndex((x) => close(x, n[0]));
      if ((row < 0 && column < 0) || !paint.stroked || paint.properties['draw:stroke-dash']) { loose.push(rule); continue; }
      const [low, high] = flat ? [Math.min(n[0], n[2]), Math.max(n[0], n[2])] : [Math.min(n[1], n[3]), Math.max(n[1], n[3])];
      (flat ? xs : ys).slice(1).forEach((edge, i) => {
        const start = (flat ? xs : ys)[i];
        if (start < low - 1.5 || edge > high + 1.5) return;
        const before = flat ? [row - 1, i, 'bottom'] : [i, column - 1, 'right'], after = flat ? [row, i, 'top'] : [i, column, 'left'];
        for (const [r, c, side] of [before, after]) if (grid[r]?.[c]) borders.set(`${r}/${c}/${side}`, look);
      });
    }
    const header = [...cells.keys()].some((key) => key.startsWith(`${path}.columns.`));
    const columns = xs.slice(1).map((x, i) => element('table:table-column', { 'table:style-name': this.styles.style('co', 'table-column', { 'table-column': { 'style:column-width': cm(x - xs[i]) } }) })).join('');
    const rows = grid.map((row, r) => element('table:table-row', { 'table:style-name': this.styles.style('ro', 'table-row', { 'table-row': { 'style:row-height': cm(ys[r + 1] - ys[r]) } }) }, row.map((entry, c) => {
      if (entry.covered) return element('table:covered-table-cell');
      const { cell } = entry, text = cell.text && this.text(cell.text), side = (name) => borders.get(`${name === 'bottom' ? r + entry.rows - 1 : r}/${name === 'right' ? c + entry.columns - 1 : c}/${name}`) ?? (cell.paint.stroked ? `${cm(cell.paint.width)} solid ${cell.paint.properties['svg:stroke-color']}` : 'none');
      const look = {
        graphic: {
          'draw:fill': cell.paint.properties['draw:fill'], 'draw:fill-color': cell.paint.properties['draw:fill-color'], 'draw:opacity': cell.paint.properties['draw:opacity'], 'draw:textarea-vertical-align': 'top',
          'fo:padding-top': cm(text ? Math.max(0, text.box.y - cell.box.y) : 0), 'fo:padding-bottom': '0cm', 'fo:padding-left': cm(text ? Math.max(0, text.box.x - cell.box.x) : 0),
          'fo:padding-right': cm(text ? Math.max(0, cell.box.x + cell.box.width - text.box.x - text.box.width) : 0),
        },
        paragraph: { 'fo:border-top': side('top'), 'fo:border-bottom': side('bottom'), 'fo:border-left': side('left'), 'fo:border-right': side('right') },
      };
      return element('table:table-cell', { 'table:style-name': this.styles.style('ce', 'table-cell', look), 'table:number-columns-spanned': entry.columns > 1 ? String(entry.columns) : undefined, 'table:number-rows-spanned': entry.rows > 1 ? String(entry.rows) : undefined },
        text?.xml ?? element('text:p', { 'text:style-name': this.styles.style('P', 'paragraph', { text: { 'fo:font-size': '2pt', 'style:font-size-asian': '2pt', 'style:font-size-complex': '2pt' } }) }));
    }).join(''))).join('');
    const box = { x: xs[0], y: ys[0], width: xs[xs.length - 1] - xs[0], height: ys[ys.length - 1] - ys[0] };
    return element('draw:frame', { 'draw:style-name': this.graphic(PLAIN), ...place(box, node.matrix) }, element('table:table', { 'table:use-first-row-styles': header ? 'true' : undefined }, columns + rows))
      + loose.map((rule) => this.shape(rule, this.paint(rule))).join('');
  }
}

/** Entries as one `<text:list>`, deeper levels nested in the item above them. */
function nestedList(entries, style, written) {
  let xml = `<text:list text:style-name="${style}">`, depth = 0, open = false;
  for (const entry of entries) {
    const start = entry.start === undefined ? '' : ` text:start-value="${entry.start}"`;
    while (depth < entry.level) { xml += `${open ? '' : '<text:list-item>'}<text:list>`; depth++; open = false; }
    while (depth > entry.level) { xml += '</text:list-item></text:list>'; depth--; open = true; }
    xml += `${open ? '</text:list-item>' : ''}<text:list-item${start}>${written(entry)}`;
    open = true;
  }
  for (; depth > 0; depth--) xml += '</text:list-item></text:list>';
  return `${xml}</text:list-item></text:list>`;
}

const ROMAN = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
const roman = (value) => { let out = '', rest = value; for (const [size, text] of ROMAN) while (rest >= size) { out += text; rest -= size; } return out; };
const fromRoman = (text) => { for (let value = 1; value < 200; value++) if (roman(value) === text) return value; return undefined; };
/** How a drawn marker counts: OpenDocument's number format with what stands around the number, or a bullet. */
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

