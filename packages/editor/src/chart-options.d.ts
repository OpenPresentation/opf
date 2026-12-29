import type { EditorChange, EditorSession, JsonPatchOperation } from "./index.js";

export type ChartLegendChoice = "default" | "none" | "top" | "bottom" | "left" | "right";
export type ChartLabelContent = "category" | "value" | "percent";
export type ChartLabelPosition = "center" | "inside-end" | "inside-base" | "outside-end" | "above" | "below" | "left" | "right";

export declare const CHART_LEGEND_POSITIONS: readonly ["default", "none", "top", "bottom", "left", "right"];
export declare const CHART_LABEL_CONTENT: readonly ["category", "value", "percent"];
/** The most colors `chart.colors` takes. */
export declare const CHART_COLORS_MAX: 24;
/** The scheme slots a chart color is offered from, in palette order. */
export declare const CHART_COLOR_SLOTS: readonly ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6"];

/** What a chart type can show (core's `chartOptionSupport`). */
export interface ChartOptionFields {
  /** `secondary`: the type can title a secondary value axis (combo charts). */
  axisTitles: { category: boolean; value: boolean; secondary: boolean };
  /** The axes whose start and end can be fixed. */
  axisLimits: { category: boolean; value: boolean; secondary: boolean };
  legend: boolean;
  dataLabels: {
    supported: boolean;
    content: ChartLabelContent[];
    /** Empty when labels have no position choice (area, doughnut, radar, funnel, treemap). */
    positions: ChartLabelPosition[];
    defaultPosition: ChartLabelPosition | null;
    /** True when the chart labels its marks by default: funnel and treemap, and a small chart (LH-03) whose value labels core draws (LH-100). */
    defaultOn: boolean;
  };
  /** What `chart.highlight` can name on this chart type: series, categories (one slice of a pie, one point of a line). */
  highlight: { series: boolean; categories: boolean };
}
/** The names a highlight can take on a chart, from its resolved data (empty when the data does not resolve). */
export interface ChartHighlightChoices { series: string[]; categories: string[] }
/** What the positions of `chart.colors` mean on a chart (RR-96): its plotted series, its slices or rows, or the colors a histogram, pareto or waterfall draws with. */
export interface ChartColorPositions {
  by: "series" | "categories" | "colors";
  /** One name per position (at most 24), in the order `chart.colors` is matched. */
  labels: string[];
  /** The scheme slots to offer as swatches. */
  slots: readonly string[];
}
/** A plotted series of a combo chart: drawn as columns ("bar") or as a line, on the primary or secondary value axis (FA-15). */
export interface ChartComboSeriesState {
  name: string;
  role: "bar" | "line";
  axis: "primary" | "secondary";
}
/** The fields as form state. */
export interface ChartOptionState {
  /** The chart's text alternative (empty when absent or decorative). */
  alt: string;
  /** True when the chart is marked decorative (alt is the empty string). */
  decorative: boolean;
  axisTitles: { category: string; value: string; secondary: string };
  /** The fixed ends of each axis; `null` is chosen from the data. */
  axisLimits: Record<"category" | "value" | "secondary", { min: number | null; max: number | null }>;
  legend: ChartLegendChoice;
  dataLabels: { on: boolean; explicit: boolean; content: ChartLabelContent[]; position: ChartLabelPosition | "auto"; separator: string };
  /** The series and categories `chart.highlight` names (empty lists when it is absent). */
  highlight: { series: string[]; categories: string[] };
  /** `chart.colors` as written, a ColorRef per position (empty when absent: the deck palette applies). */
  colors: string[];
}
export interface ChartOptionChange {
  /** The text alternative: what the data shows. Trimmed; an empty string or null removes it. */
  alt?: string | null;
  /** true marks the chart decorative (alt ""); false removes an empty alt. */
  decorative?: boolean;
  axisTitles?: { category?: string; value?: string; secondary?: string };
  /** Fix where an axis starts or ends, in the data's unit; `null` leaves the end to the data. */
  axisLimits?: Partial<Record<"category" | "value" | "secondary", { min?: number | null; max?: number | null }>>;
  /** Combo charts: the series drawn as lines, by name (at least one, and not every series). */
  lineSeries?: string[];
  /** Combo charts: the line series on the secondary value axis, by name. */
  secondaryAxis?: string[];
  legend?: ChartLegendChoice;
  dataLabels?: "all" | "none" | "highlighted" | null | { content?: ChartLabelContent[]; position?: ChartLabelPosition | "auto"; separator?: string };
  /** `null` removes the highlight; a list replaces that part (an empty list removes it) and the other part is kept. */
  highlight?: null | { series?: string[]; categories?: string[] };
  /**
   * RR-96: `chart.colors`, the colors by position. `null` removes it; a list replaces it: an entry is a hex color, a scheme color (`accent3`, which keeps following the
   * deck) or `var:<id>`, and `null` or `""` leaves that position to the deck palette (a gap before a chosen color is written as the palette color itself). At most 24.
   */
  colors?: null | Array<string | null>;
}
export interface PreparedChartOptions {
  action: "chart-options";
  chartPath: string;
  changed: boolean;
  patches: JsonPatchOperation[];
  presentation: unknown;
}

/** The chart path a selection path points at, or undefined. */
export declare function parseChartPath(path: string): string | undefined;
/** `combo` is present on a combo chart: its plotted series in data order. Pass the `document` for a dataset-backed chart. */
/** LH-100: `layer` is the chart layer core composed for the chart (`item.chart.layer`, `undefined` when it has none); without the key, core's small-chart rule is read on the data alone. */
export interface ChartOptionReadOptions { layer?: unknown }
export declare function readChartOptions(chart: unknown, presentation?: unknown, options?: ChartOptionReadOptions): { target: unknown; fields: ChartOptionFields; choices: ChartHighlightChoices; colors: ChartColorPositions; state: ChartOptionState; combo?: { series: ChartComboSeriesState[] } };
export declare function prepareChartOptions(presentation: unknown, chartPath: string, change: ChartOptionChange, options?: ChartOptionReadOptions): PreparedChartOptions;
export declare function setChartOptions(editor: EditorSession, chartPath: string, change: ChartOptionChange, meta?: Record<string, unknown> & ChartOptionReadOptions): EditorChange & { action: "chart-options"; chartPath: string; changed: boolean };
