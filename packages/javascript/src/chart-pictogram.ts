// OPF 0.40: the `pictogram` chart type: one row of icons per category, filled up to its value.
//
// Core lays the rows out once: the preview draws the icons there, and the PowerPoint export writes a native bar chart whose bars are filled
// with a stacked picture of the icon (c:pictureFormat stackScale, one picture per `per` units). A bar that is as thick as one icon's step is
// long keeps the icon's proportions, so the step is a share of the row's height, or less where the row is too short for its icons.
import { chartTextSize, type ChartValueAxis } from './chart-axis.js';
import { chartNumber, type ResolvedChartData } from './chart-data.js';
import { chartLabelFontPx } from './chart-form.js';
import { columnValueLabel, type ChartPlotInset } from './chart-layer.js';
import { chartOptionTarget, resolveChartOptions } from './chart-options.js';
import { BREAKABLE, type ChartPlotGeometry } from './chart-plot.js';
import type { IconPart } from './icons.js';

interface Box { x: number; y: number; width: number; height: number }

export const PICTOGRAM_CHART_TYPE = 'pictogram';
/** The most icons one row holds; a row that needs more gets icons that stand for more. */
export const PICTOGRAM_MAX_ICONS = 100;
/** The most icons in the longest row when the chart does not say what one stands for. */
const PICTOGRAM_AUTO_ICONS = 20;
/** An icon's step along its row, as a share of the row's height. */
const PICTOGRAM_STEP = 0.75;
/** The icon's side as a share of its step. A glyph has a margin of its own in its box; a circle fills its box. */
export const pictogramIconShare = (pictogram: { parts?: unknown }): number => pictogram.parts ? 0.9 : 0.75;
/** The names' distance from the icons in chart text sizes, and the room beside their measured width: PowerPoint sets them this far off, and in a wider face where the deck's is missing. */
export const PICTOGRAM_NAME_GAP = 1;
const PICTOGRAM_NAME_ROOM = 1.12;
/** The value's text size over the chart's. */
const PICTOGRAM_VALUE_SCALE = 1.2;

/** The rows of a pictogram chart, in slide pixels. */
export interface ChartLayerPictogram {
  /** What one icon stands for. */
  per: number;
  /** The icons in a full row: `total`, or as many as the largest value needs. */
  icons: number;
  /** The rows show gray icons up to `icons`. */
  rest: boolean;
  /** The length of one icon's place along its row, which is also the thickness of a row's icons. */
  step: number;
  /** The value of each row, null for a gap; a negative value draws no icon. */
  values: (number | null)[];
  /** The value labels: their text size, bold, and where the values stand: after the full row, or after each row's own last icon. */
  labels?: { fontSize: number; after: 'row' | 'icon'; gap: number };
  /** The width of the category names at the start of the rows. */
  gutter: number;
  /** The icon's reference as written, and its glyph in a 24 by 24 box. Absent parts: a filled circle. */
  icon?: string;
  parts?: IconPart[];
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const positive = (value: unknown): number | undefined => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
/** The smallest 1, 2 or 5 times a power of ten that is at least `value`. */
const roundUp = (value: number): number => {
  const power = 10 ** Math.floor(Math.log10(value) + 1e-9);
  return Number(([1, 2, 5].find((step) => step * power >= value * (1 - 1e-9)) ?? 10) * power);
};
/** Whole icons that hold `value`, forgiving the last bit of a division. */
const iconsFor = (value: number, per: number): number => Math.max(1, Math.ceil(value / per - 1e-9));

/** Whether a chart is a pictogram. */
export const isPictogramChart = (chart: unknown): boolean => record(chart) && typeof chart.type === 'string' && chart.type.trim().toLowerCase() === PICTOGRAM_CHART_TYPE;

/** What one icon stands for and how many a row holds, with `raised` when the authored `per` needed more than PICTOGRAM_MAX_ICONS of them. */
export function pictogramCounts(chart: unknown, values: readonly (number | null)[]): { per: number; icons: number; rest: boolean; raised?: number } {
  const options = record(chart) && record(chart.pictogram) ? chart.pictogram : {};
  const largest = Math.max(0, ...values.map((value) => value ?? 0)), authored = positive(options.per);
  const total = positive(options.total) === undefined ? undefined : Math.min(PICTOGRAM_MAX_ICONS, Math.max(1, Math.round(options.total as number)));
  let per = authored ?? (largest <= PICTOGRAM_AUTO_ICONS ? 1 : roundUp(largest / (total ?? PICTOGRAM_AUTO_ICONS)));
  const raised = iconsFor(largest, per) > PICTOGRAM_MAX_ICONS;
  if (raised) per = roundUp(largest / PICTOGRAM_AUTO_ICONS);
  const needed = iconsFor(largest, per);
  return { per, icons: Math.max(total ?? 0, needed), rest: total !== undefined, ...(raised ? { raised: authored ?? 1 } : {}) };
}

/** The rows of a pictogram chart in its box with their plot and value axis, or undefined for any other chart. */
export function chartPictogram(chart: unknown, data: ResolvedChartData, box: Box, geometry: Omit<ChartPlotGeometry, 'box'>): { pictogram: ChartLayerPictogram; plot: ChartPlotInset; valueAxis: ChartValueAxis; raised?: number } | undefined {
  if (!isPictogramChart(chart) || !data.ok || !data.rows.length || data.columns.length < 2) return undefined;
  const { scale } = geometry;
  if (![box.width, box.height, scale].every(Number.isFinite) || box.width <= 0 || box.height <= 0 || scale <= 0) return undefined;
  const values = data.rows.map((row) => chartNumber(row[1])), { per, icons, rest, raised } = pictogramCounts(chart, values);
  const fontPx = chartTextSize({ width: box.width, height: box.height, scale, minFontSizePx: geometry.minFontSizePx }) * scale, gap = fontPx * 0.5;
  const measure = (text: string, size = fontPx) => geometry.measure(text, size), rtl = geometry.direction === 'rtl';
  const names = data.rows.map((row) => row[0] === null || row[0] === undefined ? '' : String(row[0]).replace(/[\r\n]+/g, ' '));
  const nameWidth = (text: string) => measure(text) * PICTOGRAM_NAME_ROOM, nameGap = fontPx * PICTOGRAM_NAME_GAP;
  const longestWord = Math.max(0, ...names.flatMap((name) => name.split(BREAKABLE).map(nameWidth)));
  const gutter = Math.min(Math.max(box.width * 0.3, Math.min(box.width * 0.4, longestWord + nameGap)), Math.max(0, ...names.map(nameWidth)) + nameGap);
  const labels = resolveChartOptions(chart, chartOptionTarget(PICTOGRAM_CHART_TYPE)), labeled = labels.dataLabelsOff !== true;
  const labelPx = chartLabelFontPx(chart, scale) ?? fontPx * PICTOGRAM_VALUE_SCALE;
  // The labels are bold: a tenth wider than the measured regular weight. A box keeps a quarter of their size at each side, and PowerPoint moves one
  // that would end past the chart back over the icons.
  const boxed = labels.dataLabels?.chip !== undefined;
  const labelWidth = labeled ? gap + (boxed ? labelPx * 0.75 : 0) + 1.1 * Math.max(0, ...values.map((value) => value === null ? 0 : measure(columnValueLabel(data, 1, value, geometry.language), labelPx))) : 0;
  const row = box.height / data.rows.length, step = Math.max(1, Math.min(row * PICTOGRAM_STEP, (box.width - gutter - labelWidth) / icons));
  const width = step * icons, start = gutter, end = Math.max(0, box.width - gutter - width);
  return {
    pictogram: { per, icons, rest, step, values, gutter, ...(labeled ? { labels: { fontSize: labelPx, after: rest ? 'row' as const : 'icon' as const, gap } } : {}) },
    plot: { left: rtl ? end : start, right: rtl ? start : end, top: 0, bottom: 0 },
    valueAxis: { min: 0, max: per * icons, majorUnit: per },
    ...(raised === undefined ? {} : { raised }),
  };
}
