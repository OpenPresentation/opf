// OPF 0.40 (opf#1955): what a chart draws over its plot from the data itself: `quadrants`, the two lines and four names of a scatter or bubble
// chart, and `comparisons`, the brackets that state the change between two categories.
//
// Core lays both out once, in slide pixels from the slide's corner: the preview draws them there, and the PowerPoint export writes them as
// shapes in one group with the native chart (packages/pptx/src/chart-overlays.js). Quadrants cost the plot nothing. Comparisons stand above the
// plot, which gives up the room of one lane per bracket that overlaps another.
import {chartAxisFraction, chartTextSize, stackCategoryValues, type ChartValueAxis} from './chart-axis.js';
import {chartNumber, formatDataNumber, type ResolvedChartData} from './chart-data.js';
import {chartBarGapWidth, chartBarGrouping, chartLabelFontPx} from './chart-form.js';
import {colorContrast} from './color.js';
import {chartBarGeometry, chartBarSeriesOffset} from './chart-layer.js';
import {chartOptionTarget, formatChartLabelNumber} from './chart-options.js';
import type {ChartPlotGeometry} from './chart-plot.js';

interface Box {x: number; y: number; width: number; height: number}
interface Inset {left: number; top: number; right: number; bottom: number}

/** The chart types that draw comparisons. */
export const CHART_COMPARISON_TYPES: ReadonlySet<string> = new Set(['column', 'stacked-column', 'line', 'line-with-markers', 'area', 'stacked-area']);
/** The width of quadrant lines and of brackets, in reference pixels (1.5 points). */
export const CHART_OVERLAY_LINE_WIDTH = 2;
/** The arrowhead of a bracket: its length and its width, in line widths. */
export const CHART_COMPARISON_ARROW = {length: 5, width: 5} as const;

/** The quadrants of a scatter or bubble chart, placed. */
export interface ChartLayerQuadrants {
  x: number; y: number;
  /** The upright line, then the level one. */
  lines: {name: 'x' | 'y'; x1: number; y1: number; x2: number; y2: number}[];
  names: {index: number; text: string; box: Box; align: 'left' | 'right'}[];
  fontSize: number;
  strokeWidth: number;
}
/** One bracket: up from the first mark, across, and down to the second, with its label on the level part. */
export interface ChartLayerComparison {
  /** Its place in `chart.comparisons`. */
  index: number;
  from: string; to: string;
  /** What it compares, from 0: its series (the last one for a stack's total) and the later of its two categories. It comes with them (opf#250). */
  mark: {series: number; category: number};
  points: [number, number][];
  text: string;
  /** The label is the one computed from the data. */
  computed: boolean;
  box: Box;
  fontSize: number;
  strokeWidth: number;
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const finite = (value: unknown): number | undefined => typeof value === 'number' && Number.isFinite(value) ? value : undefined;
const nameOf = (value: unknown): string => value === null || value === undefined ? '' : String(value);
const typeOf = (chart: unknown): string => record(chart) && typeof chart.type === 'string' ? chart.type.trim().toLowerCase() : '';

/** The quadrants a chart states, or undefined for none and on a type that draws none. */
export function chartQuadrants(chart: unknown): {x?: number; y?: number; names: string[]} | undefined {
  if (!record(chart) || !record(chart.quadrants) || chartOptionTarget(chart.type)?.kind !== 'scatter') return undefined;
  const {x, y, names} = chart.quadrants;
  return {...(finite(x) === undefined ? {} : {x: x as number}), ...(finite(y) === undefined ? {} : {y: y as number}), names: Array.isArray(names) ? names.slice(0, 4).map(name => typeof name === 'string' ? name : '') : []};
}

/** The quadrant lines and names of a chart over its plot (`inset` from `box`). */
export function placeQuadrants(chart: unknown, axes: {category?: ChartValueAxis; value: ChartValueAxis}, box: Box, inset: Inset, geometry: Omit<ChartPlotGeometry, 'box'> & {measureBold?: (text: string, size: number) => number}): ChartLayerQuadrants | undefined {
  const quadrants = chartQuadrants(chart);
  if (!quadrants || !axes.category) return undefined;
  const plot = {x: box.x + inset.left, y: box.y + inset.top, width: box.width - inset.left - inset.right, height: box.height - inset.top - inset.bottom};
  if (!(plot.width > 1 && plot.height > 1)) return undefined;
  const middle = (axis: ChartValueAxis) => axis.log ? Math.sqrt(axis.min * axis.max) : (axis.min + axis.max) / 2, x = quadrants.x ?? middle(axes.category), y = quadrants.y ?? middle(axes.value);
  const px = plot.x + chartAxisFraction(x, axes.category) * plot.width, py = plot.y + chartAxisFraction(y, axes.value, true) * plot.height;
  const {scale} = geometry, fontSize = chartTextSize({width: box.width, height: box.height, scale, minFontSizePx: geometry.minFontSizePx}) * scale;
  const pad = fontSize * 0.6, height = fontSize * 1.5, measure = geometry.measureBold ?? geometry.measure;
  const names = quadrants.names.flatMap((text, index) => {
    if (!text.trim()) return [];
    const right = index % 2 === 1, low = index > 1, room = Math.max(0, (right ? plot.x + plot.width - px : px - plot.x) - 2 * pad), width = Math.min(room, measure(text, fontSize) + fontSize * 0.5);
    return width <= 0 ? [] : [{index, text, align: right ? 'right' as const : 'left' as const, box: {x: right ? plot.x + plot.width - pad - width : plot.x + pad, y: low ? plot.y + plot.height - pad * 0.5 - height : plot.y + pad * 0.5, width, height}}];
  });
  return {
    x, y, fontSize, strokeWidth: CHART_OVERLAY_LINE_WIDTH * scale, names,
    lines: [{name: 'x', x1: px, y1: plot.y, x2: px, y2: plot.y + plot.height}, {name: 'y', x1: plot.x, y1: py, x2: plot.x + plot.width, y2: py}],
  };
}

/**
 * How strongly the quadrant names are drawn in the text color: at three quarters, so they stay behind the labels of the points, or in full where
 * that misses 4.5:1 on the chart's surface or the surface is a picture or gradient (`varied`).
 */
export function quadrantNameOpacity(text: string, surface: string, varied: boolean): number {
  const part = (hex: string, at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  if (varied || !/^#[0-9a-f]{6}$/i.test(text) || !/^#[0-9a-f]{6}/i.test(surface)) return 1;
  const mixed = `#${[1, 3, 5].map(at => Math.round(part(text, at) * 0.75 + part(surface, at) * 0.25).toString(16).padStart(2, '0')).join('')}`;
  return (colorContrast(mixed, surface.slice(0, 7)) ?? 0) >= 4.5 ? 0.75 : 1;
}

/** One comparison as the chart states it, on the values it compares. */
interface Compared {index: number; from: number; to: number; series: number | undefined; start: number; end: number; text: string; computed: boolean}

/** The label of a change: "+63%" of the first value, or "+20" in the units of the data. */
export function comparisonText(from: number, to: number, as: unknown, format: string | undefined, language: string | undefined): string {
  const change = to - from, sign = change > 0 ? '+' : change < 0 ? '-' : '';
  if (as !== 'difference' && from > 0) {
    const percent = Math.abs(change / from) * 100, rounded = percent < 9.95 ? Math.round(percent * 10) / 10 : Math.round(percent);
    return `${rounded === 0 ? '' : sign}${formatChartLabelNumber(rounded, {language}, language)}%`;
  }
  const size = Number(Math.abs(change).toPrecision(12));
  return `${sign}${format ? formatDataNumber(size, format, language) : formatChartLabelNumber(size, {language}, language)}`;
}

/** The comparisons a chart can draw: the known names with a value at both ends. */
export function chartComparisons(chart: unknown, data: ResolvedChartData, language?: string): Compared[] {
  if (!record(chart) || !Array.isArray(chart.comparisons) || !data.ok || data.combo || !CHART_COMPARISON_TYPES.has(typeOf(chart))) return [];
  const stacked = typeOf(chart).startsWith('stacked-'), rows = data.rows.map(row => nameOf(row[0])), columns = data.columns.slice(1).map(String);
  return chart.comparisons.flatMap((entry: unknown, index): Compared[] => {
    if (!record(entry)) return [];
    const from = rows.indexOf(entry.from as string), to = rows.indexOf(entry.to as string), series = typeof entry.series === 'string' ? columns.indexOf(entry.series) : stacked && columns.length > 1 ? undefined : 0;
    if (from < 0 || to < 0 || from === to || series === -1) return [];
    const at = (row: number) => {
      const cells = (series === undefined ? columns.map((_, column) => column) : [series]).map(column => chartNumber(data.rows[row]?.[column + 1]));
      return cells.every(cell => cell === null) ? null : cells.reduce<number>((sum, cell) => sum + (cell ?? 0), 0);
    };
    const start = at(from), end = at(to);
    if (start === null || end === null) return [];
    const format = data.formats[(series ?? 0) + 1], own = typeof entry.label === 'string' && entry.label.trim() ? entry.label : undefined;
    return [{index, from, to, series, start, end, computed: own === undefined, text: own ?? comparisonText(start, end, entry.as, typeof format === 'string' && format !== '' ? format : undefined, language)}];
  });
}

/** The lanes of the brackets, the lowest first: a short bracket under a long one, and side by side where they do not meet. */
function lanesOf(list: readonly Compared[]): number[] {
  const lanes: Compared[][] = [], out = new Array<number>(list.length).fill(0), span = (entry: Compared): [number, number] => [Math.min(entry.from, entry.to), Math.max(entry.from, entry.to)];
  for (const position of list.map((_, n) => n).sort((a, b) => { const [p, q] = span(list[a]!), [r, s] = span(list[b]!); return q - p - (s - r) || a - b; })) {
    const [first, last] = span(list[position]!);
    let lane = lanes.findIndex(others => others.every(other => { const [p, q] = span(other); return last <= p || first >= q; }));
    if (lane < 0) lane = lanes.push([]) - 1;
    lanes[lane]!.push(list[position]!);
    out[position] = lane;
  }
  return out;
}

const labelFont = (chart: unknown, box: Box, geometry: Pick<ChartPlotGeometry, 'scale' | 'minFontSizePx'>): number => chartTextSize({width: box.width, height: box.height, scale: geometry.scale, minFontSizePx: geometry.minFontSizePx}) * geometry.scale;
const LANE = 2.4, PILL = 1.7;

/** The height above the plot that the brackets of a chart take, in slide pixels; 0 for a chart without any. */
export function comparisonsHeight(chart: unknown, data: ResolvedChartData, box: Box, geometry: Pick<ChartPlotGeometry, 'scale' | 'minFontSizePx'>): number {
  const list = chartComparisons(chart, data), height = list.length ? (Math.max(...lanesOf(list)) + 1) * LANE * labelFont(chart, box, geometry) : 0;
  // A chart too low for its brackets draws none, so its plot keeps at least three fifths of the height.
  return height <= box.height * 0.4 ? height : 0;
}

/** The brackets of a chart over its plot (`inset` from `box`), whose top already leaves them comparisonsHeight; `labeled` marks carry their value above. */
export function placeComparisons(chart: unknown, data: ResolvedChartData, axis: ChartValueAxis, box: Box, inset: Inset, geometry: Omit<ChartPlotGeometry, 'box'> & {measureBold?: (text: string, size: number) => number; labeled?: boolean}): ChartLayerComparison[] {
  const list = chartComparisons(chart, data, geometry.language);
  if (!list.length || !data.ok || !comparisonsHeight(chart, data, box, geometry)) return [];
  const plot = {x: box.x + inset.left, y: box.y + inset.top, width: box.width - inset.left - inset.right, height: box.height - inset.top - inset.bottom};
  if (!(plot.width > 1 && plot.height > 1)) return [];
  const type = typeOf(chart), stacked = type.startsWith('stacked-'), bars = type.endsWith('column'), rtl = geometry.direction === 'rtl', count = data.rows.length;
  const {scale} = geometry, fontSize = labelFont(chart, box, geometry), labelPx = chartLabelFontPx(chart, scale) ?? fontSize, measure = geometry.measureBold ?? geometry.measure;
  const columns = data.columns.length - 1, band = plot.width / count, grouping = chartBarGrouping(chart, stacked ? 'stacked' : 'clustered');
  const bar = chartBarGeometry(band, columns, grouping, chartBarGapWidth(chart, columns, grouping));
  const stacks = stacked ? stackCategoryValues(Array.from({length: columns}, (_, series) => ({values: data.rows.map(row => chartNumber(row[series + 1]))})), count, bars ? 'bar' : 'line', 'stacked') : undefined;
  const xOf = (row: number, series: number | undefined) => {
    const place = rtl ? count - 1 - row : row;
    return plot.x + place * band + (bars && !stacked && series !== undefined ? bar.offset + chartBarSeriesOffset(bar, series, columns, rtl) + bar.width / 2 : band / 2);
  };
  const yOf = (value: number) => plot.y + chartAxisFraction(Math.min(axis.max, Math.max(axis.min, value)), axis, true) * plot.height;
  // The top of everything a category draws, so no bracket ends inside a taller neighbor of its own category.
  const topOf = (row: number, series: number | undefined) => {
    const tops = stacks ? stacks.map(points => points[row]?.to ?? 0) : series === undefined || !bars ? [chartNumber(data.rows[row]?.[(series ?? 0) + 1]) ?? 0] : [chartNumber(data.rows[row]?.[series + 1]) ?? 0];
    return yOf(Math.max(0, ...tops));
  };
  // A legend asked for at the top stands between the plot and the brackets.
  const legend = record(chart) && chart.legend === 'top' ? fontSize * 1.5 + 10 * scale : 0;
  const lanes = lanesOf(list), clearance = geometry.labeled && !stacked ? labelPx * 1.5 : 0, gap = fontSize * 0.45;
  // The lanes stand right above the plot and the label of a mark that reaches its top.
  const floor = plot.y - (geometry.labeled && !stacked ? labelPx * 1.5 : 0) - fontSize * 0.3 - legend;
  return list.map((entry, position) => {
    const y = floor - (lanes[position]! + 0.5) * LANE * fontSize + fontSize * 0.2, x1 = xOf(entry.from, entry.series), x2 = xOf(entry.to, entry.series);
    const down = (row: number) => Math.max(y + fontSize * 0.8, topOf(row, entry.series) - clearance - gap);
    const width = Math.max(measure(entry.text, fontSize) + fontSize * 1.4, fontSize * 2.4), height = fontSize * PILL, middle = Math.min(box.x + box.width - width / 2, Math.max(box.x + width / 2, (x1 + x2) / 2));
    return {index: entry.index, from: nameOf(data.rows[entry.from]?.[0]), to: nameOf(data.rows[entry.to]?.[0]), mark: {series: entry.series ?? columns - 1, category: Math.max(entry.from, entry.to)}, points: [[x1, down(entry.from)], [x1, y], [x2, y], [x2, down(entry.to)]], text: entry.text, computed: entry.computed, fontSize, strokeWidth: CHART_OVERLAY_LINE_WIDTH * scale, box: {x: middle - width / 2, y: y - height / 2, width, height}};
  });
}
