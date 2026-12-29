// OPF 0.40: the form of a chart's marks: `chart.bars` (how much of its space a bar fills, rounded ends, a combo's columns stacked) and
// `chart.slices` (a doughnut's hole, where the first slice starts, slices pulled out).
//
// One resolution for every engine. Bars keep PowerPoint's model: `width` becomes a gap width (`c:gapWidth`, a whole percent of one bar's
// width, 0 to 500), and the preview draws its bars from that same number, so a share PowerPoint cannot write is drawn as it writes it.
// A pulled slice moves out by a share of the ring's radius (`c:explosion`), and the ring shrinks so the pulled slice stays in its place.

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const between = (value: unknown, low: number, high: number): value is number => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;

/**
 * LH-176: the gap between two categories' bars, as a percent of one bar's width (DrawingML `c:gapWidth`): 80 for clustered bars and
 * columns, 50 for stacked and 100% stacked ones. Their series overlap 0 (clustered: side by side) or 100 (stacked: on one another)
 * (`c:overlap`). The PPTX export writes these values and the preview draws its bars from `chartBarGeometry`, so both agree.
 */
export const CHART_BAR_GAP_WIDTH = Object.freeze({clustered: 80, stacked: 50});
/** The widest gap PowerPoint takes (`c:gapWidth`): a lone bar fills at least a sixth of its space. */
export const CHART_BAR_MAX_GAP_WIDTH = 500;

const isStacked = (grouping: string | undefined): boolean => grouping === 'stacked' || grouping === 'percentStacked';

/** How a chart's bars are grouped: a combo's columns stand side by side unless `bars.arrange` stacks them. `grouping` is the type's own. */
export function chartBarGrouping(chart: unknown, grouping: string): string {
  return record(chart) && chart.type === 'combo' && record(chart.bars) && chart.bars.arrange === 'stacked' ? 'stacked' : grouping;
}

/** The gap between two categories' bars (`c:gapWidth`) for `bars.width`, the share of a category's space its bars fill together, else the default. */
export function chartBarGapWidth(chart: unknown, seriesCount: number, grouping: string | undefined): number {
  const width = record(chart) && record(chart.bars) ? chart.bars.width : undefined, stacked = isStacked(grouping);
  if (!between(width, Number.MIN_VALUE, 1)) return stacked ? CHART_BAR_GAP_WIDTH.stacked : CHART_BAR_GAP_WIDTH.clustered;
  const bars = stacked ? 1 : Math.max(1, seriesCount);
  return Math.min(CHART_BAR_MAX_GAP_WIDTH, Math.round(100 * bars * (1 - width) / width));
}

/** `bars.radius` in reference pixels where the type draws rounded ends (`rounded`: bars side by side); 0 otherwise. */
export function chartBarRadius(chart: unknown, grouping: string | undefined): number {
  const radius = record(chart) && record(chart.bars) ? chart.bars.radius : undefined;
  return !isStacked(grouping) && between(radius, 0, 1000) ? radius : 0;
}

/** The corner radius a bar of this size is drawn with: `radius` (in the box's pixels), at most half its thickness and its whole length. */
export function chartBarCorner(radius: number, box: {width: number; height: number}, horizontal: boolean): number {
  const thickness = horizontal ? box.height : box.width, length = horizontal ? box.width : box.height;
  return Math.max(0, Math.min(radius, thickness / 2, length));
}

/** The hole of a doughnut, as a share of its radius (`c:holeSize` 50). */
export const CHART_DOUGHNUT_HOLE = 0.5;
/** How far a pulled slice moves out, as a share of the ring's radius (`c:explosion` 12). */
export const CHART_PULLED_SLICE = 0.12;

export interface ChartSliceForm {
  /** The hole as a share of the doughnut's radius, a whole percent (`c:holeSize`). A pie ignores it. */
  hole: number;
  /** Where the first slice starts, in whole degrees clockwise from the top (`c:firstSliceAng`), 0 to 359. */
  startAngle: number;
  /** The rows of the slices pulled out. */
  pulled: readonly number[];
}

/** The form of a pie's or doughnut's slices. `rows` are the chart's drawn rows; names match a row's label as text, as `highlight` matches them. A doughnut of several rings pulls no slice out. */
export function chartSliceForm(chart: unknown, rows: readonly (readonly unknown[])[], rings = 1): ChartSliceForm {
  const slices = record(chart) && record(chart.slices) ? chart.slices : {};
  const names = rings === 1 && Array.isArray(slices.pulled) ? slices.pulled : [];
  return {
    hole: between(slices.hole, 0.1, 0.9) ? Math.round(slices.hole * 100) / 100 : CHART_DOUGHNUT_HOLE,
    startAngle: between(slices.startAngle, 0, 360) ? Math.round(slices.startAngle) % 360 : 0,
    pulled: rows.flatMap((row, index) => names.includes(row[0] === null || row[0] === undefined ? '' : String(row[0])) ? [index] : []),
  };
}

/** The ring's outer radius inside a square of half side `radius`: with a slice pulled out the ring is smaller, so that slice stays inside. */
export function chartSliceRadius(radius: number, form: ChartSliceForm): number {
  return form.pulled.length ? radius / (1 + CHART_PULLED_SLICE) : radius;
}

/** `dataLabels.fontSize` in the chart box's pixels (a point is 4/3 of a reference pixel), or undefined where the labels take the chart text size. */
export function chartLabelFontPx(chart: unknown, scale: number): number | undefined {
  const size = record(chart) && record(chart.dataLabels) ? chart.dataLabels.fontSize : undefined;
  return between(size, 1, 400) ? size * 4 / 3 * scale : undefined;
}
