// What a drawn chart shows, read from its drawing: values, axes, colors and labels, for a chart object that people can edit.
//
// The drawing is the check: every mark must sit where its value says on the axis found, and every label must read as the
// number format found writes it. Text a chart object cannot place as drawn (a legend in the header row, the name at a line's
// end, a wrapped category) stays a text frame over it, and a chart no chart object draws stays grouped shapes.
import { chartDrawPlan, resolveChartData } from '@openpresentation/opf';
import { formatOf } from './chart-numbers.js';
import { commandsBox, outlineOf } from './geometry.js';
import { linesOf } from './text-lines.js';

/** The chart types with an OpenDocument chart of the same construct. */
const kindOf = (type) => (/^(100pct-)?(stacked-)?(bar|column)$/.test(type) ? 'bar' : /^(100pct-)?(stacked-)?line(-with-markers)?$/.test(type) ? 'line' : /^(100pct-)?(stacked-)?area$/.test(type) ? 'area' : /^scatter/.test(type) ? 'scatter' : ['combo', 'pie', 'doughnut'].includes(type) ? type : undefined);

const near = (a, b, within = 1.5) => Math.abs(a - b) <= within;
const childrenOf = (node) => node.children.filter((child) => child.name !== '#text');

/** A drawn text: what it says, how it looks and where its middle is. */
function readText(slide, node) {
  const lines = linesOf(node.name === 'text' ? { ...node, children: [node] } : node, slide.fonts).filter((line) => line.runs.some((run) => run.text.trim()));
  if (!lines.length) return undefined;
  const line = lines[0], run = line.runs[0], width = line.width ?? 0, left = line.x - { start: 0, middle: width / 2, end: width }[line.anchor];
  return { node, lines: lines.length, text: line.runs.map((part) => part.text).join('').trim(), run: { ...run, families: run.families.map(slide.named) }, single: line.runs.every((part) => part.weight === run.weight && part.color === run.color && part.size === run.size), x: left + width / 2, y: line.y - run.size * 0.35, width, size: run.size };
}

/** The straight scale through `[value, pixel]` pairs, or undefined when one of them lies off it. */
function scaleThrough(pairs) {
  if (pairs.length < 2) return undefined;
  const sorted = [...pairs].sort((a, b) => a[0] - b[0]), [v0, p0] = sorted[0], [v1, p1] = sorted[sorted.length - 1];
  if (!(v1 > v0) || near(p0, p1, 0.5)) return undefined;
  const slope = (p1 - p0) / (v1 - v0), at = (value) => p0 + (value - v0) * slope;
  return pairs.every(([value, pixel]) => near(at(value), pixel)) ? { at, value: (pixel) => v0 + (pixel - p0) / slope } : undefined;
}

/**
 * A chart's description, or undefined when a chart object would not show what is drawn:
 *   `{ kind, box, area, columns, rows, series, axes, under, over, alt }`. `area` is the plot, `box` everything the chart drew,
 *   and `under` and `over` the elements that stay drawn below and above the object. `writes(format)` says whether the
 *   file format can write a number format. With `ownLines` the program draws no axis or grid line in its color and only a scale of
 *   whole steps: the lines, and the numbers of any other scale, stay drawn.
 */
export function readChart(slide, node, item, { presentation, language, writes, ownLines }) {
  const chart = item.payload?.chart, path = node.attributes['data-opf-path'];
  if (!chart || !path || node.matrix.some((value, i) => Math.abs(value - [1, 0, 0, 1, 0, 0][i]) > 1e-6)) return undefined;
  const resolved = resolveChartData(chart, presentation);
  if (!resolved.ok) return undefined;
  const plan = lifted(chartDrawPlan(chart, resolved, { language }), resolved.offset), kind = kindOf(plan.type);
  if (!kind) return undefined;
  const parts = sort(slide, node, path, columnMap(chart, plan));
  const drawn = (kind === 'pie' || kind === 'doughnut' ? round : kind === 'scatter' ? scatter : cartesian)({ slide, item, plan, kind, parts, resolved, writes, ownLines });
  return drawn && { under: [], ...drawn, kind: drawn.kind ?? kind, columns: plan.columns, rows: plan.rows, alt: node.attributes['aria-label'] ?? chart.alt };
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

/** An axis whose numbers the object writes itself, when a format gives each of them as drawn. */
function valueAxis({ writes, scale, ticks, grid, line, end = false, ownLines }) {
  const format = formatOf(ticks.map((tick) => ({ text: tick.text, value: tick.value }))), steps = (scale.max - scale.min) / scale.majorUnit;
  if (ownLines && !near(steps, Math.round(steps), 1e-6)) return { shown: false, min: scale.min, max: scale.max, step: scale.majorUnit, end, uneven: true, format: ticks.length && writes(format) ? format : undefined };
  const shown = ticks.length > 0 && writes(format) && ticks.every((tick) => tick.single && tick.lines === 1);
  return { shown, min: scale.min, max: scale.max, step: scale.majorUnit, end, line: ownLines ? undefined : line, grid: ownLines ? undefined : grid, text: shown ? ticks[0] : undefined, format: shown ? format : undefined };
}

/** Columns, bars, lines and areas, stacked or not, and columns with lines over them. */
function cartesian({ slide, item, plan, kind, parts, resolved, writes, ownLines }) {
  const { rows, columns } = plan, count = rows.length, across = /bar$/.test(plan.type);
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
  // A line runs from edge to edge of a chart object's plot, so the plot is where the line is.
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
    Object.assign(shape, { gap: Math.round((band - cluster) / wide * 100), overlap: Math.round(overlap) });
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
  const values = valueAxis({ writes, scale: axis, ticks: moved ? [] : ticks, grid: moved ? undefined : grid, line: moved ? undefined : upright, end: across, ownLines });
  if (values.shown) ticks.forEach(use);
  let secondValues, secondTicks = [];
  if (secondMap) {
    const own = ticksOf(secondAxis, secondMap, across ? (text) => text.y < first : (text) => text.x > last), written = valueAxis({ writes, scale: secondAxis, ticks: moved ? [] : own, end: true, ownLines });
    if (written.shown) own.forEach(use);
    secondValues = written; secondTicks = own;
  }
  const names = rows.map((_, row) => parts.categories.get(row)), centerOf = (row) => (bars ? first + band * (row + 0.5) : lineBox.get(row) ?? start + (end - start) * row / Math.max(1, count - 1));
  const named = names.every((text, row) => text && text.lines === 1 && text.single && text.text === String(rows[row][0] ?? '').trim() && (across ? near(text.y, centerOf(row), 5) : near(text.x, centerOf(row), 3) && text.width <= band * 0.92));
  const categories = { shown: named, text: named ? names[0] : undefined, line: moved || ownLines ? undefined : base };
  if (named) names.forEach(use);

  const series = [];
  for (let c = 1; c < columns.length; c++) {
    const line = parts.series.get(c)?.filter((entry) => !slide.needsPicture(entry)).at(-1), marks = rows.map((_, row) => parts.marks.get(`${row}.${c}`)?.[0]);
    const labels = rows.map((row, r) => { const text = parts.labels.get(`${r}.${c}`); return text && typeof row[c] === 'number' ? { ...text, value: row[c] } : undefined; }), written = labels.filter(Boolean);
    const format = formatOf(written), shown = written.length > 0 && !whole && writes(format) && written.every((label) => label.single && label.lines === 1);
    if (shown) written.forEach(use);
    const positions = labels.map((label, row) => (label && shown ? positionOf(label, row, c) : undefined));
    if (positions.includes('elsewhere')) { written.forEach((label) => used.delete(label.node)); positions.fill(undefined); }
    series.push({ column: c, kind: kinds[c], secondary: seconds.has(c), line, marks, labels, positions, format });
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
  const plotted = new Set([...parts.marks.values()].flat()), seriesNodes = new Set([...parts.series.entries()].map(([, entries]) => entries.at(-1)));
  const keep = parts.all.filter((child) => !used.has(child) && !plotted.has(child) && !seriesNodes.has(child) && !(child.name === 'line' && parts.lines.includes(child) && !moved && !ownLines));
  return {
    box: frameBox(parts, area), area, axisParts: ownLines ? [...parts.lines, ...[...(values.shown ? [] : ticks), ...(secondValues?.shown ? [] : secondTicks)].map((text) => text.node)] : [], across, stacked, whole, shape, axes: { categories, values, second: secondValues }, series, bars,
    ...split(parts.all, keep, new Set([...plotted, ...seriesNodes])),
  };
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

/** Pie and doughnut: the slices of each ring, from the inside out. */
function round({ slide, plan, kind, parts }) {
  const { rows, columns } = plan, rings = columns.length - 1;
  const slices = [...parts.marks.entries()].flatMap(([key, marks]) => marks.filter((mark) => mark.name === 'path' || mark.name === 'circle').map((mark) => ({ key, mark })));
  if (!slices.length || (kind === 'pie' && rings !== 1) || rows.some((row) => row.slice(1).some((value) => typeof value === 'number' && value < 0)) || slices.some(({ mark }) => slide.needsPicture(mark))) return undefined;
  const boxes = slices.map(({ mark }) => boxOf(mark)), x = Math.min(...boxes.map((box) => box.x)), y = Math.min(...boxes.map((box) => box.y)), size = Math.max(Math.max(...boxes.map((box) => box.x + box.width)) - x, Math.max(...boxes.map((box) => box.y + box.height)) - y), area = { x, y, width: size, height: size };
  const of = (row, c) => slices.find(({ key }) => key === `${row}.${c}`)?.mark;
  const plotted = new Set(slices.map(({ mark }) => mark));
  return { box: area, area, series: columns.slice(1).map((_, i) => ({ column: i + 1, kind: 'slices', marks: rows.map((__, row) => of(row, i + 1)) })), over: parts.all.filter((child) => !plotted.has(child)) };
}

/** Points on two value axes, joined or not. */
function scatter({ slide, item, plan, parts, writes, ownLines }) {
  const { rows, columns } = plan, scales = item.chart?.layer?.numericAxes;
  if (!plan.hasX || !scales?.value || !scales?.category || columns.length < 3) return undefined;
  const down = [], over = [];
  for (let c = 2; c < columns.length; c++) {
    const present = rows.filter((row) => typeof row[1] === 'number' && typeof row[c] === 'number'), line = (parts.series.get(c) ?? []).at(-1), points = line ? pointsOf(line) : undefined;
    // A smooth line is a curve, which is saved as it is drawn.
    if (line?.name === 'path') return undefined;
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
  const xAxis = valueAxis({ writes, scale: scales.category, ticks: bottom, grid: gridOf(upright), line: gridOf(level), ownLines }), yAxis = valueAxis({ writes, scale: scales.value, ticks: side, grid: gridOf(level), line: gridOf(upright), ownLines });
  if (xAxis.shown) for (const text of bottom) used.add(text.node);
  if (yAxis.shown) for (const text of side) used.add(text.node);
  const series = columns.slice(2).map((_, i) => ({ column: i + 2, kind: 'scatter', line: (parts.series.get(i + 2) ?? []).at(-1), marks: rows.map((__, row) => parts.marks.get(`${row}.${i + 2}`)?.find((entry) => entry.name === 'circle')) }));
  const scaleParts = [...(xAxis.uneven ? bottom : []), ...(yAxis.uneven ? side : [])].map((text) => text.node);
  const plotted = new Set([...parts.marks.values(), ...parts.series.values()].flat()), keep = parts.all.filter((child) => !used.has(child) && !plotted.has(child) && !(parts.lines.includes(child) && !ownLines));
  return { box: frameBox(parts, area), area, axisParts: ownLines ? [...parts.lines, ...scaleParts] : [], series, axes: { categories: xAxis, values: yAxis }, ...split(parts.all, keep, plotted) };
}
