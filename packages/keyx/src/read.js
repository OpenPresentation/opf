// Reads a Keynote Interchange Format file (.keyx) into the plain description that assemble.js makes a deck of: slides with their
// items in points, in the order they stack. A property an object leaves out comes from the preset it adopts (`preset_identifier`)
// and that preset's parents, then from the layout's placeholder.
import { equationIn } from './equations.js';
import { OPFKeyxError } from './errors.js';
import { familyOf } from './fonts.js';
import { pathBox } from './geometry.js';
import { isAxisPart, roomOf, withoutRoom } from './room.js';
import { readInputZip } from './input-safety.js';
import { sentenceOf } from './sentence.js';

const MAX_TABLE_ROWS = 1000, MAX_TABLE_COLUMNS = 64, MAX_CHART_SERIES = 64, MAX_CHART_POINTS = 4096, MAX_DEPTH = 16;
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp' };
const decoder = new TextDecoder('utf-8');
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const list = (value) => (Array.isArray(value) ? value : []);
const finite = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

function parseJson(entries, path) {
  if (!entries[path]) return undefined;
  try { return JSON.parse(decoder.decode(entries[path])); } catch (error) {
    throw new OPFKeyxError('invalid-keyx', `KEYX ${path} is not readable JSON.`, { path, cause: error instanceof Error ? error.message : String(error) });
  }
}

/** Properties by preset: what an object holds itself, then what the presets it adopts hold. */
class Presets {
  #known = new Map();
  constructor(presets, stylesheet) {
    for (const preset of list(presets)) if (isObject(preset?.properties) && typeof preset.identifier === 'string') this.#known.set(preset.identifier, { properties: preset.properties, parent: preset.parent_identifier });
    if (isObject(stylesheet)) for (const styles of Object.values(stylesheet)) for (const style of list(styles)) if (typeof style?.preset_identifier === 'string' && isObject(style.properties)) this.#known.set(style.preset_identifier, { properties: style.properties, parent: style.properties.preset_identifier });
  }
  /** The object and its presets, nearest first. */
  chain(object) {
    const out = [];
    if (!isObject(object)) return out;
    out.push(object);
    const seen = new Set();
    for (let id = object.preset_identifier; typeof id === 'string' && this.#known.has(id) && !seen.has(id);) { seen.add(id); const { properties, parent } = this.#known.get(id); out.push(properties); id = parent; }
    return out;
  }
  get(object, key) { return this.chain(object).map((entry) => entry[key]).find((value) => value !== undefined); }
  /** Every value of a key along the chain, for values that hold properties of their own. */
  all(object, key) { return this.chain(object).map((entry) => entry[key]).filter(isObject); }
}

const hex = (value) => Math.round(Math.min(Math.max(value, 0), 1) * 255).toString(16).padStart(2, '0');
/** A color as `{ color, alpha }`. */
function colorOf(color) {
  const rgba = color?.rgba;
  if (!isObject(rgba)) return undefined;
  return { color: `#${hex(finite(rgba.red) ?? 0)}${hex(finite(rgba.green) ?? 0)}${hex(finite(rgba.blue) ?? 0)}`.toUpperCase(), alpha: finite(rgba.alpha) ?? 1 };
}

const base64 = (bytes) => { let text = ''; for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(text); };
/** A picture's bytes as a data URI: `{ src }`, or `{ unsupported }` or `{ missing }`. */
function pictureOf(context, resource) {
  const file = resource?.indirect ?? resource?.base64_encoded, name = String(file?.filename ?? file?.identifier ?? ''), type = IMAGE_TYPES[/\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? /\.([a-z0-9]+)$/i.exec(file?.identifier ?? '')?.[1]?.toLowerCase()];
  if (!file) return { missing: 'a picture' };
  if (!type) return { unsupported: name };
  if (resource.base64_encoded) return typeof file.string === 'string' && /^[A-Za-z0-9+/=\s]+$/.test(file.string) ? { src: `data:${type};base64,${file.string.replace(/\s+/g, '')}` } : { missing: name };
  const bytes = context.entries[`Data/${file.identifier ?? name}`] ?? context.entries[`Data/${name}`];
  return bytes ? { src: `data:${type};base64,${base64(bytes)}` } : { missing: name };
}

/** A fill: `{ color, alpha }`, `{ gradient: { angle, stops } }` (OPF's angle, clockwise) or `{ picture, repeat }`. */
function fillOf(context, fill) {
  if (!isObject(fill)) return undefined;
  if (fill.color) { const found = colorOf(fill.color); return found && found.alpha > 0 ? found : undefined; }
  if (fill.gradient) {
    const { flavor, stops } = fill.gradient, read = list(stops).map((stop) => ({ color: colorOf(stop?.color)?.color, position: finite(stop?.fraction) })).filter((stop) => stop.color && stop.position >= 0 && stop.position <= 1).sort((a, b) => a.position - b.position);
    if (read.length < 2) return read[0] && { color: read[0].color, alpha: 1 };
    const linear = isObject(flavor?.linear);
    return { gradient: { angle: linear ? ((360 - Math.round(finite(flavor.linear.angle) ?? 0)) % 360 + 360) % 360 : 90, stops: read }, adapted: !linear };
  }
  if (fill.image) { const { src } = pictureOf(context, fill.image.resource); return src ? { picture: src, repeat: fill.image.technique === 'tile' } : undefined; }
  return undefined;
}

function strokeOf(stroke) {
  const line = stroke?.line, color = colorOf(line?.color), width = finite(line?.width);
  if (!isObject(line) || (!color && width === undefined) || width === 0 || color?.alpha === 0) return undefined;
  return { color: color?.color ?? '#000000', width: width ?? 1, dash: /dash/.test(line.pattern ?? '') && line.pattern !== 'solid' };
}

/** A geometry as a box before its turn, with the turn in degrees clockwise. */
function boxOf(geometry) {
  const x = finite(geometry?.position?.x), y = finite(geometry?.position?.y), width = finite(geometry?.size?.width), height = finite(geometry?.size?.height);
  if (x === undefined || y === undefined || width === undefined || height === undefined) return undefined;
  const rotation = ((-(finite(geometry.angle) ?? 0) % 360) + 360) % 360, angle = rotation * Math.PI / 180, cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
  // The position is the corner of the box around the turned object: both have one middle.
  const cx = x + (width * cos + height * sin) / 2, cy = y + (width * sin + height * cos) / 2;
  return { x: cx - width / 2, y: cy - height / 2, width, height, rotation: Math.round(rotation * 100) / 100 };
}

// ── Text ───────────────────────────────────────────────────────────────────────────────────────────────
/** The run formatting of a list of character properties, nearest first. */
function formatOf(context, layers) {
  const first = (key) => { for (const layer of layers) for (const entry of context.presets.chain(layer)) if (entry[key] !== undefined && entry[key] !== null) return entry[key]; return undefined; };
  const out = {}, font = first('font_name'), size = finite(first('font_size')), fill = colorOf(first('character_fill')?.color), underline = first('underline'), struck = first('strikethrough'), baseline = first('baseline');
  const face = typeof font === 'string' ? familyOf(font) : undefined, bold = first('bold'), italic = first('italic');
  if (bold !== undefined || face?.bold) out.bold = Boolean(bold || face?.bold);
  if (italic !== undefined || face?.italic) out.italic = Boolean(italic || face?.italic);
  if (underline) out.underline = underline !== 'none';
  if (struck) out.strikethrough = struck !== 'none';
  if (size > 0) out.fontSize = Math.round(size * 10) / 10;
  if (fill) out.color = fill.color;
  const family = first('compatibility_font_name') ?? face?.family;
  if (family) out.fontFamily = family;
  if (baseline === 'superscript') out.superscript = true;
  else if (baseline === 'subscript') out.subscript = true;
  return out;
}

const linkOf = (target) => (typeof target?.url === 'string' ? target.url : undefined);
/** A text's paragraphs. `styles` are the paragraph properties around it, nearest first. */
function paragraphsOf(context, text, styles = []) {
  if (!isObject(text)) return [];
  const characters = (own) => [...own, ...styles].flatMap((style) => context.presets.all(style, 'character_properties'));
  const split = (runs) => {
    // A new line in a plain string starts a paragraph.
    const out = [[]];
    for (const run of runs) run.string.split(/\r\n|[\n\r\u2029]/).forEach((part, i) => { if (i) out.push([]); if (part) out[out.length - 1].push({ ...run, string: part }); });
    return out;
  };
  const written = (runs, own) => {
    const merged = [];
    for (const { string, style, link } of runs) {
      const format = formatOf(context, [style, ...characters(own)].filter(isObject)), piece = string.replace(/[\u2028\v]/g, '\n').replace(/\ufffc/g, ''), last = merged[merged.length - 1];
      if (!piece) continue;
      if (last && last.link === link && JSON.stringify(last.format) === JSON.stringify(format)) last.text += piece;
      else merged.push({ text: piece, format, ...(link ? { link } : {}) });
    }
    return merged;
  };
  const alignOf = (own, direction, runs) => {
    const value = [...own, ...styles].map((style) => context.presets.get(style, 'alignment')).find((entry) => entry !== undefined && entry !== null), rtl = direction === 'right_to_left' || (direction !== 'left_to_right' && /^[^A-Za-z]*[\u0590-\u08ff]/.test(runs.map((run) => run.text).join('')));
    return { left: rtl ? 'end' : 'start', center: 'center', right: rtl ? 'start' : 'end', justified: 'justify', natural: 'start' }[value];
  };
  if (typeof text.string === 'string' || Array.isArray(text.text_runs)) {
    return split(text.text_runs ? list(text.text_runs).filter((run) => typeof run?.string === 'string') : [{ string: text.string }]).map((runs) => { const found = written(runs, []); return { runs: found, align: alignOf([], undefined, found) }; });
  }
  const out = [];
  let current = styles.flatMap((style) => context.presets.all(style, 'list_style'))[0], previous;
  for (const paragraph of list(text.paragraphs)) {
    if (!isObject(paragraph)) continue;
    const own = isObject(paragraph.style) ? [paragraph.style] : [];
    const runs = written(list(paragraph.contents).map((part) => part?.run ?? (part?.hyperlink && { ...part.hyperlink.run, link: linkOf(part.hyperlink.target) })).filter((run) => typeof run?.string === 'string'), own);
    // A paragraph keeps the list style of the one before it until another says otherwise.
    if (isObject(paragraph.list_style)) current = paragraph.list_style;
    const level = Math.min(Math.max(finite(paragraph.list_level) ?? 0, 0), 8), levels = current && context.presets.get(current, 'levels'), label = list(levels)[level]?.label;
    const kind = label?.number ? 'ordered' : label?.string || label?.image ? 'bullet' : 'none';
    const read = { runs, list: label === undefined ? undefined : { level, kind }, align: alignOf(own, paragraph.writing_direction, runs) };
    // A paragraph set in under a marked one, without a mark of its own, is part of that entry.
    if (kind === 'none' && label !== undefined && previous && finite(levels[level]?.label_indent) + finite(levels[level]?.text_indent) > 0 && previous.list.level === level && runs.length) { previous.runs.push({ text: '\n', format: runs[0].format }, ...runs); continue; }
    previous = kind === 'none' ? undefined : read;
    out.push(read);
  }
  return out;
}

/** A text's insets in points, by side. */
const paddingOf = (value) => value && Object.fromEntries(['top', 'right', 'bottom', 'left'].map((side) => [side, finite(value[side])]));
/** The insets a shape's text has in OPF, without the room toKeyx took from them. */
const roomier = (padding, room) => (padding && room ? { ...padding, left: (padding.left ?? 0) + room.left, right: (padding.right ?? 0) + room.right } : padding);
const anchorOf = (value) => ({ top: 'top', center: 'middle', bottom: 'bottom' })[value];
/** The look and text of a text box or shape, with what the layout's placeholder says behind it. */
function holder(context, object, base) {
  const { presets } = context, get = (key) => [object, base].filter(Boolean).map((entry) => presets.get(entry, key)).find((value) => value !== undefined);
  const layouts = [object, base].filter(Boolean).flatMap((entry) => presets.all(entry, 'layout_properties')), styles = [object, base].filter(Boolean).flatMap((entry) => presets.all(entry, 'paragraph_properties'));
  const fill = fillOf(context, get('fill')), opacity = (finite(get('opacity')) ?? 1) * (fill?.alpha ?? 1);
  return {
    fill: fill?.gradient ?? fill?.color, picture: fill?.picture, opacity: opacity < 1 ? Math.round(opacity * 1000) / 1000 : undefined, stroke: strokeOf(get('stroke')),
    padding: roomier(paddingOf(layouts.map((entry) => presets.get(entry, 'padding')).find(isObject)), roomOf(object.identifier)),
    anchor: anchorOf(layouts.map((entry) => presets.get(entry, 'vertical_alignment')).find((value) => value !== undefined && value !== null)), paragraphs: paragraphsOf(context, object.text, styles),
  };
}

// ── Shapes ─────────────────────────────────────────────────────────────────────────────────────────────
const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
/** A path as OPF takes it: a rectangle or ellipse by name, else the outline in its own units. */
function outlineOf(path) {
  const bezier = path?.bezier, d = typeof bezier?.path === 'string' ? bezier.path.trim() : undefined;
  if (!d) return path === undefined ? { geometry: 'rect' } : undefined;
  const drawn = pathBox(d);
  if (!drawn) return undefined;
  const size = bezier.space?.size, space = finite(size?.width) > 0 && finite(size?.height) > 0 ? { x: finite(bezier.space.position?.x) ?? 0, y: finite(bezier.space.position?.y) ?? 0, width: size.width, height: size.height } : drawn;
  const kinds = d.replace(/[^A-Za-z]|e(?=[-+]?\d)/g, ''), numbers = (d.match(NUMBER) ?? []).map(Number), near = (a, b) => Math.abs(a - b) <= Math.max(space.width, space.height) * 0.002;
  const closed = /z\s*$/i.test(d), full = near(drawn.x, space.x) && near(drawn.y, space.y) && near(drawn.width, space.width) && near(drawn.height, space.height);
  if (/^ML+Z?$/.test(kinds) && full && (closed ? kinds.length <= 6 : kinds.length === 5)) {
    const points = numbers.reduce((all, value, i) => { if (i % 2) all[all.length - 1].push(value); else all.push([value]); return all; }, []), corner = ([x, y]) => (near(x, space.x) || near(x, space.x + space.width)) && (near(y, space.y) || near(y, space.y + space.height));
    if (points.length >= 4 && points.every(corner) && new Set(points.map(([x, y]) => `${near(x, space.x)}/${near(y, space.y)}`)).size === 4 && points.slice(1).every(([x, y], i) => near(x, points[i][0]) || near(y, points[i][1]))) return { geometry: 'rect' };
  }
  if (kinds === 'MCCCCZ' && full) {
    const ends = [numbers.slice(0, 2), ...[0, 1, 2, 3].map((i) => numbers.slice(2 + i * 6 + 4, 2 + i * 6 + 6))], middle = ([x, y]) => near(x, space.x + space.width / 2) !== near(y, space.y + space.height / 2);
    if (ends.every(middle)) return { geometry: 'ellipse' };
  }
  return { path: { d, viewBox: [space.x, space.y, space.width, space.height].join(' '), closed }, line: /^ML$/.test(kinds) ? numbers : undefined, space };
}

/** A shape, or the line it is when its path is one straight stretch. */
function shapeItem(context, object, base) {
  const { presets } = context, path = presets.get(object, 'path');
  let geometry = presets.get(object, 'geometry');
  const outline = outlineOf(path), look = holder(context, object, base);
  if (!geometry && outline?.space) geometry = { position: outline.space, size: outline.space };
  const box = boxOf(geometry);
  if (!box) return undefined;
  const mirror = geometry.flip_horizontally ? 'horizontal' : undefined, arrows = { start: ends(object.tail), end: ends(object.head) };
  if (outline?.line) {
    const [x1, y1, x2, y2] = outline.line, drawn = pathBox(outline.path.d), at = (x, y) => {
      let px = drawn.width ? (x - drawn.x) / drawn.width - 0.5 : 0;
      const py = drawn.height ? (y - drawn.y) / drawn.height - 0.5 : 0, angle = box.rotation * Math.PI / 180;
      if (mirror) px = -px;
      const dx = px * box.width, dy = py * box.height;
      return [box.x + box.width / 2 + dx * Math.cos(angle) - dy * Math.sin(angle), box.y + box.height / 2 + dx * Math.sin(angle) + dy * Math.cos(angle)];
    };
    const [a, b] = at(x1, y1), [c, e] = at(x2, y2);
    return look.stroke && { kind: 'line', x1: a, y1: b, x2: c, y2: e, route: 'straight', stroke: { ...look.stroke, ...arrows }, id: object.identifier };
  }
  return { kind: 'shape', box, id: object.identifier, geometry: outline?.geometry, custom: !outline?.geometry, path: outline?.path, mirror, arrows, ...look };
}
const ends = (value) => value !== undefined && value !== null && value !== 'none';

const SITES = { north: [0.5, 0], west: [0, 0.5], south: [0.5, 1], east: [1, 0.5], center: [0.5, 0.5] };
/** A line that joins two objects. */
function connectorItem(context, object) {
  const tail = object.tail, head = object.head, stroke = strokeOf(context.presets.get(object, 'stroke')) ?? { color: '#000000', width: 1 };
  const place = (end) => {
    const x = finite(end?.end_point?.x), y = finite(end?.end_point?.y);
    if (x !== undefined && y !== undefined) return [x, y];
    const box = context.boxes.get(end?.anchor?.object_id), [across, down] = SITES[end?.anchor?.magnet] ?? SITES.center;
    return box && [box.x + box.width * across, box.y + box.height * down];
  };
  const from = place(tail), to = place(head);
  if (!from || !to) return undefined;
  return { kind: 'line', x1: from[0], y1: from[1], x2: to[0], y2: to[1], from: tail.anchor?.object_id, to: head.anchor?.object_id, route: object.line_type?.curved ? 'curved' : object.line_type?.corner ? 'elbow' : 'straight', stroke: { ...stroke, start: ends(tail.line_end), end: ends(head.line_end) } };
}

// ── Pictures, tables, charts ───────────────────────────────────────────────────────────────────────────
/** A picture in its crop: the frame shows a part of the picture, which an SVG picture of the frame draws. */
function cropped(src, whole, frame) {
  const n = (value) => String(Number(value.toFixed(3)));
  if (['x', 'y', 'width', 'height'].every((key) => Math.abs(whole[key] - frame[key]) < 0.5)) return src;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(frame.width)} ${n(frame.height)}" width="${n(frame.width)}" height="${n(frame.height)}"><image href="${src}" x="${n(whole.x - frame.x)}" y="${n(whole.y - frame.y)}" width="${n(whole.width)}" height="${n(whole.height)}" preserveAspectRatio="none"/></svg>`)}`;
}
function imageItem(context, object, note) {
  const whole = boxOf(context.presets.get(object, 'geometry')), mask = context.presets.get(object, 'mask'), frame = boxOf(mask?.geometry), picture = pictureOf(context, object.resource);
  if (!picture.src) { note('picture-skipped', picture.unsupported ? `a picture in a format OPF does not take (${picture.unsupported}) was left out.` : 'a picture whose file is not in the package was left out.', picture.unsupported ?? picture.missing); return undefined; }
  return { kind: 'image', box: frame ?? whole, src: frame && whole && !frame.rotation && !whole.rotation ? cropped(picture.src, whole, frame) : picture.src, alt: altOf(object) };
}
const altOf = (object) => (typeof object.description === 'string' && object.description.trim() ? object.description.trim() : undefined);

function tableItem(context, object) {
  const columns = Math.min(finite(object.number_of_columns) ?? 0, MAX_TABLE_COLUMNS), rows = Math.min(finite(object.number_of_rows) ?? 0, MAX_TABLE_ROWS), grid = Array.from({ length: rows }, () => Array.from({ length: columns }, () => []));
  let r = -1;
  for (const row of list(object.content)) {
    r = finite(row?.row_index) ?? r + 1;
    let c = -1;
    for (const cell of list(row?.cells)) {
      c = finite(cell?.column_index) ?? c + 1;
      if (!grid[r]?.[c]) continue;
      const rich = cell.unformatted_value?.rich_text, found = rich ? paragraphsOf(context, rich) : paragraphsOf(context, { string: String(cell.value ?? '') });
      grid[r][c] = found.filter((paragraph, i, all) => paragraph.runs.length || i < all.length - 1);
    }
  }
  return { kind: 'table', box: boxOf(context.presets.get(object, 'geometry')), header: (finite(object.number_of_header_rows) ?? 0) > 0, rows: grid };
}

const CHARTS = {
  column: 'bar', stacked_column: 'bar', column_3d: 'bar', stacked_column_3d: 'bar', column_interactive: 'bar', bar: 'bar', stacked_bar: 'bar', bar_3d: 'bar', stacked_bar_3d: 'bar', bar_interactive: 'bar', line: 'line', line_3d: 'line',
  area: 'area', stacked_area: 'area', area_3d: 'area', stacked_area_3d: 'area', pie: 'pie', pie_3d: 'pie', donut: 'doughnut', scatter: 'scatter', scatter_interactive: 'scatter', radar: 'radar', mixed: 'bar', two_axis: 'bar',
};
const MIXED = { column: 'bar', line: 'line', area: 'area' };
const SYMBOLS = { USD: '$', EUR: '€', GBP: '£', JPY: '¥', CNY: '¥', INR: '₹', KRW: '₩' };
/** How the labels of a series or an axis write their numbers. */
function numbersOf(source) {
  const currency = source?.label_format_type === 'currency', format = currency ? source.label_currency_format : source?.label_number_format, places = finite(format?.decimal_places);
  if (!isObject(format) || !['number', 'currency', 'percentage'].includes(source.label_format_type)) return undefined;
  return { prefix: currency ? SYMBOLS[format.currency_code] ?? `${format.currency_code ?? ''} ` : '', suffix: '', percent: source.label_format_type === 'percentage', decimals: places === undefined || places > 30 ? undefined : places, grouped: format.use_thousands_separator === true };
}
function chartItem(context, object) {
  const wrapper = Object.keys(object).find((key) => isObject(object[key])), chart = object[wrapper], kind = CHARTS[wrapper];
  if (!chart) return undefined;
  const { data } = chart, styles = list(chart.series), number = (value) => finite(value?.number) ?? null, title = (axis) => (axis?.show_title && typeof axis.title === 'string' ? axis.title : undefined);
  let rows = list(data?.rows).slice(0, MAX_CHART_POINTS).map((row) => list(row?.values).map(number)), names = list(data?.column_labels).map(String), labels = list(data?.row_labels).map(String);
  if (data?.plot_direction === 'rows_as_series') {
    const width = Math.max(0, ...rows.map((row) => row.length));
    rows = Array.from({ length: width }, (_, c) => rows.map((row) => row[c] ?? null));
    [names, labels] = [labels, names];
  }
  // Keynote's slices are series of one value: OPF's are the rows of one series.
  if (kind === 'pie' || kind === 'doughnut') { const [first = []] = rows; [rows, names, labels] = [first.map((value) => [value]), [labels[0] || 'Value'], names]; }
  const width = Math.min(Math.max(0, ...rows.map((row) => row.length)), MAX_CHART_SERIES), index = (c) => styles.find((entry, i) => (entry?.series_index ?? i) === c);
  let values = Array.from({ length: width }, (_, c) => ({ name: names[c] || `Series ${c + 1}`, values: rows.map((row) => row[c] ?? null) })), points = rows.map((_, r) => labels[r] ?? '');
  // The first column of a scatter chart is its x values.
  if (kind === 'scatter') { points = rows.map((row) => row[0] ?? ''); values = values.slice(1); }
  // One series drawn in several colors, as toKeyx writes it: `Sales (1)`, `Sales (2)`, each with the values of its color.
  const all = values, whole = all.map((entry) => /^(.+) \(\d+\)$/.exec(entry.name)?.[1]), pieces = (name) => all.filter((_, c) => whole[c] === name);
  const split = (name) => name !== undefined && pieces(name).length > 1 && points.every((_, r) => pieces(name).filter((entry) => entry.values[r] !== null).length <= 1), parts = /^stacked_(?:bar|column)$/.test(wrapper) && whole.some(split);
  if (parts) values = values.flatMap((entry, c) => (!split(whole[c]) ? [entry] : whole.indexOf(whole[c]) === c ? [{ name: whole[c], values: points.map((_, r) => pieces(whole[c]).map((piece) => piece.values[r]).find((value) => value !== null) ?? null) }] : []));
  // Points that stand out on a line, as toKeyx writes them: `Sales (2)` over `Sales`, some of its values again and no line.
  const at = (entry) => Math.max(0, all.indexOf(entry)), marked = new Map(), onLine = (c) => kind === 'line' || kind === 'scatter' || MIXED[index(c)?.mixed_series_type] === 'line';
  for (const [c, entry] of all.entries()) {
    const own = whole[c] && onLine(c) && index(c)?.connection_line_type === 'none' && all.find((other) => other.name === whole[c]);
    if (own && entry.values.some((value) => value !== null) && entry.values.every((value, r) => value === null || value === own.values[r])) marked.set(own, [...(marked.get(own) ?? []), entry]);
  }
  const again = new Set([...marked.values()].flat());
  if (again.size) values = values.filter((entry) => !again.has(entry));
  // What each mark is painted with, and whether its value stands at it.
  const look = (c) => { const entry = index(c), color = kind === 'line' || kind === 'scatter' || kind === 'radar' || MIXED[entry?.mixed_series_type] === 'line' ? colorOf(entry?.stroke?.line?.color) : colorOf(entry?.fill?.color); return { clear: color?.alpha === 0, color: color?.alpha ? color.color : undefined, label: entry?.show_value_labels === true || (parts && entry?.value_label_position === 'outside_top') }; };
  /** A point of a line: the line's color, or its own where there is no line, and whether its value stands at it. */
  const point = (entry, r) => { const main = look(at(entry)), own = marked.get(entry)?.find((other) => other.values[r] !== null), color = own && colorOf(index(at(own))?.symbol_fill?.color); return { clear: main.clear, color: main.color ?? (color?.alpha ? color.color : undefined), label: main.label || Boolean(own && look(at(own)).label) }; };
  const paint = kind === 'pie' || kind === 'doughnut' ? [points.map((_, r) => look(r))]
    : parts ? whole.flatMap((name, c) => (!split(name) ? [points.map(() => look(c))] : whole.indexOf(name) === c ? [points.map((_, r) => look(all.findIndex((entry, k) => whole[k] === name && entry.values[r] !== null)))] : []))
      : values.map((entry) => points.map((_, r) => point(entry, r)));
  const scale = (axis) => { const min = finite(axis?.min?.number), max = finite(axis?.max?.number); return min !== undefined && max !== undefined ? { min, max } : undefined; };
  const line = styles.some((entry) => entry?.symbol_type && entry.symbol_type !== 'none' && (entry.symbol_stroke?.line || colorOf(entry.symbol_fill?.color)?.alpha !== 0));
  return {
    kind: 'chart', box: boxOf(chart.geometry), alt: altOf(chart),
    chart: {
      kind, title: undefined, labels: points, series: values, seriesKinds: wrapper === 'mixed' || wrapper === 'two_axis' ? values.map((entry) => MIXED[index(at(entry))?.mixed_series_type] ?? 'bar') : [], secondary: values.map((entry) => index(at(entry))?.y_axis_selection === 1), horizontal: /bar/.test(wrapper), stacked: /^stacked/.test(wrapper) && !(parts && values.length === 1), percentage: chart.value_axis?.scale === 'percent',
      joined: styles.some((entry) => entry?.connection_line_type && entry.connection_line_type !== 'none'), formats: values.map((entry) => numbersOf(index(at(entry))) ?? numbersOf(index(at(entry))?.y_axis_selection === 1 ? chart.value_axis_secondary : chart.value_axis ?? chart.value_axis_y)), formatX: numbersOf(chart.value_axis_x), scale: scale(chart.value_axis), second: scale(chart.value_axis_secondary), paint, legend: chart.show_legend === false ? 'none' : undefined, markers: line, axisTitles: { x: title(chart.category_axis), y: title(chart.value_axis), second: title(chart.value_axis_secondary) },
    },
  };
}

// ── Slides ─────────────────────────────────────────────────────────────────────────────────────────────
function readObject(context, wrapper, out, { cls, base, depth = 0 } = {}) {
  if (!isObject(wrapper)) return;
  const note = (code, message, path) => context.note({ code: `keyx-${code}`, message: `${context.where}: ${message}`, ...(context.slide ? { slide: context.slide } : {}), ...(path ? { path } : {}) });
  const push = (item) => { if (item) { out.push(item); if (item.id && item.box) context.boxes.set(item.id, item.box); } };
  if (wrapper.group) {
    if (depth >= MAX_DEPTH) return;
    const inside = [];
    for (const child of list(wrapper.group.children)) readObject(context, child, inside, { depth: depth + 1 });
    const line = inside.some(({ kind }) => kind === 'math') && sentenceOf(inside.map(edged), wrapper.group.description);
    out.push(...(line ? [line] : inside));
    return;
  }
  if (isAxisPart((wrapper.textbox ?? wrapper.shape)?.identifier)) return;
  if (wrapper.textbox || (wrapper.shape && cls)) {
    const object = wrapper.textbox ?? wrapper.shape, { paragraphs, ...look } = holder(context, object, base?.textbox ?? base?.shape), box = boxOf(context.presets.get(object, 'geometry') ?? context.presets.get(base?.textbox ?? base?.shape, 'geometry')), room = wrapper.textbox && roomOf(object.identifier);
    if (room) look.padding = { top: 0, right: 0, bottom: 0, left: 0 };
    push({ kind: 'text', cls, box: withoutRoom(box, room), id: object.identifier, look, paragraphs });
  } else if (wrapper.shape) {
    const equation = equationIn(wrapper.shape.description), item = shapeItem(context, wrapper.shape);
    push(equation && item ? { kind: 'math', box: item.box, id: item.id, ...equation } : item);
  }
  else if (wrapper.connectionLine) context.later.push(() => { const line = connectorItem(context, wrapper.connectionLine); if (line) out.push(line); else note('line-skipped', 'a connection line without two ends was left out.'); });
  else if (wrapper.image) push(imageItem(context, wrapper.image, note));
  else if (wrapper.table) push(tableItem(context, wrapper.table));
  else if (wrapper.chart) push(chartItem(context, wrapper.chart));
  else if (wrapper.movie || wrapper.audio) {
    const still = wrapper.movie?.poster_image && pictureOf(context, wrapper.movie.poster_image);
    note('clip-skipped', `a sound or video inside the file was left out${still?.src ? '; its picture was imported' : ''}.`);
    if (still?.src) push({ kind: 'image', box: boxOf(wrapper.movie.geometry), src: still.src, alt: altOf(wrapper.movie) });
  }
}

/** A piece of a line without the spaces at its ends, which `starts` and `ends` say it has. */
function edged(item) {
  if (item.kind !== 'text' || item.paragraphs.length !== 1 || !item.paragraphs[0].runs.length) return item;
  const [paragraph] = item.paragraphs, runs = paragraph.runs.map((run) => ({ ...run })), starts = /^ /.test(runs[0].text), ends = / $/.test(runs.at(-1).text);
  runs[0].text = runs[0].text.trimStart();
  runs.at(-1).text = runs.at(-1).text.trimEnd();
  return { ...item, paragraphs: [{ ...paragraph, runs: runs.filter((run) => run.text), ...(starts ? { starts } : {}), ...(ends ? { ends } : {}) }] };
}

/**
 * Footers. The format has a placeholder for the slide number only, and a text box may say it too: a small line at the foot of the slide that
 * is its number is page furniture, and one that several slides have in the same place belongs to what lies behind them.
 */
function furniture(slides, size) {
  const foot = (item) => item.kind === 'text' && !item.cls && item.box && item.box.y > size.height * 0.88 && item.paragraphs.length === 1, words = (item) => item.paragraphs[0].runs.map((run) => run.text).join('').trim();
  const key = (item) => JSON.stringify([words(item), ...['x', 'y', 'width'].map((side) => Math.round(item.box[side]))]), seen = new Map();
  for (const slide of slides) for (const item of slide.items) if (foot(item)) seen.set(key(item), (seen.get(key(item)) ?? 0) + 1);
  slides.forEach((slide, i) => {
    slide.items = slide.items.filter((item) => {
      if (!foot(item)) return true;
      if (words(item) === String(i + 1)) return false;
      if (seen.get(key(item)) < 2) return true;
      slide.behind = [...slide.behind, item];
      return false;
    });
  });
}

const placeholderOf = (object) => object?.placeholder_info?.defined?.kind;
/** Reads a .keyx file: its slides, their objects in the order they stack, notes and backgrounds, and the slide size. */
export function readKeyx(input) {
  const entries = readInputZip(input), names = Object.keys(entries);
  if (names.some((name) => /(^|\/)Index(\.zip|\/.+\.iwa)$/.test(name))) throw new OPFKeyxError('keynote-document', 'This is a Keynote document (.key), whose format Apple does not publish. Open it in Keynote and export it as a Keynote Interchange Format file (.keyx) or as PowerPoint (.pptx).');
  const main = parseJson(entries, 'main.json');
  if (!isObject(main) || !Array.isArray(main.slides)) throw new OPFKeyxError('invalid-keyx', main === undefined ? 'KEYX is missing main.json.' : 'KEYX main.json holds no presentation.', { path: 'main.json' });
  const diagnostics = [], note = (diagnostic) => diagnostics.push(diagnostic), version = parseJson(entries, 'manifest.json')?.package_version;
  if (typeof version === 'string' && !/^1\./.test(version)) note({ code: 'keyx-newer-version', message: `The file is written in version ${version} of the format, which is newer than this reader. What it does not know is left out.`, path: 'manifest.json' });
  const presets = new Presets(parseJson(entries, 'presets.json'), main.stylesheet), layouts = list(main.theme?.slide_layouts).filter(isObject);
  const size = { width: finite(main.slide_size?.width) ?? 1024, height: finite(main.slide_size?.height) ?? 768 };
  const context = (where, slide) => ({ entries, presets, note, where, slide, boxes: new Map(), later: [] });
  const art = new Map(), artOf = (layout) => {
    if (!layout) return [];
    if (!art.has(layout)) {
      const items = [], at = context(`Layout "${layout.name}"`);
      for (const object of list(layout.contents)) if (!object?.placeholder_info) readObject(at, object?.object, items);
      for (const run of at.later) run();
      art.set(layout, items);
    }
    return art.get(layout);
  };
  const slides = main.slides.filter(isObject).map((slide, i) => {
    const layout = layouts.find((entry) => entry.identifier === slide.layout) ?? layouts.find((entry) => entry.name === slide.layout) ?? layouts[0], items = [], at = context(`Slide ${i + 1}`, i + 1);
    for (const object of list(slide.contents)) {
      const kind = placeholderOf(object);
      if (!isObject(object) || object.placeholder_info?.defined?.is_visible === false) continue;
      const base = kind && list(layout?.contents).find((entry) => placeholderOf(entry) === kind)?.object;
      const before = items.length;
      readObject(at, object.object, items, { cls: { title: 'title', body: 'outline', slide_number: 'page-number' }[kind], base });
      if (object.is_locked === true) for (const item of items.slice(before)) item.locked = true;
      const found = items[before];
      // One or two plain lines under a title are its subtitle; Keynote has one kind of placeholder for both.
      if (kind === 'body' && found?.kind === 'text' && found.paragraphs.length <= 2 && !found.paragraphs.some((paragraph) => paragraph.list && paragraph.list.kind !== 'none')) found.cls = 'subtitle';
    }
    for (const run of at.later) run();
    const own = slide.background === undefined ? layout?.background : slide.background, background = fillOf(at, own?.standard);
    const notes = paragraphsOf(at, slide.note).map((paragraph) => paragraph.runs.map((run) => run.text).join('')).join('\n').trim();
    return { items, notes: notes || undefined, background, behind: layout?.slide_objects_layer_with_layout ? [] : artOf(layout), hidden: false };
  });
  furniture(slides, size);
  return { slides, diagnostics, size, meta: {} };
}
