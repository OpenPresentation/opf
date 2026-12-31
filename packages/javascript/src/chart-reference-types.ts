// The chart types that take explicit reference lines. A module of its own: chart-data.ts (validation) and chart-references.ts
// (placement) both read it, and chart-references.ts imports chart-data.ts.

/**
 * The chart types with one numeric value axis for every series: the category charts and combo. opf#1276: on a stacked chart a reference
 * stands on the axis of the totals, on a 100% stacked chart on the axis of the shares (0.6 is 60%).
 */
export const CHART_REFERENCE_TYPES: ReadonlySet<string> = new Set(['column', 'stacked-column', '100pct-stacked-column', 'bar', 'stacked-bar', '100pct-stacked-bar',
  'line', 'line-with-markers', 'stacked-line', 'stacked-line-with-markers', '100pct-stacked-line', '100pct-stacked-line-with-markers',
  'area', 'stacked-area', '100pct-stacked-area', 'combo']);
const HORIZONTAL_TYPES: ReadonlySet<string> = new Set(['bar', 'stacked-bar', '100pct-stacked-bar']);
/** A horizontal bar chart: its value axis runs from left to right. */
export const chartIsHorizontal = (chart: unknown): boolean => typeof chart === 'object' && chart !== null && HORIZONTAL_TYPES.has((chart as {type?: string}).type ?? '');
/**
 * True for a chart whose references are drawn over it, not as lines of its own: PowerPoint stacks every line of a stacked line chart, a
 * reference's own line included, and LibreOffice stops reading the shares of a 100% chart when a line joins it.
 */
export const chartReferencesOverlaid = (type: string | undefined): boolean => type !== undefined && /^(?:100pct-stacked-|stacked-line)/.test(type);

/** The preset dash names of a chart line's stroke (a reference line, error bars): the names a shape outline's `Stroke.dash` takes. */
export type ChartReferenceDash = 'solid' | 'dot' | 'dash' | 'longDash' | 'dashDot' | 'longDashDot' | 'longDashDotDot' | 'sysDot' | 'sysDash' | 'sysDashDot' | 'sysDashDotDot';
export const CHART_REFERENCE_DASHES: ReadonlySet<string> = new Set(['solid', 'dot', 'dash', 'longDash', 'dashDot', 'longDashDot', 'longDashDotDot', 'sysDot', 'sysDash', 'sysDashDot', 'sysDashDotDot']);
