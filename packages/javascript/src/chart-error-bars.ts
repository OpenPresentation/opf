// 0.38: error bars (`chart.errorBars`) and the invisible offset of a stack (`chart.mapping.offset`), from the chart designer's sample decks:
// the stick of a lollipop (dot plot), dots with error bars, streams, ridgelines and floating bars.
//
// Core owns what is drawn: which series carries bars and how far each bar reaches in each row (resolveChartData `errorBars`, from
// `resolveChartErrorBars` here), what the default color is (`chartErrorBarColor`), and where the offset lifts a stack
// (resolveChartData `offset`, read by `stackCategoryValues` as its base). The preview (opf-render charts.js) draws the bars and the
// PPTX export (opf-pptx chart-error-bars.js) writes them as native c:errBars, so both engines agree.
import {applyLuminance, chartHighlightColors, isDarkColor, normalizeHexColor} from './color.js';
import {chartOptionTarget} from './chart-options.js';
import {CHART_REFERENCE_DASHES, type ChartReferenceDash} from './chart-reference-types.js';

/** The chart types that draw error bars: the clustered column and bar, the line (with or without markers) and the four XY types. */
export const CHART_ERROR_BAR_TYPES: ReadonlySet<string> = new Set(['column', 'bar', 'line', 'line-with-markers', 'scatter', 'scatter-straight-lines', 'scatter-straight-lines-with-markers', 'bubble']);
/** The chart types whose stack `mapping.offset` lifts (the 100% stacked types are not among them: their shares have no base). */
export const CHART_OFFSET_TYPES: ReadonlySet<string> = new Set(['stacked-area', 'stacked-column', 'stacked-bar']);
/**
 * The default line width of an error bar, in reference pixels at a 720-pixel short edge (1.5 points, the chart designer's thin bar), the unit
 * of every chart line width: the preview draws it at the slide's scale and the PPTX export writes it as EMU at that scale, as a reference line.
 */
export const CHART_ERROR_BAR_WIDTH = 2;
/** The length of an end cap across a bar with no marker under it, in points. A bar from a marker takes the marker's diameter. */
export const CHART_ERROR_BAR_CAP = 6;
/**
 * The chart designer's muted gray for error bars, as the HSL luminance transform PowerPoint applies to the text color (tx1): 33.508 % of its
 * lightness plus 66.492 % (`<a:schemeClr val="tx1"><a:lumMod val="33508"/><a:lumOff val="66492"/></a:schemeClr>`).
 */
export const CHART_ERROR_BAR_MUTED_LUMINANCE = Object.freeze({lumMod: 33508, lumOff: 66492});

/** How far an error bar reaches: a fixed amount, a percent of each value (0 to 100), or each row's amount from a column. */
export type ChartErrorAmount = number | {percent: number} | {column: string};
/** The axis error bars run along: the value axis, or an XY chart's X axis. */
export type ChartErrorBarAxis = 'value' | 'x';
/** The line of error bars: width in reference pixels, dash, and the authored ColorRef when there is one. */
export interface ChartErrorBarStroke {color?: unknown; width: number; dash: ChartReferenceDash}

/** One series' error bars as both engines draw them. */
export interface ResolvedChartErrorBars {
  /** The entry's position in `chart.errorBars`. */
  index: number;
  /** The series the bars belong to: its position among the plotted series (0 is the first series after the category and X columns). */
  series: number;
  /** The series' column name. */
  column: string;
  /** 'value': along the value axis; 'x': along an XY chart's X axis. */
  axis: ChartErrorBarAxis;
  /** The amounts: an absent side takes the other side's amount (a one-sided bar has an explicit 0). */
  plus: ChartErrorAmount;
  minus: ChartErrorAmount;
  /** Each row's bar length on each side, never negative; null where that side draws no bar (no value, or an amount that is not a number). */
  plusValues: (number | null)[];
  minusValues: (number | null)[];
  endCap: boolean;
  /** The line ({@link chartErrorBarStroke}): width in reference pixels (0 draws no bars), dash, and the authored ColorRef when there is one. */
  stroke: ChartErrorBarStroke;
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** True when the chart type draws error bars. */
export function chartErrorBarsSupported(type: unknown): boolean {
  return typeof type === 'string' && CHART_ERROR_BAR_TYPES.has(type.trim().toLowerCase());
}

/** True when the chart type's stack can be lifted by `mapping.offset`. */
export function chartOffsetSupported(type: unknown): boolean {
  return typeof type === 'string' && CHART_OFFSET_TYPES.has(type.trim().toLowerCase());
}

/** The column an amount names (`{ column }`), or undefined. */
export function chartErrorAmountColumn(amount: unknown): string | undefined {
  return record(amount) && typeof amount.column === 'string' ? amount.column : undefined;
}

/** An authored amount in its canonical form, or undefined for a value the schema does not allow. */
export function chartErrorAmount(amount: unknown): ChartErrorAmount | undefined {
  if (typeof amount === 'number') return Number.isFinite(amount) && amount >= 0 ? amount : undefined;
  if (record(amount) && typeof amount.percent === 'number') return Number.isFinite(amount.percent) && amount.percent >= 0 ? {percent: amount.percent} : undefined;
  const column = chartErrorAmountColumn(amount);
  return column !== undefined ? {column} : undefined;
}

/** True for an amount that draws no bar (a fixed 0 or 0 percent). */
export function chartErrorAmountIsZero(amount: ChartErrorAmount): boolean {
  return amount === 0 || (record(amount) && (amount as {percent?: number}).percent === 0);
}

/**
 * Each row's bar length for an amount: `values` are the values the bars start from (the series' Y values, or the rows' X values for a bar
 * along the X axis), `columnValues` the amount column's numbers (for `{ column }`). A row without a value draws no bar (null).
 */
export function chartErrorBarLengths(amount: ChartErrorAmount, values: readonly (number | null)[], columnValues?: readonly (number | null)[]): (number | null)[] {
  return values.map((value, row) => {
    if (value === null || !Number.isFinite(value)) return null;
    if (typeof amount === 'number') return amount;
    if ('percent' in amount) return Math.abs(value) * amount.percent / 100;
    const cell = columnValues?.[row];
    return cell === null || cell === undefined || !Number.isFinite(cell) ? null : Math.abs(cell);
  });
}

/** The axis error bars run along (`errorBars.axis`): 'x' only on an XY chart; every other type draws its bars along the value axis. */
export function chartErrorBarAxis(type: unknown, axis: unknown): ChartErrorBarAxis {
  return axis === 'x' && chartOptionTarget(type)?.kind === 'scatter' ? 'x' : 'value';
}

/**
 * The line of error bars (`errorBars.stroke`, a ReferenceLineStroke): the authored color (the engines resolve it; absent, see
 * {@link chartErrorBarColor}), the width in reference pixels ({@link CHART_ERROR_BAR_WIDTH} by default; 0 or 'none' draws no bars) and the
 * dash ('solid' by default).
 */
export function chartErrorBarStroke(stroke: unknown): ChartErrorBarStroke {
  if (stroke === 'none') return {width: 0, dash: 'solid'};
  const authored = record(stroke) ? stroke : {};
  return {
    ...(authored.color !== undefined ? {color: authored.color} : {}),
    width: typeof authored.width === 'number' && Number.isFinite(authored.width) && authored.width >= 0 ? authored.width : CHART_ERROR_BAR_WIDTH,
    dash: typeof authored.dash === 'string' && CHART_REFERENCE_DASHES.has(authored.dash) ? authored.dash as ChartReferenceDash : 'solid',
  };
}

/**
 * The value range the error bars reach, along `axis`: each bar's start value minus its minus side and plus its plus side. The axes of both
 * engines hold these ends, so a bar is never cut at the plot's edge; bars that draw no line (width 0) reach nothing. `start(bar, row)` is the
 * value the bar starts from.
 */
export function chartErrorBarExtents(bars: readonly ResolvedChartErrorBars[] | undefined, start: (bar: ResolvedChartErrorBars, row: number) => number | null, axis: ChartErrorBarAxis): number[] {
  const out: number[] = [];
  for (const bar of bars ?? []) {
    if (bar.axis !== axis || !(bar.stroke.width > 0)) continue;
    bar.plusValues.forEach((plus, row) => {
      const value = start(bar, row);
      if (value === null || !Number.isFinite(value)) return;
      if (plus !== null && plus > 0) out.push(value + plus);
      const minus = bar.minusValues[row];
      if (minus !== null && minus !== undefined && minus > 0) out.push(value - minus);
    });
  }
  return out.filter(Number.isFinite);
}

/**
 * The default color of error bars on a chart that stands on `surface` with text color `text` (both hex). On a light chart (dark text on a
 * light surface) it is the chart designer's gray: the text color with {@link CHART_ERROR_BAR_MUTED_LUMINANCE} (`designer: true`, which the
 * PPTX export writes as the theme's text color with that transform when the theme holds the text color). On a dark chart it is the muted
 * neutral of a highlight (core chartHighlightColors), since a lighter text color would stand out there. A chart with a highlight draws a
 * series' bars in the highlight's own colors instead (the engines pass those).
 */
export function chartErrorBarColor(surface: string, text: string): {hex: string; designer: boolean} {
  const fill = normalizeHexColor(surface)?.slice(0, 7) ?? '#FFFFFF';
  const ink = normalizeHexColor(text)?.slice(0, 7) ?? '#000000';
  if (!isDarkColor(fill) && isDarkColor(ink)) return {hex: applyLuminance(ink, CHART_ERROR_BAR_MUTED_LUMINANCE.lumMod, CHART_ERROR_BAR_MUTED_LUMINANCE.lumOff).toUpperCase(), designer: true};
  return {hex: chartHighlightColors(fill, ink, ink).muted.toUpperCase(), designer: false};
}
