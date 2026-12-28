// A chart as an editable OpenDocument chart: the values in its table, and its colors, axes and labels read from the drawing.
//
// The drawing is the check: every mark must sit where its value says on the axis found, and every label must read as the
// number format found writes it. Text the chart object cannot place as drawn (a legend in the header row, the name at a line's
// end, a wrapped category) stays a text frame over it, and a chart no OpenDocument chart type draws stays grouped shapes.
import { chartDrawPlan, resolveChartData } from '@openpresentation/opf';
import { formatOf, numberStyle, writable } from './chart-numbers.js';
import { commandsBox, outlineOf } from './geometry.js';
import { cm, color, element, escapeXml, NAMESPACES, percent, pt } from './odf.js';
import { linesOf } from './text-write.js';

/** The chart types with an OpenDocument chart of the same construct. */
const kindOf = (type) => (/^(100pct-)?(stacked-)?(bar|column)$/.test(type) ? 'bar' : /^(100pct-)?(stacked-)?line(-with-markers)?$/.test(type) ? 'line' : /^(100pct-)?(stacked-)?area$/.test(type) ? 'area' : /^scatter/.test(type) ? 'scatter' : ['combo', 'pie', 'doughnut'].includes(type) ? type : undefined);

const NONE = { 'draw:stroke': 'none', 'draw:fill': 'none' };
const near = (a, b, within = 1.5) => Math.abs(a - b) <= within;
const childrenOf = (node) => node.children.filter((child) => child.name !== '#text');
const letters = (index) => (index >= 26 ? letters(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + (index % 26));

/** The styles of one chart part. */
class ChartStyles {
  xml = '';
  #known = new Map();
  add(prefix, write) {
    const key = prefix + write(''), known = this.#known.get(key);
    if (known) return known;
    const name = `${prefix}${this.#known.size + 1}`;
    this.#known.set(key, name);
    this.xml += write(name);
    return name;
  }
  style({ chart = {}, graphic, text, format, percentFormat }) {
    const data = format && this.add('N', (name) => numberStyle(name, format));
    return this.add('ch', (name) => element('style:style', { 'style:name': name, 'style:family': 'chart', 'style:data-style-name': data },
      element('style:chart-properties', { ...chart, 'chart:link-data-style-to-source': data ? 'false' : undefined }) + (graphic ? element('style:graphic-properties', graphic) : '') + (text ? element('style:text-properties', text) : '')));
  }
}

/** A drawn text: what it says, how it looks and where its middle is. */
function readText(slide, node) {
  const lines = linesOf(node.name === 'text' ? { ...node, children: [node] } : node, slide.fonts).filter((line) => line.runs.some((run) => run.text.trim()));
  if (!lines.length) return undefined;
  const line = lines[0], run = line.runs[0], width = line.width ?? 0, left = line.x - { start: 0, middle: width / 2, end: width }[line.anchor];
  return { node, lines: lines.length, text: line.runs.map((part) => part.text).join('').trim(), run, single: line.runs.every((part) => part.weight === run.weight && part.color === run.color && part.size === run.size), x: left + width / 2, y: line.y - run.size * 0.35, width, size: run.size };
}
const looks = ({ run }) => ({ 'fo:font-family': run.families[0], 'fo:font-size': pt(run.size), 'fo:font-weight': run.weight >= 600 ? 'bold' : 'normal', 'fo:color': color(run.color) });

/** The straight scale through `[value, pixel]` pairs, or undefined when one of them lies off it. */
function scaleThrough(pairs) {
  if (pairs.length < 2) return undefined;
  const sorted = [...pairs].sort((a, b) => a[0] - b[0]), [v0, p0] = sorted[0], [v1, p1] = sorted[sorted.length - 1];
  if (!(v1 > v0) || near(p0, p1, 0.5)) return undefined;
  const slope = (p1 - p0) / (v1 - v0), at = (value) => p0 + (value - v0) * slope;
  return pairs.every(([value, pixel]) => near(at(value), pixel)) ? { at, value: (pixel) => v0 + (pixel - p0) / slope } : undefined;
}

export function chartObject(slide, node, item, objects, { presentation, language } = {}) {
  const chart = item.payload?.chart, path = node.attributes['data-opf-path'];
  if (!chart || !path || node.matrix.some((value, i) => Math.abs(value - [1, 0, 0, 1, 0, 0][i]) > 1e-6)) return undefined;
  const resolved = resolveChartData(chart, presentation);
  if (!resolved.ok) return undefined;
  const plan = lifted(chartDrawPlan(chart, resolved, { language }), resolved.offset), kind = kindOf(plan.type);
  if (!kind) return undefined;
  const parts = sort(slide, node, path, columnMap(chart, plan));
  const drawn = (kind === 'pie' || kind === 'doughnut' ? round : kind === 'scatter' ? scatter : cartesian)({ slide, item, plan, kind, parts, resolved });
  if (!drawn) return undefined;
  const folder = `Object ${objects.length + 1}`;
  objects.push({ folder, xml: drawn.xml });
  const { box } = drawn, frame = element('draw:frame', { 'draw:style-name': slide.graphic(NONE), 'svg:x': cm(box.x), 'svg:y': cm(box.y), 'svg:width': cm(box.width), 'svg:height': cm(box.height) },
    element('draw:object', { 'xlink:href': `./${folder}`, 'xlink:type': 'simple', 'xlink:show': 'embed', 'xlink:actuate': 'onLoad' }) + (node.attributes['aria-label'] || chart.alt ? element('svg:title', {}, escapeXml(node.attributes['aria-label'] ?? chart.alt)) : ''));
  return { frame, under: drawn.under ?? [], over: drawn.over };
}

/** A stack that stands on an undrawn first layer, with that layer as its first series. */
function lifted(plan, offset) {
  if (!offset) return plan;
  return { ...plan, columns: [plan.columns[0], offset.column, ...plan.columns.slice(1)], rows: plan.rows.map((row, i) => [row[0], offset.values[i], ...row.slice(1)]) };
}

/** The drawn column each plotted column has: a trace names the column as the author ordered it. */
function columnMap(chart, plan) {
  const names = Array.isArray(chart.data?.columns) ? chart.data.columns.map((column) => (column !== null && typeof column === 'object' ? column.name : column)) : [];
  return new Map(plan.columns.map((name, index) => { const found = names.indexOf(name); return [found < 0 ? index : found, index]; }));
}

/** The chart's drawn elements by what they show. */
function sort(slide, node, path, columns) {
  const parts = { all: childrenOf(node), marks: new Map(), series: new Map(), labels: new Map(), categories: new Map(), lines: [], loose: [] };
  for (const child of parts.all) {
    const own = child.attributes['data-opf-path'], rest = own?.startsWith(path) ? own.slice(path.length) : undefined, cell = /^\.data\.rows\.(\d+)\.(\d+)$/.exec(rest ?? ''), column = /^\.data\.columns\.(\d+)$/.exec(rest ?? '');
    if (cell) {
      const row = Number(cell[1]), at = columns.get(Number(cell[2])), key = `${row}.${at}`;
      if (child.name !== 'g' && child.name !== 'text') { if (!parts.marks.has(key)) parts.marks.set(key, []); parts.marks.get(key).push(child); } else if (at === 0) parts.categories.set(row, readText(slide, child)); else parts.labels.set(key, readText(slide, child));
    } else if (column && (child.name === 'polyline' || child.name === 'path')) { const at = columns.get(Number(column[1])); if (!parts.series.has(at)) parts.series.set(at, []); parts.series.get(at).push(child); } else if (child.name === 'line' && own === undefined) parts.lines.push(child);
    else if (rest === '' && (child.name === 'g' || child.name === 'text')) parts.loose.push(readText(slide, child));
  }
  return parts;
}

const boxOf = (node) => commandsBox(outlineOf(node).commands);
const lineOf = ({ attributes: a }) => ({ x1: Number(a.x1), y1: Number(a.y1), x2: Number(a.x2), y2: Number(a.y2) });
const pointsOf = (node) => outlineOf(node).commands.filter(([kind]) => kind !== 'Z').map((command) => command.slice(-2));

/** One chart part: the axes, series and values around the plot area `area` (page pixels) in the object's `box`. */
function part({ styles, type, box, area, plot, axes, series, table }) {
  const place = { 'svg:x': cm(area.x - box.x), 'svg:y': cm(area.y - box.y), 'svg:width': cm(area.width), 'svg:height': cm(area.height) };
  const plotStyle = styles.style({ chart: { 'chart:include-hidden-cells': 'false', 'chart:auto-size': 'false', 'chart:treat-empty-cells': 'leave-gap', ...plot }, graphic: NONE }), plain = styles.style({ graphic: NONE });
  const body = element('chart:chart', { 'svg:width': cm(box.width), 'svg:height': cm(box.height), 'xlink:href': '..', 'xlink:type': 'simple', 'chart:class': `chart:${type}`, 'chart:style-name': plain },
    element('chart:plot-area', { 'chart:style-name': plotStyle, 'table:cell-range-address': `local-table.$A$1:.$${letters(table.columns.length - 1)}$${table.rows.length + 1}`, 'chart:data-source-has-labels': 'both', ...place },
      element('chartooo:coordinate-region', place) + axes + series + element('chart:wall', { 'chart:style-name': plain }) + element('chart:floor', { 'chart:style-name': plain })) + tableXml(table));
  return `<office:document-content ${NAMESPACES} office:version="1.3"><office:automatic-styles>${styles.xml}</office:automatic-styles><office:body><office:chart>${body}</office:chart></office:body></office:document-content>`;
}

function tableXml({ columns, rows }) {
  const words = (value) => element('table:table-cell', { 'office:value-type': 'string' }, element('text:p', {}, escapeXml(value ?? ''))), cell = (value) => (typeof value === 'number' ? element('table:table-cell', { 'office:value-type': 'float', 'office:value': String(value) }, element('text:p', {}, String(value))) : value === null || value === undefined ? element('table:table-cell', { 'office:value-type': 'float', 'office:value': 'NaN' }, element('text:p', {}, 'NaN')) : words(value));
  const row = (cells) => element('table:table-row', {}, cells);
  return element('table:table', { 'table:name': 'local-table' },
    element('table:table-header-columns', {}, element('table:table-column')) + element('table:table-columns', {}, element('table:table-column', { 'table:number-columns-repeated': String(columns.length - 1) }))
    + element('table:table-header-rows', {}, row(columns.map((name) => words(name)).join(''))) + element('table:table-rows', {}, rows.map((values) => row(words(values[0]) + values.slice(1).map(cell).join(''))).join('')));
}
const cells = (column, count) => `local-table.$${letters(column)}$2:.$${letters(column)}$${count + 1}`;
const seriesXml = ({ style, type, column, count, axis, domain, points }) => element('chart:series', { 'chart:style-name': style, 'chart:values-cell-range-address': cells(column, count), 'chart:label-cell-address': `local-table.$${letters(column)}$1`, 'chart:class': `chart:${type}`, 'chart:attached-axis': axis },
  (domain === undefined ? '' : element('chart:domain', { 'table:cell-range-address': cells(domain, count) })) + points);
/** The styles of a series' points, equal neighbors together. */
function pointsXml(names) {
  const runs = [];
  for (const name of names) { const last = runs[runs.length - 1]; if (last && last.name === name) last.count++; else runs.push({ name, count: 1 }); }
  return runs.map(({ name, count }) => element('chart:data-point', { 'chart:style-name': name, 'chart:repeated': count > 1 ? String(count) : undefined })).join('');
}

/** An axis whose numbers the object writes itself, when a format gives each of them as drawn. */
function valueAxis({ styles, name, dimension, scale, ticks, grid, line, end, shape }) {
  const format = formatOf(ticks.map((tick) => ({ text: tick.text, value: tick.value }))), shown = ticks.length > 0 && writable(format) && ticks.every((tick) => tick.single && tick.lines === 1);
  const style = styles.style({
    chart: {
      'chart:display-label': String(shown), 'chart:logarithmic': 'false', 'chart:minimum': String(scale.min), 'chart:maximum': String(scale.max), 'chart:interval-major': String(scale.majorUnit), 'chart:text-overlap': 'true', 'text:line-break': 'false',
      // LibreOffice reads the bars' gap and overlap from the value axis.
      ...shape,
      'chart:axis-position': end ? 'end' : 'start', 'chart:axis-label-position': end ? 'outside-end' : 'outside-start', ...NO_TICKS,
    },
    graphic: strokeOf(line), text: shown ? looks(ticks[0]) : undefined, format: shown ? format : undefined,
  });
  return { shown, xml: element('chart:axis', { 'chart:dimension': dimension, 'chart:name': name, 'chart:style-name': style }, grid ? element('chart:grid', { 'chart:style-name': styles.style({ graphic: strokeOf(grid) }), 'chart:class': 'major' }) : '') };
}
const NO_TICKS = { 'chart:tick-marks-major-inner': 'false', 'chart:tick-marks-major-outer': 'false', 'chart:tick-marks-minor-inner': 'false', 'chart:tick-marks-minor-outer': 'false' };
const strokeOf = (node) => (node ? { 'draw:stroke': 'solid', 'svg:stroke-width': cm(Number(node.style['stroke-width'] ?? 1)), 'svg:stroke-color': color(node.style.stroke) } : { 'draw:stroke': 'none' });
const fillOf = (node) => ({ 'draw:fill': 'solid', 'draw:fill-color': color(node.style.fill), 'draw:opacity': percent(node.opacity * Number(node.style['fill-opacity'] ?? 1)), ...strokeOf(node.style.stroke && node.style.stroke !== 'none' ? node : undefined) });

/** Columns, bars, lines and areas, stacked or not, and columns with lines over them. */
function cartesian({ slide, item, plan, kind, parts, resolved }) {
  const { rows, columns } = plan, count = rows.length, across = /bar$/.test(plan.type), styles = new ChartStyles();
  const whole = /^100pct/.test(plan.type), stacked = whole || /stacked/.test(plan.type), axis = item.chart?.valueAxis;
  if (!axis || plan.hasX || count < 1 || columns.length < 2) return undefined;
  const along = (box) => (across ? { start: box.y, size: box.height, low: box.x, high: box.x + box.width } : { start: box.x, size: box.width, low: box.y + box.height, high: box.y });
  // Lines without a trace: the ones along the categories are the axis and the grid, the one across them the value axis.
  const lines = parts.lines.map((line) => ({ node: line, ...lineOf(line) })), flat = lines.filter((line) => (across ? near(line.x1, line.x2, 0.01) : near(line.y1, line.y2, 0.01)));
  if (!flat.length) return undefined;
  const ends = flat.map((line) => (across ? [line.y1, line.y2] : [line.x1, line.x2])).map((pair) => [Math.min(...pair), Math.max(...pair)]), first = Math.min(...ends.map(([start]) => start)), last = Math.max(...ends.map(([, end]) => end));
  if (!(last - first > 10)) return undefined;
  const kinds = columns.map((_, c) => (c === 0 ? undefined : parts.series.get(c)?.some((line) => line.name === 'polyline') || [...parts.marks].some(([key, marks]) => key.endsWith(`.${c}`) && marks[0].name === 'circle') ? 'line' : kind === 'area' ? 'area' : 'bar'));
  const seconds = new Set((resolved.combo ?? []).flatMap((entry, i) => (entry.axis === 'secondary' ? [i + 1] : []))), secondAxis = item.chart?.secondaryValueAxis;
  const hidden = (c) => c === 1 && resolved.offset !== undefined;
  // Each mark against its value: the scale they share, or no chart object.
  const total = (row, upTo) => { let above = 0, below = 0; for (let c = 1; c <= upTo; c++) { const value = Number(rows[row][c] ?? 0); if (value >= 0) above += value; else below += value; } return Number(rows[row][upTo] ?? 0) >= 0 ? above : below; };
  const full = rows.map((row) => row.slice(1).reduce((sum, value) => sum + Math.abs(Number(value ?? 0)), 0) || 1), place = (row, c) => (stacked ? total(row, c) / (whole ? full[row] : 1) : Number(rows[row][c]));
  const pairs = { first: [], second: [] }, centers = [], lineBox = new Map();
  for (let c = 1; c < columns.length; c++) {
    const into = seconds.has(c) ? pairs.second : pairs.first;
    if (kinds[c] === 'bar') {
      for (let row = 0; row < count; row++) {
        const mark = parts.marks.get(`${row}.${c}`)?.[0];
        if (!mark) { if (Number(rows[row][c] ?? 0) !== 0 && !hidden(c)) return undefined; continue; }
        if (mark.name !== 'rect' || slide.needsPicture(mark)) return undefined;
        const box = along(boxOf(mark)), value = Number(rows[row][c]);
        into.push([place(row, c), value >= 0 ? box.high : box.low]);
        centers.push({ row, c, start: box.start, size: box.size });
      }
    } else {
      const present = rows.map((row, i) => [row[c], i]).filter(([value]) => value !== null && value !== undefined).map(([, i]) => i), drawn = (parts.series.get(c) ?? []).filter((line) => !slide.needsPicture(line)).flatMap(pointsOf), circles = present.map((row) => parts.marks.get(`${row}.${c}`)?.find((mark) => mark.name === 'circle'));
      let at = drawn.length >= present.length && (kinds[c] === 'area' || drawn.length === present.length || drawn.length - present.length >= 2) ? drawn.slice(kinds[c] === 'line' ? drawn.length - present.length : 0) : undefined;
      if (kinds[c] === 'line' && circles.every(Boolean)) at = circles.map((mark) => [Number(mark.attributes.cx), Number(mark.attributes.cy)]);
      if (!at) { if (hidden(c)) continue; return undefined; }
      if (kinds[c] === 'area' && at[0][0] > at[Math.min(at.length, present.length) - 1][0]) return undefined;
      present.forEach((row, i) => { into.push([place(row, c), at[i][1]]); lineBox.set(row, at[i][0]); });
    }
  }
  const measured = (scale, found) => {
    // The grid holds the scale when the marks alone do not (all of one value).
    const levels = [...new Set(flat.map((line) => (across ? line.x1 : line.y1)))].sort((a, b) => (across ? a - b : b - a));
    if (levels.length > 2) for (let i = 0; i < levels.length; i++) if (scale.min + i * scale.majorUnit <= scale.max + 1e-9) found.push([scale.min + i * scale.majorUnit, levels[i]]);
    if (levels.length === 1 && scale.min <= 0 && scale.max >= 0) found.push([0, levels[0]]);
    return scaleThrough(found);
  };
  const map = measured(axis, pairs.first);
  // The second axis spans the plot as the first does.
  if (map && secondAxis) pairs.second.push([secondAxis.min, map.at(axis.min)], [secondAxis.max, map.at(axis.max)]);
  const secondMap = seconds.size && secondAxis ? scaleThrough(pairs.second) : undefined;
  if (!map || (seconds.size && !secondMap)) return undefined;
  const low = map.at(axis.min), high = map.at(axis.max);
  // A line runs from edge to edge of a LibreOffice plot, so the plot is where the line is.
  const bars = kinds.includes('bar');
  let start = first, end = last;
  if (!bars) {
    // A category without a value has no point: its name says where it is.
    for (const row of [0, count - 1]) if (!lineBox.has(row) && parts.categories.get(row)) lineBox.set(row, parts.categories.get(row).x);
    if (count < 2 || !lineBox.has(0) || !lineBox.has(count - 1)) return undefined;
    start = lineBox.get(0); end = lineBox.get(count - 1);
  }
  const area = across ? { x: Math.min(low, high), y: start, width: Math.abs(high - low), height: end - start } : { x: start, y: Math.min(low, high), width: end - start, height: Math.abs(high - low) }, band = (last - first) / count;
  // Bars: their width, overlap and gap, equal in every category.
  const shape = {};
  if (bars) {
    const wide = centers[0]?.size, group = kinds.map((kind, c) => (kind === 'bar' ? c : 0)).filter(Boolean);
    if (!wide || centers.some((entry) => !near(entry.size, wide, 0.6))) return undefined;
    const second = !stacked && group.length > 1 ? centers.find((entry) => entry.c === group[1] && centers.some((other) => other.row === entry.row && other.c === group[0])) : undefined;
    const step = second ? second.start - centers.find((other) => other.row === second.row && other.c === group[0]).start : wide, overlap = stacked ? 100 : (1 - Math.abs(step) / wide) * 100, cluster = stacked ? wide : wide + Math.abs(step) * (group.length - 1);
    if (step < 0 || centers.some((entry) => !near(entry.start, first + band * (entry.row + 0.5) - cluster / 2 + (stacked ? 0 : group.indexOf(entry.c) * step), 2))) return undefined;
    Object.assign(shape, { 'chart:gap-width': String(Math.round((band - cluster) / wide * 100)), 'chart:overlap': String(Math.round(overlap)) });
  }

  const used = new Set(), use = (text) => { if (text) used.add(text.node); };
  // Axis numbers: loose text beside a level of the scale.
  const ticksOf = (scale, at, side) => parts.loose.filter((text) => text && !used.has(text.node) && side(text)).flatMap((text) => {
    const value = at.value(across ? text.x : text.y), level = Math.round((value - scale.min) / scale.majorUnit) * scale.majorUnit + scale.min;
    return near(at.at(level), across ? text.x : text.y, 4) && /\d/.test(text.text) ? [{ ...text, value: Number(level.toPrecision(12)) }] : [];
  });
  const outside = across ? (text) => text.y > last : (text) => text.x < first, ticks = ticksOf(axis, map, outside), moved = !bars && !near(start, first, 2);
  const grid = flat.length > 2 ? flat.find((line) => line.node.style.stroke === flat[0].node.style.stroke)?.node : undefined, base = flat.find((line) => near(across ? line.x1 : line.y1, map.at(Math.max(axis.min, 0)), 1.5) && line.node.style.stroke !== grid?.style.stroke)?.node ?? (flat.length <= 2 ? flat[0].node : undefined);
  const upright = lines.find((line) => !flat.includes(line))?.node;
  // Where the plot is narrower than the drawn axes, their lines and numbers stay as drawn.
  const values = valueAxis({ styles, name: 'primary-y', dimension: 'y', scale: axis, ticks: moved ? [] : ticks, grid: moved ? undefined : grid, line: moved ? undefined : upright, end: across, shape });
  if (values.shown) ticks.forEach(use);
  let secondXml = '';
  if (secondMap) {
    const own = ticksOf(secondAxis, secondMap, across ? (text) => text.y < first : (text) => text.x > last), written = valueAxis({ styles, name: 'secondary-y', dimension: 'y', scale: secondAxis, ticks: moved ? [] : own, end: true, shape });
    if (written.shown) own.forEach(use);
    secondXml = written.xml;
  }
  const names = rows.map((_, row) => parts.categories.get(row)), centerOf = (row) => (bars ? first + band * (row + 0.5) : lineBox.get(row) ?? start + (end - start) * row / Math.max(1, count - 1));
  const named = names.every((text, row) => text && text.lines === 1 && text.single && text.text === String(rows[row][0] ?? '').trim() && (across ? near(text.y, centerOf(row), 5) : near(text.x, centerOf(row), 3) && text.width <= band * 0.92));
  const categories = styles.style({
    chart: { 'chart:display-label': String(named), 'chart:reverse-direction': across ? 'true' : undefined, 'chart:text-overlap': 'true', 'text:line-break': 'false', 'chart:axis-label-position': 'outside-start', 'chart:axis-position': '0', ...NO_TICKS },
    graphic: strokeOf(moved ? undefined : base), text: named ? looks(names[0]) : undefined,
  });
  if (named) names.forEach(use);

  // Series, areas from front to back as LibreOffice stacks them: the look most of its points have, then each point.
  const seriesParts = [];
  for (let c = 1; c < columns.length; c++) {
    const line = parts.series.get(c)?.filter((entry) => !slide.needsPicture(entry)).at(-1), marks = rows.map((_, row) => parts.marks.get(`${row}.${c}`)?.[0]);
    const labels = rows.map((row, r) => { const text = parts.labels.get(`${r}.${c}`); return text && typeof row[c] === 'number' ? { ...text, value: row[c] } : undefined; }), written = labels.filter(Boolean);
    const format = formatOf(written), shown = written.length > 0 && !whole && writable(format) && written.every((label) => label.single && label.lines === 1);
    if (shown) written.forEach(use);
    const positions = labels.map((label, row) => (label && shown ? positionOf(label, row, c) : undefined));
    if (positions.includes('elsewhere')) { written.forEach((label) => used.delete(label.node)); positions.fill(undefined); }
    const looksOf = (row) => {
      const label = positions[row] ? { 'chart:data-label-number': 'value', 'chart:data-label-text': 'false', 'chart:data-label-symbol': 'false', 'chart:label-position': positions[row] } : { 'chart:data-label-number': 'none' };
      const text = { text: positions[row] ? looks(labels[row]) : undefined, format: positions[row] ? format : undefined };
      if (kinds[c] === 'bar') return { chart: label, graphic: marks[row] ? fillOf(marks[row]) : NONE, ...text };
      if (kinds[c] === 'area') return { chart: label, graphic: line ? fillOf(line) : NONE, ...text };
      const mark = marks[row]?.name === 'circle' ? marks[row] : undefined, size = mark && cm(2 * Number(mark.attributes.r) + Number(mark.style['stroke-width'] ?? 0));
      return { chart: { ...label, ...(mark ? { 'chart:symbol-type': 'named-symbol', 'chart:symbol-name': 'circle', 'chart:symbol-width': size, 'chart:symbol-height': size } : { 'chart:symbol-type': 'none' }) }, graphic: { ...(line ? slide.strokeLook(line) : { 'draw:stroke': 'none' }), ...(mark ? { 'svg:stroke-color': color(mark.style.fill) } : {}), 'draw:fill-color': color(mark?.style.fill ?? line?.style.stroke) }, ...text };
    };
    const points = rows.map((_, row) => styles.style(looksOf(row))), most = [...points].sort((a, b) => points.filter((name) => name === b).length - points.filter((name) => name === a).length)[0];
    seriesParts.push(seriesXml({ style: most, type: kinds[c], column: c, count, axis: seconds.has(c) ? 'secondary-y' : 'primary-y', points: pointsXml(points) }));
  }
  function positionOf(label, row, c) {
    const mark = parts.marks.get(`${row}.${c}`)?.[0], at = across ? label.x : label.y;
    if (kinds[c] === 'bar' && mark) {
      const box = along(boxOf(mark)), out = across ? 1 : -1, tip = label.value >= 0 ? box.high : box.low, way = label.value >= 0 ? out : -out, half = (across ? label.width : label.size) / 2;
      if (!near(across ? label.y : label.x, box.start + box.size / 2, 4)) return 'elsewhere';
      if ((at - tip) * way > 0) return (at - tip) * way - half < 16 ? 'outside' : 'elsewhere';
      return near(at, (box.low + box.high) / 2, 3) ? 'center' : (tip - at) * way - half < 16 ? 'inside' : 'elsewhere';
    }
    if (kinds[c] !== 'line' || !lineBox.has(row)) return 'elsewhere';
    const y = (seconds.has(c) ? secondMap : map).at(place(row, c)), x = lineBox.get(row);
    if (near(label.x, x, 4)) return label.y < y ? 'top' : 'bottom';
    return near(label.y, y, 4) ? (label.x > x ? 'right' : 'left') : 'elsewhere';
  }
  const box = frameBox(parts, area), type = kind === 'area' ? 'area' : bars ? 'bar' : 'line';
  const xml = part({
    styles, type, box, area, plot: { 'chart:vertical': across ? 'true' : undefined, 'chart:stacked': stacked && !whole ? 'true' : undefined, 'chart:percentage': whole ? 'true' : undefined },
    axes: element('chart:axis', { 'chart:dimension': 'x', 'chart:name': 'primary-x', 'chart:style-name': categories }, element('chart:categories', { 'table:cell-range-address': cells(0, count) })) + values.xml + secondXml,
    series: (kind === 'area' && !stacked ? seriesParts.reverse() : seriesParts).join(''), table: { columns, rows },
  });
  const plotted = new Set([...parts.marks.values()].flat()), seriesNodes = new Set([...parts.series.entries()].map(([, entries]) => entries.at(-1)));
  const keep = parts.all.filter((child) => !used.has(child) && !plotted.has(child) && !seriesNodes.has(child) && !(child.name === 'line' && parts.lines.includes(child) && !moved));
  return { box, xml, ...split(parts.all, keep, new Set([...plotted, ...seriesNodes])) };
}

/** What stays drawn: under the plot when it was drawn before the first mark (a value band, a grid), else over it. */
function split(all, keep, marks) {
  const at = all.findIndex((child) => marks.has(child)), isUnder = (child) => all.indexOf(child) < at && (child.name === 'rect' || child.name === 'line');
  return { under: keep.filter(isUnder), over: keep.filter((child) => !isUnder(child)) };
}

/** The object's own box: around everything the chart drew. */
function frameBox(parts, area) {
  let left = area.x, top = area.y, right = area.x + area.width, bottom = area.y + area.height;
  for (const text of [...parts.loose, ...parts.categories.values(), ...parts.labels.values()]) if (text) { left = Math.min(left, text.x - text.width / 2 - 16); right = Math.max(right, text.x + text.width / 2 + 16); top = Math.min(top, text.y - text.size); bottom = Math.max(bottom, text.y + text.size); }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Pie and doughnut: LibreOffice draws the first ring outermost, OPF innermost. */
function round({ slide, plan, kind, parts }) {
  const { rows, columns } = plan, count = rows.length, styles = new ChartStyles(), rings = columns.length - 1;
  const slices = [...parts.marks.entries()].flatMap(([key, marks]) => marks.filter((mark) => mark.name === 'path' || mark.name === 'circle').map((mark) => ({ key, mark })));
  if (!slices.length || (kind === 'pie' && rings !== 1) || rows.some((row) => row.slice(1).some((value) => typeof value === 'number' && value < 0)) || slices.some(({ mark }) => slide.needsPicture(mark))) return undefined;
  const boxes = slices.map(({ mark }) => boxOf(mark)), x = Math.min(...boxes.map((box) => box.x)), y = Math.min(...boxes.map((box) => box.y)), size = Math.max(Math.max(...boxes.map((box) => box.x + box.width)) - x, Math.max(...boxes.map((box) => box.y + box.height)) - y), area = { x, y, width: size, height: size };
  const of = (row, c) => slices.find(({ key }) => key === `${row}.${c}`)?.mark;
  const series = [];
  for (let c = 1; c <= rings; c++) {
    const points = rows.map((_, row) => styles.style({ graphic: of(row, c) ? fillOf(of(row, c)) : NONE }));
    series.push(seriesXml({ style: points[0], type: 'circle', column: c, count, points: pointsXml(points) }));
  }
  const bare = styles.style({ chart: { 'chart:display-label': 'false', ...NO_TICKS }, graphic: { 'draw:stroke': 'none' } }), clockwise = styles.style({ chart: { 'chart:display-label': 'false', 'chart:reverse-direction': 'true', ...NO_TICKS }, graphic: { 'draw:stroke': 'none' } });
  const xml = part({ styles, type: kind === 'pie' ? 'circle' : 'ring', box: area, area, plot: { 'chart:angle-offset': '90' }, axes: element('chart:axis', { 'chart:dimension': 'x', 'chart:name': 'primary-x', 'chart:style-name': bare }, element('chart:categories', { 'table:cell-range-address': cells(0, count) })) + element('chart:axis', { 'chart:dimension': 'y', 'chart:name': 'primary-y', 'chart:style-name': clockwise }), series: series.reverse().join(''), table: { columns, rows } });
  const plotted = new Set(slices.map(({ mark }) => mark)), over = parts.all.filter((child) => !plotted.has(child));
  return { box: area, xml, over };
}

/** Points on two value axes, joined or not. */
function scatter({ slide, item, plan, parts }) {
  const { rows, columns } = plan, count = rows.length, styles = new ChartStyles(), scales = item.chart?.layer?.numericAxes;
  if (!plan.hasX || !scales?.value || !scales?.category || columns.length < 3) return undefined;
  const down = [], over = [];
  for (let c = 2; c < columns.length; c++) {
    const present = rows.filter((row) => typeof row[1] === 'number' && typeof row[c] === 'number'), line = (parts.series.get(c) ?? []).at(-1), points = line ? pointsOf(line) : undefined;
    present.forEach((row, i) => {
      const mark = parts.marks.get(`${rows.indexOf(row)}.${c}`)?.find((entry) => entry.name === 'circle'), at = mark ? [Number(mark.attributes.cx), Number(mark.attributes.cy)] : points?.length === present.length ? points[i] : undefined;
      if (at) { over.push([row[1], at[0]]); down.push([row[c], at[1]]); }
    });
  }
  const xs = scaleThrough(over), ys = scaleThrough(down);
  if (!xs || !ys) return undefined;
  const area = { x: xs.at(scales.category.min), y: ys.at(scales.value.max), width: xs.at(scales.category.max) - xs.at(scales.category.min), height: ys.at(scales.value.min) - ys.at(scales.value.max) };
  if (!(area.width > 10 && area.height > 10)) return undefined;
  const used = new Set(), ticksOf = (scale, map, side, axis) => parts.loose.filter((text) => text && side(text)).flatMap((text) => {
    const level = Math.round((map.value(text[axis]) - scale.min) / scale.majorUnit) * scale.majorUnit + scale.min;
    return near(map.at(level), text[axis], 4) && /\d/.test(text.text) ? [{ ...text, value: Number(level.toPrecision(12)) }] : [];
  });
  const lines = parts.lines.map((line) => ({ node: line, ...lineOf(line) })), level = lines.filter((line) => near(line.y1, line.y2, 0.01)), upright = lines.filter((line) => near(line.x1, line.x2, 0.01)), gridOf = (found) => (found.length > 2 ? found[0].node : undefined);
  const bottom = ticksOf(scales.category, xs, (text) => text.y > area.y + area.height, 'x'), side = ticksOf(scales.value, ys, (text) => text.x < area.x, 'y');
  const xAxis = valueAxis({ styles, name: 'primary-x', dimension: 'x', scale: scales.category, ticks: bottom, grid: gridOf(upright), line: gridOf(level) }), yAxis = valueAxis({ styles, name: 'primary-y', dimension: 'y', scale: scales.value, ticks: side, grid: gridOf(level), line: gridOf(upright) });
  if (xAxis.shown) for (const text of bottom) used.add(text.node);
  if (yAxis.shown) for (const text of side) used.add(text.node);
  const series = [];
  for (let c = 2; c < columns.length; c++) {
    const line = (parts.series.get(c) ?? []).at(-1), points = rows.map((_, row) => {
      const mark = parts.marks.get(`${row}.${c}`)?.find((entry) => entry.name === 'circle'), size = mark && cm(2 * Number(mark.attributes.r) + Number(mark.style['stroke-width'] ?? 0));
      return styles.style({ chart: { ...(mark ? { 'chart:symbol-type': 'named-symbol', 'chart:symbol-name': 'circle', 'chart:symbol-width': size, 'chart:symbol-height': size } : { 'chart:symbol-type': 'none' }) }, graphic: { ...(line ? slide.strokeLook(line) : { 'draw:stroke': 'none' }), ...(mark ? { 'svg:stroke-color': color(mark.style.fill) } : {}), 'draw:fill-color': color(mark?.style.fill ?? line?.style.stroke) } });
    });
    series.push(seriesXml({ style: points[0], type: 'scatter', column: c, count, axis: 'primary-y', domain: 1, points: pointsXml(points) }));
  }
  const box = frameBox(parts, area), xml = part({ styles, type: 'scatter', box, area, plot: {}, axes: xAxis.xml + yAxis.xml, series: series.join(''), table: { columns, rows } });
  const plotted = new Set([...parts.marks.values(), ...parts.series.values()].flat()), keep = parts.all.filter((child) => !used.has(child) && !plotted.has(child) && !parts.lines.includes(child));
  return { box, xml, ...split(parts.all, keep, plotted) };
}
