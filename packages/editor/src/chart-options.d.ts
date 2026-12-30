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

/** OPF 0.40: one entry of `chart.comparisons`. */
export interface ChartComparisonOption { from: string; to: string; series?: string; as?: "percentage" | "difference"; label?: string }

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
  /** OPF 0.40: what `chart.bars` can set on this type. */
  bars: { width: boolean; radius: boolean; arrange: boolean };
  /** OPF 0.40: whether the type has slices, and a hole. */
  slices: { supported: boolean; hole: boolean };
  /** OPF 0.40: the data labels take a size, a color and a box of their own. */
  labelStyle: boolean;
  /** OPF 0.40: the type is a pictogram chart, whose icons `chart.pictogram` sets. */
  pictogram: boolean;
  /** OPF 0.40: the type can be divided into four fields (`chart.quadrants`), or state changes between categories (`chart.comparisons`). */
  quadrants: boolean;
  comparisons: boolean;
  /** OPF 0.40: the axes `chart.axes` can style, and whether the category axis carries numbers with a step. */
  axes: { category: boolean; value: boolean; secondary: boolean; categoryStep: boolean; log: { value: boolean; category: boolean } };
  /** OPF 0.41: whether a series can take a trendline. */
  trendline: boolean;
  /** OPF 0.40: the type takes `chart.series`. */
  series: boolean;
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
type Nullable<T> = { [K in keyof T]?: T[K] | null };
/** A line as `chart.axes` and `chart.series` state it: none, a dash or its parts (the width in reference pixels). */
export type ChartLineLook = "none" | ChartDash | ChartStrokeLook;
export type ChartStrokeLook = { color?: string; width?: number; dash?: ChartDash };
export type ChartDash = "solid" | "dot" | "dash" | "longDash" | "dashDot" | "longDashDot" | "longDashDotDot" | "sysDot" | "sysDash" | "sysDashDot" | "sysDashDotDot";
/** OPF 0.40: the look of one axis. */
export interface ChartAxisLook { gridlines?: ChartLineLook; labels?: "none" | { fontSize?: number; color?: string }; step?: number; scale?: "linear" | "log"; line?: ChartLineLook }
/** OPF 0.40: the look of one series. */
export interface ChartSeriesLook {
  stroke?: "none" | ChartStrokeLook;
  forecastFrom?: string;
  curve?: "straight" | "smooth";
  trendline?: ChartTrendlineType | { type: ChartTrendlineType; order?: number; period?: number; forward?: number; backward?: number; stroke?: "none" | ChartStrokeLook };
  marker?: ChartMarkerShape | { shape?: ChartMarkerShape; size?: number; fill?: string };
  fill?: string;
  opacity?: number;
  dataLabels?: { fontSize?: number; color?: string; chip?: string };
}
export type ChartTrendlineType = "linear" | "exponential" | "logarithmic" | "polynomial" | "power" | "moving-average";
export type ChartMarkerShape = "none" | "circle" | "square" | "diamond";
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
  dataLabels: { on: boolean; explicit: boolean; content: ChartLabelContent[]; position: ChartLabelPosition | "auto"; separator: string; fontSize?: number; color?: string; chip?: string };
  /** OPF 0.40: `chart.bars` as written ({} when absent). */
  bars: { width?: number; radius?: number; arrange?: "side-by-side" | "stacked" };
  /** OPF 0.40: `chart.slices` as written; `pulled` is empty when absent. */
  slices: { hole?: number; startAngle?: number; pulled: string[] };
  /** OPF 0.40: `chart.pictogram` as written ({} when absent). */
  pictogram: { icon?: string; per?: number; total?: number };
  /** OPF 0.40: `chart.quadrants` as written (undefined when absent) and `chart.comparisons` ([] when absent). */
  quadrants: { x?: number; y?: number; names?: string[] } | undefined;
  comparisons: ChartComparisonOption[];
  /** OPF 0.40: `chart.axes` as written ({} when absent). */
  axes: Partial<Record<"category" | "value" | "secondary", ChartAxisLook & { title?: string; min?: number; max?: number }>>;
  /** OPF 0.40: `chart.series` as written ([] when absent). */
  series: ({ name: string; draw?: "column" | "line"; axis?: "value" | "secondary" } & ChartSeriesLook)[];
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
  dataLabels?: "all" | "none" | "highlighted" | null | { content?: ChartLabelContent[]; position?: ChartLabelPosition | "auto"; separator?: string; fontSize?: number | null; color?: string | null; chip?: string | null };
  /** OPF 0.40: `null` removes `chart.bars`; a part replaces that part, and `null` removes it. */
  bars?: null | { width?: number | null; radius?: number | null; arrange?: "side-by-side" | "stacked" | null };
  /** OPF 0.40: `null` removes `chart.slices`; a part replaces that part, and `null` or an empty list removes it. */
  slices?: null | { hole?: number | null; startAngle?: number | null; pulled?: string[] | null };
  /** OPF 0.40: `null` removes `chart.pictogram`; a part replaces that part, and `null` removes it. */
  pictogram?: null | { icon?: string | null; per?: number | null; total?: number | null };
  /** OPF 0.40: `null` removes `chart.quadrants`; a part replaces that part, and `null` removes it. `{}` draws the two lines in the middle. */
  quadrants?: null | { x?: number | null; y?: number | null; names?: string[] | null };
  /** OPF 0.40: the whole list of `chart.comparisons`; `null` or an empty list removes it. */
  comparisons?: null | ChartComparisonOption[];
  /** OPF 0.40: `null` removes the looks of the axes (their titles and fixed ends stay); each axis merges its parts, and `null` removes an axis or a part. */
  axes?: null | Partial<Record<"category" | "value" | "secondary", null | Nullable<ChartAxisLook>>>;
  /** OPF 0.40: `null` removes the looks of the series (which are lines stays); each entry merges over the one of its name, and `null` removes a part. */
  series?: null | ({ name: string } & Nullable<ChartSeriesLook>)[];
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
