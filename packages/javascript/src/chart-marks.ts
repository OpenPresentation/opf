// LH-107 to LH-110, LH-125: the chart follow-ups from the Claude Design chart comparison (layout harvest chart corpus s09, s13, s14, s16, s17,
// s18, s24). Composition decides them with the rest of the chart layer (chart-layer.ts), so the preview (opf-render) and the PPTX export
// (opf-pptx) draw the same chart:
//
//   waterfall roles (LH-107)   a waterfall's bars by role: the totals (the last bar when it is the sum before it, and the first bar it
//                              starts from) in the strong color, the gains in the accent, the losses in the context gray, each bar
//                              with its signed value (+9.3, −7.4; a total unsigned) and the value axis dropped; dashed connectors.
//   value list (LH-108)        a pie or one-series doughnut of two to eight categories in a box wide enough draws a value list beside it
//                              (swatch, category, value right-aligned, the focused rows bold) instead of slice labels or a legend.
//   stacked values (LH-109)    a stacked column or area chart draws each segment's value inside it when it fits, and names its series
//                              beside the last column or band (swatch and name) instead of a legend.
//   stacked bars (LH-125)      a horizontal stacked bar chart does the same: values inside its segments, its series named in a row above
//                              the plot, each name where its segment starts in the first bar. A stacked area runs edge to edge, with
//                              its first and last values inside the band at the plot's edges. A doughnut prints the value of the one
//                              slice the title names in its hole.
//   explicit references       numeric values and independent strokes authored in chart.referenceLines.
//
// An explicit option wins: `dataLabels` and `legend` keep the chart as authored (no default labels, no list, no names), `colors` keeps
// a waterfall's palette positions. PPTX import does not write these defaults back as options.
import { chartAxisTitle } from './chart-series.js';
import {chartAxisScale, chartTextSize, stackCategoryValues, waterfallSteps, type ChartValueAxis} from './chart-axis.js';
import {chartNumber, numberFormatError, resolveChartData, type ResolvedChartData} from './chart-data.js';
import {hasNumberFormatSections} from './variables.js';
import type {ChartLayerFocus} from './chart-focus.js';
import type {ChartLayerRows} from './chart-rows.js';
import {chartBarGeometry, chartValueAxisHidden, columnGroups, columnValueLabel, valueLabel, type ChartLayer, type ChartLayerGeometry, type ChartLayerHeader, type ChartLayerSlices, type ChartPlotInset} from './chart-layer.js';
import type {ChartAxisName} from './chart-series.js';
import {chartAxisStyle} from './chart-style.js';
import {chartBarGapWidth, chartLabelFontPx, chartSliceForm, chartSliceRadius} from './chart-form.js';
import {chartLabelText, chartOptionTarget, formatChartLabelPercent, resolveChartOptions, type ChartLabelContent} from './chart-options.js';
import {groupsAxisTicks} from './number-grouping.js';
import {BREAKABLE, categoryLabelLines, categoryLabelWidth, chartPlotInset, tickLabel, type ChartPlotGeometry} from './chart-plot.js';

interface Box { x: number; y: number; width: number; height: number }

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const label = (value: unknown): string => value === null || value === undefined ? '' : String(value).replace(/[\r\n]+/g, ' ').trim();
const nonBlank = (value: unknown): string | undefined => typeof value === 'string' && value.trim() ? value.trim() : undefined;
const typeOf = (chart: unknown): string => record(chart) && typeof chart.type === 'string' ? chart.type.trim().toLowerCase() : '';
const usable = (box: Box, scale: number) => [box.x, box.y, box.width, box.height, scale].every(Number.isFinite) && box.width > 0 && box.height > 0 && scale > 0;

/** The lengths the preview draws chart text with, for a chart box. */
function metrics(box: Box, scale: number, minFontSizePx: number | undefined) {
  const fontPx = chartTextSize({width: box.width, height: box.height, scale, minFontSizePx}) * scale;
  return {fontPx, pad: 10 * scale, lineHeight: fontPx * 1.5, textHeight: fontPx * 1.22};
}

/** A caption-only header row (LH-81's metrics): the caption bold at the start of one row above the plot. */
function captionHeader(text: string, geometry: ChartLayerGeometry): ChartLayerHeader {
  const {box, scale} = geometry, {fontPx, pad, lineHeight} = metrics(box, scale, geometry.minFontSizePx);
  const width = Math.min(Math.max(1, box.width - 2 * pad), geometry.measure(text, fontPx, 700));
  const x = geometry.direction === 'rtl' ? box.x + box.width - pad - width : box.x + pad;
  return {caption: {text, box: {x, y: box.y + pad, width, height: lineHeight}}, height: pad + lineHeight};
}

// ---------------------------------------------------------------------------------------------------------------------------------
// LH-107: waterfall roles

/** LH-107: the role of a waterfall bar. */
export type WaterfallRole = 'total' | 'increase' | 'decrease';

/** LH-107: how a waterfall is drawn. */
export interface ChartLayerWaterfall {
  /** The role of each row's bar; null for a row without a value. */
  roles: (WaterfallRole | null)[];
  /** True when every bar carries its signed value by default (the chart has no `dataLabels`, and the labels fit). */
  labels: boolean;
  /** False when the value axis is dropped: the labels carry the values (the chart has no value axis title). */
  valueAxis: boolean;
  /** True when the bars take the role colors (core `chartWaterfallColors`); a chart with `colors` keeps its palette positions. */
  colors: boolean;
}

/**
 * LH-107: the role of each bar of a waterfall's values (core `waterfallSteps`): a total (LH-59: the last value when it equals the sum
 * before it), an increase or a decrease. When the last bar is a total, the first bar is the opening total it runs from (a bar from zero,
 * "2024 profit"), and takes the total's role too.
 */
export function waterfallRoles(values: readonly (number | null)[]): (WaterfallRole | null)[] {
  const roles: (WaterfallRole | null)[] = values.map(() => null);
  let steps: ReturnType<typeof waterfallSteps>;
  try { steps = waterfallSteps(values); } catch { return roles; }
  for (const step of steps) roles[step.index] = step.total ? 'total' : step.value < 0 ? 'decrease' : 'increase';
  if (steps.length > 2 && steps.at(-1)!.total) roles[steps[0]!.index] = 'total';
  return roles;
}

/**
 * LH-107: a waterfall bar's default label: a total as its value, a step signed (+9.3, −7.4 with U+2212), in the column's format. A column
 * format with `;` sections (`+0.0;(0.0)`) carries its own signs, so every bar, step or total, is that format's section for its value and
 * no sign is added. LH-153: with
 * `group` (the column has no format and groups its thousands, `columnGroups`) a whole number of four digits or more is grouped by the language.
 */
export function waterfallLabelText(value: number, format: string | undefined, role: WaterfallRole | null, group?: {language?: string}, language = group?.language): string {
  if (role === 'total' || value === 0 || hasNumberFormatSections(format)) return valueLabel(value, format, group, language);
  return `${value > 0 ? '+' : '−'}${valueLabel(Math.abs(value), format, group, language)}`;
}

/**
 * LH-107: the number format a native waterfall label shows a step with: the column's format (its first section; General without one)
 * after a `+` for a gain and a U+2212 minus for a loss, as `waterfallLabelText` prints it. A total keeps the column's own format.
 */
export function waterfallSignedFormat(format: string | undefined): string {
  // A format with sections carries its own signs (waterfallLabelText): the native labels use it as written.
  if (hasNumberFormatSections(format)) return format!;
  const first = (format && format.trim() ? format : 'General').split(';')[0]!;
  return `"+"${first};"−"${first};${first}`;
}

/**
 * LH-107: the waterfall treatment of a chart (`chart` the drawn chart, `data` its resolved data: categories and one value column, or a lone value column), with the caption
 * header the dropped value axis leaves: the column's name (or the value axis title) above the plot. The labels are the default unless
 * `dataLabels` is set, and are kept only when the widest fits its category band (the bars stand 1.5 bands apart); the value axis goes
 * with default labels unless it has a title.
 */
export function chartWaterfall(chart: unknown, data: ResolvedChartData, geometry: ChartLayerGeometry): {waterfall: ChartLayerWaterfall; header?: ChartLayerHeader} | undefined {
  if (!record(chart) || !data.ok || typeOf(chart) !== 'waterfall' || data.columns.length > 2 || !data.rows.length) return undefined;
  // A lone value column has no categories (the rows are numbered); otherwise the categories come first.
  const column = data.columns.length === 1 ? 0 : 1;
  const values = data.rows.map(row => chartNumber(row[column]));
  const roles = waterfallRoles(values);
  if (!roles.some(Boolean)) return undefined;
  const {box, scale} = geometry;
  const format = typeof data.formats[column] === 'string' && data.formats[column] !== '' ? data.formats[column] : undefined;
  let labels = chart.dataLabels === undefined;
  if (labels && usable(box, scale)) {
    const {fontPx, pad} = metrics(box, scale, geometry.minFontSizePx);
    const band = Math.max(1, box.width - 2 * pad) / data.rows.length;
    const group = columnGroups(data, column) ? {language: geometry.language} : undefined;
    const widest = Math.max(0, ...values.map((value, index) => value === null ? 0 : geometry.measure(waterfallLabelText(value, format, roles[index]!, group, geometry.language), fontPx, roles[index] === 'total' ? 700 : 400)));
    if (widest + fontPx * 0.25 > band) labels = false;
  }
  const titled = chartAxisTitle(chart, 'value') !== undefined;
  const valueAxis = !labels || titled;
  const waterfall: ChartLayerWaterfall = {roles, labels, valueAxis, colors: chart.colors === undefined};
  const caption = valueAxis || geometry.captioned || !usable(box, scale) ? undefined : chartAxisTitle(chart, 'value') ?? (label(data.columns[column]) || undefined);
  return {waterfall, ...(caption ? {header: captionHeader(caption, geometry)} : {})};
}

// ---------------------------------------------------------------------------------------------------------------------------------
// LH-108: the value list beside a pie

/** LH-108: a pie or doughnut draws a value list of at most this many categories. */
export const CHART_VALUE_LIST_MAX_ROWS = 8;
/** LH-108: a slice under this share of the total cannot hold its name; the list may then take the pie down to 80% of its radius. */
export const CHART_VALUE_LIST_SMALL_SLICE = 0.1;

/** LH-108: one row of the value list: its category, the value as the column's format prints it, and the row's box (slide pixels). */
export interface ChartValueListRow { row: number; name: string; value: string; bold?: boolean; box: Box }

/**
 * LH-125: a doughnut with one focused slice prints that slice's value in its hole, large and bold in the slice's color, with the slice's
 * category under it in the chart text size (absent when the name does not fit the hole). Boxes are slide pixels, centered in the hole.
 */
export interface ChartValueListHole {
  /** The focused slice's row. */
  row: number;
  value: {text: string; box: Box; /** The text size in slide pixels. */ size: number};
  name?: {text: string; box: Box};
}

/** LH-108: the value list beside a pie or one-series doughnut. Boxes are slide pixels. */
export interface ChartLayerValueList {
  /** The square the pie (or doughnut) fills. */
  pie: Box;
  /** LH-125: the focused slice's value in a doughnut's hole. */
  hole?: ChartValueListHole;
  /** The values' unit above the value column (the value column's name or the value axis title), at the end of the list's first line. */
  header?: {text: string; box: Box};
  rows: ChartValueListRow[];
  /** The swatch side and the space after it. */
  swatch: number;
  gap: number;
}

/**
 * LH-108: the value list of a pie or one-series doughnut (the drawn type) without `legend` or `dataLabels`, or undefined when its slice
 * labels (LH-105) or legend read better. The list is one row per category with a value (two to eight): a swatch in the slice's color,
 * the category, and its value right-aligned in the column's number format; the rows the title names (`focus`, LH-105) are bold. It takes
 * the end of the chart box (the start right to left), 45% of it or what its text needs, the pie the rest, two text sizes apart; the rows
 * are up to 2.4 lines apart and at least 1.25. It is drawn only when the pie keeps the radius it has alone in the box (90% of half the
 * shorter side), or 80% of it when a slice is under 10% of the total or the slice names do not all sit inside their slices (`slices`):
 * then the names would sit outside the pie or in a legend anyway.
 */
export function chartValueList(chart: unknown, data: ResolvedChartData, geometry: ChartLayerGeometry, options: {focus?: ChartLayerFocus; slices?: ChartLayerSlices} = {}): ChartLayerValueList | undefined {
  if (!record(chart) || !data.ok || data.columns.length !== 2) return undefined;
  const type = typeOf(chart);
  if ((type !== 'pie' && type !== 'doughnut') || chart.legend !== undefined || chart.dataLabels !== undefined) return undefined;
  const {box, scale} = geometry;
  if (!usable(box, scale)) return undefined;
  const values = data.rows.map(row => chartNumber(row[1]));
  const shown = values.flatMap((value, row) => value !== null && value > 0 ? [{row, value}] : []);
  if (shown.length < 2 || shown.length > CHART_VALUE_LIST_MAX_ROWS) return undefined;
  const total = shown.reduce((sum, entry) => sum + entry.value, 0);
  if (!(total > 0) || !Number.isFinite(total)) return undefined;
  const {fontPx, pad, lineHeight} = metrics(box, scale, geometry.minFontSizePx);
  const bold = new Set(options.focus?.categories ?? []);
  const entries = shown.map(({row, value}) => ({row, name: label(data.rows[row]![0]), value: columnValueLabel(data, 1, value, geometry.language), bold: bold.has(row)}));
  const width = (text: string, heavy: boolean) => geometry.measure(text, fontPx, heavy ? 700 : 400);
  const swatch = Math.round(fontPx * 0.75 * 100) / 100, gap = fontPx * 0.5;
  const needed = swatch + gap + Math.max(...entries.map(entry => width(entry.name, entry.bold))) + 2 * fontPx + Math.max(...entries.map(entry => width(entry.value, entry.bold)));
  const area = {x: box.x + pad, y: box.y + pad, width: Math.max(1, box.width - 2 * pad), height: Math.max(1, box.height - 2 * pad)};
  const listWidth = Math.max(needed, Math.min(area.width * 0.45, needed * 1.5)), between = 2 * fontPx;
  const pieWidth = area.width - listWidth - between;
  if (pieWidth <= 0) return undefined;
  const header = chartAxisTitle(chart, 'value') ?? (label(data.columns[1]) || undefined);
  const headerHeight = header ? lineHeight : 0;
  const pitch = Math.min(lineHeight * 2.4, (area.height - headerHeight) / entries.length);
  if (pitch < lineHeight * 1.25) return undefined;
  // The pie keeps its radius beside the list; a slice too small for its name (or names that leave the pie) allows 80% of it.
  const alone = Math.min(area.width, area.height) / 2 * 0.9, radius = Math.min(pieWidth, area.height) / 2 * 0.9;
  const crowded = shown.some(entry => entry.value / total < CHART_VALUE_LIST_SMALL_SLICE) || !options.slices || options.slices.labels.some(entry => entry.position === 'outside');
  if (radius < alone * (crowded ? 0.8 : 1) - 0.5) return undefined;
  const rtl = geometry.direction === 'rtl';
  const mirror = (part: Box): Box => rtl ? {...part, x: box.x + box.width - (part.x - box.x) - part.width} : part;
  // 0.35.2 (A12, C11): a pie bound by the box's height stood in the middle of its share of a wide box, the list pinned to the box's end
  // a quarter of the slide away. The pie and its list are one group: the list stands `between` from the pie and the group is centered in
  // the box (a pie that fills its share is placed as before).
  const offset = Math.max(0, (pieWidth - 2 * radius) / 2);
  const pie = mirror({x: area.x + offset, y: area.y + area.height / 2 - radius, width: 2 * radius, height: 2 * radius});
  const form = chartSliceForm(chart, data.rows, data.columns.length - 1);
  const listX = area.x + offset + 2 * radius + between, listHeight = headerHeight + entries.length * pitch, top = area.y + (area.height - listHeight) / 2;
  const hole = type === 'doughnut' ? doughnutHole(pie, chartSliceRadius(radius, form) * form.hole, entries, options.focus?.categories ?? [], {fontPx, textHeight: metrics(box, scale, geometry.minFontSizePx).textHeight, measure: geometry.measure}) : undefined;
  return {
    pie,
    ...(hole ? {hole} : {}),
    ...(header ? {header: {text: header, box: mirror({x: listX, y: top, width: listWidth, height: lineHeight})}} : {}),
    rows: entries.map((entry, index) => ({row: entry.row, name: entry.name, value: entry.value, ...(entry.bold ? {bold: true} : {}),
      box: mirror({x: listX, y: top + headerHeight + index * pitch, width: listWidth, height: pitch})})),
    swatch, gap,
  };
}

/** LH-182: a doughnut's square and its hole, in slide pixels. */
export interface ChartLayerDoughnut {
  /** The square the doughnut fills (its outer diameter): the preview draws it there and the PPTX export pins the plot area to it. */
  pie: Box;
  /** The hole, half the doughnut's radius (`c:holeSize` 50), which both engines fill with the surface the chart stands on. */
  hole: {cx: number; cy: number; r: number};
  /**
   * The explicit data labels do not fit the ring (a doughnut has no outside position, so a label sits inside its slice): both engines draw
   * `content` instead (the authored content without the category, or no labels when even that does not fit); `from` is the authored content.
   */
  labels?: {content: ChartLabelContent[] | null; from: ChartLabelContent[]};
}

/**
 * LH-182: where a doughnut (the drawn type: a doughnut, or nested rings of a pie or doughnut of several series) is drawn, so its hole can
 * be filled with the surface the chart stands on (`surface`): a deck watermark or a background motif behind the chart otherwise shows
 * through the hole, and only in the hole. With a value list (LH-108) the doughnut fills the list's square. Otherwise the square is the
 * preview's: the box less its padding, header and category legend (at its explicit position, otherwise the end; none when the slices
 * carry their names, LH-105), 90% of half the shorter side. Explicit inside-ring labels keep the same plot and a filled hole.
 */
export function chartDoughnut(chart: unknown, data: ResolvedChartData, geometry: ChartLayerGeometry, layer: ChartLayer | undefined): ChartLayerDoughnut | undefined {
  if (!record(chart) || !data.ok || data.columns.length < 2 || !data.rows.length) return undefined;
  if (typeOf(chart) !== 'doughnut') return undefined;
  const form = chartSliceForm(chart, data.rows, data.columns.length - 1);
  const of = (pie: Box): ChartLayerDoughnut => {
    const doughnut: ChartLayerDoughnut = {pie, hole: {cx: pie.x + pie.width / 2, cy: pie.y + pie.height / 2, r: chartSliceRadius(pie.width / 2, form) * form.hole}};
    const labels = doughnutLabelFit(chart, data, geometry, pie);
    return labels ? {...doughnut, labels} : doughnut;
  };
  if (layer?.valueList) return of(layer.valueList.pie);
  const pie = chartCircleSquare(chart, data, geometry, layer);
  return pie && of(pie);
}

/**
 * A doughnut's authored data labels sit inside their slices (the type has no outside position, in PowerPoint either), centered in the ring at
 * the slice's middle. A label whose box leaves its slice spills onto the neighboring slice or the background, where its text color (chosen
 * for the slice) can be unreadable: a label is never clipped. When any slice's label does not fit, every label drops its category (a legend
 * names the slices); when the value and percent still do not fit, there are no labels. One slice decides, so the labels look alike.
 */
function doughnutLabelFit(chart: unknown, data: ResolvedChartData, geometry: ChartLayerGeometry, pie: Box): ChartLayerDoughnut['labels'] {
  if (!data.ok || data.columns.length !== 2 || !usable(geometry.box, geometry.scale)) return undefined;
  const options = resolveChartOptions(chart, chartOptionTarget('doughnut'));
  const authored = options.dataLabels?.content;
  if (!options.dataLabels || !authored?.length) return undefined;
  const values = data.rows.map(row => chartNumber(row[1]));
  const total = values.reduce<number>((sum, value) => sum + (value !== null && value > 0 ? value : 0), 0);
  if (total <= 0) return undefined;
  // OPF 0.40: labels around the ring need no room inside it.
  if (options.dataLabels.position === 'outside-end') return undefined;
  const text = metrics(geometry.box, geometry.scale, geometry.minFontSizePx), fontPx = chartLabelFontPx(chart, geometry.scale) ?? text.fontPx, textHeight = text.textHeight * fontPx / text.fontPx;
  const format = typeof data.formats[1] === 'string' && !numberFormatError(data.formats[1]) ? data.formats[1] : undefined;
  const group = columnGroups(data, 1) ? {language: geometry.language} : undefined;
  const form = chartSliceForm(chart, data.rows, data.columns.length - 1), radius = chartSliceRadius(pie.width / 2, form), inner = radius * form.hole, middle = (radius + inner) / 2, cx = pie.x + pie.width / 2, cy = pie.y + pie.height / 2;
  const fits = (content: readonly ChartLabelContent[]): boolean => {
    let start = (form.startAngle - 90) * Math.PI / 180;
    return values.every((value, index) => {
      if (value === null || value <= 0) return true;
      const delta = value / total * Math.PI * 2, mid = start + delta / 2;
      start += delta;
      const text = chartLabelText({category: label(data.rows[index]?.[0]), value: valueLabel(value, format, group, geometry.language), percent: formatChartLabelPercent(value / total, geometry.language)}, content, options.dataLabels?.separator);
      if (!text) return true;
      const halfWidth = (geometry.measure(text, fontPx, 400) + fontPx * 0.5) / 2, halfHeight = textHeight / 2;
      const x = cx + middle * Math.cos(mid), y = cy + middle * Math.sin(mid);
      return [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([sx, sy]) => {
        const dx = x + sx! * halfWidth - cx, dy = y + sy! * halfHeight - cy, distance = Math.hypot(dx, dy);
        if (distance < inner - 1 || distance > radius + 1) return false;
        if (delta >= Math.PI * 2 - 1e-9) return true;
        // The corner's angle against the slice's: measured from the slice's middle, within half its sweep.
        let away = Math.atan2(dy, dx) - mid;
        while (away > Math.PI) away -= Math.PI * 2;
        while (away < -Math.PI) away += Math.PI * 2;
        return Math.abs(away) <= delta / 2 + 1e-9;
      });
    });
  };
  if (fits(authored)) return undefined;
  const without = authored.filter(part => part !== 'category');
  if (without.length && without.length < authored.length && fits(without)) return {content: without, from: [...authored]};
  return {content: null, from: [...authored]};
}

/**
 * The square a pie or doughnut is drawn in when composition pins no plot for it, as the preview lays it out (charts.js renderCircularChart):
 * the area the header, the legend and the padding leave, and a circle of 0.9 of its half side, or (a pie with names outside its slices,
 * LH-105) of the half side less the room the widest outside name takes. Undefined for a pie with outside data labels of the author's (their
 * text is the preview's own) or an unusable box. SH-25 pins a chart point's plot to it, so an anchored overlay never moves the chart.
 * opf#1430: with `labels`, a pie with outside data labels of the author's has its square too: the half side less the room the widest label
 * takes (the preview's charts.js outsideLabelReserve), each slice's label text as the preview writes it (the PPTX export pins its plot there).
 */
export function chartCircleSquare(chart: unknown, data: ResolvedChartData, geometry: ChartLayerGeometry, layer: ChartLayer | undefined, {labels = false}: {labels?: boolean} = {}): Box | undefined {
  if (!record(chart) || !data.ok || data.columns.length < 2 || !data.rows.length) return undefined;
  const {box, scale} = geometry;
  if (!usable(box, scale)) return undefined;
  const options = resolveChartOptions(chart, chartOptionTarget(typeOf(chart)));
  const {fontPx, pad, lineHeight} = metrics(box, scale, geometry.minFontSizePx);
  const square = (area: Box, radius: number): Box => { const cx = area.x + area.width / 2, cy = area.y + area.height / 2; return {x: cx - radius, y: cy - radius, width: 2 * radius, height: 2 * radius}; };
  // A pie's outside names take room around it; outside data labels of the author's are the preview's text, measured only with `labels`.
  const pie = typeOf(chart) === 'pie';
  // OPF 0.40: a doughnut of one ring takes labels around it too.
  const ring = typeOf(chart) === 'doughnut' && data.columns.length === 2;
  const outsideLabels = options.dataLabels && ((pie && (options.dataLabels.position ?? 'outside-end') === 'outside-end') || (ring && options.dataLabels.position === 'outside-end'));
  if (outsideLabels && pie && !labels) return undefined;
  const outside = outsideLabels ? pieLabelTexts(data, options.dataLabels!, geometry.language)
    : pie && !options.dataLabels && layer?.slices ? layer.slices.labels.filter(entry => entry.position === 'outside').map(entry => label(data.rows[entry.row]?.[0])) : [];
  const labelPx = outsideLabels ? chartLabelFontPx(chart, scale) ?? fontPx : fontPx;
  const radiusIn = (area: Box) => outside.length
    ? Math.max(1, Math.min(area.width / 2 - (Math.max(0, ...outside.map(text => geometry.measure(text, labelPx, 400) + labelPx * 0.5)) + labelPx * 0.25), area.height / 2 - (lineHeight * labelPx / fontPx + labelPx * 0.25)))
    : Math.max(1, Math.min(area.width, area.height) / 2 * 0.9);
  if (options.active || layer?.header) {
    // RR-35's explicit legend is carved from the chart before the circular plot. Keep the preview's existing geometry;
    // data labels on a doughnut are inside its rings and require no outside reserve. Axis titles are unsupported and already adapted.
    let outer = layer?.header ? {...box, y: box.y + layer.header.height, height: Math.max(1, box.height - layer.header.height)} : box;
    const names = data.rows.map(row => row[0] === null || row[0] === undefined ? '' : String(row[0]));
    const measure = (name: string) => geometry.measure(name, fontPx, 400);
    const sideWidth = () => Math.min(outer.width * 0.45, fontPx + Math.max(0, ...names.map(measure)) + fontPx * 0.5);
    let managed = Boolean(layer?.header?.legend || layer?.slices);
    const position = options.legend;
    if (position !== undefined) {
      managed = true;
      if (position === 'left' || position === 'right') {
        const reserve = sideWidth() + pad;
        outer = {...outer, x: position === 'left' ? outer.x + reserve : outer.x, width: Math.max(1, outer.width - reserve)};
      } else if (position === 'top' || position === 'bottom') {
        const available = Math.max(1, outer.width - 2 * pad), spacing = fontPx * 0.8;
        const rows: number[] = [];
        for (const name of names) {
          const width = Math.min(available, fontPx + measure(name) + spacing), last = rows.length - 1;
          if (last >= 0 && rows[last]! + width <= available + 0.01) rows[last]! += width;
          else rows.push(width);
        }
        const reserve = rows.length * lineHeight + pad;
        outer = {...outer, y: position === 'top' ? outer.y + reserve : outer.y, height: Math.max(1, outer.height - reserve)};
      }
    }
    const legend = managed ? 0 : sideWidth() + pad;
    const area = {x: outer.x + pad, y: outer.y + pad, width: Math.max(1, outer.width - 2 * pad - legend), height: Math.max(1, outer.height - 2 * pad)};
    return square(area, radiusIn(area));
  }
  // The preview's side legend (charts.js legendEntries): one entry per category, a swatch, a gap and the longest name, at most 45% of the box.
  const names = data.rows.map(row => label(row[0]));
  const legend = layer?.slices ? 0 : Math.min(box.width * 0.45, fontPx * 0.6 + fontPx * 0.4 + Math.max(0, ...names.map(name => geometry.measure(name, fontPx, 400))) + fontPx * 0.5) + pad;
  const area = {x: box.x + pad, y: box.y + pad, width: Math.max(1, box.width - 2 * pad - legend), height: Math.max(1, box.height - 2 * pad)};
  return square(area, radiusIn(area));
}

/**
 * opf#1430: each slice's data label text as the preview writes it (charts.js renderCircularChart, labelString): the raw category name, the
 * signed value in the column's format (else grouped as the column's default labels are) and the share of the total of the absolute values,
 * for every row (a zero slice's label is measured too).
 */
function pieLabelTexts(data: ResolvedChartData, dataLabels: {content?: readonly ChartLabelContent[]; separator?: string}, language: string | undefined): string[] {
  if (!data.ok) return [];
  const values = data.rows.map(row => chartNumber(row[1]) ?? 0), total = values.reduce((sum, value) => sum + Math.abs(value), 0);
  const format = typeof data.formats[1] === 'string' && data.formats[1] !== '' && !numberFormatError(data.formats[1]) ? data.formats[1] : undefined;
  const group = format === undefined && columnGroups(data, 1) ? {language} : undefined;
  return data.rows.map((row, index) => chartLabelText({category: row[0] === null || row[0] === undefined ? '' : String(row[0]), value: valueLabel(values[index]!, format, group, language),
    percent: formatChartLabelPercent(total ? Math.abs(values[index]!) / total : 0, language)}, dataLabels.content ?? [], dataLabels.separator));
}

/**
 * LH-125: the value of the one slice the title names, in the hole of a doughnut (the hole is half the doughnut's radius, as both engines
 * draw it): twice the chart text size, bold, or smaller until its text fits 84% of the hole's width (a chord at the text's height), but not
 * under 1.25 text sizes (then the hole stays empty); the category under it at the chart text size when it fits the same width and both
 * lines fit the hole's height. Two focused slices or none name no value.
 */
function doughnutHole(pie: Box, radius: number, entries: readonly {row: number; name: string; value: string}[], focus: readonly number[], m: {fontPx: number; textHeight: number; measure: (text: string, size: number, weight: 400 | 700) => number}): ChartValueListHole | undefined {
  if (focus.length !== 1) return undefined;
  const entry = entries.find(candidate => candidate.row === focus[0]);
  if (!entry) return undefined;
  const usable = 2 * radius * 0.84, cx = pie.x + pie.width / 2, cy = pie.y + pie.height / 2;
  const natural = m.measure(entry.value, m.fontPx, 700);
  const size = Math.min(m.fontPx * 2, natural > 0 ? usable * m.fontPx / natural : m.fontPx * 2);
  if (!(size >= m.fontPx * 1.25) || size * 1.22 > radius * 2 * 0.7) return undefined;
  const valueHeight = size * 1.22, nameWidth = m.measure(entry.name, m.fontPx, 400);
  const withName = nameWidth <= usable && valueHeight + m.textHeight * 1.2 <= radius * 2 * 0.7;
  const total = valueHeight + (withName ? m.textHeight * 1.2 : 0), top = cy - total / 2;
  const valueWidth = Math.min(usable, natural * size / m.fontPx) + size * 0.1;
  return {
    row: entry.row,
    value: {text: entry.value, size, box: {x: cx - valueWidth / 2, y: top, width: valueWidth, height: valueHeight}},
    ...(withName ? {name: {text: entry.name, box: {x: cx - (nameWidth + m.fontPx * 0.2) / 2, y: top + valueHeight, width: nameWidth + m.fontPx * 0.2, height: m.textHeight * 1.2}}} : {}),
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// LH-109, LH-125: values inside stacked segments, names beside the last column (above the first bar), the end points of an area

const STACKED: Readonly<Record<string, 'bar' | 'area'>> = {'stacked-column': 'bar', '100pct-stacked-column': 'bar', 'stacked-bar': 'bar', '100pct-stacked-bar': 'bar', 'stacked-area': 'area', '100pct-stacked-area': 'area'};
/** LH-125: a horizontal stacked bar chart: one bar per category from top to bottom, its segments left to right along the value axis. */
const isHorizontal = (chart: unknown): boolean => typeOf(chart).endsWith('-bar');

/** LH-109: one series name beside the last column or band (LH-125: above the first bar): its swatch and name in `box`, centered on its segment's middle when it can be. */
export interface ChartStackName { series: number; name: string; bold?: boolean; box: Box }

/** LH-125: one end point of a stacked area drawn inside the band at the plot's edge: the value as the column's format prints it, `align`ed to that edge. */
export interface ChartStackEnd { series: number; row: number; text: string; align: 'left' | 'right'; box: Box }

/** LH-109: how a stacked column, bar or area chart labels itself. */
export interface ChartLayerStack {
  /** `values[series][row]`: true when that segment's value is drawn inside it (its text fits the segment). */
  values: boolean[][];
  /**
   * The series names beside the last column or band, and the gutter the plot leaves for them at its end; absent when the legend stays.
   * LH-125: on a horizontal bar chart (`above`) the names stand in a row above the plot, each at the start of its segment in the first bar.
   */
  names?: {gutter: number; swatch: number; entries: ChartStackName[]; above?: boolean};
  /** LH-125: a stacked area runs edge to edge: its first and last categories stand on the plot's edges (the category axis crosses on the tick marks). */
  edge?: boolean;
  /** LH-125: the values at the first and last points of an edge-to-edge area, which fit inside the band beside the plot's edge. */
  ends?: ChartStackEnd[];
  /**
   * LH-125: on a horizontal bar chart that names its series above the plot, the header (caption and legend) the chart keeps when its bars
   * align to a table's rows instead (LH-115, `restackForRows`): that plot is the table's, so no names row stands above it.
   */
  legend?: ChartLayerHeader;
  /**
   * LH-142: false on a horizontal stacked bar chart whose every segment carries its value: the value axis, its tick labels and gridlines are
   * dropped (labels or an axis, not both), as a small chart drops them (LH-03). The plot is laid out without the tick row (`horizontalStackPlot`).
   */
  valueAxis?: false;
}

/** LH-142: true when every segment with a value (not null, not zero) has its value drawn inside it, and at least one has. "values" is ChartLayerStack.values. */
function labeledEverySegment(data: ResolvedChartData, values: readonly (readonly boolean[])[]): boolean {
  if (!data.ok) return false;
  let any = false;
  for (let j = 0; j < data.columns.length - 1; j++) for (let i = 0; i < data.rows.length; i++) {
    const value = chartNumber(data.rows[i]![j + 1]);
    if (value === null || value === 0) continue;
    if (!values[j]?.[i]) return false;
    any = true;
  }
  return any;
}

/** True for a stacked column, bar or area chart of two to six series without `dataLabels` or `legend`. */
function stackCandidate(chart: unknown, data: ResolvedChartData): chart is Record<string, unknown> {
  if (!record(chart) || !data.ok || data.combo || !Object.hasOwn(STACKED, typeOf(chart))) return false;
  const series = data.columns.length - 1;
  return series >= 2 && series <= 6 && data.rows.length >= 1 && chart.dataLabels === undefined && chart.legend === undefined;
}

const entryCount = (data: ResolvedChartData): number => data.ok ? data.rows.length : 0;

/** The plot box of an inset. */
const plotOf = (box: Box, inset: {left: number; top: number; right: number; bottom: number}): Box => ({x: box.x + inset.left, y: box.y + inset.top, width: box.width - inset.left - inset.right, height: box.height - inset.top - inset.bottom});

/**
 * The stacked segments of a chart as the preview draws them, with the plot's value mapping (`at`: a value's y on a column or area chart,
 * its x on a horizontal bar chart). `band` is the distance between categories along the category axis (an edge-to-edge area (`edge`): the
 * distance between its points, one band fewer than it has rows) and `pointX(row)` the x of a vertical chart's category.
 */
function segments(chart: Record<string, unknown>, data: ResolvedChartData, axis: ChartValueAxis, plot: Box, edge = false) {
  if (!data.ok) return undefined;
  const kind = STACKED[typeOf(chart)]!, percent = typeOf(chart).startsWith('100pct'), horizontal = isHorizontal(chart), rows = data.rows.length;
  const series = data.columns.slice(1).map((_, j) => ({values: data.rows.map(row => chartNumber(row[j + 1]))}));
  let stacks: ReturnType<typeof stackCategoryValues>;
  // 0.38: a stack lifted by mapping.offset stands on it (the invisible first layer).
  try { stacks = stackCategoryValues(series, rows, kind, percent ? 'percentStacked' : 'stacked', 'chart', data.offset?.values); } catch { return undefined; }
  const along = (value: number) => (Math.min(axis.max, Math.max(axis.min, value)) - axis.min) / (axis.max - axis.min);
  const at = horizontal ? (value: number) => plot.x + along(value) * plot.width : (value: number) => plot.y + (1 - along(value)) * plot.height;
  const spaced = kind === 'area' && edge && rows >= 2;
  const band = horizontal ? plot.height / rows : spaced ? plot.width / (rows - 1) : plot.width / rows;
  const pointX = (row: number, rtl: boolean) => { const slot = rtl ? rows - 1 - row : row; return spaced ? plot.x + slot * band : plot.x + (slot + 0.5) * band; };
  return {kind, horizontal, spaced, series, stacks, at, band, pointX};
}

/**
 * LH-125: the value at an end of an edge-to-edge area, inside the band beside the plot's edge: left-aligned at the left edge, right-aligned
 * at the right (the first category stands at the right edge right to left). It fits when its text lies within half a band (the next point's
 * own value, centered on that point, keeps the other half) and the band is a text line tall at both ends of the text; it is centered on the
 * band's middle across its text.
 */
function areaEnd(shape: NonNullable<ReturnType<typeof segments>>, j: number, row: number, text: string, m: {fontPx: number; textHeight: number; lineHeight: number}, geometry: {measure: (text: string, size: number) => number; direction?: 'ltr' | 'rtl'}): ChartStackEnd | undefined {
  const rows = shape.stacks[j]!.length, rtl = geometry.direction === 'rtl', first = row === 0;
  const point = shape.stacks[j]![row], next = shape.stacks[j]![first ? 1 : rows - 2];
  if (!point || !next) return undefined;
  const width = geometry.measure(text, m.fontPx), room = width + m.fontPx * 0.25;
  if (room > shape.band * 0.5) return undefined;
  // The band narrows or widens toward the neighbor: its top and bottom at distance d from the edge.
  const edgeX = shape.pointX(row, rtl), toLeft = (first !== rtl);
  const bounds = (distance: number) => { const t = distance / shape.band; return {top: shape.at(point.to) + (shape.at(next.to) - shape.at(point.to)) * t, bottom: shape.at(point.from) + (shape.at(next.from) - shape.at(point.from)) * t}; };
  const near = bounds(0), far = bounds(room);
  if (Math.abs(near.bottom - near.top) < m.textHeight || Math.abs(far.bottom - far.top) < m.textHeight) return undefined;
  const middle = bounds(room / 2), center = (middle.top + middle.bottom) / 2;
  const boxWidth = width + m.fontPx * 0.3;
  return {series: j, row, text, align: toLeft ? 'left' : 'right', box: {x: toLeft ? edgeX + m.fontPx * 0.1 : edgeX - m.fontPx * 0.1 - boxWidth, y: center - m.lineHeight / 2, width: boxWidth, height: m.lineHeight}};
}

/**
 * LH-109, LH-125: which segment values fit inside their segments (none on a 100% stacked chart, whose axis reads shares), and the end
 * points of an edge-to-edge area. A value's text (the column's format) plus a quarter text size must lie within the column's width (a band
 * over 1.5, the preview's stacked column), a horizontal bar segment's length, or, on an area, 90% of the category band, and a text line within
 * the segment's height (a bar's thickness). An area's first and last points hold no centered value; an edge-to-edge area draws them as
 * `ends` when they fit (`areaEnd`).
 */
function stackMarks(chart: Record<string, unknown>, data: ResolvedChartData, axis: ChartValueAxis, plot: Box, geometry: Omit<ChartPlotGeometry, 'box'> & {box: Box}, edge = false): {values: boolean[][]; ends: ChartStackEnd[]} | undefined {
  const shape = segments(chart, data, axis, plot, edge);
  if (!shape || !data.ok) return undefined;
  const m = metrics(geometry.box, geometry.scale, geometry.minFontSizePx), {fontPx, textHeight} = m;
  const last = entryCount(data) - 1, ends: ChartStackEnd[] = [];
  // A 100% stacked chart reads shares on its axis; the raw values (which a native label shows) would contradict it.
  const percent = typeOf(chart).startsWith('100pct');
  const values = shape.series.map((entry, j) => entry.values.map((value, i) => {
    const point = shape.stacks[j]![i];
    if (percent || value === null || !point || value === 0) return false;
    const text = columnValueLabel(data, j + 1, value, geometry.language), wide = geometry.measure(text, fontPx) + fontPx * 0.25;
    if (shape.horizontal) return wide <= Math.abs(shape.at(point.to) - shape.at(point.from)) && textHeight <= chartBarGeometry(shape.band, 1, 'stacked', chartBarGapWidth(chart, 1, 'stacked')).width;
    // An area starts and ends at its first and last points: a value centered there would hang half outside the band.
    if (shape.kind === 'area' && (i === 0 || i === last)) {
      const end = shape.spaced ? areaEnd(shape, j, i, text, m, geometry) : undefined;
      if (end) ends.push(end);
      return false;
    }
    const room = shape.kind === 'bar' ? chartBarGeometry(shape.band, 1, 'stacked', chartBarGapWidth(chart, 1, 'stacked')).width : shape.band * 0.9;
    return wide <= room && textHeight <= Math.abs(shape.at(point.to) - shape.at(point.from));
  }));
  return {values, ends};
}

/**
 * LH-109: the series names beside the last column (or band) of a stacked chart for a plot, or undefined when they cannot be placed: each
 * name (a swatch 0.6 text sizes square, 0.4 of space and the name) centered on its segment's middle in the last category, a quarter text
 * size past the column's edge (the band's end on an area, its edge-to-edge point: `edge`); then moved apart in segment order so no two are
 * closer than a text line, within the plot. `relaxed` places them however far they move (after a shared plot moved them); otherwise a name
 * moved more than a line from its segment fails, and the chart keeps its legend.
 */
export function placeStackNames(chart: unknown, data: ResolvedChartData, axis: ChartValueAxis, box: Box, plotInset: {left: number; top: number; right: number; bottom: number}, geometry: Omit<ChartPlotGeometry, 'box'> & {bold?: (text: string, size: number) => number}, relaxed = false, focus?: readonly number[], edge = false): ChartStackName[] | undefined {
  if (!stackCandidate(chart, data) || !data.ok || isHorizontal(chart) || !(axis.max > axis.min)) return undefined;
  const plot = plotOf(box, plotInset);
  if (!(plot.width > 1 && plot.height > 1)) return undefined;
  const shape = segments(chart, data, axis, plot, edge);
  if (!shape) return undefined;
  const {fontPx, textHeight, lineHeight} = metrics(box, geometry.scale, geometry.minFontSizePx);
  const rtl = geometry.direction === 'rtl', last = data.rows.length - 1;
  // The last category is the rightmost (the leftmost right to left); the names start past the column's edge or the band's end, and never
  // inside the plot (FR-07d: the plot, and the bands drawn across it, end before the names).
  const center = shape.pointX(last, rtl), reach = shape.kind === 'bar' ? shape.band / 3 : 0;
  // An edge-to-edge area's end value stands inside its edge: the names keep a text size and a half clear of it.
  const lead = shape.spaced ? fontPx * 0.6 : fontPx * 0.25;
  const start = rtl ? Math.min(center - reach, plot.x) - lead : Math.max(center + reach, plot.x + plot.width) + lead;
  const swatch = fontPx * 0.6;
  const placed = shape.series.map((_, j) => {
    const point = shape.stacks[j]![last], name = label(data.columns[j + 1]), bold = focus?.includes(j) === true && !stableNameWidths(chart);
    const y = point ? shape.at((point.from + point.to) / 2) : shape.at(0);
    const width = swatch + fontPx * 0.4 + (bold && geometry.bold ? geometry.bold(name, fontPx) : geometry.measure(name, fontPx)) + fontPx * 0.25;
    return {j, name, bold, y, width};
  });
  const order = [...placed].sort((a, b) => a.y - b.y || b.j - a.j);
  const centers = order.map(entry => entry.y);
  const top = plot.y + textHeight / 2, bottom = plot.y + plot.height - textHeight / 2;
  if ((order.length - 1) * textHeight > bottom - top + 1e-6) return undefined;
  for (let index = 0; index < centers.length; index++) centers[index] = Math.max(centers[index]!, index ? centers[index - 1]! + textHeight : top);
  for (let index = centers.length - 1; index >= 0; index--) centers[index] = Math.min(centers[index]!, index === centers.length - 1 ? bottom : centers[index + 1]! - textHeight);
  for (let index = 0; index < centers.length; index++) centers[index] = Math.max(centers[index]!, index ? centers[index - 1]! + textHeight : top);
  if (!relaxed && order.some((entry, index) => Math.abs(centers[index]! - entry.y) > textHeight + 1e-6)) return undefined;
  const entries = order.map((entry, index): ChartStackName => ({series: entry.j, name: entry.name, ...(entry.bold ? {bold: true} : {}),
    box: {x: rtl ? start - entry.width : start, y: centers[index]! - lineHeight / 2, width: entry.width, height: lineHeight}}));
  // The names must stay inside the chart box.
  if (!relaxed && entries.some(entry => entry.box.x < box.x - 0.5 || entry.box.x + entry.box.width > box.x + box.width + 0.5)) return undefined;
  return entries.sort((a, b) => a.series - b.series);
}

/**
 * LH-125: the inner plot of a horizontal stacked bar chart as an inset from its chart box, laid out as the preview lays a horizontal bar chart
 * out (opf-render charts.js): the category gutter at the start (its widest label, at most 30% of the chart, 40% for a word that does not
 * break), the plot ending a text size before the chart's padding, the value tick labels under it (a formatted axis keeps its end labels
 * inside the chart); below the header row. With `namesRow` a row of one text line for the series names (`placeBarNames`) lies between the
 * header and the plot, which then starts under it; a side legend takes its width off the plot's end. The preview draws its plot here and the PPTX export pins it (the plot area's inner layout).
 * LH-142: `hidden` (no value axis) leaves no tick row under the plot and no end tick labels inside the chart.
 * LH-154: an axis title is a band the preview carves off the chart's edge (a value axis title under the tick row, a category axis title at
 * the start; one text line each), so the plot leaves both: the title no longer overlaps the tick labels or the row names.
 */
function horizontalStackPlot(chart: Record<string, unknown>, data: ResolvedChartData, axis: ChartValueAxis, box: Box, header: ChartLayerHeader | undefined, namesRow: boolean, geometry: Omit<ChartPlotGeometry, 'box'>, hidden = false, extra: {legend?: boolean; labelRoom?: number} = {}): ChartPlotInset | undefined {
  const axisScale = chartAxisScale(axis);
  if (!data.ok || !axisScale) return undefined;
  const {fontPx, pad, lineHeight} = metrics(box, geometry.scale, geometry.minFontSizePx);
  const width = (text: string) => geometry.measure(text, fontPx);
  const categories = data.rows.map(row => row[0] === null || row[0] === undefined ? '' : String(row[0]).trim());
  const options = resolveChartOptions(chart, chartOptionTarget(typeOf(chart)));
  const titles = options.active ? options.axisTitles : {category: undefined, value: undefined};
  const start = titles.category ? lineHeight : 0, titleBand = titles.value ? lineHeight : 0, span = box.width - start;
  const longestWord = Math.max(0, ...categories.flatMap(name => categoryLabelLines(name).flatMap(line => line.split(BREAKABLE)).map(width))) + fontPx * 0.5;
  const gutter = Math.min(Math.max(span * 0.3, Math.min(span * 0.4, longestWord)), Math.max(0, ...categories.map(name => categoryLabelWidth(name, width))) + fontPx * 0.5);
  // A chart whose legend is neither in the header nor replaced by names keeps the side legend (up to 45% of the chart), which the plot leaves room for.
  const side = namesRow || header?.legend || extra.legend === false ? 0 : Math.min(span * 0.45, fontPx * 1.0 + Math.max(0, ...data.columns.slice(1).map(name => width(label(name)))) + fontPx * 0.5) + pad;
  let x = box.x + start + pad + gutter + pad / 2, plotWidth = Math.max(1, box.x + box.width - pad - side - x - fontPx - (extra.labelRoom ?? 0));
  const format = typeof data.formats[1] === 'string' && data.formats[1] !== '' && !numberFormatError(data.formats[1]) ? data.formats[1] : undefined;
  // opf#2083: an axis that groups its thousands too, and one in powers of ten: PowerPoint moves the plot to keep a wide last label inside the chart.
  const grouped = format === undefined && groupsAxisTicks(axis) ? {language: geometry.language} : undefined;
  if (!hidden && (format !== undefined || grouped || axis.log) && !typeOf(chart).startsWith('100pct')) {
    const first = width(tickLabel(axis.min, false, format, grouped, geometry.language)) / 2, endTick = axisScale.ticks.at(-1)!;
    const lastHalf = width(tickLabel(endTick, false, format, grouped, geometry.language)) / 2, right = box.x + box.width - pad;
    const nextX = Math.max(x, box.x + pad + first);
    plotWidth = Math.max(1, Math.min(x + plotWidth, right - lastHalf) - nextX); x = nextX;
  }
  const below = box.y + (header?.height ?? 0);
  const top = namesRow ? below + (header ? 0 : pad) + lineHeight + fontPx * 0.1 : below + pad + lineHeight / 2, bottom = box.y + box.height - titleBand - pad - (hidden ? 0 : lineHeight);
  if (!(bottom - top > 1)) return undefined;
  return {left: x - box.x, top: top - box.y, right: box.x + box.width - (x + plotWidth), bottom: box.y + box.height - bottom};
}

const HORIZONTAL_BARS = new Set(['bar', 'stacked-bar', '100pct-stacked-bar']);

/**
 * LH-93: the inner plot of a horizontal bar chart (clustered, stacked or 100% stacked) without chart options, as an inset from its chart
 * box, laid out as the preview lays it out (horizontalStackPlot): a side legend only for two series or more without a header legend, and
 * a small chart's value labels (LH-03, no value axis) keep the widest label's room beyond the longest bar. Undefined for a chart with
 * options or a chart drawn on a table's rows (LH-115): those keep their own plot. Stacked marks are refitted after sharing (refreshChartMarks).
 */
export function horizontalBarPlot(chart: unknown, data: ResolvedChartData, layer: ChartLayer | undefined, axis: ChartValueAxis, box: Box, geometry: Omit<ChartPlotGeometry, 'box'>): ChartPlotInset | undefined {
  if (!record(chart) || !data.ok || data.combo || data.hasX || !HORIZONTAL_BARS.has(typeOf(chart)) || layer?.rows) return undefined;
  if (resolveChartOptions(chart, chartOptionTarget(typeOf(chart))).active || ['category', 'value'].some(axis => chartAxisStyle(chart, axis as ChartAxisName)?.labels !== undefined)) return undefined;
  if (layer?.stack) return layer.plot;
  const hidden = chartValueAxisHidden(layer), {fontPx} = metrics(box, geometry.scale, geometry.minFontSizePx);
  const labeled = hidden && layer?.small?.labels === true;
  const labelRoom = labeled ? Math.max(0, ...data.rows.flatMap(row => row.slice(1).map((cell, j) => { const value = chartNumber(cell); return value === null ? 0 : geometry.measure(columnValueLabel(data, j + 1, value, geometry.language), fontPx) + fontPx * 0.5; }))) : 0;
  return horizontalStackPlot(chart, data, axis, box, layer?.header, false, geometry, hidden, {legend: data.columns.length > 2, labelRoom});
}

/**
 * LH-125: the series names of a horizontal stacked bar chart in the row above its plot: each name (a swatch and the name, as the names
 * beside a column) starts where its series' segment starts in the first bar, left to right in that order. Undefined (the chart keeps its
 * header legend) when two names would meet (a text size and a half between them) or the last leaves the chart.
 */
function placeBarNames(chart: unknown, data: ResolvedChartData, axis: ChartValueAxis, box: Box, plotInset: ChartPlotInset, geometry: Omit<ChartPlotGeometry, 'box'> & {bold?: (text: string, size: number) => number}, focus?: readonly number[]): ChartStackName[] | undefined {
  if (!stackCandidate(chart, data) || !data.ok || !isHorizontal(chart) || !(axis.max > axis.min)) return undefined;
  const plot = plotOf(box, plotInset), shape = plot.width > 1 && plot.height > 1 ? segments(chart, data, axis, plot) : undefined;
  if (!shape) return undefined;
  const {fontPx, pad, lineHeight} = metrics(box, geometry.scale, geometry.minFontSizePx), swatch = fontPx * 0.6, y = plot.y - fontPx * 0.1 - lineHeight;
  const placed = shape.series.map((_, j) => {
    const point = shape.stacks[j]![0], name = label(data.columns[j + 1]), bold = focus?.includes(j) === true && !stableNameWidths(chart);
    const x = point ? Math.min(shape.at(point.from), shape.at(point.to)) : shape.at(0);
    const width = swatch + fontPx * 0.4 + (bold && geometry.bold ? geometry.bold(name, fontPx) : geometry.measure(name, fontPx)) + fontPx * 0.25;
    return {j, name, bold, x, width};
  }).sort((a, b) => a.x - b.x || a.j - b.j);
  const limit = box.x + box.width - pad / 2;
  if (placed.some((entry, index) => entry.x + entry.width > (index + 1 < placed.length ? placed[index + 1]!.x - fontPx * 1.5 : limit) + 1e-6)) return undefined;
  return placed.map((entry): ChartStackName => ({series: entry.j, name: entry.name, ...(entry.bold ? {bold: true} : {}), box: {x: entry.x, y, width: entry.width, height: lineHeight}})).sort((a, b) => a.series - b.series);
}

/**
 * LH-109, LH-125: the stacked-chart layer and value axis, or undefined for another chart.
 *
 * A column or area chart: the header row is laid out again with its caption only and the plot with a gutter at its end as wide as the
 * widest name (LH-105's end-label layout); when the names cannot be placed the chart keeps its header legend and the plot is laid out under
 * it. A stacked area runs edge to edge (`stack.edge`). A horizontal bar chart: the same, with the names in a row above the plot (`placeBarNames`)
 * and the plot laid out by `horizontalStackPlot`. Either way the plot is pinned (`layer.plot`, which the PPTX export writes as the plot
 * area's inner layout), and the values that fit their segments (and an area's end points) are recorded.
 */
export function chartStack(chart: unknown, data: ResolvedChartData, layer: ChartLayer | undefined, geometry: ChartLayerGeometry, axisFor: (headerHeight: number) => ChartValueAxis | undefined, header: (legend: boolean) => ChartLayerHeader | undefined): {layer: ChartLayer; valueAxis: ChartValueAxis} | undefined {
  if (!stackCandidate(chart, data) || !data.ok) return undefined;
  const {box, scale} = geometry;
  if (!usable(box, scale)) return undefined;
  const {fontPx} = metrics(box, scale, geometry.minFontSizePx);
  const measure = (text: string, size: number) => geometry.measure(text, size, 400), bold = (text: string, size: number) => geometry.measure(text, size, 700);
  const plotGeometry = {scale, minFontSizePx: geometry.minFontSizePx, measure, direction: geometry.direction, language: geometry.language};
  const focus = layer?.focus?.series;
  const swatch = fontPx * 0.6, horizontal = isHorizontal(chart);
  const edge = !horizontal && STACKED[typeOf(chart)] === 'area' && data.rows.length >= 2;
  const {header: _header, ...rest} = layer ?? {};
  let result: {layer: ChartLayer; valueAxis: ChartValueAxis} | undefined;
  // With names: the caption alone above a row of names and the plot; without: the header legend and the plot under it. LH-142: "hidden"
  // lays the plot out without a value axis.
  const horizontalResult = (hidden: boolean): typeof result => {
    for (const withNames of [true, false]) {
      const head = withNames ? header(false) : layer?.header;
      const valueAxis = axisFor(head?.height ?? 0);
      const plot = valueAxis ? horizontalStackPlot(chart, data, valueAxis, box, head, withNames, plotGeometry, hidden) : undefined;
      if (!valueAxis || !plot) continue;
      const base: ChartLayer = {...rest, ...(head ? {header: head} : {}), plot};
      const entries = withNames ? placeBarNames(chart, data, valueAxis, box, plot, {...plotGeometry, bold}, focus) : undefined;
      if (withNames && !entries) continue;
      return {layer: {...base, stack: {values: [], ...(hidden ? {valueAxis: false as const} : {}), ...(entries ? {names: {gutter: 0, swatch, entries, above: true}, ...(layer?.header ? {legend: layer.header} : {})} : {})}}, valueAxis};
    }
    return undefined;
  };
  if (horizontal) {
    result = horizontalResult(false);
  } else {
    // With names: the caption alone above the plot, and a gutter for the widest name past the last column.
    const named = (() => {
      const captionOnly = header(false);
      const valueAxis = axisFor(captionOnly?.height ?? 0);
      if (!valueAxis) return undefined;
      const base: ChartLayer = {...rest, ...(captionOnly ? {header: captionOnly} : {})};
      const gutter = (edge ? fontPx * 0.6 : fontPx * 0.25) + Math.max(...data.columns.slice(1).map((name, j) => swatch + fontPx * 0.4 + (focus?.includes(j) && !stableNameWidths(chart) ? bold : measure)(label(name), fontPx) + fontPx * 0.25));
      const plot = chartPlotInset(chart, data, {valueAxis, layer: {...base, stack: {values: [], ...(edge ? {edge} : {}), names: {gutter, swatch, entries: []}}}}, {...plotGeometry, box});
      if (!plot) return undefined;
      const entries = placeStackNames(chart, data, valueAxis, box, plot, {...plotGeometry, bold}, false, focus, edge);
      return entries ? {layer: {...base, plot, stack: {values: [], ...(edge ? {edge} : {}), names: {gutter, swatch, entries}}}, valueAxis} : undefined;
    })();
    result = named ?? (() => {
      const valueAxis = axisFor(layer?.header?.height ?? 0);
      const plot = valueAxis ? chartPlotInset(chart, data, {valueAxis, layer: {...layer, stack: {values: [], ...(edge ? {edge} : {})}}}, {...plotGeometry, box}) : undefined;
      return valueAxis && plot ? {layer: {...layer, plot, stack: {values: [], ...(edge ? {edge} : {})}} as ChartLayer, valueAxis} : undefined;
    })();
  }
  if (!result) return undefined;
  const marks = stackMarks(chart, data, result.valueAxis, plotOf(box, result.layer.plot!), {...plotGeometry, box}, edge);
  if (!marks) return undefined;
  result.layer.stack = {...result.layer.stack!, values: marks.values, ...(marks.ends.length ? {ends: marks.ends} : {})};
  // LH-142: a horizontal stacked bar chart whose every segment carries its value drops its value axis and gridlines (labels or an axis, not
  // both), unless the chart titles its value axis (a title keeps the axis, as for a small chart). The plot grows by the tick row, so the
  // segments are measured again against it, and the axis stays when one no longer holds its value.
  if (horizontal && !typeOf(chart).startsWith('100pct') && chartAxisTitle(chart, 'value') === undefined && labeledEverySegment(data, marks.values)) {
    const dropped = horizontalResult(true);
    const again = dropped && stackMarks(chart, data, dropped.valueAxis, plotOf(box, dropped.layer.plot!), {...plotGeometry, box});
    if (dropped && again && labeledEverySegment(data, again.values)) {
      dropped.layer.stack = {...dropped.layer.stack!, values: again.values};
      return dropped;
    }
  }
  return result;
}

/**
 * LH-125 with LH-115: a horizontal stacked bar chart beside a table of the same keys draws its bars on the table's rows (`rows`), so the plot
 * is the table's and not the one `chartStack` pinned: the pinned plot and the names row go, the header keeps its legend (`stack.legend`,
 * else the header it had), and the values that fit their segments are decided again against the aligned plot (the rows' span and the
 * gutter and value labels the preview leaves). Any other layer is returned with its `rows`.
 */
export function restackForRows(chart: unknown, data: ResolvedChartData, layer: ChartLayer, rows: ChartLayerRows, box: Box, axis: ChartValueAxis | undefined, geometry: Omit<ChartPlotGeometry, 'box'>): ChartLayer {
  // LH-93: a plot shared with sibling charts gives way to the table's rows (rows take precedence in both engines).
  if (!layer.stack || !axis || !stackCandidate(chart, data) || !isHorizontal(chart)) {
    const {plot: _shared, references: _references, ...rest} = layer;
    const plot = {left: rows.left, right: rows.right, top: rows.top, bottom: box.height - rows.bottom};
    const references = axis && layer.references ? placeReferences(chartReferences(chart), data, {value: axis}, box, plot, {...geometry, horizontal: true, chartType:typeOf(chart), chart, layer}) : undefined;
    return {...rest, rows, ...(references ? {plot, references} : {})};
  }
  const {plot: _plot, header: _header, stack, ...rest} = layer;
  const header = stack.legend ?? layer.header;
  const plot: Box = {x: box.x + rows.left, y: box.y + rows.top, width: box.width - rows.left - rows.right, height: rows.bottom - rows.top};
  const marks = plot.width > 1 && plot.height > 1 ? stackMarks(chart, data, axis, plot, {...geometry, box}) : undefined;
  const {references: authored, ...kept} = rest, inset = {left: rows.left, right: rows.right, top: rows.top, bottom: box.height - rows.bottom};
  const next: ChartLayer = {...kept, ...(header ? {header} : {}), rows, stack: {values: marks?.values ?? stack.values.map(row => row.map(() => false))}};
  const references = authored ? placeReferences(chartReferences(chart), data, {value: axis}, box, inset, {...geometry, horizontal: true, chartType: typeOf(chart), chart, layer: next}) : undefined;
  return references ? {...next, plot: inset, references} : next;
}

/**
 * opf#1276: the end values of an edge-to-edge area that a reference line would run through, moved up or down inside their band, off the line. One
 * whose band has no room beside the line keeps its place.
 */
export function clearStackEnds(chart: unknown, data: ResolvedChartData, layer: ChartLayer, axis: ChartValueAxis, box: Box, geometry: {scale: number; minFontSizePx?: number; direction?: 'ltr' | 'rtl'}): ChartLayer {
  const ends = layer.stack?.ends, lines = layer.references?.lines.filter(line => line.strokeWidth > 0);
  if (!ends?.length || !lines?.length || !layer.plot || !record(chart)) return layer;
  const shape = segments(chart, data, axis, plotOf(box, layer.plot), true), {fontPx} = metrics(box, geometry.scale, geometry.minFontSizePx);
  if (!shape) return layer;
  const half = fontPx * 0.45, rtl = geometry.direction === 'rtl';
  let moved = false;
  const next = ends.map(end => {
    const center = end.box.y + end.box.height / 2, point = shape.stacks[end.series]![end.row], neighbor = shape.stacks[end.series]![end.row === 0 ? 1 : end.row - 1];
    const met = (y: number) => lines.some(line => Math.abs(line.y1 - y) < half + line.strokeWidth / 2);
    if (!point || !neighbor || !met(center)) return end;
    // The band over the whole width of the value, from the edge to its inner end.
    const edgeX = shape.pointX(end.row, rtl), t = Math.max(Math.abs(end.box.x - edgeX), Math.abs(end.box.x + end.box.width - edgeX)) / shape.band;
    const at = (a: number, b: number) => [shape.at(a), shape.at(a) + (shape.at(b) - shape.at(a)) * t] as const;
    const upper = at(point.to, neighbor.to), lower = at(point.from, neighbor.from);
    const top = Math.min(Math.max(...upper), Math.max(...lower)) + half, bottom = Math.max(Math.min(...upper), Math.min(...lower)) - half;
    const places = lines.flatMap(line => [line.y1 - half - line.strokeWidth / 2, line.y1 + half + line.strokeWidth / 2]).map(y => y < center ? y - fontPx * 0.05 : y + fontPx * 0.05)
      .filter(y => y >= top && y <= bottom && !met(y)).sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
    if (!places.length) return end;
    moved = true;
    return {...end, box: {...end.box, y: places[0]! - end.box.height / 2}};
  });
  return moved ? {...layer, stack: {...layer.stack!, ends: next}} : layer;
}

// Explicit reference geometry lives in chart-references.ts.
export {chartReferences,placeReferences} from './chart-references.js';
export type {ChartReferenceLine,ChartLayerReferences} from './chart-references.js';
import {chartReferences,placeReferences,stableNameWidths} from './chart-references.js';
import {chartIsHorizontal} from './chart-reference-types.js';
/** A composed chart item, as composition hands it to {@link refreshChartMarks}. */
interface ComposedChartItem { value: unknown; box: Box; chart?: {valueAxis?: ChartValueAxis; secondaryValueAxis?:ChartValueAxis; layer?: ChartLayer} }

/**
 * LH-109, LH-110 with LH-93: after sibling charts share one plot height, the names beside a stacked chart's last column, an area's end
 * values (LH-125) and the reference marks are placed again against the chart's new plot. Horizontal stacks refit their names and value
 * labels. Returns true when a names-to-legend or hidden-to-visible-axis fallback changed the plot, requiring another sharing pass.
 */
export function refreshChartMarks(items: readonly ComposedChartItem[], geometryFor: (item: ComposedChartItem) => Omit<ChartPlotGeometry, 'box'> & {bold?: (text: string, size: number) => number}, document?: unknown): boolean {
  let layoutChanged = false;
  for (const item of items) {
    const layer = item.chart?.layer, axis = item.chart?.valueAxis;
    if (!layer?.plot || !axis || (!layer.stack && !layer.references)) continue;
    const data = resolveChartData(item.value, document), geometry = geometryFor(item);
    let next: ChartLayer = layer;
    // LH-93: horizontal siblings may contract either dimension. Refit marks at their unchanged text size.
    if (layer.stack && record(item.value) && stackCandidate(item.value, data) && isHorizontal(item.value)) {
      if (layer.stack.names?.above) {
        const entries = placeBarNames(item.value, data, axis, item.box, layer.plot, geometry, layer.focus?.series);
        if (entries) next = {...next, stack: {...next.stack!, names: {...layer.stack.names, entries}}};
        else {
          // Names no longer fit their segment starts: restore the original full-size header/side legend, then share again.
          const {names: _names, legend, ...stack} = next.stack!;
          const {header: _header, ...rest} = next;
          const header = legend ?? layer.header;
          const plot = horizontalStackPlot(item.value, data, axis, item.box, header, false, geometry, chartValueAxisHidden(next));
          next = {...rest, ...(header ? {header} : {}), stack, ...(plot ? {plot} : {})};
          layoutChanged = true;
        }
      }
      const marks = stackMarks(item.value, data, axis, plotOf(item.box, next.plot!), {...geometry, box: item.box});
      if (marks) {
        next = {...next, stack: {...next.stack!, values: marks.values}};
        if (next.stack!.valueAxis === false && !labeledEverySegment(data, marks.values)) {
          // Direct values no longer replace every segment's axis. Restore the tick band and refit on the next shared plot.
          const {valueAxis: _hidden, ...stack} = next.stack!;
          const plot = horizontalStackPlot(item.value, data, axis, item.box, next.header, stack.names?.above === true, geometry);
          next = {...next, stack, ...(plot ? {plot} : {})};
          layoutChanged = true;
        }
      }
    }
    if (layer.stack?.names && !layer.stack.names.above) {
      const entries = placeStackNames(item.value, data, axis, item.box, layer.plot, geometry, true, layer.focus?.series, layer.stack.edge === true);
      if (entries) next = {...next, stack: {...next.stack!, names: {...layer.stack.names, entries}}};
    }
    // LH-125: and an edge-to-edge area's end values stand on its band in the new plot.
    if (layer.stack?.ends && record(item.value) && stackCandidate(item.value, data)) {
      const marks = stackMarks(item.value, data, axis, plotOf(item.box, layer.plot), {...geometry, box: item.box}, true);
      if (marks) next = {...next, stack: {...next.stack!, ...(marks.ends.length ? {ends: marks.ends} : {ends: undefined})}};
    }
    if (layer.references) {
      const references = placeReferences(chartReferences(item.value), data, {value: axis, ...(item.chart?.secondaryValueAxis ? {secondary:item.chart.secondaryValueAxis} : {})}, item.box, layer.plot, {...geometry,horizontal:chartIsHorizontal(item.value),chartType:typeOf(item.value),chart:item.value,layer:next});
      if (references) next = clearStackEnds(item.value, data, {...next, references}, axis, item.box, geometry);
    }
    item.chart!.layer = next;
  }
  return layoutChanged;
}
