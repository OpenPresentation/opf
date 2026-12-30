// RR-35: chart options (axis titles, legend position, data labels).
//
// One normalization and one support table for every engine. The preview
// (opf-render), the PPTX exporter and importer (opf-pptx) and the validator all
// read the same resolved options, so a chart that asks for something a type cannot
// show is adapted the same way everywhere and reported with the same
// `chart-option-adapted` diagnostic. Decks that carry none of the three fields
// resolve to `active: false` and nothing in any engine changes.
import {CHART_COMPARISON_TYPES} from './chart-overlays.js';
import {chartSeriesWithLabels, chartStyleAdaptations} from './chart-style.js';
import { CHART_AXIS_NAMES, chartAxisLimits, chartAxisTitle, chartSeriesEntries } from './chart-series.js';
import {groupNumber} from './number-grouping.js';
import {formatNumber, formatPercentNumber, numberingSystemOf, plainLanguageTag} from './numerals.js';

/** The chart constructs the engines draw. Every catalog chart type id resolves to one (see `chartOptionTarget`). */
/** `combo` (FA-15) draws clustered columns and line series in one plot, the lines optionally on a secondary value axis. */
/** 0.38: `stock` draws open-high-low-close candlesticks (a c:stockChart); `sunburst` the rings of a hierarchy (a chartex sunburst). */
export type ChartOptionKind = 'bar' | 'line' | 'area' | 'pie' | 'doughnut' | 'scatter' | 'radar' | 'treemap' | 'histogram' | 'pareto' | 'box' | 'waterfall' | 'funnel' | 'map' | 'combo' | 'stock' | 'sunburst' | 'pictogram' | 'radial-bar';
export interface ChartOptionTarget {
  kind: ChartOptionKind;
  /** Stacked and 100% stacked columns, bars, lines and areas: their data labels have no outside-end position. */
  stacked?: boolean;
  /** XY charts whose points are joined in row order (scatter-straight-lines, scatter-straight-lines-with-markers). */
  lines?: boolean;
  /** False: an XY chart that draws no marker at its points (scatter-straight-lines). Undefined: a marker at each point (scatter; a bubble's marker is its bubble). */
  markers?: boolean;
  /** Bubble charts: each point is a bubble sized by `mapping.size` (core resolveChartData `size`). */
  bubble?: boolean;
  /** 0.38: the 100% stacked columns, bars and areas (their stack has no base for `mapping.offset`). */
  percent?: boolean;
  /** 0.38: the bullet chart (a bar chart's options, but no error bars). */
  bullet?: boolean;
}
export type ChartLegendPosition = 'none' | 'top' | 'bottom' | 'left' | 'right';
export type ChartLabelContent = 'category' | 'value' | 'percent';
export type ChartLabelPosition = 'center' | 'inside-end' | 'inside-base' | 'outside-end' | 'above' | 'below' | 'left' | 'right';

export interface ChartOptionDiagnostic {
  code: 'chart-option-adapted';
  /** The option that was adapted: `axes.category.title`, `axes.value.title`, `axes.secondary.title` (and their `min` and `max`), `legend`, `dataLabels`, `dataLabels.content`, `dataLabels.position`, `dataLabels.separator`, `series.0.draw`, `series.0.axis`, `dataLabels.marks`, `highlight.series`, `highlight.categories`, `highlight.related`, `colorBy`, `errorBars` or `errorBars.<n>.axis`. */
  option: string;
  reason: 'unsupported-type' | 'unsupported-content' | 'unsupported-position';
  message: string;
}

export interface ResolvedChartDataLabels {
  /** Canonical order: category, value, percent. Never empty. */
  content: ChartLabelContent[];
  /** The concrete position, or null for a construct whose labels have no position choice (area, doughnut, radar, treemap). On a combo chart, the column series' position. */
  position: ChartLabelPosition | null;
  /** Combo charts only: the concrete position of the line series' labels (`position` is the column series' one). */
  linePosition?: ChartLabelPosition;
  /** opf#1905: a combo chart whose author names no position: core places each label (chartComboLabels). */
  placed?: boolean;
  separator: string;
  /** OPF 0.40: the labels' own size in points, text color and box color (ColorRefs as written). Absent: the chart text size, the color core chooses, no box. */
  fontSize?: number;
  color?: string;
  chip?: string;
  /**
   * 0.38: `dataLabels.marks`: which marks carry labels (their content, position and separator are the ones above). Absent: every mark
   * is labeled. `tier` is the highlight tier whose marks are labeled (kept only with a highlight that names something; `related`
   * includes the highlighted marks); `series` and `categories` name further marks. Pass it with the data to {@link chartLabelMarks}.
   */
  marks?: ResolvedChartLabelMarks;
}

/** 0.38: the resolved `dataLabels.marks` of a chart type that can label some of its marks. */
export interface ResolvedChartLabelMarks {
  tier?: 'highlighted' | 'related';
  series: string[];
  categories: string[];
}

/** FA-14: the series and category names `chart.highlight` keeps for a chart type (what the type cannot highlight is dropped, with a diagnostic). */
export interface ResolvedChartHighlight {
  /** Series (column) names whose marks take the accent color. */
  series: string[];
  /** Category (row label) names whose marks take the accent color. */
  categories: string[];
  /**
   * 0.38: `highlight.related`: the series and category names whose marks take the related color, the second tier of a story (the
   * peers of the highlighted mark). A name that is also highlighted is highlighted. Absent when the chart names none or cannot draw them.
   */
  related?: string[];
}

export interface ResolvedChartOptions {
  /** True when the chart carries at least one option (after adaptation); false means every engine keeps today's output. */
  active: boolean;
  /** `secondary` titles the secondary value axis of a combo chart. */
  axisTitles: {category?: string; value?: string; secondary?: string};
  /** Undefined = no legend option: each engine keeps its default (a right legend on multi-series, pie and doughnut charts). */
  legend?: ChartLegendPosition;
  dataLabels?: ResolvedChartDataLabels;
  /** True when the chart's labels sit at the foot of its columns or bars by default, because it draws error bars. */
  labelsAtFoot?: true;
  /** True when `dataLabels: "none"` switches off the labels a construct draws by default (funnel values, treemap category names). */
  dataLabelsOff?: boolean;
  /**
   * FA-14: the names `chart.highlight` keeps; undefined when the chart has no highlight or its type can highlight nothing it names.
   * It does not make `active` true: a highlight changes the colors of marks, never the geometry or the reserved space.
   */
  highlight?: ResolvedChartHighlight;
  /**
   * FR-20: `category` when a column or bar chart colors each category's bar with its own color (`chart.colorBy: category`); undefined
   * otherwise. Like a highlight it changes colors only. An engine applies it to a chart of one plotted series (more keep one color each).
   */
  colorBy?: 'category';
  diagnostics: ChartOptionDiagnostic[];
}

export interface ChartOptionSupport {
  /** `secondary`: the construct can have a secondary value axis (a combo chart with a line series on `axis` "secondary"). */
  axisTitles: {category: boolean; value: boolean; secondary: boolean};
  /** OPF 0.40: the axes whose ends `chart.axes` can fix: axes of numbers that show a range of the data. */
  axisLimits: {category: boolean; value: boolean; secondary: boolean};
  legend: boolean;
  /** FA-14: what `chart.highlight` can name: series (a whole series' marks) and categories (one category's marks, or a pie slice). */
  highlight: {series: boolean; categories: boolean};
  /** FR-20: `chart.colorBy: category` (a color per category of a one-series column or bar chart, not stacked). */
  colorBy: boolean;
  /**
   * 0.38: `chart.errorBars` (clustered columns and bars, lines that are not stacked, and the XY types); `x`: bars along the X axis too
   * (the XY types only).
   */
  errorBars: {supported: boolean; x: boolean};
  /** OPF 0.40: what `chart.bars` can set: the bars' `width` (column and bar types, a combo's columns), rounded ends (`radius`, bars side by side), a combo's `arrange`. */
  bars: {width: boolean; radius: boolean; arrange: boolean};
  /** OPF 0.40: what `chart.slices` can set: pies and doughnuts, the hole on a doughnut only. */
  slices: {supported: boolean; hole: boolean};
  /** 0.38: `chart.mapping.offset` (stacked columns, bars and areas, not 100% stacked). */
  offset: boolean;
  dataLabels: {
    supported: boolean;
    content: readonly ChartLabelContent[];
    /** Empty when labels have no position choice. A combo chart lists the column positions, then the line-only ones. */
    positions: readonly ChartLabelPosition[];
    /** The position `auto` resolves to; null with no positions. */
    defaultPosition: ChartLabelPosition | null;
    /** True for the constructs that label their marks by default (funnel, treemap): `dataLabels: "none"` removes those labels. */
    defaultOn: boolean;
  };
}

const END_POSITIONS: readonly ChartLabelPosition[] = ['center', 'inside-end', 'inside-base', 'outside-end'];
const STACKED_POSITIONS: readonly ChartLabelPosition[] = ['center', 'inside-end', 'inside-base'];
const POINT_POSITIONS: readonly ChartLabelPosition[] = ['above', 'below', 'left', 'right', 'center'];
const PIE_POSITIONS: readonly ChartLabelPosition[] = ['center', 'inside-end', 'outside-end'];
const NONE: readonly ChartLabelPosition[] = [];
const RING_POSITIONS: readonly ChartLabelPosition[] = ['center', 'outside-end'];
/** OPF 0.40: the kinds whose data labels take their own size, color and box. */
const labelStyleKinds: ReadonlySet<ChartOptionKind> = new Set(['bar', 'line', 'area', 'pie', 'doughnut', 'scatter', 'radar', 'combo', 'pictogram']);
const SIDE_POSITIONS: readonly ChartLabelPosition[] = ['left', 'right'];
const VALUE_ONLY: readonly ChartLabelContent[] = ['value'];
const VALUE_CATEGORY: readonly ChartLabelContent[] = ['category', 'value'];
const ALL_CONTENT: readonly ChartLabelContent[] = ['category', 'value', 'percent'];

const COMBO_POSITIONS: readonly ChartLabelPosition[] = ['center', 'inside-end', 'inside-base', 'outside-end', 'above', 'below', 'left', 'right'];
const categoryKinds: ReadonlySet<ChartOptionKind> = new Set(['bar', 'line', 'area', 'scatter', 'histogram', 'pareto', 'box', 'waterfall', 'funnel', 'combo', 'stock']);
const valueKinds: ReadonlySet<ChartOptionKind> = new Set(['bar', 'line', 'area', 'scatter', 'histogram', 'pareto', 'box', 'waterfall', 'combo', 'stock']);
// 0.38: a stock chart takes a legend option, but shows none by default (its four series are one candlestick each period).
const legendKinds: ReadonlySet<ChartOptionKind> = new Set(['bar', 'line', 'area', 'pie', 'doughnut', 'scatter', 'radar', 'box', 'combo', 'stock']);

// FA-14: columns, bars, lines (a category highlight marks its points), scatter points, pie and doughnut slices take category highlights; columns, bars,
// lines, areas, scatter and radar take series highlights. The chartex constructs take neither (docs/chart-options.md).
const highlightSeriesKinds: ReadonlySet<ChartOptionKind> = new Set(['bar', 'line', 'area', 'scatter', 'radar']);
// 0.38: the kinds whose labels are one per mark in both engines, so `dataLabels.marks` can label some of them.
const labelMarksKinds: ReadonlySet<ChartOptionKind> = new Set(['bar', 'line', 'area', 'pie', 'doughnut', 'scatter', 'radar', 'map', 'combo']);
// 0.38: a scatter's categories are its point names (the category column): a category highlight colors those points.
// 0.38: a sunburst's categories are the labels of its branches and leaves, at any level. A stock chart takes no highlight: PowerPoint's up
// and down bars have one color each, so neither engine mutes its periods.
/** OPF 0.40: the kinds whose value axis takes an authored `min` and `max`. */
const limitKinds: ReadonlySet<ChartOptionKind> = new Set(['bar', 'line', 'area', 'stock', 'combo', 'scatter']);
const highlightCategoryKinds: ReadonlySet<ChartOptionKind> = new Set(['bar', 'line', 'pie', 'doughnut', 'scatter', 'sunburst', 'map', 'pictogram', 'radial-bar']);

function labelSupport(target: ChartOptionTarget): ChartOptionSupport['dataLabels'] {
  const none: ChartOptionSupport['dataLabels'] = {supported: true, content: VALUE_CATEGORY, positions: NONE, defaultPosition: null, defaultOn: false};
  switch (target.kind) {
    case 'bar': return target.stacked
      ? {...none, positions: STACKED_POSITIONS, defaultPosition: 'center'}
      : {...none, positions: END_POSITIONS, defaultPosition: 'outside-end'};
    case 'line':
    case 'scatter': return {...none, positions: POINT_POSITIONS, defaultPosition: 'above'};
    // Columns take the clustered positions and lines the point positions ('center' fits both); each part falls back to its own default.
    case 'combo': return {...none, positions: COMBO_POSITIONS, defaultPosition: 'outside-end'};
    case 'pie': return {...none, content: ALL_CONTENT, positions: PIE_POSITIONS, defaultPosition: 'outside-end'};
    // OPF 0.40: 'outside-end' sets the labels around the ring; the default stays inside it.
    case 'doughnut': return {...none, content: ALL_CONTENT, positions: RING_POSITIONS};
    // The funnel labels its bars with values and the treemap its tiles with category names by default.
    case 'funnel':
    case 'treemap':
    // 0.38: a sunburst names its segments as a treemap names its tiles.
    case 'sunburst': return {...none, defaultOn: true};
    case 'area':
    case 'radar':
    // 0.38: a map labels a region at its label point, where the label fits.
    case 'map': return none;
    case 'histogram':
    case 'pareto':
    case 'waterfall': return {...none, positions: END_POSITIONS, defaultPosition: 'outside-end'};
    // opf#1641: the values of a box, beside it (core chart-box.ts keeps those that stand clear of each other).
    case 'box': return {...none, content: VALUE_ONLY, positions: SIDE_POSITIONS, defaultPosition: 'right'};
    // OPF 0.40: a row of icons ends in its value.
    case 'pictogram': return {...none, content: VALUE_ONLY, defaultOn: true};
    // Each ring's name stands beside its start, with the value.
    case 'radial-bar': return {...none, content: VALUE_ONLY, defaultOn: true};
    default: return {...none, supported: false, content: []};
  }
}

/** What a chart construct can show. The table the docs, the validator, the preview and the exporter all follow. */
export function chartOptionSupport(target: ChartOptionTarget): ChartOptionSupport {
  return {
    axisTitles: {category: categoryKinds.has(target.kind), value: valueKinds.has(target.kind), secondary: target.kind === 'combo'},
    axisLimits: {category: target.kind === 'scatter', value: limitKinds.has(target.kind) && !target.percent, secondary: target.kind === 'combo'},
    legend: legendKinds.has(target.kind),
    highlight: {series: highlightSeriesKinds.has(target.kind), categories: highlightCategoryKinds.has(target.kind)},
    colorBy: (target.kind === 'bar' && !target.stacked) || target.kind === 'pictogram' || target.kind === 'radial-bar',
    errorBars: {supported: target.kind === 'scatter' || ((target.kind === 'bar' || target.kind === 'line') && !target.stacked && !target.bullet), x: target.kind === 'scatter'},
    bars: {width: (target.kind === 'bar' && !target.bullet) || target.kind === 'combo', radius: (target.kind === 'bar' && !target.stacked && !target.bullet) || target.kind === 'combo', arrange: target.kind === 'combo'},
    slices: {supported: target.kind === 'pie' || target.kind === 'doughnut', hole: target.kind === 'doughnut'},
    offset: (target.kind === 'bar' || target.kind === 'area') && target.stacked === true && !target.percent,
    dataLabels: labelSupport(target),
  };
}

/**
 * Whether a clustered column or bar chart draws error bars. Its labels then sit at the foot of the columns by default ('inside-base'):
 * outside the end, where they sit without error bars, the bar's upper half runs through them.
 */
export function chartLabelsAtFoot(chart: unknown, target: ChartOptionTarget | undefined): boolean {
  return target?.kind === 'bar' && chartOptionSupport(target).errorBars.supported && record(chart) && Array.isArray(chart.errorBars) && chart.errorBars.length > 0;
}

// The catalog chart types that have a preview and a native export (the same set opf-render's CHART_TYPES keeps).
const KEPT: Readonly<Record<string, ChartOptionTarget>> = {
  column: {kind: 'bar'},
  'stacked-column': {kind: 'bar', stacked: true},
  '100pct-stacked-column': {kind: 'bar', stacked: true, percent: true},
  bar: {kind: 'bar'},
  'stacked-bar': {kind: 'bar', stacked: true},
  '100pct-stacked-bar': {kind: 'bar', stacked: true, percent: true},
  line: {kind: 'line'},
  'line-with-markers': {kind: 'line'},
  'stacked-line': {kind: 'line', stacked: true},
  'stacked-line-with-markers': {kind: 'line', stacked: true},
  '100pct-stacked-line': {kind: 'line', stacked: true, percent: true},
  '100pct-stacked-line-with-markers': {kind: 'line', stacked: true, percent: true},
  area: {kind: 'area'},
  'stacked-area': {kind: 'area', stacked: true},
  '100pct-stacked-area': {kind: 'area', stacked: true, percent: true},
  pie: {kind: 'pie'},
  doughnut: {kind: 'doughnut'},
  scatter: {kind: 'scatter'},
  // 0.38: points joined by straight lines in row order, without or with markers (c:scatterChart lineMarker), and bubbles (c:bubbleChart).
  'scatter-straight-lines': {kind: 'scatter', lines: true, markers: false},
  'scatter-straight-lines-with-markers': {kind: 'scatter', lines: true, markers: true},
  bubble: {kind: 'scatter', bubble: true},
  radar: {kind: 'radar'},
  'radar-with-markers': {kind: 'radar'},
  'filled-radar': {kind: 'radar'},
  treemap: {kind: 'treemap'},
  // 0.38: open-high-low-close candlesticks (c:stockChart) and the rings of a hierarchy (chartex sunburst).
  stock: {kind: 'stock'},
  sunburst: {kind: 'sunburst'},
  histogram: {kind: 'histogram'},
  pareto: {kind: 'pareto'},
  'box-and-whisker': {kind: 'box'},
  waterfall: {kind: 'waterfall'},
  funnel: {kind: 'funnel'},
  world: {kind: 'map'},
  combo: {kind: 'combo'},
  // FR-07: a bullet chart is a horizontal bar chart of one series (its target tick and bands are drawn with it): a bar's options.
  bullet: {kind: 'bar', bullet: true},
  // OPF 0.40: a row of icons per category.
  pictogram: {kind: 'pictogram'},
  // OPF 0.40: a ring per category.
  'radial-bar': {kind: 'radial-bar'},
};

/** The option target for a catalog chart type id; undefined for an id outside the catalog. */
export function chartOptionTarget(typeId: unknown): ChartOptionTarget | undefined {
  if (typeof typeId !== 'string') return undefined;
  const raw = typeId.trim().toLowerCase();
  const id = raw === 'donut' ? 'doughnut' : raw;
  const target = Object.hasOwn(KEPT, id) ? KEPT[id] : undefined;
  return target ? {...target} : undefined;
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const LEGEND_POSITIONS: ReadonlySet<string> = new Set(['none', 'top', 'bottom', 'left', 'right']);
const CONTENT_ORDER: readonly ChartLabelContent[] = ['category', 'value', 'percent'];
const POSITIONS: ReadonlySet<string> = new Set(['auto', 'center', 'inside-end', 'inside-base', 'outside-end', 'above', 'below', 'left', 'right']);
export const DEFAULT_CHART_LABEL_SEPARATOR = ', ';

/**
 * The form the engines work with for a chart's `dataLabels` (OPF 0.38): the word `"all"` is `true`, `"none"` is `false`, `"highlighted"` is
 * `{ marks: 'highlighted' }`, an object stays; anything else (absent, or a value the schema refuses) is `undefined`.
 */
export function dataLabelsForm(value: unknown): boolean | Record<string, unknown> | undefined {
  if (value === 'all') return true;
  if (value === 'none') return false;
  if (value === 'highlighted') return {marks: 'highlighted'};
  if (value === 'related') return {marks: 'related'};
  return record(value) ? value : undefined;
}

/** {@link dataLabelsForm} of a chart: OPF 0.40, a chart that states no data labels, or none, labels the series that state their own (`series[].dataLabels`). */
export function chartDataLabelsForm(chart: unknown): boolean | Record<string, unknown> | undefined {
  const form = dataLabelsForm(record(chart) ? chart.dataLabels : undefined);
  if (form === true || record(form)) return form;
  const series = chartSeriesWithLabels(chart);
  return series.length ? {marks: {series}} : form;
}

/**
 * Normalize a chart's `axes`, `legend` and `dataLabels` against what its type can show. `target` is undefined for a chart type
 * outside the catalog: nothing is adapted then (the engines fall back to their legacy output for such charts anyway).
 */
export function resolveChartOptions(chart: unknown, target?: ChartOptionTarget): ResolvedChartOptions {
  const result: ResolvedChartOptions = {active: false, axisTitles: {}, diagnostics: []};
  if (!record(chart)) return result;
  const support = target ? chartOptionSupport(target) : undefined;
  const adapt = (option: string, reason: ChartOptionDiagnostic['reason'], message: string) => result.diagnostics.push({code: 'chart-option-adapted', option, reason, message});
  const kind = target?.kind ?? 'unknown';

  const combo = target?.kind === 'combo';
  // FA-15: how a series is drawn and its axis belong to combo charts. Which names the entries hold is checked against the data by resolveChartData.
  if (!combo) {
    for (const entry of chartSeriesEntries(chart)) {
      if (entry.draw !== undefined) adapt(`series.${entry.index}.draw`, 'unsupported-type', `Only a 'combo' chart draws some series as columns and some as lines; draw is ignored on a '${kind}' chart.`);
      if (entry.axis !== undefined) adapt(`series.${entry.index}.axis`, 'unsupported-type', `Only a 'combo' chart has a secondary value axis; axis is ignored on a '${kind}' chart.`);
    }
  }
  const onSecondary = combo && chartSeriesEntries(chart).some(entry => entry.axis === 'secondary');
  for (const axis of CHART_AXIS_NAMES) {
    const title = chartAxisTitle(chart, axis);
    if (title !== undefined) {
      if (axis === 'secondary' && support && !support.axisTitles.secondary) adapt('axes.secondary.title', 'unsupported-type', `Only a 'combo' chart has a secondary value axis; the secondary axis title is not drawn or exported on a '${kind}' chart.`);
      else if (axis === 'secondary' && combo && !onSecondary) adapt('axes.secondary.title', 'unsupported-type', 'This combo chart plots no series on a secondary axis (no entry of series has axis "secondary"); the secondary axis title is not drawn or exported.');
      else if (axis !== 'secondary' && support && !support.axisTitles[axis]) adapt(`axes.${axis}.title`, 'unsupported-type', `A '${kind}' chart has no ${axis} axis to title; the ${axis} axis title is not drawn or exported.`);
      else result.axisTitles[axis] = title;
    }
    const ends = record(chart.axes) && record(chart.axes[axis]) ? chart.axes[axis] : {};
    for (const end of ['min', 'max'] as const) {
      if (typeof ends[end] !== 'number') continue;
      const path = `axes.${axis}.${end}`;
      if (axis === 'secondary' && combo && !onSecondary) adapt(path, 'unsupported-type', `This combo chart plots no series on a secondary axis (no entry of series has axis "secondary"), so ${end} is ignored.`);
      else if (support && !support.axisLimits[axis]) adapt(path, 'unsupported-type', axis === 'category' && support.axisLimits.value ? `The category axis of a '${kind}' chart shows names, not numbers, so ${end} is ignored.` : `The ${axis} axis of ${target?.percent ? 'a 100% stacked' : `a '${kind}'`} chart takes no ${end}; it is ignored.`);
      else if (chartAxisLimits(chart, axis)[end] === undefined) adapt(path, 'unsupported-type', `The ${axis} axis has a min of ${String(ends.min)} and a max of ${String(ends.max)}; min must be the smaller, so both are ignored.`);
    }
  }

  if (typeof chart.legend === 'string' && LEGEND_POSITIONS.has(chart.legend)) {
    if (support && !support.legend) adapt('legend', 'unsupported-type', `A '${kind}' chart has no legend option; the legend setting is ignored.`);
    else result.legend = chart.legend as ChartLegendPosition;
  }

  if (chartLabelsAtFoot(chart, target)) result.labelsAtFoot = true;
  const labels = chartDataLabelsForm(chart);
  if (labels === false && support?.dataLabels.defaultOn) result.dataLabelsOff = true;
  if (labels === true || record(labels)) {
    const options = record(labels) ? labels : {};
    if (support && !support.dataLabels.supported) {
      adapt('dataLabels', 'unsupported-type', `A '${kind}' chart has no data label option; data labels are not drawn or exported.`);
    } else {
      const allowed = support?.dataLabels.content ?? ALL_CONTENT;
      // 0.38: one part can be a bare string (`content: "category"` is `["category"]`).
      const authoredContent = typeof options.content === 'string' ? [options.content] : options.content;
      const requested = Array.isArray(authoredContent) ? authoredContent.filter((part): part is ChartLabelContent => typeof part === 'string' && (CONTENT_ORDER as readonly string[]).includes(part)) : ['value' as const];
      const content = CONTENT_ORDER.filter(part => requested.includes(part) && allowed.includes(part));
      for (const part of CONTENT_ORDER) {
        if (requested.includes(part) && !allowed.includes(part)) adapt('dataLabels.content', 'unsupported-content', `A '${kind}' chart cannot label '${part}'${part === 'percent' ? ' (percent exists only on pie and doughnut charts)' : ''}; it is dropped from the data labels.`);
      }
      if (!content.length) content.push('value');
      const positions = support?.dataLabels.positions ?? NONE;
      let position: ChartLabelPosition | null = support?.dataLabels.defaultPosition ?? null;
      if (result.labelsAtFoot) position = 'inside-base';
      let linePosition: ChartLabelPosition | undefined;
      const requestedPosition = typeof options.position === 'string' && POSITIONS.has(options.position) && options.position !== 'auto' ? options.position as ChartLabelPosition : undefined;
      if (combo) {
        // The column series take the clustered column positions and the line series the point positions; a position only one
        // part has applies to that part, and the other keeps its own default (outside-end for columns, above for lines).
        linePosition = 'above';
        // OPF 0.40: columns on one another have no free end, as in a stacked column chart.
        const stacked = record(chart.bars) && chart.bars.arrange === 'stacked';
        if (stacked) position = 'center';
        if (requestedPosition) {
          if (stacked && requestedPosition === 'outside-end') adapt('dataLabels.position', 'unsupported-position', "The stacked columns of a combo chart cannot place data labels 'outside-end'; they use center.");
          else if (END_POSITIONS.includes(requestedPosition)) position = requestedPosition;
          else adapt('dataLabels.position', 'unsupported-position', `The column series of a combo chart cannot place data labels '${requestedPosition}'; they use ${stacked ? 'center' : 'outside-end'}.`);
          if (POINT_POSITIONS.includes(requestedPosition)) linePosition = requestedPosition;
          else adapt('dataLabels.position', 'unsupported-position', `The line series of a combo chart cannot place data labels '${requestedPosition}'; they use above.`);
        }
      } else if (requestedPosition) {
        if (!support || positions.includes(requestedPosition)) position = requestedPosition;
        else adapt('dataLabels.position', 'unsupported-position', `A '${kind}'${target?.stacked ? ' stacked' : ''} chart cannot place data labels '${options.position}'; the type's default position is used.`);
      }
      let separator = typeof options.separator === 'string' ? options.separator : DEFAULT_CHART_LABEL_SEPARATOR;
      // A label is one line in every engine's drawing of it, so a separator never carries a line break.
      if (/[\r\n]/.test(separator)) {
        separator = separator.replace(/[\r\n]+/g, ' ');
        adapt('dataLabels.separator', 'unsupported-content', 'A data label is one line; the line break in the separator is replaced with a space.');
      }
      result.dataLabels = {content, position, separator, ...(linePosition ? {linePosition} : {}), ...(combo && !requestedPosition && !result.labelsAtFoot ? {placed: true} : {})};
      // OPF 0.40: a doughnut's labels inside the ring have no position of their own, in PowerPoint either.
      if (kind === 'doughnut' && result.dataLabels.position === 'center') result.dataLabels.position = null;
      // OPF 0.40: the labels' own size, color and box.
      const styled = {
        ...(typeof options.fontSize === 'number' && Number.isFinite(options.fontSize) && options.fontSize > 0 ? {fontSize: options.fontSize} : {}),
        ...(typeof options.color === 'string' ? {color: options.color} : {}), ...(typeof options.chip === 'string' ? {chip: options.chip} : {}),
      };
      if (support && !labelStyleKinds.has(kind as ChartOptionKind)) {
        for (const option of Object.keys(styled)) adapt(`dataLabels.${option}`, 'unsupported-type', `The data labels of a '${kind}' chart take no ${option === 'fontSize' ? 'size' : option === 'chip' ? 'box' : 'color'} of their own; dataLabels.${option} is ignored.`);
      } else Object.assign(result.dataLabels, styled);
      // 0.38: a tier of the highlight ('highlighted', 'related'), or `{tier?, series?, categories?}` naming further marks.
      const listed = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((entry): entry is string => typeof entry === 'string'))] : [];
      const tierOf = (value: unknown): 'highlighted' | 'related' | undefined => value === 'highlighted' || value === 'related' ? value : undefined;
      const wanted: ResolvedChartLabelMarks | undefined = record(options.marks)
        ? {...(tierOf(options.marks.tier) ? {tier: tierOf(options.marks.tier)} : {}), series: listed(options.marks.series), categories: listed(options.marks.categories)}
        : tierOf(options.marks) ? {tier: tierOf(options.marks), series: [], categories: []} : undefined;
      if (wanted && (wanted.tier || wanted.series.length || wanted.categories.length)) {
        if (support && !labelMarksKinds.has(kind as ChartOptionKind)) adapt('dataLabels.marks', 'unsupported-type', `A '${kind}' chart cannot label only some of its marks; every mark is labeled.`);
        else result.dataLabels.marks = wanted;
      }
    }
  }

  if (record(chart.highlight)) {
    const names = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((entry): entry is string => typeof entry === 'string'))] : [];
    const kept: ResolvedChartHighlight = {series: [], categories: []};
    for (const part of ['series', 'categories'] as const) {
      const requested = names(chart.highlight[part]);
      if (!requested.length) continue;
      if (support && !support.highlight[part]) {
        const alternative = part === 'series' ? (support.highlight.categories ? ' (name categories instead)' : '') : (support.highlight.series ? ' (name series instead)' : '');
        adapt(`highlight.${part}`, 'unsupported-type', kind === 'stock'
          ? "A stock chart's up and down bars have one color each in PowerPoint, so neither the preview nor the export mutes its periods; the highlight is ignored."
          : `A '${kind}' chart cannot highlight ${part}${alternative}; the highlighted ${part} are ignored.`);
      } else kept[part] = requested;
    }
    // 0.38: the related tier needs a highlight to be second to. A stock chart and a sunburst draw two colors only.
    const related = names(chart.highlight.related);
    if (related.length) {
      if (!(kept.series.length || kept.categories.length)) adapt('highlight.related', 'unsupported-content', 'The highlight names no series or category, so there is nothing for the related marks to be second to; highlight.related is ignored.');
      else if (kind === 'stock' || kind === 'sunburst') adapt('highlight.related', 'unsupported-type', `A '${kind}' chart draws highlighted and muted marks only; highlight.related is ignored.`);
      else kept.related = related;
    } else if (chart.highlight.relatedColor !== undefined && (kept.series.length || kept.categories.length))
      adapt('highlight.relatedColor', 'unsupported-content', 'The highlight names no related series or category, so its related color is not drawn.');
    if (kept.series.length || kept.categories.length) result.highlight = kept;
    // FR-20: a highlight that names nothing (empty lists switch emphasis off) draws neither of its colors.
    else if (!names(chart.highlight.series).length && !names(chart.highlight.categories).length && (chart.highlight.color !== undefined || chart.highlight.mutedColor !== undefined))
      adapt(chart.highlight.color !== undefined ? 'highlight.color' : 'highlight.mutedColor', 'unsupported-content', 'The highlight names no series or category, so it highlights nothing and its colors are not drawn.');
  }

  // 0.38: labels on the highlighted marks only need a highlight that names something; without one every mark is labeled.
  if (result.dataLabels?.marks?.tier && !result.highlight) {
    const {tier, series, categories} = result.dataLabels.marks;
    if (series.length || categories.length) {
      result.dataLabels.marks = {series, categories};
      adapt('dataLabels.marks', 'unsupported-content', `dataLabels.marks names the tier '${tier}', but the chart's highlight names no series or category; only the named marks are labeled.`);
    } else {
      delete result.dataLabels.marks;
      adapt('dataLabels.marks', 'unsupported-content', `dataLabels.marks is '${tier}', but the chart's highlight names no series or category; every mark is labeled.`);
    }
  }

  // FR-20: a color per category, on the column and bar charts that are not stacked. The highlight wins over it (the engines draw
  // highlighted marks in the highlight color and the rest muted), which is reported.
  const byCategory = kind === 'pie' || kind === 'doughnut' || kind === 'funnel' || kind === 'treemap' || kind === 'sunburst';
  if (chart.colorBy === 'category') {
    if (support && !support.colorBy) adapt('colorBy', 'unsupported-type', `A '${kind}'${target?.stacked ? ' stacked' : ''} chart cannot color its marks by category${byCategory ? ' (it already does)' : ''}; colorBy is ignored and each series keeps one color.`);
    else {
      result.colorBy = 'category';
      if (result.highlight) adapt('colorBy', 'unsupported-content', 'The highlight wins over colorBy: highlighted marks take the highlight color and the rest the muted color, so the colors by category are not drawn.');
    }
  } else if (chart.colorBy === 'series' && byCategory) adapt('colorBy', 'unsupported-type', `A '${kind}' chart colors its ${kind === 'funnel' ? 'stages' : kind === 'treemap' ? 'rectangles' : kind === 'sunburst' ? 'segments' : 'slices'} by category; colorBy 'series' is ignored.`);

  // OPF 0.40: the form of bars and slices.
  if (record(chart.bars) && support) {
    if (chart.bars.width !== undefined && !support.bars.width) adapt('bars.width', 'unsupported-type', `A '${kind}' chart has no bars whose width can be set; bars.width is ignored.`);
    if (chart.bars.arrange !== undefined && !support.bars.arrange) adapt('bars.arrange', 'unsupported-type', `Only a 'combo' chart arranges its columns with bars.arrange; on other charts the type says it ('column', 'stacked-column').`);
    if (chart.bars.radius && (!support.bars.radius || (combo && chart.bars.arrange === 'stacked'))) adapt('bars.radius', 'unsupported-type', `Only bars that stand side by side have rounded ends; bars.radius is ignored on ${combo ? 'stacked columns' : `a '${kind}'${target?.stacked ? ' stacked' : ''} chart`}.`);
  }
  if (record(chart.slices) && support) {
    if (!support.slices.supported) adapt('slices', 'unsupported-type', `Only pie and doughnut charts have slices; slices is ignored on a '${kind}' chart.`);
    else if (chart.slices.hole !== undefined && !support.slices.hole) adapt('slices.hole', 'unsupported-type', "A pie has no hole; use the type 'doughnut' for slices.hole.");
  }

  // OPF 0.40: the look of axes and series.
  if (support) for (const {option, message} of chartStyleAdaptations(chart)) adapt(option, 'unsupported-type', message);

  // OPF 0.40: the icons of a pictogram chart.
  // OPF 0.40: quadrants divide two axes of numbers, and a bracket stands over upright marks on one value axis.
  if (record(chart.quadrants) && support && kind !== 'scatter') adapt('quadrants', 'unsupported-type', `Only scatter and bubble charts have four fields; quadrants is ignored on a '${kind}' chart.`);
  if (Array.isArray(chart.comparisons) && chart.comparisons.length && support && !CHART_COMPARISON_TYPES.has(String(chart.type).trim().toLowerCase())) adapt('comparisons', 'unsupported-type', `comparisons are drawn on column, stacked column, line, area and stacked area charts; they are ignored on a '${String(chart.type)}' chart.`);
  if (record(chart.pictogram) && support && kind !== 'pictogram') adapt('pictogram', 'unsupported-type', `Only a 'pictogram' chart repeats an icon; pictogram is ignored on a '${kind}' chart.`);

  // 0.38: error bars, on the types that draw them; a bar in the X direction only on an XY chart.
  if (Array.isArray(chart.errorBars) && chart.errorBars.length) {
    if (support && !support.errorBars.supported) adapt('errorBars', 'unsupported-type', `A '${kind}'${target?.stacked ? ' stacked' : ''} chart draws no error bars (only column, bar, line, line-with-markers and the XY types do); errorBars is ignored.`);
    else if (support && !support.errorBars.x) chart.errorBars.forEach((entry, index) => {
      if (record(entry) && entry.axis === 'x') adapt(`errorBars.${index}.axis`, 'unsupported-type', `A '${kind}' chart has no X value axis; its error bars are drawn along the value axis.`);
    });
    // #1737: an absent side takes the other side's amount, so a lone 0 leaves no bar on either side.
    if (support?.errorBars.supported) chart.errorBars.forEach((entry, index) => {
      if (!record(entry)) return;
      const {plus, minus} = entry, zero = (amount: unknown) => amount === 0 || (record(amount) && amount.percent === 0);
      if (zero(plus ?? minus) && zero(minus ?? plus)) adapt(`errorBars.${index}`, 'unsupported-content', `Both sides of these error bars are 0${plus === undefined || minus === undefined ? ` (without '${plus === undefined ? 'plus' : 'minus'}', that side takes the other side's 0)` : ''}, so no bars are drawn. For bars on one side, give that side an amount and set the other to 0.`);
    });
  }

  result.active = result.legend !== undefined || result.dataLabels !== undefined || result.dataLabelsOff === true || result.axisTitles.category !== undefined || result.axisTitles.value !== undefined || result.axisTitles.secondary !== undefined;
  return result;
}

/**
 * A General-format number as a label: at most twelve significant digits, no exponent unless the value needs one. LH-141: with `group` (the
 * series' labels group their thousands, see `groupsThousands`) a whole number of four digits or more groups them by `language`.
 */
export function formatChartLabelNumber(value: number, group?: {language?: string}, language = group?.language): string {
  // LH-106: grouped or not, the label is in the language's digits and decimal separator (formatNumber).
  return group ? groupNumber(value, group.language) : formatNumber(value, language);
}

/** A share as PowerPoint's `0%` label, in the language's digits and percent sign (LH-106). */
export function formatChartLabelPercent(share: number, language?: string): string {
  return formatPercentNumber(Math.round(Number((share * 100).toPrecision(12))), language);
}

/** The label text: the selected parts in the fixed order category, value, percent, joined by the separator. */
export function chartLabelText(parts: {category?: string; value?: string; percent?: string}, content: readonly ChartLabelContent[], separator = DEFAULT_CHART_LABEL_SEPARATOR): string {
  return CONTENT_ORDER.filter(part => content.includes(part) && parts[part] !== undefined).map(part => parts[part]).join(separator);
}

/** Which marks of a chart a highlight names, in the order of the resolved chart data. */
export interface ChartHighlightMarks {
  /** One flag per plotted series (the columns after the category and X columns): its marks are highlighted. */
  series: boolean[];
  /** One flag per data row: the marks of that category are highlighted. */
  categories: boolean[];
  /** 0.38: one flag per plotted series: `highlight.related` names it and it is not highlighted. Absent when nothing is related. */
  relatedSeries?: boolean[];
  /** 0.38: one flag per data row: `highlight.related` names its category and the category is not highlighted. Absent when nothing is related. */
  relatedCategories?: boolean[];
}

/**
 * FA-14: which series and categories of a chart are highlighted. `highlight` is `resolveChartOptions(...).highlight` and `data` the
 * chart's `resolveChartData` result (its `columns`, `hasX` and `rows`). A mark is highlighted when its series OR its category is
 * named: a column or bar of series s in row i takes the accent color when `series[s] || categories[i]`; every other mark takes the muted
 * color (`chartHighlightColors`). Category names match the row labels as text (a number label `2024` matches `"2024"`, an empty label
 * matches `""`), every row that carries the label. Returns undefined when there is no highlight or it names nothing the chart plots (a
 * name that matches no column or label is the `chart-highlight-unknown-name` validation error), so the engines then draw the chart as if
 * it had none.
 *
 * 0.38: `highlight.related` names series and categories alike. A mark that is not highlighted takes the related color when
 * `relatedSeries[s] || relatedCategories[i]`; a highlighted name is never related.
 */
export function chartHighlightMarks(
  highlight: ResolvedChartHighlight | undefined,
  data: {columns: readonly string[]; hasX?: boolean; rows: readonly (readonly unknown[])[]},
): ChartHighlightMarks | undefined {
  if (!highlight) return undefined;
  const first = data.columns.length > 1 ? (data.hasX ? 2 : 1) : 0;
  const series = data.columns.slice(first).map(name => highlight.series.includes(name));
  const label = (cell: unknown): string => cell === null || cell === undefined ? '' : String(cell);
  const categories = data.columns.length > 1 ? data.rows.map(row => highlight.categories.includes(label(row[0]))) : data.rows.map(() => false);
  if (!(series.some(Boolean) || categories.some(Boolean))) return undefined;
  const related = highlight.related ?? [];
  const relatedSeries = data.columns.slice(first).map((name, index) => !series[index] && related.includes(name));
  const relatedCategories = data.columns.length > 1 ? data.rows.map((row, index) => !categories[index] && related.includes(label(row[0]))) : data.rows.map(() => false);
  return relatedSeries.some(Boolean) || relatedCategories.some(Boolean) ? {series, categories, relatedSeries, relatedCategories} : {series, categories};
}

/**
 * 0.38: which marks of a chart carry a data label (`dataLabels.marks`): `labeled[series][row]`, in the order of the resolved chart data
 * (as {@link chartHighlightMarks}). Undefined when every mark is labeled. A mark is labeled when the tier names it (`highlighted`: the
 * highlighted marks; `related`: those and the related marks) or when its series or its category is named.
 */
export function chartLabelMarks(
  options: {dataLabels?: {marks?: ResolvedChartLabelMarks}; highlight?: ResolvedChartHighlight} | undefined,
  data: {columns: readonly string[]; hasX?: boolean; rows: readonly (readonly unknown[])[]},
): boolean[][] | undefined {
  const marks = options?.dataLabels?.marks;
  if (!marks) return undefined;
  const tier = marks.tier ? chartHighlightMarks(options?.highlight, data) : undefined;
  const first = data.columns.length > 1 ? (data.hasX ? 2 : 1) : 0;
  const label = (cell: unknown): string => cell === null || cell === undefined ? '' : String(cell);
  const lone = data.columns.length <= 1;
  return data.columns.slice(first).map((name, series) => data.rows.map((row, index) =>
    marks.series.includes(name) || (!lone && marks.categories.includes(label(row[0])))
    || Boolean(tier && (tier.series[series] || tier.categories[index] || (marks.tier === 'related' && (tier.relatedSeries?.[series] || tier.relatedCategories?.[index]))))));
}

/** LH-106: the chart kinds PowerPoint draws with its second chart engine (chartex), whose numbers it draws in Latin digits. */
const CHARTEX_KINDS: ReadonlySet<ChartOptionKind> = new Set(['waterfall', 'histogram', 'pareto', 'box', 'funnel', 'treemap', 'sunburst']);

/**
 * LH-106 (vetoable): the language a chart's numbers are drawn in. A chartex chart (waterfall, histogram, pareto, box and whisker,
 * funnel, treemap) keeps Latin digits with the locale's Latin separators (`ar-SA` draws them as `ar-SA-u-nu-latn`): PowerPoint
 * 16.0.20527 draws chartex numbers with another decimal mark than its classic charts and puts a minus sign after Arabic-Indic digits,
 * so only Latin digits agree. Every other chart draws the language's digits. `chart` is the chart payload (its `type`) or a type id.
 */
export function chartNumberLanguage(chart: unknown, language?: string): string | undefined {
  if (language === undefined || numberingSystemOf(language) === 'latn') return language;
  const type = typeof chart === 'string' ? chart : chart && typeof chart === 'object' ? (chart as {type?: unknown}).type : undefined;
  const kind = chartOptionTarget(type)?.kind;
  return kind !== undefined && CHARTEX_KINDS.has(kind) ? `${plainLanguageTag(language)}-u-nu-latn` : language;
}
