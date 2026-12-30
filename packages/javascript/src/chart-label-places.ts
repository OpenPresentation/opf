// opf#2092: where the value labels of a chart stand when its author names no position. A label keeps its type's usual place unless a line the
// chart draws runs through it: the line of a series, a trendline, an error bar or a reference line drawn over the chart. Then it moves to a
// free side of its point, to another place in or over its bar, or along its segment. A position the author wrote stays (chartComboLabels has the
// plan of a combo chart). The preview draws this plan and the PPTX export writes it as each label's own position.
import {chartAxisFraction, chartCategorySpec, stackCategoryValues} from './chart-axis.js';
import {chartBubbleRadii, CHART_CONNECTED_MARKER_SIZE} from './chart-bubble.js';
import {chartNumber, type ResolvedChartData} from './chart-data.js';
import {CHART_ERROR_BAR_CAP} from './chart-error-bars.js';
import {chartBarGapWidth, chartBarGrouping} from './chart-form.js';
import {chartBarGeometry, chartBarSeriesOffset, type ChartLayer} from './chart-layer.js';
import type {ResolvedChartErrorBars} from './chart-error-bars.js';
import {CHART_SERIES_LINE_WIDTH, chartSeriesStyles} from './chart-style.js';
import {CHART_TRENDLINE_WIDTH, chartTrendlinePoints, chartTrendlines} from './chart-trendlines.js';

interface Box {x: number; y: number; width: number; height: number}
interface Rect {left: number; right: number; top: number; bottom: number}
interface Scale {min: number; max: number; log?: true}
/** A straight stroke and half its width, in slide pixels. */
export interface ChartStroke {x1: number; y1: number; x2: number; y2: number; pad: number}
export type ChartLabelPosition = 'above' | 'below' | 'left' | 'right' | 'center' | 'inside-end' | 'inside-base' | 'outside-end';

/** One label's place: its position, how far it is moved from there in slide pixels, and whether it stands on a plate. */
export interface ChartLabelPlace {
  position: ChartLabelPosition;
  dx?: number;
  dy?: number;
  /** No free place: the label stands on a plate of the chart's surface, or inside its mark of the mark's color. */
  plate?: true;
}

export interface ChartLabelPlacesInput {
  chart: unknown;
  /** The data drawn. */
  data: ResolvedChartData;
  layer?: ChartLayer;
  /** The value axis, and an XY chart's X axis. */
  value: Scale;
  category?: Scale;
  /** The plot, and the box of the chart, which a label does not leave. */
  plot: Box;
  frame: Box;
  /** The position the labels have by default ('center' where the type has none). */
  position: ChartLabelPosition;
  /** The width of a mark's label as it is drawn, 0 for a mark without one. */
  width: (series: number, row: number) => number;
  /** The text size of the labels of a series, and that of the chart. */
  labelPx: (series: number) => number;
  fontPx: number;
  /** Slide pixels for each reference pixel. */
  scale: number;
  direction?: 'ltr' | 'rtl';
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const meets = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const rectOf = (box: Box): Rect => ({left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height});

/** Whether a stroke runs through a box (Liang-Barsky against the box widened by half the stroke). */
export function chartStrokeMeets(stroke: ChartStroke, box: {left: number; right: number; top: number; bottom: number}): boolean {
  const dx = stroke.x2 - stroke.x1, dy = stroke.y2 - stroke.y1;
  let from = 0, to = 1;
  for (const [p, q] of [[-dx, stroke.x1 - box.left + stroke.pad], [dx, box.right + stroke.pad - stroke.x1], [-dy, stroke.y1 - box.top + stroke.pad], [dy, box.bottom + stroke.pad - stroke.y1]] as const) {
    if (p === 0) { if (q <= 0) return false; continue; }
    if (p < 0) from = Math.max(from, q / p); else to = Math.min(to, q / p);
    if (from >= to) return false;
  }
  return true;
}

/** How far past its usual place a label may stand over its column or beside its bar, in text sizes. */
const LIFTS = [0, 0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.4], BAR_LIFTS = [...LIFTS, 1.6, 1.8, 2, 2.2];
/** How finely a curve between two points is measured. */
const CURVE_PARTS = 8;
/** A series' line as straight parts; a smooth one follows the curve both engines draw (handles a sixth of the chord between a point's neighbors). */
function linePoints(run: readonly [number, number][], smooth: boolean): [number, number][] {
  if (!smooth || run.length < 3) return [...run];
  const at = (index: number) => run[Math.max(0, Math.min(run.length - 1, index))]!, out: [number, number][] = [run[0]!];
  for (let index = 0; index + 1 < run.length; index++) {
    const from = at(index), to = at(index + 1), segment = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const handle = (before: [number, number], after: [number, number], sign: number, origin: [number, number]) => {
      const x = after[0] - before[0], y = after[1] - before[1], length = Math.hypot(x, y) / 6, share = (length > segment / 2 ? segment / 2 / length : 1) / 6;
      return [origin[0] + sign * x * share, origin[1] + sign * y * share] as const;
    };
    const a = handle(at(index - 1), to, 1, from), b = handle(from, at(index + 2), -1, to);
    for (let part = 1; part <= CURVE_PARTS; part++) {
      const t = part / CURVE_PARTS, u = 1 - t;
      out.push([0, 1].map(axis => u * u * u * from[axis]! + 3 * u * u * t * a[axis]! + 3 * u * t * t * b[axis]! + t * t * t * to[axis]!) as [number, number]);
    }
  }
  return out;
}
const strokesOf = (points: readonly (readonly [number, number])[], pad: number): ChartStroke[] => points.slice(1).map(([x2, y2], index) => ({x1: points[index]![0], y1: points[index]![1], x2, y2, pad}));

/** The trendlines of a chart as strokes, `place` putting a value of its data on the plot. */
export function chartTrendStrokes(chart: unknown, data: ResolvedChartData, place: (series: number, x: number, y: number) => readonly [number, number], scale: number, curved = true): ChartStroke[] {
  return chartTrendlines(chart, data).flatMap(({series, line, points}) => {
    const {stroke} = line;
    const drawn = stroke === false ? undefined : chartTrendlinePoints(line, points, curved);
    return stroke !== false && drawn ? strokesOf(drawn.map(([x, y]) => place(series, x, y)), (stroke?.width ?? CHART_TRENDLINE_WIDTH) * scale / 2) : [];
  });
}

interface Label {series: number; row: number; width: number; px: number}
/** A label's ink around its middle: its digits, not the line box they stand in. */
const inkOf = ({width, px}: {width: number; px: number}, x: number, y: number): Rect => ({left: x - width / 2 - px * 0.1, right: x + width / 2 + px * 0.1, top: y - px * 0.45, bottom: y + px * 0.45});

/** Whether a chart's author leaves the place of its labels to OPF. */
export const chartLabelsPlaced = (chart: unknown): boolean => record(chart) && !(record(chart.dataLabels) && chart.dataLabels.position !== undefined) && chart.dataLabels !== 'none';

/**
 * The places of the value labels of a line, area, column, bar, scatter or bubble chart, `[series][row]` (null: its usual place), or undefined
 * where every label keeps its usual place.
 */
export function chartLabelPlaces(input: ChartLabelPlacesInput): (ChartLabelPlace | null)[][] | undefined {
  const {chart, data, layer, plot, scale, fontPx} = input;
  if (!data.ok || data.combo || !record(chart) || typeof chart.type !== 'string' || layer?.rows || !chartLabelsPlaced(chart) || !(plot.width > 1 && plot.height > 1)) return undefined;
  const type = chart.type, xy = /^(?:scatter|bubble)/.test(type), spec = xy ? undefined : chartCategorySpec(type);
  if (!xy && (!spec || type === 'stock' || type === 'bullet')) return undefined;
  const horizontal = spec?.horizontal === true, rtl = input.direction === 'rtl', count = data.rows.length, first = data.hasX ? 2 : 1, lone = data.columns.length === 1;
  const values = data.columns.slice(lone ? 0 : first).map((_, series) => data.rows.map(row => chartNumber(row[lone ? 0 : first + series])));
  const clamp = (value: number, axis: Scale) => Math.min(axis.max, Math.max(axis.min, value));
  const along = (value: number) => horizontal ? plot.x + chartAxisFraction(clamp(value, input.value), input.value) * plot.width : plot.y + chartAxisFraction(clamp(value, input.value), input.value, true) * plot.height;
  const edge = layer?.stack?.edge === true && count >= 2, step = (horizontal ? plot.height : plot.width) / (edge ? count - 1 : count);
  const slot = (row: number) => !horizontal && rtl ? count - 1 - row : row;
  // The middle of a category; `row` may lie between two of them.
  const across = (row: number) => (horizontal ? plot.y : plot.x) + (slot(row) + (edge ? 0 : 0.5)) * step;
  const category = input.category, xOf = (row: number) => data.hasX ? chartNumber(data.rows[row]?.[1]) : row + 1;
  if (xy && !category) return undefined;
  const xAt = (value: number) => plot.x + chartAxisFraction(clamp(value, category!), category!) * plot.width;

  let stacks: ReturnType<typeof stackCategoryValues> | undefined;
  if (spec) try { stacks = stackCategoryValues(values.map(list => ({values: list})), count, spec.kind, chartBarGrouping(chart, spec.grouping), 'chart', data.offset?.values); } catch { return undefined; }
  const stacked = spec?.grouping === 'stacked' || spec?.grouping === 'percentStacked';
  const pointOf = (series: number, row: number): [number, number] | null => {
    if (xy) { const x = xOf(row), y = values[series]![row]!; return x === null || y === null ? null : [xAt(x), along(y)]; }
    const point = stacks![series]![row];
    return point ? [across(row), along(point.to)] : null;
  };
  const styles = chartSeriesStyles(chart, data.columns.slice(lone ? 0 : first).map(name => String(name ?? '')), data.rows.map(row => row[0]));

  // What the chart draws over or under its labels.
  const strokes: ChartStroke[] = chartTrendStrokes(chart, data, (series, x, y) => xy ? [xAt(x), along(y)] : horizontal ? [along(y), across(x - 1)] : [across(x - 1), along(y)], scale);
  const lined = spec?.kind === 'line' || type.startsWith('scatter-straight-lines');
  if (lined) values.forEach((list, series) => {
    const style = styles?.[series];
    if (style?.stroke === false) return;
    const pad = ((style?.stroke ? style.stroke.width : undefined) ?? CHART_SERIES_LINE_WIDTH) * scale / 2;
    let run: [number, number][] = [];
    const flush = () => { strokes.push(...strokesOf(linePoints(run, style?.smooth === true), pad)); run = []; };
    list.forEach((_, row) => { const point = pointOf(series, row); if (point) run.push(point); else flush(); });
    flush();
  });
  const barGeometry = spec?.kind === 'bar' ? chartBarGeometry(step, values.length, spec.grouping, chartBarGapWidth(chart, values.length, spec.grouping)) : undefined;
  const barMiddle = (series: number, row: number) => (horizontal ? plot.y : plot.x) + slot(row) * step + barGeometry!.offset + chartBarSeriesOffset(barGeometry!, series, values.length, !horizontal && rtl) + barGeometry!.width / 2;
  // How far each point's own error bars reach over and under it.
  const reach = new Map<string, {up: number; down: number}>();
  for (const bar of data.errorBars ?? [] as ResolvedChartErrorBars[]) {
    if (!(bar.stroke.width > 0) || !values[bar.series]) continue;
    const pad = bar.stroke.width * scale / 2, cap = bar.endCap ? CHART_ERROR_BAR_CAP * scale * 4 / 6 : 0;
    values[bar.series]!.forEach((value, row) => {
      const start = bar.axis === 'x' ? xOf(row) : value;
      if (start === null || value === null) return;
      for (const [length, sign] of [[bar.plusValues[row], 1], [bar.minusValues[row], -1]] as const) {
        if (length === null || length === undefined || !(length > 0)) continue;
        const at = (amount: number): [number, number] => bar.axis === 'x' ? [xAt(amount), along(value)] : horizontal ? [along(amount), barMiddle(bar.series, row)] : [xy ? xAt(xOf(row) ?? 0) : barGeometry ? barMiddle(bar.series, row) : across(row), along(amount)];
        const [x1, y1] = at(start), [x2, y2] = at(start + sign * length), upright = bar.axis !== 'x' && !horizontal;
        strokes.push({x1, y1, x2, y2, pad});
        if (cap) strokes.push(upright ? {x1: x2 - cap, x2: x2 + cap, y1: y2, y2, pad} : {x1: x2, x2, y1: y2 - cap, y2: y2 + cap, pad});
        if (!upright) continue;
        const key = `${bar.series}:${row}`, own = reach.get(key) ?? {up: 0, down: 0};
        if (y2 < y1) own.up = Math.max(own.up, y1 - y2 + pad); else own.down = Math.max(own.down, y2 - y1 + pad);
        reach.set(key, own);
      }
    });
  }
  // A native reference line stops at a label's plate; one drawn over the chart does not.
  const references = (layer?.references?.lines ?? []).filter(line => line.strokeWidth > 0);
  const strokeOf = (line: typeof references[number]): ChartStroke => ({x1: line.x1, y1: line.y1, x2: line.x2, y2: line.y2, pad: line.strokeWidth / 2});
  const plated = references.filter(line => line.native).map(strokeOf), crossing = references.filter(line => !line.native).map(strokeOf);
  const taken: Rect[] = [...references.flatMap(line => line.labelBox ? [rectOf(line.labelBox)] : []), ...(layer?.endLabels?.entries ?? []).map(entry => rectOf(entry.box))];
  const frame = rectOf(input.frame);
  const within = (box: Rect, room: Rect) => box.left >= room.left - 0.01 && box.right <= room.right + 0.01 && box.top >= room.top - 0.01 && box.bottom <= room.bottom + 0.01;
  const through = (box: Rect, set: readonly ChartStroke[]) => set.some(stroke => chartStrokeMeets(stroke, box));
  // A label that moves stands visibly clear of the line, not just off it.
  const nears = (box: Rect, set: readonly ChartStroke[], px: number) => through({left: box.left - px * 0.15, right: box.right + px * 0.15, top: box.top - px * 0.08, bottom: box.bottom + px * 0.08}, set);
  const labels: Label[] = values.flatMap((list, series) => list.flatMap((value, row): Label[] => { const width = value === null ? 0 : input.width(series, row); return width > 0 ? [{series, row, width, px: input.labelPx(series)}] : []; }));
  if (!labels.length) return undefined;
  const out: (ChartLabelPlace | null)[][] = values.map(list => list.map(() => null));
  let moved = false;
  const put = (label: Label, place: ChartLabelPlace, usual: boolean) => {
    if (usual) return;
    out[label.series]![label.row] = {position: place.position, ...(Math.abs(place.dx ?? 0) > 0.01 ? {dx: place.dx} : {}), ...(Math.abs(place.dy ?? 0) > 0.01 ? {dy: place.dy} : {}), ...(place.plate ? {plate: true} : {})};
    moved = true;
  };

  // Labels inside the segments of a stack or in the middle of an area move along their segment, off the line.
  if (spec && (stacked && spec.kind !== 'line' || spec.kind === 'area')) {
    if (spec.kind === 'area' && !stacked && values.length > 1) return undefined;
    const lines = [...strokes, ...plated, ...crossing];
    for (const label of labels) {
      const point = stacks![label.series]![label.row];
      if (!point) continue;
      const a = along(point.from), b = along(point.to), middle = (a + b) / 2, side = barGeometry ? barMiddle(label.series, label.row) : across(label.row);
      const boxAt = (offset: number) => horizontal ? inkOf(label, middle + offset, side) : inkOf(label, side, middle + offset);
      // (A reference line's name stands on a plate, which a number keeps off by a little.)
      const air = label.px * 0.15, covered = (box: Rect) => taken.some(other => meets({left: box.left - air, right: box.right + air, top: box.top - air, bottom: box.bottom + air}, other));
      if (!through(boxAt(0), lines) && !covered(boxAt(0))) continue;
      const half = horizontal ? label.width / 2 + label.px * 0.1 : label.px * 0.45, room = Math.abs(b - a) / 2 - half - label.px * 0.1, part = label.px * 0.05;
      let offset: number | undefined;
      for (let index = 1; index * part <= room && offset === undefined; index++) offset = [index * part, -index * part].find(shift => !nears(boxAt(shift), lines, label.px) && !covered(boxAt(shift)));
      if (offset !== undefined) put(label, {position: 'center', ...(horizontal ? {dx: offset} : {dy: offset})}, false);
      else if (through(boxAt(0), plated) && !through(boxAt(0), crossing)) put(label, {position: 'center', plate: true}, false);
    }
    return moved ? out : undefined;
  }

  // The labels of columns and bars: one place for all of them where one is clear, else each its own.
  if (spec?.kind === 'bar') {
    const lines = [...strokes, ...crossing];
    const place = (label: Label, position: ChartLabelPosition, lift = 0) => {
      const point = stacks![label.series]![label.row]!, end = along(point.to), base = along(point.from), side = barMiddle(label.series, label.row);
      const size = horizontal ? label.width + label.px * 0.5 : label.px * 1.5;
      const out = (end === base ? (horizontal ? point.value >= 0 : point.value < 0) : end > base) ? 1 : -1;
      const at = (position === 'outside-end' ? end + out * size / 2 : position === 'inside-end' ? end - out * size / 2 : position === 'inside-base' ? base + out * size / 2 : (end + base) / 2) + out * lift;
      const fits = position === 'outside-end' || (horizontal ? size <= Math.abs(end - base) && label.px * 0.9 <= barGeometry!.width : label.width <= barGeometry!.width && size <= Math.abs(end - base));
      return {out, fits, box: horizontal ? inkOf(label, at, side) : inkOf(label, side, at)};
    };
    const free = (label: Label, position: ChartLabelPosition, lift = 0) => {
      const {box, fits} = place(label, position, lift);
      if (taken.some(other => meets(box, other))) return false;
      return position === input.position && !lift ? !through(box, lines) : fits && within(box, frame) && !nears(box, lines, label.px) && !nears(box, plated, label.px);
    };
    if (labels.every(label => free(label, input.position))) return undefined;
    // Where a line meets only some of the labels past the bars' ends, those go a little further, past the line, and the others stay.
    if (input.position === 'outside-end') {
      const lifts = labels.map(label => (horizontal ? BAR_LIFTS : LIFTS).find(part => free(label, 'outside-end', part * label.px)));
      const boxes = labels.map((label, index) => place(label, 'outside-end', (lifts[index] ?? 0) * label.px).box);
      if (lifts.every(lift => lift !== undefined) && !boxes.some((box, index) => lifts[index]! > 0 && boxes.some((other, at) => at !== index && meets(box, other)))) {
        labels.forEach((label, index) => { const amount = lifts[index]! * label.px * place(label, 'outside-end').out; put(label, {position: 'outside-end', ...(horizontal ? {dx: amount} : {dy: amount})}, lifts[index] === 0); });
        return moved ? out : undefined;
      }
    }
    const positions = [input.position, ...(['outside-end', 'inside-end', 'inside-base', 'center'] as const).filter(position => position !== input.position)];
    const shared = positions.slice(1).find(position => labels.every(label => free(label, position)));
    for (const label of labels) {
      const position = shared ?? positions.find(entry => free(label, entry));
      if (position) put(label, {position}, position === input.position);
    }
    return moved ? out : undefined;
  }

  // The labels beside the points of a line, a scatter or a bubble chart.
  const radii = type === 'bubble' ? chartBubbleRadii(data.size?.values, count, plot.width, plot.height) : undefined;
  const pt = scale * 4 / 3, usualRadius = type.startsWith('scatter-straight-lines') ? CHART_CONNECTED_MARKER_SIZE / 2 * pt : 3 * pt;
  const radiusOf = (series: number, row: number) => { const size = styles?.[series]?.marker?.size; return radii ? radii[row] ?? 0 : size === undefined ? usualRadius : size / 2 * pt; };
  const marked = (series: number) => { const shape = styles?.[series]?.marker?.shape; return shape === undefined ? xy && !lined || type.endsWith('with-markers') : shape !== 'none'; };
  const markers = values.flatMap((list, series) => list.flatMap((_, row) => {
    const point = pointOf(series, row);
    if (!point || !marked(series) && !radii || radii && radii[row] === null) return [];
    const r = radiusOf(series, row);
    return [{series, row, box: {left: point[0] - r, right: point[0] + r, top: point[1] - r, bottom: point[1] + r}}];
  }));
  const lines = [...strokes, ...crossing], tight: Rect = {left: Math.max(frame.left, plot.x), right: Math.min(frame.right, plot.x + plot.width + fontPx), top: frame.top, bottom: plot.y + plot.height - fontPx * 0.1};
  for (const label of labels) {
    const {series, row, width, px} = label, point = pointOf(series, row), radius = radiusOf(series, row);
    if (!point || radii && radii[row] === null) continue;
    const [x, y] = point, away = radius + fontPx * 0.25, half = px * 0.75, own = reach.get(`${series}:${row}`) ?? {up: 0, down: 0};
    const middle = {above: [x, y - away - half], below: [x, y + away + half], right: [x + away + width / 2 + px * 0.25, y], left: [x - away - width / 2 - px * 0.25, y]} as const;
    // Past its own error bar a label stands as near to the cap as it does to a point.
    const over = own.up > 0 ? Math.max(0, own.up - radius) : 0, under = own.down > 0 ? Math.max(0, own.down - radius) : 0, beside = width / 2;
    type Spot = {position: 'above' | 'below' | 'left' | 'right'; dx?: number; dy?: number};
    const spots: Spot[] = [
      {position: 'above', dy: -over}, ...(over || under ? [] : [{position: 'below'} as Spot]), {position: 'right'}, {position: 'left'}, ...(over || under ? [{position: 'below', dy: under} as Spot] : []),
      ...[1, -1].flatMap(side => [{position: 'above', dx: side * beside, dy: -over} as Spot, {position: 'below', dx: side * beside, dy: under} as Spot]),
      ...[0.5, 1, 1.5].flatMap(part => [{position: 'above', dy: -over - part * px} as Spot, {position: 'below', dy: under + part * px} as Spot]),
    ];
    const boxOf = (spot: Spot) => inkOf(label, middle[spot.position][0] + (spot.dx ?? 0), middle[spot.position][1] + (spot.dy ?? 0));
    const blocked = (box: Rect) => markers.some(mark => (mark.series !== series || mark.row !== row) && meets(box, mark.box)) || taken.some(other => meets(box, other));
    const usual = (spot: Spot) => spot.position === input.position && !spot.dx && !spot.dy;
    const found = spots.find(spot => { const box = boxOf(spot); return within(box, usual(spot) ? frame : tight) && !blocked(box) && (usual(spot) ? !through(box, lines) : !nears(box, lines, px) && !nears(box, plated, px)); });
    const spot: Spot = found ?? spots.find(entry => { const box = boxOf(entry); return within(box, tight) && !blocked(box); }) ?? spots[0]!;
    taken.push(boxOf(spot));
    put(label, {...spot, ...(found ? {} : {plate: true})}, found !== undefined && usual(spot));
  }
  return moved ? out : undefined;
}
