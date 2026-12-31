// Drawn objects as Keynote's own: shapes, text boxes, lists, tables, pictures and movies.
import { fontOf } from './fonts.js';
import { commandsData } from './geometry.js';
import { around, color, fill, geometry, insets, NO_FILL, pt, resource, stroke, typed } from './kif.js';
import { SlideObjects } from './slide-objects.js';
import { apply, IDENTITY } from './svg-tree.js';
import { equationWords, SPARE, TITLE_LINE } from './equations.js';
import { axisId, isAxisPart, roomId } from './room.js';

/** The pictures Keynote shows as they are; any other becomes a PNG. */
const PICTURES = new Set(['image/png', 'image/jpeg', 'image/gif']);
const ALIGN = { start: 'left', middle: 'center', end: 'right' };
const KINDS = { 1: ['numeric', false], a: ['alpha', false], A: ['alpha', true], i: ['roman', false], I: ['roman', true] };

/** Where Keynote sets a line's baseline in its share of the paragraph, for relative spacing `p`. */
export const above = ({ ascent, height }, p) => ascent + height * (p - 1);

/**
 * One slide's objects. Each is `{ object, box, placeholder }`: the object by its kind, the box around it, and the placeholder it fills.
 */
export class SlideDrawing extends SlideObjects {
  above = above;
  /** `lockOf(path)` is how a part of the deck is locked, `equationOf(path, words)` the equation of a drawn one, `nextId()` a number no other object has. */
  constructor({ lockOf, equationOf, nextId, ...slide }) {
    super(slide);
    Object.assign(this, { lockOf, equationOf, nextId });
  }

  /** What stands for a chart's axes where Keynote draws its own differently: lines in their color, and a scale that ends between two steps. */
  axisParts = new Set();
  async convert(node) {
    const objects = await super.convert(node);
    if (this.axisParts.has(node)) for (const { object } of objects) { const part = object.shape ?? object.textbox; if (part) part.identifier = axisId(this.nextId()); }
    return objects;
  }

  /** A chart's lines and numbers that are not Keynote's move as one object. */
  together(objects) {
    const parts = objects.filter(({ object }) => isAxisPart((object.shape ?? object.textbox)?.identifier));
    if (parts.length < 2) return objects;
    const group = this.group(undefined, parts), first = objects.indexOf(parts[0]);
    return objects.flatMap((entry, i) => (i === first ? [group] : parts.includes(entry) ? [] : [entry]));
  }

  // ── Outlines ───────────────────────────────────────────────────────────────────────────────────────
  straightLine({ x1, y1, x2, y2, paint }) {
    // Keynote draws a line without a length as a long one.
    if (x1 === x2 && y1 === y2) return undefined;
    const box = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
    const path = `M ${pt(x1 - box.x)} ${pt(y1 - box.y)} L ${pt(x2 - box.x)} ${pt(y2 - box.y)}`;
    return { box, object: { shape: typed('shape', { geometry: geometry(box), path: typed('path', { bezier: typed('path.bezier-path', { path }) }), stroke: stroke(paint) }) } };
  }

  outline({ kind, radius, straight, commands, box, matrix, paint, text }) {
    const plain = straight && kind === 'rect' && !radius;
    // The path counts in hundredths of a pixel; Keynote fits its own space to the object's size.
    const space = { position: typed('position', { x: 0, y: 0 }), size: typed('size', { width: Math.round(box.width * 100), height: Math.round(box.height * 100) }) };
    const solid = box.width > 0 && box.height > 0, points = solid ? commands : commands.map(([name, ...values]) => [name, ...values.map((value) => value * 0.0075)]);
    const path = plain ? undefined : typed('path', { bezier: typed('path.bezier-path', { path: commandsData(points, solid ? box : { x: box.x * 0.0075, y: box.y * 0.0075 }, ' '), ...(solid ? { space: typed('rect', space) } : {}) }) });
    const held = text && within(roomy(text), text.box, box), inner = text && { text: this.words(text.paragraphs), layout_properties: typed('layout-properties', { padding: insets(text.box.y - box.y, box.x + box.width - held.x - held.width, 0, held.x - box.x), vertical_alignment: 'top', shrink_to_fit: true }) };
    return { box: around(box, matrix), object: { shape: typed('shape', { ...(held && held !== text.box ? { identifier: roomId(this.nextId(), text.box, held) } : {}), geometry: geometry(box, matrix), ...(path ? { path } : {}), fill: paint.filled ? fill(paint.fill, paint.fillOpacity) : NO_FILL, stroke: stroke(paint), ...inner }) } };
  }

  group(alt, objects) {
    const box = union(objects.map((entry) => entry.box));
    return { box, object: { group: typed('group', { geometry: geometry(box), children: objects.map((entry) => entry.object), ...(alt ? { description: alt } : {}) }) } };
  }

  // ── Locks and equations ─────────────────────────────────────────────────────────────────────────────
  /** Marks the objects of a part that the deck locks. */
  within(path, draw) {
    const lock = path && this.lockOf(path), mark = (drawn) => { if (lock) for (const entry of [drawn].flat()) if (entry) entry.locked ??= lock; return drawn; };
    const drawn = draw();
    return typeof drawn?.then === 'function' ? drawn.then(mark) : mark(drawn);
  }

  /** An equation is its outline: the format has no equations. What it says and its LaTeX are its description, which brings it back. */
  async equation(node) {
    const found = this.equationOf(node.parent?.attributes?.['data-opf-path'], node.attributes['aria-label']), drawn = found && this.shape(node, this.paint(node));
    if (!drawn?.object?.shape) return undefined;
    drawn.object.shape.description = equationWords(node.attributes['aria-label'], found.tex);
    if (!this.equations) this.diagnose({ code: 'equation-drawn-as-shape', message: 'Keynote\'s file format has no equations: each one is saved as a shape that looks the same. OPF opens it as an equation again.' });
    this.equations = true;
    return drawn;
  }

  sentence(objects, path) { return [this.group(/^slides\.\d+\.title$/.test(path) ? TITLE_LINE : undefined, objects)]; }

  linked(target, objects) {
    this.diagnose({ code: 'object-link-dropped', message: `Keynote's file format has no links on objects: the link to ${target} is left out. Links on text are kept.` });
    return objects;
  }

  // ── Text ───────────────────────────────────────────────────────────────────────────────────────────
  character(run) {
    const underline = /underline/.test(run.decoration), struck = /line-through/.test(run.decoration);
    return typed('character-properties', {
      ...fontOf(run, this.fonts, this.named), font_size: pt(run.size), character_fill: fill(run.color ?? '#000000', run.opacity),
      ...(run.spacing ? { tracking: Number((run.spacing / run.size).toFixed(4)) } : {}), ...(underline ? { underline: 'single' } : {}), ...(struck ? { strikethrough: 'single' } : {}),
      ...(run.shift && Math.abs(run.shift) > 0.5 ? { baseline_shift: pt(run.shift) } : {}),
    });
  }

  /** One paragraph; `more` holds what a list adds. */
  paragraph(paragraph, { align, edges, ...more } = {}) {
    const rtl = paragraph.lines[0].direction === 'rtl', own = align ?? paragraph.lines[0].anchor, runs = [];
    for (const run of paragraph.runs) {
      const style = this.character(run), look = JSON.stringify(style), last = runs[runs.length - 1];
      if (last && last.look === look && last.link === run.link) last.string += run.text;
      else runs.push({ look, style, link: run.link, string: run.text });
    }
    const last = runs[runs.length - 1];
    if (last && !edges) last.string = last.string.replace(/ +$/, '');
    const indent = paragraph.indent ? pt(paragraph.indent) : 0;
    return typed('paragraph', {
      // A line break inside a paragraph is a line separator: a new line would start a paragraph.
      contents: runs.map(({ string, style, link }) => {
        const run = typed('text-run', { string: string.replaceAll('\n', '\u2028'), style }), target = link && this.link(link);
        return typed('paragraph.constituent', target ? { hyperlink: typed('paragraph.hyperlink-field', { run, target }) } : { run });
      }),
      style: typed('paragraph-properties', {
        alignment: rtl ? { start: 'right', middle: 'center', end: 'left' }[own] : ALIGN[own], line_spacing: typed('line-spacing-type', { kind: 'relative', value: paragraph.spacing }),
        space_before: pt(paragraph.before ?? 0), space_after: 0, first_line_indent: indent, left_indent: indent, right_indent: 0, ...(runs[0] ? { character_properties: runs[0].style } : {}),
      }),
      ...(rtl ? { writing_direction: 'right_to_left' } : {}), ...more,
    });
  }
  words(paragraphs, more) { return typed('text', { paragraphs: paragraphs.map((paragraph) => this.paragraph(paragraph, more)) }); }
  /** A piece of a line beside an equation gets room to spare: another font may be wider, and the piece must not break. Before an equation it shrinks instead of running into it. */
  textFrame({ box, matrix, presentation, paragraphs, oneLine, beforeEquation }) {
    const words = this.words(paragraphs, { edges: oneLine }), own = beforeEquation ? { ...box, width: box.width - spaceOf(paragraphs) } : box;
    const given = !oneLine ? onPage(roomy({ box, paragraphs }), box, matrix, this.page) : beforeEquation ? own : { ...box, width: box.width + SPARE };
    return this.textbox(words, given, matrix, presentation, paragraphs, own);
  }

  /** A text box as high as its text, and a little: where Keynote sets a wider font, it then shrinks the text instead of hiding its end. The slide's title fills the title placeholder. */
  textbox(text, given, matrix, presentation, paragraphs, own = given) {
    const box = { ...given, height: given.height + lineOf(paragraphs) / 4 };
    const placeholder = { title: 'title', subtitle: 'body', outline: 'body' }[presentation];
    return {
      box: around(box, matrix), placeholder,
      object: { textbox: typed('textbox', { identifier: roomId(this.nextId(), own, box), geometry: geometry(box, matrix), stroke: 'empty', fill: NO_FILL, layout_properties: typed('layout-properties', { padding: insets(0, 0, 0, 0), vertical_alignment: 'top', shrink_to_fit: true }), text }) },
    };
  }

  listFrame({ box, matrix, presentation, entries, looks, rtl, paragraphs }) {
    if (!looks) return this.textbox(typed('text', { paragraphs: paragraphs.map((paragraph) => this.paragraph(paragraph, rtl ? { align: 'start' } : {})) }), box, matrix, presentation, paragraphs);
    const styleOf = (entry, paragraph, marked) => {
      const run = entry.paragraphs[0].runs[0], [{ size }] = paragraph.runs, own = looks[entry.level], same = (look) => look.color === own.color;
      const levels = looks.map((look) => typed('list-level-type', { label: marked ? label(look) : 'none', label_indent: Math.max(0, pt(look.x)), text_indent: Number((look.indent / size).toFixed(4)) }));
      return typed('list-properties', { levels, ...(looks.every(same) || marked ? { font_color: color(own.color ?? '#000000') } : {}), font_name: fontOf({ ...run, families: own.families, weight: own.weight, italic: false }, this.fonts, this.named).font_name });
    };
    const written = entries.flatMap((entry) => entry.paragraphs.map((paragraph, i) => this.paragraph(paragraph, { ...(rtl ? { align: 'start' } : {}), list_level: entry.level, list_style: styleOf(entry, paragraph, i === 0), ...(i === 0 && entry.start !== undefined ? { list_start: entry.start } : {}) })));
    return this.textbox(typed('text', { paragraphs: written }), box, matrix, presentation, paragraphs);
  }

  // ── Pictures and clips ─────────────────────────────────────────────────────────────────────────────
  async image(node) {
    const data = this.picture.embedded(node.attributes.href);
    return data && PICTURES.has(data.type) ? super.image(node) : this.region([node]);
  }

  pictureFrame(data, box, matrix, { crop, opacity }, alt) {
    const whole = crop ? { x: box.x - crop.left, y: box.y - crop.top, width: box.width + crop.left + crop.right, height: box.height + crop.top + crop.bottom } : box;
    this.picture.use(data);
    return { box: around(box, matrix), object: { image: typed('image', { geometry: geometry(whole, matrix), resource: resource(data), ...(crop ? { mask: typed('image.mask', { geometry: geometry(box, matrix) }) } : {}), stroke: 'empty', ...(opacity === undefined ? {} : { opacity: Number(opacity.toFixed(3)) }), ...(alt ? { description: alt } : {}) }) } };
  }

  clipFrame(clip, box, matrix, still) {
    if (still) this.picture.use(still);
    const playback = typed('playback-options', { loop_option: clip.loop ? 'repeating' : 'none', volume: clip.muted ? 0 : 1, plays_across_slides: false, ...(clip.trim ? { start_time: duration(clip.trim.start), ...(clip.trim.end ? { end_time: duration(clip.trim.end) } : {}) } : {}) });
    return { box: around(box, matrix), object: { movie: typed('movie', { geometry: geometry(box, matrix), resource: resource(clip), playback_options: playback, ...(still ? { poster_image: resource(still) } : {}), stroke: 'empty', ...(clip.alt ? { description: clip.alt } : {}) }) } };
  }

  // ── Tables ─────────────────────────────────────────────────────────────────────────────────────────
  tableFrame({ box, matrix, xs, ys, grid, header }) {
    const none = 'empty', columnId = (c) => `column-${c + 1}`, rowId = (r) => `row-${r + 1}`, merges = [], [x, y] = apply(matrix, box.x, box.y);
    const content = grid.map((row, r) => typed('table.row', {
      row_index: r, row_identifier: rowId(r), row_height: pt(ys[r + 1] - ys[r]),
      cells: row.map((entry, c) => {
        if (entry.covered) return typed('table.cell', { column_index: c, value: '' });
        const { text, paint, borders } = entry, size = text ? undefined : { font_size: 1 };
        if (entry.columns > 1 || entry.rows > 1) merges.push(typed('table.cell-range', { row_column_id_range: typed('table.cell-range.row-column-id-range', { top_left_column_identifier: columnId(c), top_left_row_identifier: rowId(r), bottom_right_column_identifier: columnId(c + entry.columns - 1), bottom_right_row_identifier: rowId(r + entry.rows - 1) }) }));
        return typed('table.cell', {
          column_index: c, value: text ? text.paragraphs.map((paragraph) => paragraph.runs.map((run) => run.text).join('').trim()).join('\n') : '',
          ...(text ? { unformatted_value: typed('table.cell.unformatted-value', { rich_text: this.words(text.paragraphs) }) } : { text_properties: typed('paragraph-properties', { character_properties: typed('character-properties', size) }) }),
          cell_properties: typed('table.cell-properties', {
            fill: paint.filled ? fill(paint.fill, paint.fillOpacity) : null, vertical_alignment: 'top', text_wrap: true,
            padding: text ? insets(text.box.y - entry.box.y, entry.box.x + entry.box.width - text.box.x - text.box.width, 0, text.box.x - entry.box.x) : insets(0, 0, 0, 0),
          }),
          strokes: typed('table.cell.strokes', { top: stroke(borders.top), bottom: stroke(borders.bottom), left: stroke(borders.left), right: stroke(borders.right) }),
        });
      }),
    }));
    const edges = typed('table.visual-properties.header-footer-stroke-properties', { across_strokes_visible: false, separator_visible: false, border_stroke: none, horizontal_stroke: none, separator_stroke: none, vertical_stroke: none });
    return {
      box: { ...box, x, y },
      object: { table: typed('table', {
        geometry: geometry(box, matrix), number_of_columns: xs.length - 1, number_of_rows: ys.length - 1, number_of_header_rows: header ? 1 : 0, number_of_header_columns: 0, number_of_footer_rows: 0,
        default_column_width: pt(box.width / (xs.length - 1)), default_row_height: pt(box.height / (ys.length - 1)), title: typed('label', { is_visible: false }),
        column_headers: xs.slice(1).map((right, c) => typed('table.column-header', { column_identifier: columnId(c), column_width: pt(right - xs[c]) })), content, ...(merges.length ? { merges } : {}),
        visual_properties: typed('table.visual-properties', {
          overall_properties: typed('table.visual-properties.overall-properties', { auto_resize: false, has_alternating_rows: false }), header_row_stroke_properties: edges,
          body_stroke_properties: typed('table.visual-properties.body-stroke-properties', { border_strokes_visible: false, horizontal_strokes_visible: false, vertical_strokes_visible: false, horizontal_border_stroke: none, horizontal_stroke: none, vertical_border_stroke: none, vertical_stroke: none }),
        }),
      }) },
    };
  }
}

/** The size of a text's last line. */
const lineOf = (paragraphs) => Math.max(...paragraphs[paragraphs.length - 1].lines.flatMap((line) => line.runs.map((run) => run.size)));
/** The space a text ends with and its slack, in pixels, when an equation follows it. */
const spaceOf = (paragraphs) => (/ $/.test(paragraphs[0].runs.at(-1)?.text ?? '') ? lineOf(paragraphs) * 0.26 : 0);
/** How much wider than drawn a line may get: a Mac without the deck's font sets the text in Helvetica, which is wider than most. */
const WIDER = 1.2;
/** The box of a text whose paragraphs are one line each, with room for that. The text stays where it is: the room is on the sides it can grow to. */
function roomy({ box, paragraphs }) {
  if (paragraphs.some((paragraph) => paragraph.lines.length > 1)) return box;
  const more = Math.max(...paragraphs.map((paragraph) => (paragraph.lines[0].width ?? 0) * WIDER + (paragraph.indent ?? 0))) - box.width, [line] = paragraphs[0].lines;
  if (!(more > 0)) return box;
  const side = line.direction === 'rtl' ? { start: 'end', middle: 'middle', end: 'start' }[line.anchor] : line.anchor;
  return { ...box, x: box.x - { start: 0, middle: more / 2, end: more }[side], width: box.width + more };
}

/** That box, kept inside the shape that holds it. */
function within(given, own, shape) {
  if (given === own) return own;
  let left = own.x - Math.min(own.x, Math.max(given.x, shape.x)), right = Math.max(own.x + own.width, Math.min(given.x + given.width, shape.x + shape.width)) - own.x - own.width;
  // A centered text has the same room on both sides, or it would leave its middle.
  if (given.x < own.x && given.x + given.width > own.x + own.width) left = right = Math.min(left, right);
  return { ...own, x: own.x - left, width: own.width + left + right };
}

/** That box, kept on the slide: a title across the slide shrinks rather than run off it. */
function onPage(given, own, matrix, page) {
  if (given === own || !page || matrix[1] || matrix[2]) return given;
  return within(given, own, { x: EDGE - matrix[4], width: page.width - 2 * EDGE });
}
/** What stays free at the sides of a slide, in pixels. */
const EDGE = 40;

const duration = (seconds) => typed('duration', { seconds });
const FORMATS = { '.': 'decimal', ')': 'paren' };
/** A list marker. Keynote ends a number with a period or a parenthesis; one without either gets a period. */
function label(look) {
  const scale = Number(look.size.toFixed(3));
  if (!look.format) return typed('list-label-type', { string: typed('list-label-type.list-string-label', { string: look.bullet, scale }) });
  const [kind, upper] = KINDS[look.format];
  return typed('list-label-type', { number: typed('list-label-type.list-number-label', { number_format: typed('number-format-type', { kind, upper, formal: false, format: look.prefix === '(' && look.suffix === ')' ? 'double_paren' : FORMATS[look.suffix] ?? 'decimal' }), scale, tiered: false }) });
}
export function union(boxes) {
  const x = Math.min(...boxes.map((box) => box.x)), y = Math.min(...boxes.map((box) => box.y));
  return { x, y, width: Math.max(...boxes.map((box) => box.x + box.width)) - x, height: Math.max(...boxes.map((box) => box.y + box.height)) - y };
}
