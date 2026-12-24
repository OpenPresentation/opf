// 0.38: the bubble chart (chart.type 'bubble', a c:bubbleChart). Core owns how big each bubble is drawn, and the export writes the
// bubbleScale (chartBubbleExportScale) and sizeRepresents area with which PowerPoint draws them so. The largest bubble is
// CHART_BUBBLE_SCALE percent of a quarter of the plot area's shorter side; every other bubble's area is in proportion to its size. A bubble whose
// size is zero, negative or not a number is not drawn (showNegBubbles 0).
//
// The defaults are the ones in the chart designer's sample deck: bubbles at 55% of Office's default size, filled at 80% opacity with
// no outline, and the context bubbles of a highlight at 55% opacity.

/** The size of the largest bubble, in percent of CHART_BUBBLE_MAX_SHARE of the plot area's shorter side. */
export const CHART_BUBBLE_SCALE = 55;
/** The fill opacity of a bubble (a:alpha 80%). */
export const CHART_BUBBLE_OPACITY = 0.8;
/** The fill opacity of a context bubble, one a highlight leaves muted (a:alpha 55%). */
export const CHART_BUBBLE_MUTED_OPACITY = 0.55;
/** At scale 100, the diameter of the largest bubble as a share of the plot area's shorter side. */
export const CHART_BUBBLE_MAX_SHARE = 0.25;

/**
 * The radius of each row's bubble in a plot `width` by `height` (any unit; the radii are in the same unit), or null for a row whose bubble
 * is not drawn. `sizes` are the rows' sizes (core resolveChartData `size.values`); absent, every bubble takes the largest radius.
 */
export function chartBubbleRadii(sizes: readonly (number | null)[] | undefined, rows: number, width: number, height: number, scale: number = CHART_BUBBLE_SCALE): (number | null)[] {
  const largest = CHART_BUBBLE_MAX_SHARE * Math.max(0, Math.min(width, height)) * Math.max(0, scale) / 100 / 2;
  if (!sizes) return Array.from({length: rows}, () => largest);
  const positive = sizes.filter((size): size is number => typeof size === 'number' && Number.isFinite(size) && size > 0);
  const max = positive.length ? Math.max(...positive) : 0;
  return Array.from({length: rows}, (_, row) => {
    const size = sizes[row];
    return typeof size === 'number' && Number.isFinite(size) && size > 0 && max > 0 ? largest * Math.sqrt(size / max) : null;
  });
}

/**
 * opf#1734: the c:bubbleScale with which PowerPoint draws the largest bubble at the preview's `diameter` (CSS px) in a chart frame of
 * `width` by `height`. PowerPoint sizes bubbles by the chart's frame, not by its plot, and not in proportion to the scale: measured in
 * PowerPoint 16.0 build 20625 at scales 25 to 200, within about 1 px, diameter = s / (s + 3.28) x (the frame's shorter side - 17 px),
 * with s the scale over 100. (It holds while the axis labels fit in the frame, as they do beside an automatic plot.)
 */
export function chartBubbleExportScale(diameter: number, width: number, height: number): number {
  const share = diameter / (Math.min(width, height) - 17);
  if (!(share > 0)) return CHART_BUBBLE_SCALE;
  return share >= 0.47 ? 300 : Math.min(300, Math.max(1, Math.round(328 * share / (1 - share))));
}

/**
 * 0.38: the marker size, in points, of a scatter-straight-lines-with-markers chart's points (a connected scatter): the chart designer's 12 pt
 * circles. The PPTX export writes it as `c:marker/c:size`; a plain scatter keeps its 6 pt markers.
 */
export const CHART_CONNECTED_MARKER_SIZE = 12;
