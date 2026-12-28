// Drawn objects as Keynote's own: shapes, text boxes, lists, tables, pictures and movies.
import { fontOf } from './fonts.js';
import { commandsData } from './geometry.js';
import { around, color, fill, geometry, insets, NO_FILL, pt, resource, stroke, typed } from './kif.js';
import { SlideObjects } from './slide-objects.js';
import { apply, IDENTITY } from './svg-tree.js';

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

  // ── Outlines ───────────────────────────────────────────────────────────────────────────────────────
  straightLine({ x1, y1, x2, y2, paint }) {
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
    const inner = text && { text: this.words(text.paragraphs), layout_properties: typed('layout-properties', { padding: insets(text.box.y - box.y, box.x + box.width - text.box.x - text.box.width, 0, text.box.x - box.x), vertical_alignment: 'top', shrink_to_fit: false }) };
    return { box: around(box, matrix), object: { shape: typed('shape', { geometry: geometry(box, matrix), ...(path ? { path } : {}), fill: paint.filled ? fill(paint.fill, paint.fillOpacity) : NO_FILL, stroke: stroke(paint), ...inner }) } };
  }

  group(alt, objects) {
    const box = union(objects.map((entry) => entry.box));
    return { box, object: { group: typed('group', { geometry: geometry(box), children: objects.map((entry) => entry.object), ...(alt ? { description: alt } : {}) }) } };
  }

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
  paragraph(paragraph, { align, ...more } = {}) {
    const rtl = paragraph.lines[0].direction === 'rtl', own = align ?? paragraph.lines[0].anchor, runs = [];
    for (const run of paragraph.runs) {
      const style = this.character(run), look = JSON.stringify(style), last = runs[runs.length - 1];
      if (last && last.look === look && last.link === run.link) last.string += run.text;
      else runs.push({ look, style, link: run.link, string: run.text });
    }
    const last = runs[runs.length - 1];
    if (last) last.string = last.string.replace(/ +$/, '');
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
  words(paragraphs) { return typed('text', { paragraphs: paragraphs.map((paragraph) => this.paragraph(paragraph)) }); }
  textFrame({ box, matrix, presentation, paragraphs }) { return this.textbox(this.words(paragraphs), box, matrix, presentation); }

  /** A text box as high as its text. The slide's title fills the title placeholder. */
  textbox(text, box, matrix, presentation) {
    const placeholder = { title: 'title', subtitle: 'body', outline: 'body' }[presentation];
    return {
      box: around(box, matrix), placeholder,
      object: { textbox: typed('textbox', { geometry: geometry(box, matrix), stroke: 'empty', fill: NO_FILL, layout_properties: typed('layout-properties', { padding: insets(0, 0, 0, 0), vertical_alignment: 'top', shrink_to_fit: false }), text }) },
    };
  }

  listFrame({ box, matrix, presentation, entries, looks, rtl, paragraphs }) {
    if (!looks) return this.textbox(typed('text', { paragraphs: paragraphs.map((paragraph) => this.paragraph(paragraph, rtl ? { align: 'start' } : {})) }), box, matrix, presentation);
    const styleOf = (entry, marked) => {
      const run = entry.paragraphs[0].runs[0], own = looks[entry.level], same = (look) => look.color === own.color;
      const levels = looks.map((look) => typed('list-level-type', { label: marked ? label(look) : 'none', label_indent: Math.max(0, pt(look.x)), text_indent: Number((look.indent / run.size).toFixed(4)) }));
      return typed('list-properties', { levels, ...(looks.every(same) || marked ? { font_color: color(own.color ?? '#000000') } : {}), font_name: fontOf({ ...run, families: own.families, weight: own.weight, italic: false }, this.fonts, this.named).font_name });
    };
    const written = entries.flatMap((entry) => entry.paragraphs.map((paragraph, i) => this.paragraph(paragraph, { ...(rtl ? { align: 'start' } : {}), list_level: entry.level, list_style: styleOf(entry, i === 0), ...(i === 0 && entry.start !== undefined ? { list_start: entry.start } : {}) })));
    return this.textbox(typed('text', { paragraphs: written }), box, matrix, presentation);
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
