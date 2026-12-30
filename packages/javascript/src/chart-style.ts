// OPF 0.40: the look of a chart's axes (`chart.axes`) and of its single series (`chart.series`).
//
// One resolution for every engine. The colors stay ColorRefs as written (each engine resolves them as it does a reference line's), sizes
// are in points for text and markers and in reference pixels for lines. A series' own color takes the place of its entry in `chart.colors`
// (chartSeriesColors), so palettes, legends, labels and contrast treat both alike. What a type cannot show is dropped here and reported by
// chartStyleAdaptations, which resolveChartOptions adds to its `chart-option-adapted` findings.

import type { ChartTrendline } from './chart-trendlines.js';
import { chartAxisLimits, chartSeriesEntries, type ChartAxisName } from './chart-series.js';

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const text = (value: unknown): value is string => typeof value === 'string' && value !== '';
const typeOf = (chart: unknown): string => record(chart) && typeof chart.type === 'string' ? chart.type.trim().toLowerCase() : '';

/** The width of a line series that states none, in reference pixels (2 points). */
export const CHART_SERIES_LINE_WIDTH = 8 / 3;
/** The width of the outline of a bar, area or bubble that has a stroke without a width, or no fill, in reference pixels (1.5 points). */
export const CHART_SERIES_OUTLINE_WIDTH = 2;
/** The width of gridlines and axis lines, in reference pixels (1 point). */
export const CHART_AXIS_LINE_WIDTH = 4 / 3;
/** The width of a point's marker, in points. */
export const CHART_MARKER_SIZE = 6;
/** The most numbers `axes.<axis>.step` may draw on an axis. */
export const CHART_AXIS_MAX_STEPS = 100;

/** A line as written: its parts, or false for `none`. A width of 0 is none too. */
export interface ChartLineStyle { color?: string; width?: number; dash?: string }

export interface ChartAxisStyle {
  gridlines?: ChartLineStyle | false;
  labels?: { fontSize?: number; color?: string } | false;
  step?: number;
  line?: ChartLineStyle | false;
}

/** How a series is drawn: `line` its points joined, `bar` and `area` filled shapes, `point` markers alone, `bubble` circles by size. */
export type ChartSeriesRole = 'bar' | 'line' | 'area' | 'point' | 'bubble';

export interface ChartSeriesStyle {
  role: ChartSeriesRole;
  /** The line of a line series, the outline of any other; false: none. */
  stroke?: ChartLineStyle | false;
  /** The first forecast row. */
  forecastFrom?: number;
  smooth?: true;
  marker?: { shape: 'none' | 'circle' | 'square' | 'diamond'; size?: number; fill?: string };
  /** `true` for a series without a fill (`fill: "none"`). A fill color is in {@link chartSeriesColors}. */
  hollow?: true;
  opacity?: number;
  dataLabels?: { fontSize?: number; color?: string; chip?: string };
  trendline?: ChartTrendline;
}

const lineStyle = (value: unknown): ChartLineStyle | false | undefined => {
  if (value === 'none') return false;
  if (typeof value === 'string') return { dash: value };
  if (!record(value)) return undefined;
  if (value.width === 0) return false;
  return { ...(text(value.color) ? { color: value.color } : {}), ...(positive(value.width) ? { width: value.width } : {}), ...(text(value.dash) ? { dash: value.dash } : {}) };
};

const CATEGORY = /^(?:(?:(?:100pct-)?stacked-)?(?:column|bar|area)|(?:(?:100pct-)?stacked-)?line(?:-with-markers)?|combo)$/;
const XY = /^(?:scatter(?:-straight-lines(?:-with-markers)?)?|bubble)$/;

/** Whether a chart type takes `axes` and `series` (OPF 0.40). */
export const chartTakesStyle = (type: unknown): boolean => typeof type === 'string' && (CATEGORY.test(type.trim().toLowerCase()) || XY.test(type.trim().toLowerCase()));

/** One axis's look, with what the chart cannot show left out; undefined where nothing is stated. */
export function chartAxisStyle(chart: unknown, axis: ChartAxisName): ChartAxisStyle | undefined {
  const type = typeOf(chart);
  if (!record(chart) || !record(chart.axes) || !record(chart.axes[axis]) || !chartTakesStyle(type) || (axis === 'secondary' && type !== 'combo')) return undefined;
  const { gridlines, labels, step, line } = chart.axes[axis] as Record<string, unknown>, grid = lineStyle(gridlines), own = lineStyle(line);
  return {
    ...(grid === undefined ? {} : { gridlines: grid }), ...(own === undefined ? {} : { line: own }),
    ...(labels === 'none' ? { labels: false as const } : record(labels) ? { labels: { ...(positive(labels.fontSize) ? { fontSize: labels.fontSize } : {}), ...(text(labels.color) ? { color: labels.color } : {}) } } : {}),
    ...(positive(step) && (axis !== 'category' || XY.test(type)) ? { step } : {}),
  };
}

// OPF 0.41: the types whose number axis can count in powers of ten: marks that stand on their own, not on one another.
const LOG = /^(?:column|bar|line(?:-with-markers)?)$/;
/** Whether a chart asks for an axis in powers of ten (`axes.<axis>.scale: "log"`) that its type can have. Its data decides the rest. */
export function chartAxisLogged(chart: unknown, axis: ChartAxisName): boolean {
  const type = typeOf(chart), stated = record(chart) && record(chart.axes) ? chart.axes[axis] : undefined;
  return record(stated) && stated.scale === 'log' && (XY.test(type) ? axis !== 'secondary' : LOG.test(type) && axis === 'value');
}

/** The size of an axis's labels in slide pixels: their own, or the chart text's (`fontPx`); 0 where the axis has none. `scale` is slide pixels per reference pixel. */
export function chartAxisFontPx(chart: unknown, axis: ChartAxisName, fontPx: number, scale: number): number {
  const labels = chartAxisStyle(chart, axis)?.labels;
  return labels === false ? 0 : labels?.fontSize === undefined ? fontPx : labels.fontSize * 4 / 3 * scale;
}

/** Whether a chart asks for its value axis: anything it draws there (gridlines, numbers, a line) is stated. */
export function chartValueAxisAsked(chart: unknown): boolean {
  const style = chartAxisStyle(chart, 'value');
  return chartAxisLogged(chart, 'value') || Boolean(style && (style.gridlines || style.labels || style.line || style.step !== undefined));
}

/** The axis over the data (`dataMin` to `dataMax`) in the steps the chart states; undefined without one, or for one that draws too many numbers. `fitted` is the axis chosen without a step, which says whether zero stays on it. */
export function chartSteppedAxis(chart: unknown, axis: ChartAxisName, fitted: { min: number; max: number }, dataMin: number, dataMax: number, percent = false): { min: number; max: number; step: number } | undefined {
  const stated = chartAxisStyle(chart, axis)?.step;
  if (stated === undefined) return undefined;
  const step = percent ? stated / 100 : stated, clean = (value: number): number => { const rounded = Number(value.toPrecision(12)); return Object.is(rounded, -0) ? 0 : rounded; };
  // The end stands on a number of the axis: the first at or past the data, so data that ends on one ends the axis. An end the author fixed
  // (`fitted` stands on it, unless it would cut off data) stays, and the numbers count from the start.
  const limits = percent ? {} : chartAxisLimits(chart, axis), from = limits.min === fitted.min ? limits.min : undefined, to = limits.max === fitted.max ? limits.max : undefined;
  const min = clean(from ?? (fitted.min === 0 ? 0 : Math.floor(dataMin / step + 1e-9) * step));
  const max = clean(to ?? Math.max(fitted.max === 0 ? 0 : from === undefined ? Math.ceil(dataMax / step - 1e-9) * step : from + Math.ceil((dataMax - from) / step - 1e-9) * step, min + step));
  if (percent) return (fitted.max - fitted.min) / step > CHART_AXIS_MAX_STEPS ? undefined : { min: fitted.min, max: fitted.max, step };
  return Number.isFinite(min) && Number.isFinite(max) && (max - min) / step <= CHART_AXIS_MAX_STEPS ? { min, max, step } : undefined;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Series

/** The entries of `chart.series` that name a series; the first of two for one series counts. */
const entriesOf = (chart: unknown): Record<string, unknown>[] => record(chart) && Array.isArray(chart.series) && chartTakesStyle(chart.type) ? chart.series.filter((entry, index, all): entry is Record<string, unknown> => record(entry) && text(entry.name) && all.findIndex(other => record(other) && other.name === entry.name) === index) : [];

// The names of the plotted series as the chart itself lists them; none for a dataset's columns.
function listedSeries(chart: Record<string, unknown>): string[] {
  const listed: unknown[] = record(chart.mapping) && Array.isArray(chart.mapping.series) ? chart.mapping.series : record(chart.data) && Array.isArray(chart.data.columns) ? chart.data.columns.slice(1) : [];
  return listed.flatMap(entry => text(entry) ? [entry] : record(entry) ? [entry.label, entry.name].filter(text).slice(0, 1) : []);
}

// The series a combo chart draws as lines, as resolveChartData picks them: the ones that say so, else the last one that is not a column; the first stays a column.
function comboLines(chart: Record<string, unknown>, names: readonly string[]): readonly string[] {
  const entries = chartSeriesEntries(chart), drawn = entries.filter(entry => entry.draw === 'line').map(entry => entry.name);
  if (!drawn.length) return names.filter(name => !entries.some(entry => entry.name === name && entry.draw === 'column')).slice(-1);
  return names.length && names.every(name => drawn.includes(name)) ? drawn.filter(name => name !== names[0]) : drawn;
}

/** How a chart draws the series of a data column. `names` are its plotted series, which a combo chart needs to know its last one. */
export function chartSeriesRole(chart: unknown, name: string, names?: readonly string[]): ChartSeriesRole {
  const type = typeOf(chart);
  if (type === 'combo' && record(chart)) return comboLines(chart, names ?? listedSeries(chart)).includes(name) ? 'line' : 'bar';
  if (type === 'bubble') return 'bubble';
  if (type === 'scatter') return 'point';
  return /line/.test(type) ? 'line' : /area/.test(type) ? 'area' : 'bar';
}

const colorOf = (entry: Record<string, unknown>, role: ChartSeriesRole): string | undefined => {
  if (role === 'line') return record(entry.stroke) && text(entry.stroke.color) ? entry.stroke.color : undefined;
  return text(entry.fill) && entry.fill !== 'none' ? entry.fill : undefined;
};

/**
 * The colors a chart states, by the position of its plotted series (`names`): the series' own (`series[].fill`, or a line's
 * `series[].stroke.color`), else its entry in `chart.colors`. Where no series has a color of its own, `chart.colors` as written. A chart
 * colored by category (`colorBy`) keeps its `colors`: they go by row.
 */
export function chartSeriesColors(chart: unknown, names: readonly string[]): unknown {
  const colors = record(chart) ? chart.colors : undefined;
  if (record(chart) && chart.colorBy === 'category' && names.length === 1) return colors;
  const own = new Map(entriesOf(chart).flatMap(entry => { const color = colorOf(entry, chartSeriesRole(chart, entry.name as string, names)); return color === undefined ? [] : [[entry.name as string, color] as const]; }));
  if (!own.size) return colors;
  const stated = Array.isArray(colors) ? colors : [];
  return Array.from({ length: Math.max(stated.length, names.length) }, (_, index) => own.get(names[index]!) ?? stated[index]);
}

/** Whether a series of the chart has a color of its own, so nothing derives an emphasis over it. */
export const chartStatesSeriesColor = (chart: unknown): boolean => entriesOf(chart).some(entry => colorOf(entry, chartSeriesRole(chart, entry.name as string)) !== undefined || entry.fill === 'none' || entry.forecastFrom !== undefined);

/** The names of the series that state data labels of their own. */
export const chartSeriesWithLabels = (chart: unknown): string[] => entriesOf(chart).filter(entry => record(entry.dataLabels)).map(entry => entry.name as string);

/**
 * The look of each plotted series (`names`, in order), or undefined for a series that states none; the whole is undefined where no
 * series does. `categories` are the row labels, which `forecastFrom` names.
 */
export function chartSeriesStyles(chart: unknown, names: readonly string[], categories: readonly unknown[]): (ChartSeriesStyle | undefined)[] | undefined {
  const entries = new Map(entriesOf(chart).map(entry => [entry.name as string, entry]));
  if (!names.some(name => entries.has(name))) return undefined;
  const type = typeOf(chart), rows = categories.map(value => value === null || value === undefined ? '' : String(value));
  return names.map(name => {
    const entry = entries.get(name);
    if (!entry) return undefined;
    const role = chartSeriesRole(chart, name, names), joined = role === 'line', stroke = lineStyle(entry.stroke), labels = entry.dataLabels;
    const from = text(entry.forecastFrom) && (joined || role === 'bar') ? rows.indexOf(entry.forecastFrom) : -1;
    const mark = typeof entry.marker === 'string' ? { shape: entry.marker } : record(entry.marker) ? entry.marker : undefined;
    const points = joined || role === 'point', trendline = trendlineOf(chart, type, entry.trendline);
    return {
      role,
      ...(trendline ? { trendline } : {}),
      ...(stroke === undefined || (role === 'point' && !/lines/.test(type)) ? {} : { stroke }),
      ...(from >= 0 ? { forecastFrom: from } : {}),
      ...(entry.curve === 'smooth' && joined ? { smooth: true as const } : {}),
      ...(mark && points ? { marker: { shape: (['none', 'square', 'diamond'].includes(mark.shape as string) ? mark.shape : 'circle') as 'circle', ...(positive(mark.size) ? { size: Math.round(mark.size) } : {}), ...(text(mark.fill) ? { fill: mark.fill } : {}) } } : {}),
      ...(entry.fill === 'none' && !points ? { hollow: true as const } : {}),
      ...(typeof entry.opacity === 'number' && entry.opacity >= 0 && entry.opacity < 1 ? { opacity: entry.opacity } : {}),
      ...(record(labels) ? { dataLabels: { ...(positive(labels.fontSize) ? { fontSize: labels.fontSize } : {}), ...(text(labels.color) ? { color: labels.color } : {}), ...(text(labels.chip) ? { chip: labels.chip } : {}) } } : {}),
    };
  });
}

const TRENDS: readonly string[] = ['linear', 'exponential', 'logarithmic', 'polynomial', 'power', 'moving-average'];
// OPF 0.41: the types whose series can take a trendline: marks that stand on their own, not on one another.
const TREND = /^(?:column|bar|line(?:-with-markers)?|area|combo)$/;
/** Whether the series of a chart can take a trendline of their own. */
export const chartTakesTrendline = (chart: unknown): boolean => record(chart) && takesTrendline(chart, typeOf(chart));
const takesTrendline = (chart: Record<string, unknown>, type: string): boolean => (TREND.test(type) || XY.test(type)) && !(type === 'combo' && record(chart.bars) && chart.bars.grouping === 'stacked');
function trendlineOf(chart: unknown, type: string, value: unknown): ChartTrendline | undefined {
  const stated = typeof value === 'string' ? { type: value } : value;
  if (!record(chart) || !record(stated) || !TRENDS.includes(stated.type as string) || !takesTrendline(chart, type)) return undefined;
  const kind = stated.type as ChartTrendline['type'], stroke = lineStyle((stated as { stroke?: unknown }).stroke), { order, period, forward, backward } = stated as Record<string, unknown>;
  return {
    type: kind, ...(kind === 'polynomial' ? { order: positive(order) ? Math.min(6, Math.max(2, Math.round(order))) : 2 } : {}), ...(kind === 'moving-average' ? { period: positive(period) ? Math.max(2, Math.round(period)) : 2 } : {}),
    ...(XY.test(type) && kind !== 'moving-average' ? { ...(positive(forward) ? { forward } : {}), ...(positive(backward) ? { backward } : {}) } : {}), ...(stroke === undefined ? {} : { stroke }),
  };
}

const AXIS_LOOKS = ['gridlines', 'labels', 'step', 'line', 'scale'], SERIES_LOOKS = ['trendline', 'stroke', 'forecastFrom', 'curve', 'marker', 'fill', 'opacity', 'dataLabels'];
/** What of `axes` and `series` a chart's type cannot show: the option and why, for the `chart-option-adapted` finding. */
export function chartStyleAdaptations(chart: unknown): { option: string; message: string }[] {
  if (!record(chart)) return [];
  const type = typeOf(chart), out: { option: string; message: string }[] = [], say = (option: string, message: string) => { out.push({ option, message }); };
  // A title, the ends of an axis, and which series a combo chart draws as lines are chart options of their own (resolveChartOptions).
  const axes = record(chart.axes) ? chart.axes : {}, looks = (value: unknown, keys: readonly string[]) => record(value) ? keys.filter(key => value[key] !== undefined) : [];
  if (!chartTakesStyle(type)) {
    const only = 'the column, bar, line, area, combo, scatter and bubble types do';
    for (const [name, axis] of Object.entries(axes)) for (const key of looks(axis, AXIS_LOOKS)) say(`axes.${name}.${key}`, `A '${type}' chart takes no axis looks (${only}); ${key} is ignored.`);
    if (Array.isArray(chart.series)) chart.series.forEach((entry, index) => { for (const key of looks(entry, SERIES_LOOKS)) say(`series.${index}.${key}`, `A '${type}' chart takes no series looks (${only}); ${key} is ignored.`); });
    return out;
  }
  for (const [name, axis] of Object.entries(axes)) if (record(axis) && axis.scale === 'log') {
    if (!chartAxisLogged(chart, name as ChartAxisName)) say(`axes.${name}.scale`, name === 'category' ? `The category axis of a '${type}' chart carries names, not numbers; axes.category.scale is ignored.` : `The ${name} axis of a '${type}' chart cannot count in powers of ten (the column, bar, line, scatter and bubble types can); scale is ignored.`);
    else if (axis.step !== undefined) say(`axes.${name}.step`, 'An axis with scale "log" counts in powers of ten; step is ignored.');
  }
  if (record(chart.axes)) {
    const second = looks(axes.secondary, AXIS_LOOKS);
    if (type !== 'combo') for (const key of second) say(`axes.secondary.${key}`, `Only a 'combo' chart has a second value axis; ${key} is ignored on a '${type}' chart.`);
    else if (!chartSeriesEntries(chart).some(entry => entry.axis === 'secondary')) for (const key of second) say(`axes.secondary.${key}`, `This combo chart plots no series on a secondary axis (no entry of series has axis "secondary"); ${key} is ignored.`);
    if (record(chart.axes.category) && chart.axes.category.step !== undefined && !XY.test(type)) say('axes.category.step', `The category axis of a '${type}' chart carries names, not numbers; axes.category.step is ignored.`);
  }
  if (Array.isArray(chart.series)) chart.series.forEach((entry, index) => {
    if (!record(entry) || !text(entry.name)) return;
    const role = chartSeriesRole(chart, entry.name), at = (key: string) => `series.${index}.${key}`, joined = role === 'line', named = `the series '${entry.name}'`;
    if (entry.curve === 'smooth' && !joined) say(at('curve'), `Only a series drawn as a line can be smooth; curve is ignored on ${named}.`);
    if (entry.trendline !== undefined) {
      const trend = record(entry.trendline) ? entry.trendline : {};
      if (!takesTrendline(chart, type)) say(at('trendline'), `A trendline needs series that do not stand on one another (column, bar, line, area, combo, scatter and bubble charts); it is ignored on ${named}.`);
      else if (!XY.test(type)) for (const key of ['forward', 'backward']) if (trend[key] !== undefined) say(at(`trendline.${key}`), `Only scatter and bubble charts have an axis a trendline can run on along; ${key} is ignored on ${named}.`);
    }
    if (entry.forecastFrom !== undefined && !joined && role !== 'bar') say(at('forecastFrom'), `Only line and bar series over categories draw a forecast part; forecastFrom is ignored on ${named}.`);
    if (entry.marker !== undefined && !joined && role !== 'point') say(at('marker'), `Only line and scatter series have markers; marker is ignored on ${named}.`);
    if (entry.fill !== undefined && joined) say(at('fill'), `A line has no fill: set the color of ${named} with stroke.color.`);
    if (entry.fill === 'none' && role === 'point') say(at('fill'), `The points of a scatter chart need a fill; ${named} keeps its color.`);
    if (entry.stroke !== undefined && role === 'point' && !/lines/.test(type)) say(at('stroke'), `A '${type}' chart draws no lines between its points; stroke is ignored on ${named}.`);
  });
  return out;
}
