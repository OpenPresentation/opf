// Chart previews for the OPF chart types (FF-22).
//
// OPF 0.15 makes chart.type an engine vocabulary: core's schema enum and CHART_TYPES, one type per Office chart construct.
// The table below is carried here so the preview stays synchronous and self-contained; test/chart-catalog.mjs checks it
// against core's CHART_TYPES. Each type renders the construct PowerPoint shows for the exported chart; any other value
// returns null so the caller keeps its legacy single-series preview.
import { CHART_TRENDLINE_WIDTH, chartTrendlinePoints, minFontPx, CHART_FILLED_RADAR_OPACITY, chartAreaLabels, chartBoxStatistics, chartAreaLabelSpans, chartComboLabels, chartLabelPlaces, chartTrendStrokes, chartHighlightContextColors, chartMapPlan, chartMapRegionPath, CHART_ERROR_BAR_CAP, CHART_STOCK_CLOSE_WIDTH, CHART_STOCK_GAP_WIDTH, CHART_STOCK_WICK_WIDTH, chartSunburstHole, chartSunburstPlan, chartSunburstHighlight, chartSunburstColors, chartErrorBarColor, chartErrorBarExtents, resolveChartColors, CHART_CONNECTED_MARKER_SIZE, chartBubbleRadii, CHART_BUBBLE_OPACITY, CHART_BUBBLE_MUTED_OPACITY, chartAxisFraction as axisFraction, chartAxisScale as composedScale, chartBarGeometry, chartBarSeriesOffset, chartDrawPlan, chartSlicePlan, CHART_SLICE_SEPARATOR_PX, histogramBins, paretoPlan, scottBinCount, chartWaterfallColors, waterfallLabelText, markLabelColor, funnelLabelColor, funnelLabelContrastDiagnostic, funnelStepColors, chartEmphasisColors, chartSeriesLabelColor, chartContextColors, chartFocusContextColors, chartSeriesStrokes, chartHighlightColors, chartHighlightAuthored, chartHighlightScheme, chartColorsAsWritten, funnelPointColorCount, categoryLabelEnd, categoryLabelLines, categoryLabelWidth, chartHighlightMarks, chartLabelMarks, chartLayerDataLabels, chartNumber, chartValueAxisHidden, chartPaletteForFill, chartSchemeSeries, chartSeriesPalette as coreChartSeriesPalette, chartTextSize, CHART_MAX_INTERVALS, chartIntervalsFor, formatDataNumber, groupNumber, groupsAxisTicks, groupsDataRange, groupsThousands, maxIntervalsFor, niceScale, stackCategoryValues, waterfallSteps, numberFormatError, resolveChartData, resolveTextStyle, textColorForFill, textWidthMeasurer, formatNumber, formatPercentNumber, chartNumberLanguage, chartBands, chartBandRanges, chartBandFill, chartBandMutedColor, bandLabelColor, BULLET_BAR_SHARE, BULLET_TARGET_SHARE, BULLET_TARGET_WIDTH_PX, hairlineColor, chartTextColor as coreChartTextColor, RADIAL_BAR_SWEEP, radialBarLabel, CHART_COMPARISON_ARROW, quadrantNameOpacity, chartSeriesColors, pictogramIconShare, PICTOGRAM_NAME_GAP, metricGaugeTrackFill, colorContrast, chartBarCorner, chartBarGapWidth, chartBarGrouping, chartBarRadius, chartSliceForm, chartSliceRadius, CHART_PULLED_SLICE } from "@openpresentation/opf/composition";
import { CHART_MARKER_RADIUS, axisLine, axisText, drawMarker, drawSeriesLine, gridline, legendLook, markerRadius, resolveChartStyle, seenColor, shapePaint, showsMarkers, withSeriesLabels } from "./chart-style.js";
import { PRESET_DASHES } from "./shapes.js";
import { drawAxisTitles, labelStyleOf, drawBarLabel, drawCenteredLabel, drawCrossedLabels, drawPointLabel, drawSliceLabel, labelFill, labelString, outsideLabelReserve, reportOptionDiagnostics, reserveAxisTitles, resolveOptions } from "./chart-options.js";

// The series colors for a chart panel: core's `chartSeriesPalette` (the deck color scheme's accents, RR-89, with the chart's own
// `colors` entries replacing their positions) adjusted by core's `chartPaletteForFill` (contrast against the panel without letting
// two series merge). The PPTX export and the validator use the same pair, so the preview draws the colors they write.
// WI-5 (P18, D3) and LH-55: every series from the scheme reaches 4.5:1 on a dark panel, series 2 a lightness step from series 1 (an authored
// `colors` entry keeps the 3:1 floor).
// LH-105: `soften` mixes each scheme series a quarter of the way towards the backdrop (core softenChartPalette), keeping its contrast and its
// lightness step from its neighbors: ordinary data in soft colors, the full-strength color left for emphasis.
// FR-20: `asWritten` (the chart's colorContrast: as-written, the default) draws the authored entries exactly as written.
// FR-20 (owner, 2026-12-19): `backdrop` is every color a chart on a surface stands on (or 'unmeasurable'), which an authored color under
// colorContrast: adjust is shaded against (or left as written on a picture), as the PPTX export and the validator do.
export function chartSeriesPalette(surface, colorScheme, colors, context, { soften = false, asWritten = false, backdrop } = {}) {
  return chartPaletteForFill(surface, coreChartSeriesPalette(colorScheme, colors, context), { legible: chartSchemeSeries(colors, colorScheme, context), soften, asWritten, ...(backdrop !== undefined ? { backdrop } : {}) });
}

// The roles a chart's ColorRef resolves with (core ResolveColorRefRoles): the design's colors, with textSecondary under its own name.
export function chartRoles(design) {
  return { ...design.colors, textSecondary: design.colors.mutedText };
}

// FA-14: chart.highlight. Core resolves which series and categories are named (chartHighlightMarks) and the two colors
// (chartHighlightColors); a highlighted mark takes the accent, every other mark the muted neutral. A chart without a
// highlight has no `c.highlight`, and every color below is the palette color it always was.
function highlightFor(c, resolved, spec, data) {
  if (!resolved.highlight) return undefined;
  // 0.38: a sunburst's highlight names segments on any ring (core chartSunburstHighlight), not only the category column's.
  const sunburst = spec.kind === "sunburst" && resolved.highlight.categories?.length ? { series: [false], categories: data.rows.map(() => false), names: resolved.highlight.categories } : undefined;
  const marks = sunburst ?? chartHighlightMarks(resolved.highlight, { columns: data.columns, hasX: spec.kind === "scatter" && data.hasX, rows: data.rows });
  if (!marks) return undefined;
  // FR-20: highlight.color and highlight.mutedColor, as written (the accent at 3:1 with colorContrast: adjust).
  // 0.38: the accent starts from the scheme's highlight named color and the muted color is the scheme's own muted when it sets one
  // (core chartHighlightScheme), as a diagram's highlight takes them.
  const written = chartHighlightAuthored(c.item.value, c.bound.design.colorScheme, c.colorContext, c.bound.chartBackdrop);
  const scheme = chartHighlightScheme(c.bound.design.colorScheme, c.colorContext);
  const authored = { ...written, ...(!written.mutedColor && scheme.muted ? { mutedColor: scheme.muted } : {}) };
  const highlightColors = chartHighlightColors(c.surface, scheme.highlight ?? c.bound.design.colors.primary, c.labelColor, authored);
  // Several muted series or slices keep apart by lightness, so the legend still reads (core chartHighlightContextColors).
  const context = sunburst || authored.mutedColor ? undefined : chartHighlightContextColors(c.surface, c.labelColor, spec.kind, marks, highlightColors);
  return { ...marks, ...highlightColors, ...context, ...(authored.mutedColor ? { authoredMuted: true } : {}) };
}

// FR-07 (supervisor, 2026-11-26): in a chart with bands, the muted marks of a highlight take the neutral at 1.5:1 from the chart's strongest
// band, on the side away from the surface (core chartBandMutedColor, which the PPTX export calls with the same colors); without bands the
// muted color is the one above.
function bandHighlight(c, highlight) {
  if (!highlight || highlight.authoredMuted) return highlight;
  const fills = bandsOver(c, c.valueAxis ?? bandAxis(c)).map((band) => band.fill);
  const muted = chartBandMutedColor(fills, c.surface, c.bound.design.colors.text);
  return muted ? { ...highlight, muted, mutedSeries: undefined, sliceMuted: undefined } : highlight;
}

// LH-03, LH-95: a one-series small column or bar chart draws its emphasized point (core: the last one with a value) in a stronger shade of
// the series color and every other point in the series color (core chartEmphasisColors); it is drawn as a category highlight of that point.
function emphasisFor(c, layer) {
  const row = layer?.small?.emphasis;
  // LH-105: the emphasized point takes the series color at full strength (or a shade of it); the others keep the soft color.
  const colors = row === undefined ? undefined : chartEmphasisColors(c.surface, c.colors[0], c.strongColors[0]);
  return colors ? { series: [false], categories: c.rows.map((_, i) => i === row), ...colors } : undefined;
}

// LH-105: the series or categories the slide title names (core chart-focus.ts) take their full-strength color, the other marks the
// context neutrals (core chartContextColors: one gray per context series or slice, 11 L* apart, the first the strongest; 3:1 against the
// backdrop, or 1.6:1 when every context mark carries its text). It is drawn as a highlight whose accent is each series' own color (and
// each slice's, on a pie) and whose muted color is each context series' (or slice's) own gray.
function focusFor(c, layer, spec) {
  const focus = layer?.focus;
  if (!focus) return undefined;
  const strong = (index) => c.strongColors[index % c.strongColors.length];
  const context = (count, avoid) => chartContextColors(c.surface, c.labelColor, count, { labeled: focus.labeled === true, avoid });
  const categories = c.rows.map((_, i) => focus.categories?.includes(i) === true);
  if (spec.kind === "pie" || spec.kind === "doughnut") {
    const rest = c.rows.map((_, i) => i).filter((i) => !categories[i]);
    const grays = context(rest.length, c.rows.map((_, i) => i).filter((i) => categories[i]).map(strong));
    const sliceMuted = c.rows.map((_, i) => grays[Math.max(0, rest.indexOf(i))]);
    return { series: [false], categories, accent: strong(0), muted: grays[0], sliceAccents: c.rows.map((_, i) => strong(i)), sliceMuted };
  }
  const series = c.columns.slice(1).map((_, j) => focus.series?.includes(j) === true);
  // A series focus: the unnamed series are the context, in order. A category focus: every series has context marks.
  const rest = series.map((_, j) => j).filter((j) => !series[j]);
  // A series drawn as a stroke (a line, a combo's line) keeps the ordinary floor even when labeled (core chartFocusContextColors).
  const avoid = series.map((_, j) => j).filter((j) => focus.categories ? true : series[j]).map(strong);
  const grays = chartFocusContextColors(c.surface, c.labelColor, rest, { labeled: focus.labeled === true, strokes: chartSeriesStrokes(spec.kind, series.length, c.combo), avoid });
  const mutedSeries = series.map((_, j) => grays[Math.max(0, rest.indexOf(j))]);
  return { series, categories, accent: strong(0), muted: grays[0], accents: series.map((_, j) => strong(j)), mutedSeries };
}

// LH-81: the header row. The caption (bold, the full text color) and the legend entries sit where core placed them; the band they take
// is carved from the top of the chart box, and a header legend replaces the side legend (c.legendManaged).
function drawHeader(c, spec, header) {
  const rtl = c.bound.geometry?.direction === "rtl";
  if (header.caption) {
    const element = c.svg.renderTextBox(header.caption.text, header.caption.box, c.bound, {
      path: c.path, fontSize: c.fontPx / c.u, fontFamily: c.bound.design.fonts.body, fontWeight: 700,
      fill: c.labelColor, options: c.options, align: rtl ? "right" : "left", verticalAlign: "middle"
    });
    if (element) c.children.push(element);
  }
  if (header.legend) {
    c.legendManaged = true;
    const plan = spec.kind === "combo" ? comboPlan(c, c.series()) : undefined;
    // FR-07: a band's entry (the bands come first) in the band's color.
    const bandFills = header.legend.entries.some((entry) => entry.band !== undefined) ? new Map(bandLegendEntries(c).map((entry) => [entry.path, entry.color])) : undefined;
    for (const entry of header.legend.entries) {
      if (entry.band !== undefined) {
        const path = `${c.path}.bands.${entry.band}`, metrics = { swatch: c.fontPx * 0.6, gap: c.fontPx * 0.4, keyWidth: c.fontPx * 0.6 };
        if (bandFills?.has(path)) drawLegendEntry(c, { name: entry.name, color: bandFills.get(path), path }, entry.box.x, entry.box.y, entry.box.height, metrics, entry.box.width);
        continue;
      }
      const s = c.series()[entry.series];
      const key = entry.key === "line" ? "line" : undefined;
      const marker = key === "line" && (spec.kind === "combo" ? plan?.[entry.series]?.role === "line" : Boolean(spec.markers));
      const wide = !key && spec.kind === "combo";
      const metrics = { swatch: c.fontPx * 0.6, gap: c.fontPx * 0.4, keyWidth: key || wide ? c.fontPx * 1.4 : c.fontPx * 0.6 };
      drawLegendEntry(c, { name: entry.name, series: entry.series, color: seriesColor(c, entry.series), path: `${c.path}.data.columns.${s?.column ?? entry.series + 1}`, key, marker, wide }, entry.box.x, entry.box.y, entry.box.height, metrics, entry.box.width);
    }
  }
  const outer = c.box;
  c.box = { x: outer.x, y: outer.y + header.height, width: outer.width, height: Math.max(1, outer.height - header.height) };
}

/** 0.38: whether the mark of series `j` at row `i` carries a data label (`dataLabels.marks`). */
function labeled(c, j, i) {
  return !c.labelMarks || c.labelMarks[j]?.[i] === true;
}

/** The color of series `j` as a whole (a line, an area, a legend key): the accent when highlighted, else muted. */
function seriesColor(c, j) {
  return c.highlight ? (c.highlight.series[j] ? c.highlight.accents?.[j] ?? c.highlight.accent : c.highlight.relatedSeries?.[j] ? c.highlight.related : c.highlight.mutedSeries?.[j] ?? c.highlight.muted) : c.colors[j % c.colors.length];
}

/** 0.38: whether the mark of series `j` at row `i` is on the related tier (`highlight.related` names its series or category and it is not highlighted). */
function relatedMark(c, j, i) {
  return Boolean(c.highlight && !(c.highlight.series[j] || c.highlight.categories[i]) && (c.highlight.relatedSeries?.[j] || c.highlight.relatedCategories?.[i]));
}

/** The color of the mark of series `j` at row `i`: highlighted when its series or its category is named. FR-20: `colorBy: category` takes the color of row `i`. */
function markColor(c, j, i) {
  return c.highlight ? (c.highlight.series[j] || c.highlight.categories[i] ? c.highlight.accents?.[j] ?? c.highlight.accent : relatedMark(c, j, i) ? c.highlight.related : c.highlight.mutedSeries?.[j] ?? c.highlight.muted) : c.colors[(c.colorBy ? i : j) % c.colors.length];
}

/** The color of the pie or doughnut slice of row `i`. LH-161: core's slice palette, which moves a last slice that reads as the first off it. */
function sliceColor(c, i) {
  return c.highlight ? (c.highlight.categories[i] ? c.highlight.sliceAccents?.[i] ?? c.highlight.accent : c.highlight.relatedCategories?.[i] ? c.highlight.related : c.highlight.sliceMuted?.[i] ?? c.highlight.muted) : c.sliceColors[i % c.sliceColors.length];
}

const bar = (dir, grouping) => ({ kind: "bar", dir, grouping });
const line = (grouping, markers) => ({ kind: "line", grouping, markers });
const area = (grouping) => ({ kind: "area", grouping });
const radar = (style) => ({ kind: "radar", style, markers: style === "marker" });

export const CHART_TYPES = Object.freeze({
  column: bar("col", "clustered"),
  "stacked-column": bar("col", "stacked"),
  "100pct-stacked-column": bar("col", "percentStacked"),
  bar: bar("bar", "clustered"),
  "stacked-bar": bar("bar", "stacked"),
  "100pct-stacked-bar": bar("bar", "percentStacked"),
  line: line("standard", false),
  "line-with-markers": line("standard", true),
  "stacked-line": line("stacked", false),
  "stacked-line-with-markers": line("stacked", true),
  "100pct-stacked-line": line("percentStacked", false),
  "100pct-stacked-line-with-markers": line("percentStacked", true),
  area: area("standard"),
  "stacked-area": area("stacked"),
  "100pct-stacked-area": area("percentStacked"),
  pie: { kind: "pie" },
  doughnut: { kind: "doughnut" },
  scatter: { kind: "scatter" },
  // 0.38: points joined by straight lines in row order (a connected scatter, a slope; a step outline is two rows per change), without or
  // with markers, and bubbles sized by mapping.size.
  "scatter-straight-lines": { kind: "scatter", lines: true, markers: false },
  "scatter-straight-lines-with-markers": { kind: "scatter", lines: true, markers: true },
  bubble: { kind: "scatter", bubble: true },
  radar: radar("standard"),
  "radar-with-markers": radar("marker"),
  "filled-radar": radar("filled"),
  // 0.38: open-high-low-close candlesticks (a c:stockChart: its four series are lines without ink, drawn as high-low lines and up/down bars).
  stock: { kind: "line", grouping: "standard", markers: false, stock: true },
  // 0.38: concentric rings of a hierarchy (a chartex sunburst), the category column innermost and mapping.levels outwards.
  sunburst: { kind: "sunburst" },
  treemap: { kind: "treemap" },
  histogram: { kind: "histogram" },
  pareto: { kind: "pareto" },
  "box-and-whisker": { kind: "box" },
  waterfall: { kind: "waterfall" },
  funnel: { kind: "funnel" },
  world: { kind: "map" },
  // FA-15: clustered columns with line series (markers), the lines optionally on a secondary value axis (core resolves the plan).
  combo: { kind: "combo", dir: "col", grouping: "clustered", markers: true },
  // FR-07: one thin horizontal bar per category against its target tick, over the chart's bands.
  bullet: { kind: "bullet", dir: "bar", grouping: "clustered" },
  // OPF 0.40: a row of icons per category, filled up to its value.
  pictogram: { kind: "pictogram" },
  // OPF 0.40: a ring per category, filled up to its value over three quarters of a turn.
  "radial-bar": { kind: "radial-bar" }
});

/** Resolve a chart type (core's CHART_TYPES vocabulary, OPF 0.15) to its preview spec id, or null for any other value. */
export function resolveChartType(type) {
  const id = String(type ?? "").trim().toLowerCase();
  return Object.hasOwn(CHART_TYPES, id) ? id : null;
}

const RENDERERS = {
  bar: renderCategoryChart,
  line: renderCategoryChart,
  area: renderCategoryChart,
  pie: renderCircularChart,
  doughnut: renderCircularChart,
  scatter: renderScatterChart,
  radar: renderRadarChart,
  // Chartex constructs (opf-pptx writes them as cx:chartSpace parts, FF-22b).
  treemap: renderTreemapChart,
  sunburst: renderSunburstChart,
  histogram: renderHistogramChart,
  pareto: renderHistogramChart,
  box: renderBoxWhiskerChart,
  waterfall: renderWaterfallChart,
  funnel: renderFunnelChart,
  map: renderRegionMapChart,
  combo: renderComboChart,
  bullet: renderBulletChart,
  pictogram: renderPictogramChart,
  "radial-bar": renderRadialBarChart
};

// Chartex constructs also accept a lone value column (the exporter plots it
// against row numbers, or bins it for histogram and pareto).
const CHARTEX_KINDS = new Set(["treemap", "sunburst", "histogram", "pareto", "box", "waterfall", "funnel", "map"]);

/**
 * Render a chart of a known type. Returns null when the type is outside CHART_TYPES, has
 * no preview renderer, or carries no inline category-major data, so the caller
 * can keep its legacy output ("No chart data" for unresolved sources).
 */
export function renderCatalogChart(item, box, bound, options, svg) {
  const id = resolveChartType(item.value?.type);
  const authoredSpec = id && CHART_TYPES[id];
  const data = authoredSpec && RENDERERS[authoredSpec.kind] ? chartData(item, bound) : null;
  // LH-60: the construct core's chartDrawPlan draws (a map over categories that are not places as columns, a pie of several series
  // as nested rings); the options stay resolved against the authored type, as the validator and the PPTX export resolve them.
  const spec = data?.type && CHART_TYPES[data.type] ? CHART_TYPES[data.type] : authoredSpec;
  const render = spec && RENDERERS[spec.kind];
  if (!render || !data || !data.rows.length || data.columns.length < (CHARTEX_KINDS.has(spec.kind) || spec.kind === "scatter" ? 1 : 2)) return null;
  // LH-03, LH-81: the chart layer composition decided (core chart-layer.ts): a small chart's labels, axis, panel and emphasis, and the
  // header row. A chart without one draws as before. Core decides it for the construct drawn (a map drawn as columns is a column chart).
  const layer = item.chart?.layer;
  const c = chartContext(item, box, bound, options, svg, data, layer);
  // LH-105: no chart draws a panel (Few: every pixel of ink shows data); its marks stand on the card or the slide background (c.surface),
  // and the PPTX chart and plot areas have no fill either.
  // RR-35: a chart with axis titles, a legend position or data labels reserves their space before the plot is laid out. A chart
  // with none of them skips this block entirely, so its output is unchanged. LH-03: a small chart's default value labels count as data labels.
  let authoredOptions = resolveOptions(item.value, authoredSpec);
  // 0.38: a map's highlight and data labels belong to the drawn map (core chartMapPlan). A `world` chart drawn as columns, or as tiles
  // (places of neither bundled map), draws neither, as the PPTX export writes neither.
  if (authoredSpec.kind === "map" && !(spec.kind === "map" && data.columns.length > 1 && chartMapPlan(data.rows.map((row) => row[0]), placeLanguage(bound))))
    authoredOptions = { ...authoredOptions, active: false, dataLabels: undefined, highlight: undefined };
  const resolved = chartLayerDataLabels(authoredOptions, layer, spec.kind);
  const doughnutFit = layer?.doughnut?.labels;
  const fitReport = doughnutFit && { code: "chart-option-adapted", option: "dataLabels.content", reason: "unsupported-content", message: `The labels of a doughnut sit inside their slices, and '${doughnutFit.from.join(', ')}' does not fit the ring, so ${doughnutFit.content ? `they show '${doughnutFit.content.join(', ')}' instead (the legend names the slices)` : 'no labels are drawn (the legend names the slices)'}.` };
  if (fitReport && authoredSpec) resolved.diagnostics = [...resolved.diagnostics, fitReport];
  // FA-14: a highlight changes colors only (no space is reserved), so it is resolved whether or not an option is active.
  // FR-20: a column or bar chart of one series colored by category (chart.colorBy) keeps the colors its author chose: no derived emphasis.
  c.colorBy = resolved.colorBy === "category" && (spec.kind === "bar" && c.columns.length === 2 || spec.kind === "pictogram" || spec.kind === "radial-bar");
  const authoredHighlight = bandHighlight(c, highlightFor(c, resolved, spec, data));
  c.highlight = authoredHighlight ?? (c.colorBy ? undefined : focusFor(c, layer, spec) ?? emphasisFor(c, layer));
  // 0.38: error bars take the authored highlight's colors (core chartErrorBarColor otherwise); a derived emphasis leaves them muted.
  c.errorHighlight = authoredHighlight;
  // 0.38: dataLabels.marks: which marks carry a label (core chartLabelMarks; undefined: all of them).
  c.labelMarks = chartLabelMarks(resolved, { columns: data.columns, hasX: spec.kind === "scatter" && data.hasX, rows: data.rows });
  // LH-03, LH-142: no value axis (a small chart's labels or a horizontal stacked bar chart's segment values carry the values): core decides it.
  c.valueAxisHidden = chartValueAxisHidden(layer);
  c.ringNames = layer?.rings;
  // LH-105: direct labels instead of a legend: the series names at the line ends, the category names on the slices.
  c.endLabels = layer?.endLabels;
  if (layer?.endLabels) c.legendManaged = true;
  // Shared chart marks: waterfall roles, pie value lists, stacked values/names and explicit references.
  c.waterfall = layer?.waterfall;
  c.histogram = layer?.histogram;
  c.pictogram = layer?.pictogram;
  c.radialBars = layer?.radialBars;
  c.valueList = layer?.valueList;
  // LH-182: a doughnut's square and its hole (core), the hole filled with the surface.
  c.doughnut = layer?.doughnut;
  c.stack = layer?.stack;
  c.references = layer?.references;
  // FR-07: the band labels inside their bands (core placeBandLabels), or the fallback that lists them in the legend.
  c.bandLabels = layer?.bandLabels;
  if (layer?.valueList || layer?.stack?.names) c.legendManaged = true;
  // LH-93: sibling charts sharing one value axis share one plot height; core gives each its inner plot as an inset from the chart box.
  const inset = layer?.plot;
  c.plotBox = inset && { x: box.x + inset.left, y: box.y + inset.top, width: Math.max(1, box.width - inset.left - inset.right), height: Math.max(1, box.height - inset.top - inset.bottom) };
  resolveChartStyle(c, c.rows.map((row) => row[0]));
  // LH-115: a horizontal bar chart beside a table of the same keys draws each category on its table row (core chart-rows.ts): offsets
  // from the top of the chart box, taken before the header row narrows c.box.
  c.alignedRows = layer?.rows && { top: box.y + layer.rows.top, bottom: box.y + layer.rows.bottom, centers: layer.rows.centers.map((center) => box.y + center) };
  if (layer?.header) drawHeader(c, spec, layer.header);
  // RR-105: a radar whose web is larger with its legend under it (core chart-radar.ts) draws the legend as a bottom row; the PPTX export
  // writes c:legendPos b. Its value axis is core's too.
  c.radar = layer?.radar;
  if (layer?.radar?.legend === "bottom" && resolved.legend === undefined) placeLegend(c, spec, "bottom");
  if (!resolved.active) reportOptionDiagnostics(c, resolved);
  if (resolved.active) {
    reportOptionDiagnostics(c, resolved);
    c.dataLabels = resolved.dataLabels;
    if (c.dataLabels) c.labelStyle = labelStyleOf(c, c.dataLabels);
    c.dataLabelsOff = resolved.dataLabelsOff === true;
    if (resolved.legend !== undefined) placeLegend(c, spec, resolved.legend);
    reserveAxisTitles(c, spec, resolved.axisTitles);
  }
  // LH-105: a pie or one-series doughnut names its categories on its slices, inside or (a pie) outside each as core decided, and draws no legend.
  if (layer?.slices && !c.dataLabels) {
    c.legendManaged = true;
    c.dataLabels = { content: ["category"], position: "inside-end", separator: ", " };
    c.sliceLabels = new Map(layer.slices.labels.map((entry) => [entry.row, entry.position]));
  }
  // LH-109: a stacked chart's default labels are the values inside the segments that hold them.
  if (layer?.stack?.values.some((row) => row.some(Boolean)) && !c.dataLabels) {
    c.dataLabels = { content: ["value"], position: "center", separator: ", " };
    c.stackValues = layer.stack.values;
  }
  // LH-107: a waterfall's default labels are its signed values over (a loss: under) each bar.
  if (layer?.waterfall?.labels && !c.dataLabels) {
    c.dataLabels = { content: ["value"], position: "outside-end", separator: ", " };
    c.waterfallSigned = true;
  }
  // Explicit reference lines are drawn over the data.
  // Over value bands the labels keep no plate: it would be a box of the slide's color on the band.
  c.referenceLines = chartBands(c.item.value).length ? undefined : layer?.references?.lines.filter((line) => line.native && line.strokeWidth > 0);
  render(c, spec);
  drawComparisons(c, layer?.comparisons);
  drawReferenceLines(c, layer?.references?.lines);
  drawCrossedLabels(c);
  // FR-07: band labels on top of the data (PowerPoint draws data labels above every series), in the secondary text color.
  // DD-01: the secondary color judged is the chart-text neutral itself (c.chartTextNeutral); when it misses 4.5:1 on the surface, its black or
  // white stand-in is not offered to the band labels, which then take the primary text color.
  // One color for every band label of the chart (core bandLabelColor): the secondary text color when it reads at 4.5:1 on every labeled band,
  // else the primary text color, as the PowerPoint export writes it. A band on which even that stays below 4.5:1 is reported; its label is drawn.
  const placedLabels = layer?.bandLabels?.legend ? [] : layer?.bandLabels?.labels ?? [];
  if (placedLabels.length) {
    const bandFills = new Map(bandsOver(c, c.valueAxis ?? { min: 0, max: 1 }).map((band) => [band.index, band.fill]));
    // FR-07d: labels beside the plot stand on the surface, in the secondary text color.
    const { color, failing } = layer.bandLabels.beside ? { color: c.chartTextColor, failing: [] } : bandLabelColor(placedLabels.map((label) => bandFills.get(label.index) ?? c.surface), c.chartTextNeutral, c.labelColor);
    for (const at of failing) c.svg.reportDiagnostic?.({ code: "text-contrast", path: `${c.path}.bands.${placedLabels[at].index}.label`, message: `The band label "${placedLabels[at].text}" stays below 4.5:1 on its band in the text color; choose a lighter band color.` }, c.options);
    for (const label of placedLabels) c.text(label.text, label.box, `${c.path}.bands.${label.index}.label`, label.align, color);
  }
  drawStackNames(c, layer?.stack?.names);
  drawStackEnds(c, layer?.stack?.ends);
  if (resolved.active) drawAxisTitles(c);
  return svg.tag("g", { ...svg.traceAttrs(options, item.path), "data-opf-chart": options.trace ? id : undefined }, c.children.join("\n"));
}

// RR-54: the chart's data as the renderers plot it, from core's resolveChartData: inline columns (names or DataColumn objects),
// a dataset reference and chart.mapping all resolve to one positional table, [category, (x,) ...series], with each column's number
// format. Series cells have already gone through core's strict chartNumber. Returns null when the data does not resolve (an
// external data source, an unknown dataset, no rows or columns), so the caller keeps its placeholder.
/** The language place names are read in (core chartDrawPlan and chartMapPlan): the slide's script profile language. */
const placeLanguage = (bound) => typeof bound?.scriptFonts?.profile?.bcp47 === "string" ? bound.scriptFonts.profile.bcp47 : undefined;

export function chartData(item, bound) {
  const chart = item.value;
  const resolved = resolveChartData(chart, bound?.presentation, { path: item.path });
  if (!resolved.ok) return null;
  // LH-60: core's draw plan (the fallback construct and the data as drawn), shared with the PPTX export.
  const language = bound?.scriptFonts?.profile?.bcp47;
  const plan = chartDrawPlan(chart, resolved, { language: typeof language === "string" ? language : undefined });
  const formats = plan.formats.map((format) => typeof format === "string" && format !== "" && !numberFormatError(format) ? format : undefined);
  return { type: plan.type, fallback: plan.fallback, columns: plan.columns, hasX: plan.hasX, rows: plan.rows, formats, trace: tracePaths(item, bound, { ...resolved, columns: plan.columns, regrouped: plan.columns.length !== resolved.columns.length }), ...(resolved.combo ? { combo: resolved.combo } : {}), ...(resolved.target ? { target: resolved.target } : {}), ...(resolved.size ? { size: resolved.size } : {}), ...(resolved.offset ? { offset: resolved.offset } : {}), ...(resolved.errorBars ? { errorBars: resolved.errorBars } : {}), ...(resolved.levels ? { levels: resolved.levels } : {}) };
}

// The authored object at a composed path ("slides.0.blocks.1.chart"), or undefined.
function authoredAt(presentation, path) {
  let value = presentation;
  for (const key of String(path).split(".")) {
    if (value === null || typeof value !== "object") return undefined;
    value = value[key];
  }
  return value;
}

/** True when the chart's authored data is a dataset reference: its parts then report the chart's own path. */
export function isDatasetChart(item, bound) {
  const authored = authoredAt(bound?.presentation, item.path);
  const data = authored && typeof authored === "object" ? authored.data : undefined;
  return Boolean(data) && typeof data === "object" && typeof data.dataset === "string";
}

/** True when the table's authored form is a dataset reference (`data: { dataset, fields }`): its cells then report the table's own path. */
export function isDatasetTable(item, bound) {
  const data = authoredAt(bound?.presentation, item.path)?.data;
  return Boolean(data) && typeof data === "object" && typeof data.dataset === "string";
}

// Where a mark's trace path points. A dataset-backed chart has no `data.rows` or `data.columns` of its own, so every part reports
// the chart's authored path; a chart with `mapping` (or a combo chart, whose column series come before its lines) reports the
// authored column index of each plotted column (the resolved order is category, X, then the mapped series). 0.38: a sunburst's level
// columns are not plotted columns, so its value column is mapped back past them too.
function tracePaths(item, bound, resolved) {
  if (isDatasetChart(item, bound)) return { collapse: true };
  const authored = authoredAt(bound?.presentation, item.path);
  const authoredData = authored && typeof authored === "object" ? authored.data : undefined;
  if (!authored || typeof authored !== "object" || (!authored.mapping && !resolved.combo && !resolved.regrouped && !resolved.levels) || !Array.isArray(authoredData?.columns)) return null;
  const names = authoredData.columns.map((column) => column !== null && typeof column === "object" ? column.name : column);
  const columnMap = resolved.columns.map((name, index) => { const found = names.indexOf(name); return found < 0 ? index : found; });
  return columnMap.every((column, index) => column === index) ? null : { columnMap };
}

function chartContext(item, box, bound, options, svg, { rows, columns, formats, trace, combo, hasX = false, target, size, offset, errorBars, levels }, layer) {
  const u = Math.min(bound.design.dimensions.width, bound.design.dimensions.height) / 720;
  const composition = bound.composition ?? bound.geometry.composition ?? {};
  // RR-90: core's chart text size (20 px, shrunk only for a small box, never below minFontSizePx), the size core's value-axis density assumes.
  const requested = chartTextSize({ width: box.width, height: box.height, scale: u, minFontSizePx: minFontPx(composition) }), fontPx = requested * u;
  // LH-03, LH-105: a chart has no panel, so its colors are judged against what it stands on: the card, or the slide background.
  const surface = item.frameBox && item.blockSurface === undefined ? bound.design.roles.neutrals.card.hex : bound.design.backgroundColor ?? bound.design.colors.background;
  // RR-96: every neutral comes from the slide's variant (core `roles.neutrals`: tx1 mixed into bg1, the colors the PPTX export writes as
// scheme colors): chart text, gridlines, axis lines and the outline between marks (bg1).
const neutrals = bound.design.roles.neutrals;
  // The quiet color of axis, legend and category text; `labelColor` stays the full text color (highlight mutes toward it and labels inside
  // marks contrast against it, as the PPTX export draws them).
  // DD-01: a chart-text neutral under 4.5:1 on the surface gives way to the scheme's primary text color, not to pure black or white.
  // FR-20 (release lead, 2026-12-19): on a gradient, pattern or scrimmed picture (bound.chartTextBackdrop) the text color reads on every
  // color of it (core chartTextColor, as the PPTX export and opf/text-contrast choose it).
  const chartTextColor = coreChartTextColor(surface, bound.chartTextBackdrop, neutrals.chartText.hex, bound.design.colors.text);
  // DD-01: the band labels' rule judges the chart-text neutral itself, not its black or white stand-in when it misses 4.5:1 on the surface.
  const chartTextNeutral = neutrals.chartText.hex;
  // FR-20 (schema review L5): the data labels take the chart-text neutral too where the text color does not read on every color, so on a
  // backdrop no color reads on they are no weaker than the axis text (core chartTextColor).
  const labelColor = coreChartTextColor(surface, bound.chartTextBackdrop, bound.design.colors.text, [neutrals.chartText.hex]);
  // RR-89: what a chart.colors entry resolves against. FR-20: authored colors are drawn as written unless colorContrast is "adjust".
  // The color roles a chart color names: design.colors holds textSecondary as mutedText, so a chart color "textSecondary" (or "neutral",
  // whose default it is) follows the slide's map as the PPTX export's does.
  const colorContext = { accents: bound.design.roles.map.accents, roles: chartRoles(bound.design), variables: bound.design.variables };
  const asWritten = chartColorsAsWritten(item.value);
  // OPF 0.40: a series' own color (series[].fill, a line's stroke.color) stands in its place of chart.colors.
  const stated = chartSeriesColors(item.value, columns.slice(hasX ? 2 : 1).map((name) => name === null || name === undefined ? "" : String(name)));
  const style = resolveTextStyle({ fontFamily: bound.design.fonts.body, fontWeight: 400, italic: false, path: item.path }, options.textMeasurement);
  const measure = textWidthMeasurer(style, options.textMeasurement);
  const children = [];
  const n = svg.stableNumber;
  const numericAttrs = new Set(["x", "y", "width", "height", "cx", "cy", "r", "x1", "x2", "y1", "y2", "stroke-width"]);
  const prefix = `${item.path}.data.`;
  const tracePath = !trace ? (path) => path : (path) => {
    if (typeof path !== "string" || !path.startsWith(prefix)) return path;
    if (trace.collapse) return item.path;
    return path.replace(/^(.*\.data\.(?:columns\.|rows\.\d+\.))(\d+)$/, (whole, head, column) => `${head}${trace.columnMap[Number(column)] ?? column}`);
  };
  const c = {
    item, box, bound, options, svg, rows, columns, formats, combo, hasX, target, size, offset, errorBars, levels, children, u, fontPx, surface, labelColor, chartTextColor, chartTextNeutral,
    // #1735: the chart's own box, which `box` leaves as the header, legend and axis titles take their space from it.
    frame: box,
    path: item.path,
    tracePath,
    pt: u * 4 / 3,
    pad: 10 * u,
    lineHeight: fontPx * 1.5,
    // One text line as renderTextBox lays it out (fitText line height), and the
    // clear space kept between neighboring category labels.
    textHeight: fontPx * 1.22,
    labelGap: fontPx * 0.1,
    colorContext,
    colors: chartSeriesPalette(surface, bound.design.colorScheme, stated, colorContext, { soften: true, asWritten, backdrop: bound.chartBackdrop }),
    // LH-105: the same series at full strength, for emphasis and for the names at the line ends.
    strongColors: chartSeriesPalette(surface, bound.design.colorScheme, stated, colorContext, { asWritten, backdrop: bound.chartBackdrop }),
    // RR-92: the value axis core composed for a column, bar, line or area chart ({ min, max, majorUnit }); absent for the other types.
    valueAxis: item.chart?.valueAxis,
    secondaryValueAxis:item.chart?.secondaryValueAxis,
    resolveColorRef:svg.resolveColorRef,
    numericAxes: item.chart?.layer?.numericAxes,
    quadrants: item.chart?.layer?.quadrants,
    // DD-28: on a dark surface (the slide, or a card that is not its background) the gridlines and axis lines are a tint of the text over it.
    gridColor: hairlineColor("gridline", surface, bound.design.roles),
    axisColor: hairlineColor("axisLine", surface, bound.design.roles),
    outlineColor: neutrals.outline.hex,
    number: chartNumber,
    label: (value) => value === null || value === undefined ? "" : String(value),
    width: (value) => measure(String(value), fontPx),
    measure,
    num: n,
    // opf#250: a mark or label of a series or category that waits for a click. `path` counts the plotted columns, before `tracePath`. The
    // legend and the axes are there from the start (`still`), as in PowerPoint.
    shown(path, element) {
      if (!options._reveal || !element) return element;
      if (c.with) return svg.stepped(element, options, item.path, c.with, item.path);
      if (c.still || typeof path !== "string") return element;
      const cell = /\.data\.(?:columns\.|rows\.(\d+)\.)(\d+)$/.exec(path), bar = /\.errorBars\.(\d+)$/.exec(path);
      const series = cell ? Number(cell[2]) - (hasX ? 2 : 1) : bar ? errorBars?.find((entry) => entry.index === Number(bar[1]))?.series : undefined;
      if (series === undefined || series < 0) return element;
      return svg.stepped(element, options, item.path, { series, ...(cell?.[1] === undefined ? {} : { category: Number(cell[1]) }) }, item.path);
    },
    mark(name, attrs, path) {
      const out = {};
      for (const [key, value] of Object.entries(attrs)) out[key] = numericAttrs.has(key) && typeof value === "number" ? n(value) : value;
      children.push(c.shown(path, svg.tag(name, { ...out, ...(path ? svg.traceAttrs(options, tracePath(path)) : {}) })));
    },
    textElement(value, rect, path, align = "center", fill = chartTextColor, weight = 400, size = requested, fixed = false) {
      if (!(rect.width > 0 && rect.height > 0)) return "";
      return c.shown(path, svg.renderTextBox(isolateNumerals(String(value)), rect, bound, {
        path: tracePath(path), fontSize: size, fontFamily: bound.design.fonts.body, fontWeight: weight,
        fill, options, align, verticalAlign: "middle", ...(fixed ? { minFontSizePx: Math.min(size, minFontPx(composition)) } : {})
      }));
    },
    text(value, rect, path, align = "center", fill = chartTextColor, weight = 400) {
      const element = c.textElement(value, rect, path, align, fill, weight);
      if (element) children.push(element);
    },
    // LH-141: whether the default value labels of column `column` group their thousands (no format of its own, whole numbers, one of four digits).
    group: (column) => (formats[column] === undefined || formats[column] === "") && groupsThousands(rows.map((row) => chartNumber(row[column]))),
    // LH-106: a chartex chart (waterfall, histogram, ...) draws Latin digits, as PowerPoint does (core chartNumberLanguage).
    language: chartNumberLanguage(item.value, bound.scriptFonts?.profile?.bcp47),
    series(first = 1) {
      return columns.slice(first).map((name, offset) => ({
        name: c.label(name), column: first + offset, index: offset,
        ...(formats[first + offset] !== undefined ? { format: formats[first + offset] } : {}),
        group: c.group(first + offset),
        values: rows.map((row) => chartNumber(row[first + offset]))
      }));
    }
  };
  // LH-161: a pie's or doughnut's slices: the series colors, the last slice moved off the first (at most 20 L*) when they would read as one tone,
  // else every slice bordered in the surface color.
  const slicePlan = chartSlicePlan(surface, c.colors, rows.length, { legible: chartSchemeSeries(item.value?.colors, bound.design.colorScheme, { accents: bound.design.roles.map.accents, roles: chartRoles(bound.design), variables: bound.design.variables }) });
  c.sliceColors = slicePlan.colors;
  c.sliceBordered = slicePlan.bordered;
  return c;
}

// RR-54: core's strict chart number (finite numbers and strict decimal strings; everything else is a gap), so the preview, the PPTX
// export and the validator agree on which cells are numbers.
export { chartNumber };

/** A number as its column's format shows it (core's formatDataNumber); without a format, the General form the preview always drew. */
export function formatChartValue(value, format, language = undefined) {
  // LH-106: in the language's numbering system (core formatNumber and formatDataNumber).
  if (format === undefined) return formatNumber(clean(value), language);
  return formatDataNumber(clean(value), format, language);
}

// LH-106: a chart number in another script's digits (٢٥%, -٣٢٠.٨, ۱٬۰۰۰) is laid out left to right as one unit wherever it is drawn:
// digits, then the percent sign, a sign before the digits, as PowerPoint draws its chart labels. Arabic-Indic digits are Arabic
// numbers in the bidi algorithm, which leave a percent or minus sign to the right-to-left paragraph; a left-to-right isolate keeps
// them together. The text is measured without the isolates, which take no width, so SVG, PNG and PDF agree.
const NUMERAL_RUN = /(?<![\p{L}\p{N}])[+\-\u2212\u00b1]?[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef](?:[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef]|[,.\u066b\u066c](?=[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef]))*[%\u066a]?/gu;
export function isolateNumerals(text) {
  return /[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef]/.test(text) ? text.replace(NUMERAL_RUN, run => `\u2066${run}\u2069`) : text;
}

// ---------------------------------------------------------------------------
// Shared axis and legend helpers

function clean(value) {
  const rounded = Number(value.toPrecision(12));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Office General / 0% tick labels; a value axis takes its first plotted series' number format (RR-54). LH-141: `group` ({ language }, an axis
 * with no format whose ticks are whole numbers of four digits, core `groupsAxisTicks`) groups the thousands by the deck language.
 */
export function formatTick(value, percent = false, format = undefined, group = undefined, language = group?.language) {
  // LH-106: every tick is in the language's numbering system, grouped or not.
  if (percent) return formatPercentNumber(clean(value * 100), language);
  if (format === undefined) return group ? groupNumber(clean(value), group.language) : formatNumber(clean(value), language);
  return formatChartValue(value, format, language);
}

/**
 * LH-153: the tick grouping of a value axis core does not compose (combo, scatter, the chartex constructs), decided from the values it
 * plots (core `groupsDataRange`) so PowerPoint, which picks its own ticks, agrees: no format of its own, whole numbers, one of four digits.
 */
function dataGroup(c, format, values, options) {
  return format === undefined && groupsDataRange(values, options) ? { language: typeof c.language === "string" ? c.language : undefined } : undefined;
}

// RR-54: a formatted horizontal axis (horizontal bars, the scatter X axis) can have end tick labels far wider than the margin the layout
// leaves beside the plot (a General label is a few characters, a long format code is not). Pull the plot in until the first and
// last labels, centered on their ticks, stay inside the chart, and lay the ticks out again for the new width. Only formatted axes and
// axes with grouped thousands (opf#2083, `group`) or in powers of ten call it, so any other General axis keeps its placement.
function insetForEndLabels(c, x, width, format, scaleFor, group) {
  const left = c.box.x + c.pad, right = c.box.x + c.box.width - c.pad;
  let scale = scaleFor(width);
  for (let pass = 0; pass < 3; pass++) {
    const ticks = scale.ticks;
    if (!ticks.length) break;
    const first = c.width(formatTick(ticks[0], false, format, group, c.language)) / 2, last = c.width(formatTick(ticks[ticks.length - 1], false, format, group, c.language)) / 2;
    const nextX = Math.max(x, left + first), nextWidth = Math.max(1, Math.min(x + width, right - last) - nextX);
    if (nextX === x && nextWidth === width) break;
    x = nextX; width = nextWidth; scale = scaleFor(width);
  }
  return { x, width, scale };
}

function legendMetrics(c, entries) {
  const swatch = c.fontPx * 0.6, gap = c.fontPx * 0.4, keyWidth = entries.some((entry) => entry.key === "line") ? c.fontPx * 1.4 : swatch;
  return { swatch, gap, keyWidth, textWidth: Math.max(...entries.map((entry) => c.width(entry.name))) };
}

// One legend entry: its key at x, its name after it, in a row starting at y.
function drawLegendEntry(c, entry, x, y, rowHeight, { swatch, gap, keyWidth }, width) {
  c.still = true;
  const middle = y + rowHeight / 2;
  // Legend keys follow the series format: a line (with marker) for line/radar
  // series, a marker for scatter series, a filled square otherwise.
  // OPF 0.40: a series with a look of its own shows it in its key.
  const look = entry.series === undefined ? {} : legendLook(c, entry.series, entry.color, entry.key, entry.marker);
  if (entry.key === "line" && look.line !== null) c.mark("polyline", { points: `${c.num(x)},${c.num(middle)} ${c.num(x + keyWidth)},${c.num(middle)}`, fill: "none", stroke: entry.color, "stroke-width": 2 * c.pt, ...look.line, ...(look.opacity === undefined ? {} : { "stroke-opacity": look.opacity }) }, entry.path);
  if (look.marker !== undefined ? look.marker : entry.key === "marker" || (entry.key === "line" && entry.marker)) { if (look.marker) drawMarker(c, entry.series, x + keyWidth / 2, middle, CHART_MARKER_RADIUS * c.pt, entry.color, entry.path, c.fontPx * 0.32); else c.mark("circle", { cx: x + keyWidth / 2, cy: middle, r: 3 * c.pt, fill: entry.color, stroke: entry.color, "stroke-width": 0.75 * c.pt }, entry.path); }
  // opf#1559: beside a line's key PowerPoint draws a column's key as wide as that one and half a text size high.
  const keyHeight = entry.wide ? c.fontPx * 0.5 : swatch;
  if (!entry.key) c.mark("rect", { x, y: middle - keyHeight / 2, width: entry.wide ? keyWidth : swatch, height: keyHeight, fill: entry.color, ...look.paint }, entry.path);
  c.text(entry.name, { x: x + keyWidth + gap, y, width: Math.max(1, width - keyWidth - gap), height: rowHeight }, entry.path, "left");
  c.still = false;
}

function legendEntries(c, entries) {
  // PowerPoint places the exported legend on the right (PptxGenJS legendPos r). A chart with an explicit legend option
  // draws it in placeLegend instead, before the plot, so the renderers draw nothing here.
  if (!entries.length || c.legendManaged) return 0;
  const metrics = legendMetrics(c, entries);
  const width = Math.min(c.box.width * 0.45, metrics.keyWidth + metrics.gap + metrics.textWidth + c.fontPx * 0.5);
  const rowHeight = Math.min(c.lineHeight, (c.box.height - 2 * c.pad) / entries.length);
  const x = c.box.x + c.box.width - c.pad - width;
  let y = c.box.y + Math.max(c.pad, (c.box.height - rowHeight * entries.length) / 2);
  for (const entry of entries) {
    drawLegendEntry(c, entry, x, y, rowHeight, metrics, width);
    y += rowHeight;
  }
  return width + c.pad;
}

// A legend beside a stacked column, line or area chart lists the series from the top of the stack down, as PowerPoint does, so its order is
// the one the eye meets in the chart. So do its bands, which stand on each other whatever the chart's grouping.
const stacksUpright = (spec) => (spec.kind === "line" || spec.kind === "area" || (spec.kind === "bar" && spec.dir !== "bar")) && (spec.grouping === "stacked" || spec.grouping === "percentStacked");
const sideLegendOrder = (c, spec, bands, series) => [...(spec.kind === "bar" && spec.dir === "bar" ? bands : [...bands].reverse()), ...(stacksUpright(spec) && !c.colorBy ? [...series].reverse() : series)];

// RR-35: the legend entries of a chart whatever the series count (an explicit legend position shows a single series too).
function legendSource(c, spec) {
  const fromSeries = (series, key, marker = false) => series.map((s) => ({ name: s.name, series: s.index, color: seriesColor(c, s.index), path: `${c.path}.data.columns.${s.column}`, key, marker }));
  switch (spec.kind) {
    case "pie":
    case "doughnut": return c.rows.map((row, i) => ({ name: c.label(row[0]), color: sliceColor(c, i), path: `${c.path}.data.rows.${i}.0` }));
    case "scatter": return fromSeries(scatterSeries(c.rows, c.columns, c.formats, c.hasX).series, spec.lines ? "line" : "marker", spec.lines && spec.markers);
    // 0.38: a stock chart's series are drawn as wicks and bodies, not as lines: its legend names them beside a wick-colored key.
    case "line": return spec.stock ? c.series().map((s) => ({ name: s.name, color: stockColors(c).wick, path: `${c.path}.data.columns.${s.column}`, key: "line" })) : [...bandLegendEntries(c), ...fromSeries(c.series(), "line", spec.markers)];
    case "radar": return fromSeries(c.series(), spec.style === "filled" ? undefined : "line", spec.markers);
    case "box": return fromSeries(c.columns.length === 1 ? [{ name: c.label(c.columns[0]), column: 0, index: 0 }] : c.series());
    // FR-20: a chart colored by category names its categories, as PowerPoint's legend of a series with c:varyColors does.
    case "bar": return c.colorBy ? c.rows.map((row, i) => ({ name: c.label(row[0]), color: markColor(c, 0, i), path: `${c.path}.data.rows.${i}.0` })) : [...bandLegendEntries(c), ...fromSeries(c.series())];
    case "area": return [...bandLegendEntries(c), ...fromSeries(c.series())];
    case "combo": return comboLegendEntries(c, c.series());
    // FR-07: a bullet chart's legend names its measure and its labeled bands.
    case "bullet": return [...bandLegendEntries(c), ...fromSeries(c.series().slice(0, 1))];
    default: return [];
  }
}

// RR-35: an explicit legend position. The legend is drawn at its edge of the chart and the room it takes is carved out of
// c.box, so the renderer lays the plot out in what is left. "none" only switches the default right legend off.
function placeLegend(c, spec, position) {
  c.legendManaged = true;
  if (position === "none") return;
  const beside = position === "left" || position === "right", listed = legendSource(c, spec);
  const bandCount = beside && ["bar", "line", "area"].includes(spec.kind) && !spec.stock ? bandLegendEntries(c).length : 0;
  const entries = beside ? sideLegendOrder(c, spec, listed.slice(0, bandCount), listed.slice(bandCount)) : listed;
  if (!entries.length) return;
  const metrics = legendMetrics(c, entries), outer = c.box;
  if (beside) {
    const width = Math.min(outer.width * 0.45, metrics.keyWidth + metrics.gap + metrics.textWidth + c.fontPx * 0.5);
    const rowHeight = Math.min(c.lineHeight, (outer.height - 2 * c.pad) / entries.length);
    const x = position === "right" ? outer.x + outer.width - c.pad - width : outer.x + c.pad;
    let y = outer.y + Math.max(c.pad, (outer.height - rowHeight * entries.length) / 2);
    for (const entry of entries) {
      drawLegendEntry(c, entry, x, y, rowHeight, metrics, width);
      y += rowHeight;
    }
    const reserve = width + c.pad;
    c.box = { x: position === "left" ? outer.x + reserve : outer.x, y: outer.y, width: Math.max(1, outer.width - reserve), height: outer.height };
    return;
  }
  // Top and bottom: entries flow left to right in rows, each row centered, wrapping when the row would pass the chart width.
  const available = Math.max(1, outer.width - 2 * c.pad), spacing = c.fontPx * 0.8;
  const sized = entries.map((entry) => ({ entry, width: Math.min(available, metrics.keyWidth + metrics.gap + c.width(entry.name) + spacing) }));
  const rows = [];
  for (const item of sized) {
    const row = rows[rows.length - 1];
    if (row && row.width + item.width <= available + 0.01) { row.items.push(item); row.width += item.width; } else rows.push({ items: [item], width: item.width });
  }
  const band = rows.length * c.lineHeight;
  let y = position === "top" ? outer.y + c.pad : outer.y + outer.height - c.pad - band;
  for (const row of rows) {
    let x = outer.x + (outer.width - row.width + spacing) / 2;
    for (const { entry, width } of row.items) {
      drawLegendEntry(c, entry, x, y, c.lineHeight, metrics, width - spacing + c.fontPx * 0.4);
      x += width;
    }
    y += c.lineHeight;
  }
  const reserve = band + c.pad;
  c.box = { x: outer.x, y: position === "top" ? outer.y + reserve : outer.y, width: outer.width, height: Math.max(1, outer.height - reserve) };
}

function seriesLegend(c, series, key, marker = false, spec = undefined) {
  if (series.length <= 1) return 0;
  const bands = bandLegendEntries(c), entries = series.map((s) => ({ name: s.name, series: s.index, color: seriesColor(c, s.index), path: `${c.path}.data.columns.${s.column}`, key, marker }));
  return legendEntries(c, spec ? sideLegendOrder(c, spec, bands, entries) : [...bands, ...entries]);
}

// FR-07: the chart's bands (core chartBands, sorted; empty for a type that draws none) over an axis, with their fills (core chartBandFill:
// the scheme's text mixed into the surface, darkest lowest, or a band's own scheme color as a light tint, mixed in OKLab).
function bandColors(c) {
  return { surface: c.surface, text: c.bound.design.colors.text, resolve: (name) => String(c.resolveColorRef(name, c.bound.design.colors.text) ?? c.bound.design.colors.text).slice(0, 7).toUpperCase() };
}
// An axis over every band, for a chart without a composed value axis.
function bandAxis(c) {
  const bands = chartBands(c.item.value);
  return { min: Math.min(0, ...bands.map((band) => band.to)) - 1, max: Math.max(0, ...bands.map((band) => band.to)) };
}
function bandsOver(c, scale) {
  const bands = chartBands(c.item.value);
  if (!bands.length) return [];
  const colors = bandColors(c);
  return chartBandRanges(bands, scale).map((band) => ({ ...band, fill: chartBandFill(band, colors) }));
}
// A labeled band's legend entry, before the series (a band without a label has none), when its label does not stand inside its band.
// PowerPoint lists the band group, which it draws first, before the data whatever the file says (native check 2026-11-25).
function bandLegendEntries(c) {
  // FR-07 (owner, "1B"): the labels stand inside their bands; the legend lists them only in composition's fallback (or with no composition).
  if (c.bandLabels && !c.bandLabels.legend) return [];
  const bands = chartBands(c.item.value);
  if (!bands.length) return [];
  const axis = c.valueAxis ?? bandAxis(c);
  const colors = bandColors(c);
  return chartBandRanges(bands, axis).filter((band) => band.label !== undefined).map((band) => ({ name: band.label, color: chartBandFill(band, colors), path: `${c.path}.bands.${band.index}` }));
}
// FR-07: bands as rectangles across the plot, over the gridlines and behind the data (as PowerPoint draws them). `along` is the extent on the category axis: the whole plot
// for bars and columns, the first to the last category center for lines and areas (what PowerPoint's area series covers).
function drawBands(c, bands, { plot, at, horizontal, along }) {
  for (const band of bands) {
    const a = at(band.from), b = at(band.to);
    const rect = horizontal ? { x: Math.min(a, b), y: along.start, width: Math.abs(b - a), height: along.end - along.start } : { x: along.start, y: Math.min(a, b), width: along.end - along.start, height: Math.abs(b - a) };
    if (rect.width > 0 && rect.height > 0) c.mark("rect", { ...rect, fill: band.fill }, `${c.path}.bands.${band.index}`);
  }
}

// ---------------------------------------------------------------------------
// Category-axis labels. PowerPoint labels a category axis automatically: a label
// stays on one line unless it has spaces and fits two lines in its category
// band; when the labels do not fit horizontally it rotates them (-45 degrees,
// then vertical) and shrinks the plot area to make room; when even that does not
// fit it draws every n-th label (tickLblSkip auto, first label always kept).
// The helpers below reproduce that policy deterministically:
//
//   1. A label is never broken inside a word. It is one line, or (when it has
//      whitespace) the best two-line split, or an ellipsized single line.
//   2. Horizontal labels (single, or two-line where a band is too narrow) win
//      when no two labels collide. Otherwise -45 degree, then -90 degree labels
//      are tried while their footprint fits `maxReserve` (at most 40% of the
//      chart height), each drawn with the fewest labels that avoid overlap.
//   3. When no arrangement shows every label, the arrangement with the smallest
//      skip interval n wins (ties: horizontal, then -45, then -90); labels
//      0, n, 2n, ... are drawn, so the first label is always drawn.
//   4. Only a label wider than the whole chart area (or wider than a horizontal
//      bar chart's label gutter, which grows to 30% of the chart width) is
//      ellipsized; that is reported once per chart as `chart-label-truncated`.
//      No arrangement raises `text-overflow`.

const ELLIPSIS = "…";
// Whitespace that may split a label; no-break spaces stay inside their word.
const BREAKABLE = /[^\S  ﻿]+/u;

// A label laid out as one line (turned labels, ellipsized ones): authored line breaks read as spaces.
const flatLabel = (name) => categoryLabelLines(name).join(" ");
// FR-20 (E5): the width a label takes: its widest authored line (core categoryLabelWidth, as core lays out the plot).
const categoryWidthOf = (c, name) => categoryLabelWidth(name, (line) => c.width(line));

function labelCandidates(c, entries) {
  return entries.map((entry) => {
    const text = flatLabel(entry.name), lines = categoryLabelLines(entry.name);
    // A label with line breaks of its own is set on those lines (`authored`), never split again.
    return { ...entry, text, width: text ? c.width(text) : 0, ...(lines.length > 1 ? { authored: { text: lines.join("\n"), width: categoryWidthOf(c, entry.name), lines: lines.length } } : {}) };
  });
}

const MANY_WORDS = 64;
// The two-line split with the narrowest widest line, or null for one word.
function twoLines(c, label) {
  if (label.two !== undefined) return label.two;
  const words = label.text.split(BREAKABLE).filter(Boolean);
  let best = null, from = 1, to = words.length;
  // A label of very many words is measured near the split where the two lines are about equal, not at every split: the first line only
  // grows and the second only shrinks from one split to the next.
  if (words.length > MANY_WORDS) {
    let low = 1, high = words.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (c.width(words.slice(0, middle).join(" ")) < c.width(words.slice(middle).join(" "))) low = middle + 1;
      else high = middle;
    }
    from = Math.max(1, low - 2);
    to = Math.min(words.length, low + 3);
  }
  for (let split = from; split < to; split++) {
    const first = words.slice(0, split).join(" "), second = words.slice(split).join(" ");
    const width = Math.max(c.width(first), c.width(second));
    if (!best || width < best.width - 1e-9) best = { text: `${first}\n${second}`, width };
  }
  return label.two = best;
}

// Longest prefix that fits `limit` once the ellipsis is appended.
function ellipsize(c, text, limit) {
  const chars = Array.from(text);
  const fits = (length) => c.width(chars.slice(0, length).join("").trimEnd() + ELLIPSIS) <= limit;
  let low = 0, high = chars.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(middle)) low = middle; else high = middle - 1;
  }
  const out = chars.slice(0, low).join("").trimEnd() + ELLIPSIS;
  return { text: out, width: c.width(out) };
}

function reportTruncatedLabels(c, paths) {
  if (!paths.length) return;
  const many = paths.length !== 1;
  c.svg.reportDiagnostic?.({
    code: "chart-label-truncated", reason: "category-axis", path: c.path, labels: paths,
    message: `${paths.length} category label${many ? "s are" : " is"} wider than the space the axis can give ${many ? "them" : "it"} and ${many ? "were" : "was"} shortened with an ellipsis; shorten the label or enlarge the chart.`
  }, c.options);
}

// The least room, in text sizes, in which an upright category label is cut (about eight characters); with less, labels are skipped.
const CUT_LABEL_ROOM = 4;
// The least distance between such labels, in text sizes: their letters stay clear of each other.
const CUT_LABEL_PITCH = 0.95;

// A horizontal category axis (labels below the plot). Returns the arrangement
// with the space it needs under the plot: { angle, n, reserve, labels }.
function planBottomLabels(c, entries, plot, maxReserve, { minX, maxX, rotatedMinX }) {
  const labels = labelCandidates(c, entries);
  const count = labels.length;
  if (!count) return { angle: 0, n: 1, reserve: c.lineHeight, labels: [] };
  const band = plot.width / count, gap = c.labelGap, lineH = c.textHeight;
  const limit = Math.max(1, maxX - minX);
  const allowTwo = maxReserve >= c.lineHeight + lineH - 0.01;

  const horizontal = (n) => {
    const slot = n * band - gap, placed = [];
    let prevRight = -Infinity, rows = 1;
    for (let i = 0; i < count; i += n) {
      const label = labels[i];
      let { text, width } = label, lines = 1, truncated = false;
      if (label.authored) ({ text, width, lines } = label.authored);
      else if (width > slot && allowTwo) {
        const two = twoLines(c, label);
        if (two && two.width <= slot) ({ text, width } = two), lines = 2;
      }
      if (width > limit) ({ text, width } = ellipsize(c, label.text, limit)), lines = 1, truncated = true;
      const cx = plot.x + (i + 0.5) * band;
      const left = Math.min(Math.max(cx - width / 2, minX), maxX - width);
      if (left < prevRight + gap - 1e-6) return null;
      prevRight = left + width;
      rows = Math.max(rows, lines);
      placed.push({ i, text, width, lines, left, cx, truncated });
    }
    return { angle: 0, n, reserve: c.lineHeight + (rows - 1) * lineH, labels: placed };
  };
  let plain = null;
  for (let n = 1; n <= count && !plain; n++) plain = horizontal(n);
  // One label always fits by itself (it is clamped and ellipsized to the chart).
  plain ??= { angle: 0, n: count, reserve: c.lineHeight, labels: [] };

  const rotated = (angle) => {
    const sin = angle === 90 ? 1 : Math.SQRT1_2, cos = angle === 90 ? 0 : Math.SQRT1_2;
    const n = Math.max(1, Math.ceil(lineH / sin / band - 1e-9)), topGap = c.fontPx * 0.25;
    let extent = 0;
    const placed = [];
    for (let i = 0; i < count; i += n) {
      const { text, width } = labels[i], cx = plot.x + (i + 0.5) * band;
      if (cx - width * cos - lineH * sin / 2 < rotatedMinX - 1e-6) return null;
      extent = Math.max(extent, width * sin + lineH * cos);
      placed.push({ i, text, width, lines: 1, cx, truncated: false });
    }
    const reserve = Math.max(c.lineHeight, topGap + extent);
    return reserve > maxReserve + 1e-6 ? null : { angle, n, reserve, labels: placed, topGap };
  };
  const upright = rotated(90), options = [plain, rotated(45), upright].filter(Boolean);
  const whole = options.find((option) => option.n === 1) ?? options.reduce((best, option) => option.n < best.n ? option : best);
  // opf#1874: names too long for all of these stand upright and are cut, which tells more than naming one column in twelve: at their end, or
  // (opf#1910) at their start where that leaves two of them the same ("Category name num…"). Where both do, labels are skipped.
  const topGap = c.fontPx * 0.25, room = maxReserve - topGap, n = Math.max(1, Math.ceil(c.fontPx * CUT_LABEL_PITCH / band - 1e-9));
  if (upright || whole.angle || whole.n <= n || room < c.fontPx * CUT_LABEL_ROOM || plot.x + band / 2 - lineH / 2 < rotatedMinX - 1e-6) return whole;
  const shortened = (shorten) => {
    const placed = [];
    for (let i = 0; i < count; i += n) {
      const cut = labels[i].width > room, { text, width } = cut ? shorten(labels[i].text) : labels[i];
      placed.push({ i, text, width, lines: 1, cx: plot.x + (i + 0.5) * band, truncated: cut });
    }
    return new Set(placed.map((label) => label.text)).size < new Set(placed.map((label) => labels[label.i].text)).size ? null : placed;
  };
  const placed = shortened((text) => ellipsize(c, text, room)) ?? shortened((text) => {
    const end = categoryLabelEnd(text, room, (part) => c.width(part));
    return { text: end, width: c.width(end) };
  });
  if (!placed) return whole;
  return { angle: 90, n, reserve: Math.max(c.lineHeight, topGap + Math.max(...placed.map((label) => label.width))), labels: placed, topGap };
}

// Lay out the plot for a horizontal category axis. `geometry(reserve)` returns
// { plot, ...whatever else depends on the height }, the plot leaving `reserve`
// under it for the labels; rotated labels shrink the plot as Office does.
function planCategoryAxis(c, entries, geometry) {
  const cap = Math.max(c.lineHeight + c.textHeight, c.box.height * 0.4);
  const bounds = (plot) => ({ minX: plot.x - c.fontPx * 0.5, maxX: plot.x + plot.width + c.fontPx * 0.5, rotatedMinX: c.box.x + c.pad });
  // The space under the plot only grows (a smaller plot can change the value-tick
  // width and so the band, and the arrangement with it); it stops once the plan
  // fits the space that shaped the plot.
  let reserve = c.lineHeight, axis = geometry(reserve), plan = planBottomLabels(c, entries, axis.plot, cap, bounds(axis.plot));
  for (let pass = 0; pass < 3 && plan.reserve > reserve + 0.5; pass++) {
    reserve = plan.reserve;
    axis = geometry(reserve);
    plan = planBottomLabels(c, entries, axis.plot, cap, bounds(axis.plot));
  }
  if (plan.reserve > reserve + 0.5) plan = planBottomLabels(c, entries, axis.plot, reserve, bounds(axis.plot));
  return { ...axis, plan };
}

function drawBottomLabels(c, plan, plot, entries, drop = 0) {
  const y = plot.y + plot.height + drop, band = plot.width / Math.max(1, entries.length), lineH = c.textHeight;
  // #1629: every name starts on the band's first line, as PowerPoint sets them: one with fewer lines than the tallest leaves its room below it.
  const most = Math.max(1, ...plan.labels.map((label) => label.lines));
  for (const label of plan.labels) {
    const path = entries[label.i].path;
    if (plan.angle) {
      // Rotated labels end at their tick (Office -45 / -90 degree text).
      const cos = plan.angle === 90 ? 0 : Math.SQRT1_2;
      const px = label.cx, py = y + plan.topGap + lineH * cos / 2, width = label.width + 2;
      const text = c.textElement(label.text, { x: px - width, y: py - lineH * 0.55, width, height: lineH * 1.1 }, path, "right");
      if (text) c.children.push(c.svg.tag("g", { transform: `rotate(${-plan.angle} ${c.num(px)} ${c.num(py)})` }, text));
      continue;
    }
    const centered = Math.abs(label.left - (label.cx - label.width / 2)) < 1e-6, height = plan.reserve - (most - label.lines) * lineH;
    const rect = plan.n === 1 && centered && label.width <= band
      ? { x: plot.x + label.i * band, y, width: band, height }
      : { x: label.left - 1, y, width: label.width + 2, height };
    c.text(label.text, rect, path);
  }
  reportTruncatedLabels(c, plan.labels.filter((label) => label.truncated).map((label) => entries[label.i].path));
}

// A vertical category axis (labels to the left of horizontal bars and funnels).
// Labels stay on one line inside the gutter, wrap at spaces onto two lines when
// their rows are tall enough, else are ellipsized; every n-th row is labeled
// when the rows are shorter than a line of text. LH-120: a row is tall enough for
// two lines when it holds one line and the glyphs of a second (a line plus one
// text size): the label then reaches into the gap between bars, and only a label
// whose words do not fit two lines is ellipsized.
function planRowLabels(c, entries, band, gutter) {
  const labels = labelCandidates(c, entries);
  const n = Math.max(1, Math.ceil(c.textHeight / band - 1e-9));
  const canWrap = n * band >= c.textHeight + c.fontPx - 0.01;
  const placed = [];
  for (let i = 0; i < labels.length; i += n) {
    const label = labels[i];
    let text = label.text, truncated = false;
    if (label.authored && label.authored.width <= gutter + 0.01) text = label.authored.text;
    else if (label.width > gutter + 0.01) {
      const two = canWrap ? twoLines(c, label) : null;
      if (two && two.width <= gutter + 0.01) text = two.text;
      else ({ text } = ellipsize(c, label.text, gutter)), truncated = true;
    }
    placed.push({ i, text, truncated });
  }
  return { n, labels: placed };
}

// `rowTop(i)` is the top of category i's row; rows are `band` tall. A two-line label is given its two lines' height around its row's
// middle, so it is drawn at the chart text size even where it reaches past its row (LH-120).
function drawRowLabels(c, plan, entries, band, gutter, x, rowTop, align = "right") {
  const span = plan.n * band;
  for (const label of plan.labels) {
    const middle = rowTop(label.i) + band / 2, height = Math.max(span, label.text.split(/\n/).length * c.textHeight);
    c.text(label.text, { x, y: middle - height / 2, width: gutter, height }, entries[label.i].path, align);
  }
  reportTruncatedLabels(c, plan.labels.filter((label) => label.truncated).map((label) => entries[label.i].path));
}

// ---------------------------------------------------------------------------
// Category charts: column, bar, line and area (standard, stacked, 100%).

function chartAggregateError(path, aggregate) {
  return new RangeError(`Cannot render ${path}: ${aggregate} exceeds the finite numeric range. Rescale the chart values before rendering.`);
}

// RR-92: a column, bar, line or area chart draws the value axis core composed for its box (c.valueAxis), the one the PPTX export
// writes. Without it (a chart the composition has no axis for) the scale is fitted to the plot's length as before.
// Shared reconstruction handles finite endpoints whose span or intermediate tick product exceeds Number's range.
function categoryScale(c, dataMin, dataMax, length, labelExtent, percent) {
  return composedScale(c.valueAxis) ?? niceScale(dataMin, dataMax, chartIntervalsFor(length, labelExtent, c.u), { percent });
}

function renderCategoryChart(c, spec) {
  const { box, pad, fontPx } = c;
  // OPF 0.40: the axes' labels in their own size and color (axes.<axis>.labels). Names left out keep half a number's height under the plot.
  const values = axisText(c, "value"), names = axisText(c, "category", spec.kind === "bar" && spec.dir === "bar" ? 0 : values.fontPx * 0.75);
  const horizontal = spec.kind === "bar" && spec.dir === "bar";
  const percent = spec.grouping === "percentStacked";
  const series = c.series();
  const valueFormat = series[0]?.format;
  // LH-141: an axis with no format and whole-number ticks of four digits groups its thousands, as the data labels do.
  const tickGroup = !percent && valueFormat === undefined && c.valueAxis && groupsAxisTicks(c.valueAxis) ? { language: typeof c.language === "string" ? c.language : undefined } : undefined;
  const categories = c.rows.map((row) => c.label(row[0]));
  const count = categories.length;
  // Right to left (RR-05): column, line and area charts run their category axis from the right (PowerPoint's reversed categories,
  // c:catAx orientation maxMin), which also puts the value axis at the right. Bar charts keep their vertical category axis.
  const rtl = c.bound.geometry?.direction === "rtl" && !horizontal;
  const categorySlot = (i) => rtl ? count - 1 - i : i;
  // 0.38: a stack lifted by mapping.offset stands on its invisible first layer (core resolveChartData offset), which is not drawn.
  const stacks = stackCategoryValues(series, count, spec.kind, spec.grouping, c.path, c.offset?.values);
  // Bar/column lengths and filled areas encode magnitude and must include zero even for near-equal
  // values. Lines retain their existing automatic domain; stacked extents retain totals.
  const stackedGrouping = spec.grouping === "stacked" || percent;
  // 0.38: the ends of the error bars too, as core's composed value axis holds them.
  const extents = [...stacks.flat().filter(Boolean).flatMap((point) => spec.kind === "line" || !stackedGrouping ? [point.to] : [point.from, point.to]),
    ...chartErrorBarExtents(c.errorBars, (bar, row) => series[bar.series]?.values[row] ?? null, "value")];
  const dataMin = extents.length ? Math.min(...extents, ...((spec.kind === "bar" || spec.kind === "area") ? [0] : [])) : 0, dataMax = extents.length ? Math.max(...extents, ...((spec.kind === "bar" || spec.kind === "area") ? [0] : [])) : 1;
  // 0.38: a stock chart draws no legend unless chart.legend asks for one (placeLegend).
  const legendWidth = spec.stock ? 0 : seriesLegend(c, series, spec.kind === "line" ? "line" : undefined, spec.markers, spec);
  // LH-03: a small chart without its value axis draws no tick labels and no gridlines; its labels carry the values. The plot keeps a
  // line above the tallest column (or point) for its label, and a horizontal bar chart the widest label's room beyond the longest bar.
  const hidden = c.valueAxisHidden === true;
  const labelRoom = hidden && horizontal && c.dataLabels && !c.stackValues ? Math.max(0, ...series.flatMap((s) => s.values.map((value, i) => value === null ? 0 : c.width(labelString(c, { category: c.label(c.rows[i][0]), value, format: s.format, group: s.group })) + fontPx * 0.5))) : 0;
  const right = box.x + box.width - pad - legendWidth;
  const top = box.y + pad + (hidden && !horizontal && c.dataLabels ? c.lineHeight : Math.max(c.lineHeight, values.lineHeight) / 2);
  let plot, scale, valueTickWidth, rowTop, labelPlot;
  if (horizontal) {
    // LH-120: the label gutter is at most 30% of the chart, or up to 40% for a word that does not break (a label's longest word fits
    // before a label is ellipsized; longer labels wrap onto two lines, planRowLabels).
    const longestWord = Math.max(0, ...categories.flatMap((name) => categoryLabelLines(name).flatMap((line) => line.split(BREAKABLE)).map((word) => names.width(word)))) + names.fontPx * 0.5;
    const categoryWidth = Math.min(Math.max(box.width * 0.3, Math.min(box.width * 0.4, longestWord)), Math.max(0, ...categories.map((name) => categoryWidthOf(names, name))) + names.fontPx * 0.5);
    let x = box.x + pad + categoryWidth + c.pad / 2;
    const bottom = box.y + box.height - pad - (hidden ? 0 : values.lineHeight);
    let width = Math.max(1, right - x - fontPx - labelRoom);
    const tickWidth = Math.max(values.width(formatTick(dataMax, percent, valueFormat, tickGroup, c.language)), values.width(formatTick(dataMin, percent, valueFormat, tickGroup, c.language)), values.width("100%")) + fontPx;
    const scaleFor = (w) => categoryScale(c, dataMin, dataMax, w, tickWidth, percent);
    scale = scaleFor(width);
    // RR-54: a formatted value axis keeps its end labels inside the chart, and one with grouped thousands (opf#2083) or in powers of ten.
    if ((valueFormat !== undefined || ((tickGroup || scale.log) && !hidden)) && !percent) ({ x, width, scale } = insetForEndLabels(values, x, width, valueFormat, scaleFor, tickGroup));
    const aligned = c.alignedRows?.centers.length === count ? c.alignedRows : undefined;
    plot = aligned ? { x, y: aligned.top, width, height: Math.max(1, aligned.bottom - aligned.top) } : { x, y: top, width, height: Math.max(1, bottom - top) };
    // LH-125: a horizontal stacked bar chart draws its plot where core pinned it (its names stand in a row above); the PPTX export pins the same.
    if (c.plotBox && (!aligned || c.references)) { plot = { ...c.plotBox }; scale = scaleFor(plot.width); }
    // LH-59: the categories read top to bottom in data order (PowerPoint's reversed category axis, which the export writes).
    const entries = categories.map((name, i) => ({ name, path: `${c.path}.data.rows.${i}.0` }));
    const rowBand = plot.height / count;
    // LH-115: on a table's rows each category's band is centered on its row (rows of unequal height keep the even band thickness).
    rowTop = aligned ? (i) => aligned.centers[i] - rowBand / 2 : (i) => plot.y + i * rowBand;
    if (!names.off) drawRowLabels(names, planRowLabels(names, entries, rowBand, categoryWidth), entries, rowBand, categoryWidth, box.x + pad, rowTop);
  } else {
    const entries = names.off ? [] : categories.map((name, i) => ({ name, path: `${c.path}.data.rows.${i}.0` }));
    if (rtl) entries.reverse();
    // LH-93: a chart that shares its value axis with siblings draws its plot in the box core gave the set (one plot height); its tick
    // labels sit beside it and its category labels under it, laid out as they would be for a plot of its own.
    const shared = c.plotBox;
    // LH-125: a stacked area runs edge to edge: its n categories stand on the plot's n points, so their labels are laid out as the centers of
    // n bands over a plot one band wider (labelPlot); the end labels reach half their width past the plot, which core left room for.
    const edgeToEdge = spec.kind === "area" && c.stack?.edge === true && count >= 2;
    labelPlot = shared && edgeToEdge ? { x: shared.x - shared.width / (count - 1) / 2, y: shared.y, width: shared.width + shared.width / (count - 1), height: shared.height } : shared;
    const axis = shared ? {
      scale: categoryScale(c, dataMin, dataMax, shared.height, c.lineHeight * 1.2, percent), plot: shared,
      tickWidth: rtl ? Math.max(1, right - shared.x - shared.width) : undefined,
      plan: planBottomLabels(names, entries, labelPlot, Math.max(names.lineHeight + names.textHeight, c.box.height * 0.4), edgeToEdge ? { minX: c.box.x, maxX: c.box.x + c.box.width, rotatedMinX: c.box.x + c.pad } : { minX: shared.x - fontPx * 0.5, maxX: shared.x + shared.width + fontPx * 0.5, rotatedMinX: c.box.x + c.pad })
    } : planCategoryAxis(names, entries, (reserve) => {
      const height = Math.max(1, box.y + box.height - pad - reserve - top);
      const fitted = categoryScale(c, dataMin, dataMax, height, c.lineHeight * 1.2, percent);
      const tickWidth = hidden || values.off ? fontPx / 2 : Math.max(...fitted.ticks.map((tick) => values.width(formatTick(tick, percent, valueFormat, tickGroup, c.language)))) + values.fontPx * 0.5;
      if (rtl) {
        const x = box.x + pad + fontPx / 2;
        return { scale: fitted, plot: { x, y: top, width: Math.max(1, right - tickWidth - x), height }, tickWidth };
      }
      const x = box.x + pad + tickWidth;
      return { scale: fitted, plot: { x, y: top, width: Math.max(1, right - x - fontPx / 2), height } };
    });
    ({ plot, scale } = axis);
    valueTickWidth = axis.tickWidth;
    // LH-125: an edge-to-edge area's first label stands under the value axis's zero label: its labels sit a fifth of a text size lower (core reserves it).
    drawBottomLabels(names, axis.plan, labelPlot ?? plot, entries, labelPlot !== undefined && labelPlot !== plot ? names.fontPx * 0.2 : 0);
  }
  c.plotArea = plot;
  const at = (value) => horizontal ? plot.x + axisFraction(value, scale) * plot.width : plot.y + axisFraction(value, scale, true) * plot.height;
  // Category axis crosses at zero when zero is on the axis (autoZero).
  const crossing = at(Math.min(scale.max, Math.max(scale.min, 0)));
  for (const tick of hidden ? [] : scale.ticks) {
    const position = at(tick), label = formatTick(tick, percent, valueFormat, tickGroup, c.language);
    if (horizontal) {
      gridline(c, position, plot.y, position, plot.y + plot.height, "value", position === crossing);
      const width = values.width(label) + values.fontPx;
      values.text(label, { x: position - width / 2, y: plot.y + plot.height, width, height: values.lineHeight }, c.path);
    } else {
      gridline(c, plot.x, position, plot.x + plot.width, position, "value", position === crossing);
      if (rtl) values.text(label, { x: plot.x + plot.width + fontPx * 0.35, y: position - values.lineHeight / 2, width: Math.max(1, valueTickWidth - fontPx * 0.35), height: values.lineHeight }, c.path, "left");
      else values.text(label, { x: box.x + pad, y: position - values.lineHeight / 2, width: plot.x - box.x - pad - fontPx * 0.35, height: values.lineHeight }, c.path, "right");
    }
  }
  // OPF 0.40: gridlines of the category axis stand between its categories (at the points of an area that runs edge to edge), as PowerPoint's do.
  if (c.axisStyles.category?.gridlines) {
    const edged = labelPlot !== undefined && labelPlot !== plot, lines = edged ? count - 1 : count;
    for (let index = 1; index <= lines; index++) {
      if (horizontal) { const y = index < count ? (rowTop(index) + rowTop(index - 1) + plot.height / count) / 2 : plot.y + plot.height; gridline(c, plot.x, y, plot.x + plot.width, y, "category"); }
      else { const x = rtl ? plot.x + plot.width - index * plot.width / lines : plot.x + index * plot.width / lines; gridline(c, x, plot.y, x, plot.y + plot.height, "category"); }
    }
  }
  // FR-07: bands over the gridlines and behind the data, as PowerPoint draws them (its gridlines are behind every series, and the bands
  // are series): a gridline shows only where no band is. A line or area chart's bands run from the first to the last category center (an
  // edge-to-edge area's points are the plot's edges), as PowerPoint's area series covers; a bar or column chart's the whole plot.
  const bands = bandsOver(c, scale);
  if (bands.length) {
    const length = horizontal ? plot.height : plot.width, start = horizontal ? plot.y : plot.x;
    const edge = labelPlot !== undefined && labelPlot !== plot;
    const inset = spec.kind !== "bar" && count >= 2 && !edge ? length / count / 2 : 0;
    drawBands(c, bands, { plot, at, horizontal, along: { start: start + inset, end: start + length - inset } });
  }
  const band = (horizontal ? plot.height : plot.width) / count;
  const places = labelPlaces(c, {
    plot, value: scale, text: (j, i) => labelString(c, { category: c.rows[i][0] === null || c.rows[i][0] === undefined ? "" : String(c.rows[i][0]), value: series[j].values[i], format: series[j].format, group: series[j].group }),
    shown: (j, i) => Boolean(series[j]) && c.stackValues?.[j]?.[i] !== false && labeled(c, j, i),
  });
  if (spec.kind === "bar") drawBars(c, spec, series, stacks, { plot, band, at, horizontal, scale, categorySlot, rowTop, places });
  else if (spec.stock) drawCandles(c, series, { plot, band, at, categorySlot });
  else if (spec.kind === "line") drawLines(c, spec, series, stacks, { plot, band, at, scale, categorySlot, places });
  else drawAreas(c, series, stacks, { plot, band, at, scale, crossing, categorySlot, edge: labelPlot !== undefined && labelPlot !== plot, places });
  // The value axis line goes with its tick labels (LH-03); the category axis line stays, at zero.
  if (horizontal) {
    axisLine(c, crossing, plot.y, crossing, plot.y + plot.height, "category");
    if (!hidden) axisLine(c, plot.x, plot.y + plot.height, plot.x + plot.width, plot.y + plot.height);
  } else {
    const valueAxisX = rtl ? plot.x + plot.width : plot.x;
    if (!hidden) axisLine(c, valueAxisX, plot.y, valueAxisX, plot.y + plot.height);
    axisLine(c, plot.x, crossing, plot.x + plot.width, crossing, "category");
  }
}

// 0.38: a stock chart's colors: the up bars in the named color `positive`, the down bars in `negative`, the wicks in `neutral` (each as the color scheme
// sets it, as the PPTX export writes them: a:schemeClr where the name points at a slot).
function stockColors(c) {
  const ref = (name, fallback) => String(c.resolveColorRef(name, fallback) ?? fallback).slice(0, 7).toUpperCase();
  return { up: ref("positive", c.colors[0]), down: ref("negative", c.colors[1 % c.colors.length]), wick: ref("neutral", c.chartTextColor) };
}

// 0.38: the stock chart's candlesticks. Each period's wick runs from its low to its high (c:hiLowLines, CHART_STOCK_WICK_WIDTH pt in the
// neutral color) and its body from its open to its close (c:upDownBars at gap width CHART_STOCK_GAP_WIDTH): an up bar (close at or above
// open) in `positive`, a down bar in `negative`. A stock chart takes no highlight (PowerPoint's up and down bars have one color each), so every
// period keeps its color.
function drawCandles(c, series, { plot, band, at, categorySlot }) {
  const colors = stockColors(c);
  // OPF 0.41: three series are high, low and close: the bar from low to high, and a dash across it at the close.
  const [open, high, low, close] = series.length > 3 ? series : [undefined, ...series];
  const bodyWidth = band / (1 + CHART_STOCK_GAP_WIDTH / 100);
  c.rows.forEach((_, i) => {
    const mid = plot.x + (categorySlot(i) + 0.5) * band;
    const h = high?.values[i] ?? null, l = low?.values[i] ?? null, o = open?.values[i] ?? null, k = close?.values[i] ?? null;
    if (h !== null && l !== null) c.mark("line", { x1: mid, y1: at(h), x2: mid, y2: at(l), stroke: colors.wick, "stroke-width": CHART_STOCK_WICK_WIDTH * c.pt }, `${c.path}.data.rows.${i}.${high.column}`);
    if (!open && k !== null) {
      const width = CHART_STOCK_CLOSE_WIDTH * c.pt, height = CHART_STOCK_WICK_WIDTH * c.pt;
      c.mark("rect", { x: mid - width / 2, y: at(k) - height / 2, width, height, fill: colors.wick }, `${c.path}.data.rows.${i}.${close.column}`);
    }
    if (o === null || k === null) return;
    const fill = k >= o ? colors.up : colors.down;
    const top = at(Math.max(o, k)), bottom = at(Math.min(o, k));
    c.mark("rect", { x: mid - bodyWidth / 2, y: top, width: bodyWidth, height: Math.max(c.pt, bottom - top), fill }, `${c.path}.data.rows.${i}.${close.column}`);
  });
}

// 0.38: chart.errorBars (core resolveChartData errorBars). Each side is a line from the point's value to the value plus or minus its
// length, with round ends, and an end cap: a tick across the bar's end as long as the point's marker (or CHART_ERROR_BAR_CAP pt). The
// stroke's width is in reference pixels (c.u), its dash a preset dash; a width of 0 ('none') draws nothing. The color: as written;
// else, with an authored highlight, the accent for a highlighted series and the muted color for the rest; else core's
// chartErrorBarColor (the chart designer's gray on a light chart). The PPTX export writes the same bars as c:errBars.
function errorBarColor(c, bar, j) {
  if (bar.stroke.color !== undefined) {
    const authored = resolveChartColors([bar.stroke.color], c.bound.design.colorScheme, c.colorContext)[0];
    if (authored) return authored;
  }
  if (c.errorHighlight) return c.errorHighlight.series[j] ? c.errorHighlight.accents?.[j] ?? c.errorHighlight.accent : c.errorHighlight.muted;
  return chartErrorBarColor(c.surface, c.bound.design.colors.text).hex;
}

/** Draws series `j`'s error bars along `axis`: `value(row)` is the value a bar starts from, `place(row, value)` its point on the plot. */
function drawErrorBars(c, j, { value, place, cap = CHART_ERROR_BAR_CAP * c.pt, axis = "value" }) {
  for (const bar of c.errorBars ?? []) {
    if (bar.series !== j || bar.axis !== axis || !(bar.stroke.width > 0)) continue;
    const stroke = errorBarColor(c, bar, j), width = bar.stroke.width * c.u, path = `${c.path}.errorBars.${bar.index}`;
    const pattern = PRESET_DASHES[bar.stroke.dash], dash = pattern ? { "stroke-dasharray": pattern.map((part) => c.num(part * width)).join(" ") } : {};
    for (let row = 0; row < bar.plusValues.length; row++) {
      const start = value(row);
      if (start === null || start === undefined || !Number.isFinite(start)) continue;
      for (const [length, sign] of [[bar.plusValues[row], 1], [bar.minusValues[row], -1]]) {
        if (length === null || length === undefined || !(length > 0)) continue;
        const [x1, y1] = place(row, start), [x2, y2] = place(row, start + sign * length);
        c.mark("line", { x1, y1, x2, y2, stroke, "stroke-width": width, "stroke-linecap": "round", ...dash }, path);
        const span = Math.hypot(x2 - x1, y2 - y1);
        if (!bar.endCap || !(span > 0)) continue;
        const nx = -(y2 - y1) / span * cap / 2, ny = (x2 - x1) / span * cap / 2;
        c.mark("line", { x1: x2 - nx, y1: y2 - ny, x2: x2 + nx, y2: y2 + ny, stroke, "stroke-width": width, "stroke-linecap": "round", ...dash }, path);
      }
    }
  }
}

// OPF 0.41: the trendline of series `j` (core chartTrendlinePoints, the fit PowerPoint computes) over its marks: `points` are its values as [x, y] in
// data units and `place` puts one on the plot. In the text color over filled marks, which the series' own color would not show on.
// The place between two rows: the rows are evenly spaced, in either direction.
const between = (placeOf, position) => placeOf(0) + (placeOf(1) - placeOf(0)) * position;

function drawTrendline(c, j, points, place, curved = false) {
  const style = c.seriesStyles?.[j], line = style?.trendline;
  if (!line || line.stroke === false) return;
  const drawn = chartTrendlinePoints(line, points, curved);
  if (!drawn) return;
  const own = line.stroke?.color === undefined ? undefined : resolveChartColors([line.stroke.color], c.bound.design.colorScheme, c.colorContext)[0];
  const stroke = own ?? (style.role === "bar" || style.role === "area" ? resolveChartColors(["text"], c.bound.design.colorScheme, c.colorContext)[0] ?? c.chartTextColor : seriesColor(c, j));
  const width = (line.stroke?.width ?? CHART_TRENDLINE_WIDTH) * c.u, pattern = PRESET_DASHES[line.stroke?.dash ?? "dash"];
  const d = `M ${drawn.map(([x, y]) => place(x, y).map((value) => c.num(value)).join(" ")).join(" L ")}`;
  c.mark("path", { d, fill: "none", stroke, "stroke-width": width, "stroke-linecap": pattern ? "butt" : "round", "stroke-linejoin": "round", ...(pattern ? { "stroke-dasharray": pattern.map((part) => c.num(part * width)).join(" ") } : {}) }, `${c.path}.series`);
}

// opf#2092: the places of the value labels of a chart (core chartLabelPlaces, which the PPTX export writes too), or undefined where each keeps
// its usual one. `text` is a mark's label and `shown` whether it has one.
function labelPlaces(c, { plot, value, category, text, shown }) {
  if (!c.dataLabels) return undefined;
  const px = (j) => withSeriesLabels(c, j, () => c.labelStyle?.fontPx ?? c.fontPx);
  return chartLabelPlaces({
    chart: c.item.value, layer: c.item.chart?.layer, value, ...(category ? { category } : {}), plot, frame: c.frame, position: c.dataLabels.position ?? "center",
    data: { ok: true, columns: c.columns, rows: c.rows, formats: c.formats, hasX: c.hasX, size: c.size, offset: c.offset, errorBars: c.errorBars },
    width: (j, i) => shown(j, i) ? c.measure(text(j, i), px(j)) : 0, labelPx: px, fontPx: c.fontPx, scale: c.u, direction: rtl(c) ? "rtl" : "ltr",
  });
}

// OPF 0.40: one bar, with the corners at its value end rounded by `radius` pixels (core chartBarCorner; the PPTX export's picture is the same shape).
function drawBar(c, rect, paint, path, radius, direction) {
  const horizontal = direction === "left" || direction === "right", r = radius && !paint.outlined ? chartBarCorner(radius, rect, horizontal) : 0;
  if (!(r > 0.01)) { c.mark("rect", { ...rect, ...paint.attributes }, path); return; }
  const { x, y, width: w, height: h } = rect, n = c.num, turn = (to) => `A ${n(r)} ${n(r)} 0 0 1 ${to}`;
  const d = {
    up: `M ${n(x)} ${n(y + h)} V ${n(y + r)} ${turn(`${n(x + r)} ${n(y)}`)} H ${n(x + w - r)} ${turn(`${n(x + w)} ${n(y + r)}`)} V ${n(y + h)} Z`,
    down: `M ${n(x + w)} ${n(y)} V ${n(y + h - r)} ${turn(`${n(x + w - r)} ${n(y + h)}`)} H ${n(x + r)} ${turn(`${n(x)} ${n(y + h - r)}`)} V ${n(y)} Z`,
    right: `M ${n(x)} ${n(y)} H ${n(x + w - r)} ${turn(`${n(x + w)} ${n(y + r)}`)} V ${n(y + h - r)} ${turn(`${n(x + w - r)} ${n(y + h)}`)} H ${n(x)} Z`,
    left: `M ${n(x + w)} ${n(y + h)} H ${n(x + r)} ${turn(`${n(x)} ${n(y + h - r)}`)} V ${n(y + r)} ${turn(`${n(x + r)} ${n(y)}`)} H ${n(x + w)} Z`,
  }[direction];
  c.mark("path", { d, ...paint.attributes }, path);
}

function drawBars(c, spec, series, stacks, { plot, band, at, horizontal, scale, categorySlot = (i) => i, rowTop = (i) => plot.y + i * band, labelPosition, places }) {
  // Bars grow from zero, or from the axis minimum (maximum, for all-negative data) when zero is off the axis.
  const base = (value) => Math.min(scale.max, Math.max(scale.min, value));
  // LH-176: core's bar geometry, PowerPoint's gap width (clustered 150%, stacked 50%) and overlap, as the PPTX export writes them.
  const geometry = chartBarGeometry(band, series.length, spec.grouping, chartBarGapWidth(c.item.value, series.length, spec.grouping));
  const radius = chartBarRadius(c.item.value, spec.grouping) * c.u;
  const labels = [];
  series.forEach((s, j) => {
    stacks[j].forEach((point, i) => {
      if (!point) return;
      const color = markColor(c, j, i), paint = shapePaint(c, j, i, color);
      const slot = chartBarSeriesOffset(geometry, j, series.length, !horizontal && rtl(c));
      const a = at(base(point.from)), b = at(point.to);
      const path = `${c.path}.data.rows.${i}.${s.column}`;
      let rect;
      if (horizontal) {
        // LH-59: the first category and its first series at the top (PowerPoint's reversed category axis, c:orientation maxMin).
        const y = rowTop(i) + geometry.offset + slot;
        rect = { x: Math.min(a, b), y, width: Math.abs(b - a), height: geometry.width };
        drawBar(c, rect, paint, path, radius, b >= a ? "right" : "left");
      } else {
        const x = plot.x + categorySlot(i) * band + geometry.offset + slot;
        rect = { x, y: Math.min(a, b), width: geometry.width, height: Math.abs(b - a) };
        drawBar(c, rect, paint, path, radius, b <= a ? "up" : "down");
      }
      if (c.dataLabels && c.stackValues?.[j]?.[i] !== false && labeled(c, j, i)) labels.push({ series: j, rect, position: labelPosition?.[j]?.[i] ?? places?.[j]?.[i]?.position, place: places?.[j]?.[i], direction: horizontal ? (point.to >= point.from ? "right" : "left") : (point.to >= point.from ? "up" : "down"), path, color: paint.seen, text: labelString(c, { category: c.rows[i][0] === null || c.rows[i][0] === undefined ? "" : String(c.rows[i][0]), value: s.values[i], format: s.format, group: s.group }) });
    });
  });
  // 0.38: error bars over the bars (PowerPoint draws them over the series' fill), from the middle of each bar's end.
  if (c.errorBars) series.forEach((s, j) => {
    const slot = chartBarSeriesOffset(geometry, j, series.length, !horizontal && rtl(c));
    const middle = (i) => horizontal ? rowTop(i) + geometry.offset + slot + geometry.width / 2 : plot.x + categorySlot(i) * band + geometry.offset + slot + geometry.width / 2;
    drawErrorBars(c, j, { value: (i) => stacks[j][i]?.to ?? null, place: (i, v) => horizontal ? [at(v), middle(i)] : [middle(i), at(v)] });
  });
  series.forEach((s, j) => {
    // PowerPoint runs it through the middle of each category, also where several series share one (measured in 16.0).
    const middle = band / 2, limits = (value) => at(Math.min(scale.max, Math.max(scale.min, value)));
    drawTrendline(c, s.index ?? j, s.values.flatMap((value, i) => value === null ? [] : [[i + 1, value]]), (x, y) => horizontal ? [limits(y), between(rowTop, x - 1) + middle] : [limits(y), plot.x + between(categorySlot, x - 1) * band + middle].reverse(), Boolean(scale.log));
  });
  // RR-35: data labels sit on top of every bar.
  for (const label of labels) withSeriesLabels(c, label.series, () => drawBarLabel(c, label.text, label.rect, label.direction, label.path, label.color, undefined, label.position, label.place));
}

function drawLines(c, spec, series, stacks, { plot, band, at, scale, categorySlot = (i) => i, places }) {
  const limits = (value) => at(Math.min(scale.max, Math.max(scale.min, value)));
  const radius = 3 * c.pt;
  for (let j = 0; j < series.length; j++) {
    const s = series[j], color = seriesColor(c, j);
    drawSeriesLine(c, j, stacks[j].map((point, i) => point ? [plot.x + (categorySlot(i) + 0.5) * band, at(point.to)] : null), color, `${c.path}.data.columns.${s.column}`);
    const markers = showsMarkers(c, j, spec.markers);
    // 0.38: error bars over the line and under its markers; the end cap as wide as a marker.
    if (c.errorBars) drawErrorBars(c, j, { value: (i) => stacks[j][i]?.to ?? null, place: (i, v) => [plot.x + (categorySlot(i) + 0.5) * band, at(v)], cap: markers ? markerRadius(c, j, radius) * 2 : undefined });
    // FA-14: with a highlight each point takes its own color, and a line without markers marks the highlighted categories' points.
    // opf#1306: a point with a blank on each side has no line segment, so it is marked too; before, it was not drawn at all.
    stacks[j].forEach((point, i) => {
      const lone = !stacks[j][i - 1] && !stacks[j][i + 1];
      if (!point || (!markers && !lone && !c.highlight?.categories[i] && !c.highlight?.relatedCategories?.[i])) return;
      const fill = markColor(c, j, i);
      drawMarker(c, j, plot.x + (categorySlot(i) + 0.5) * band, at(point.to), radius, fill, `${c.path}.data.rows.${i}.${s.column}`);
    });
  }
  series.forEach((s, j) => drawTrendline(c, j, s.values.flatMap((value, i) => value === null ? [] : [[i + 1, value]]), (x, y) => [plot.x + (between(categorySlot, x - 1) + 0.5) * band, limits(y)], true));
  // RR-35: data labels sit beside each point, over every line.
  if (c.dataLabels) series.forEach((s, j) => stacks[j].forEach((point, i) => {
    if (point && labeled(c, j, i)) withSeriesLabels(c, j, () => drawPointLabel(c, labelString(c, { category: c.rows[i][0] === null || c.rows[i][0] === undefined ? "" : String(c.rows[i][0]), value: s.values[i], format: s.format, group: s.group }), [plot.x + (categorySlot(i) + 0.5) * band, at(point.to)], `${c.path}.data.rows.${i}.${s.column}`, places?.[j]?.[i]?.position, markerRadius(c, j, radius), undefined, places?.[j]?.[i]?.plate, places?.[j]?.[i]));
  }));
  // LH-105: each series' last value and name at the end of its line ("61 Enterprise NPS"), in the box core placed it
  // (chart-direct-labels.ts), in its color made legible as text; bold for a series the title names.
  for (const entry of c.endLabels?.entries ?? []) {
    const s = series[entry.series];
    if (!s) continue;
    const fill = chartSeriesLabelColor(c.surface, c.highlight ? seriesColor(c, entry.series) : c.strongColors[entry.series % c.strongColors.length]);
    const element = c.svg.renderTextBox(isolateNumerals(entry.text ?? entry.name), entry.box, c.bound, {
      path: c.tracePath(`${c.path}.data.columns.${s.column}`), fontSize: c.fontPx / c.u, fontFamily: c.bound.design.fonts.body, fontWeight: entry.bold ? 700 : 400,
      fill, options: c.options, align: rtl(c) ? "right" : "left", verticalAlign: "middle"
    });
    if (element) c.children.push(c.shown(`${c.path}.data.columns.${s.column}`, element));
  }
}

const rtl = (c) => c.bound.geometry?.direction === "rtl";

function drawAreas(c, series, stacks, { plot, band, at, scale, crossing, categorySlot = (i) => i, edge = false, places: moved }) {
  // LH-125: an edge-to-edge area (core layer.stack.edge) stands on its points: the first at the plot's start, the last at its end.
  const pointX = edge ? (i) => plot.x + categorySlot(i) * plot.width / (stacks[0].length - 1) : (i) => plot.x + (categorySlot(i) + 0.5) * band;
  for (let j = 0; j < series.length; j++) {
    const s = series[j];
    // RR-105: a gap (null, core's stackCategoryValues) splits an unstacked area into runs of points; each run stands on the axis at its
    // own first and last point, as PowerPoint draws a blank with c:dispBlanksAs "gap" (a lone point between gaps is a zero-width run).
    const runs = [];
    let run = [];
    stacks[j].forEach((point, i) => {
      if (!point) { if (run.length) runs.push(run); run = []; return; }
      run.push({ x: pointX(i), from: point.from, to: point.to });
    });
    if (run.length) runs.push(run);
    const d = runs.map((points) => {
      const upper = points.map((p) => `${c.num(p.x)} ${c.num(at(p.to))}`);
      const lower = points.slice().reverse().map((p) => `${c.num(p.x)} ${c.num(p.from === 0 ? crossing : at(p.from))}`);
      return `M ${upper.join(" L ")} L ${lower.join(" L ")} Z`;
    }).join(" ");
    if (d) c.mark("path", { d, ...shapePaint(c, j, -1, seriesColor(c, j)).attributes }, `${c.path}.data.columns.${s.column}`);
  }
  series.forEach((s, j) => drawTrendline(c, j, s.values.flatMap((value, i) => value === null ? [] : [[i + 1, value]]), (x, y) => [between(pointX, x - 1), at(Math.min(scale.max, Math.max(scale.min, y)))]));
  // RR-35: an area's label sits in the area at each category, halfway between its lower and upper edge. A gap has no label (RR-105).
  // opf#1895: at the ends of an area the label stands inside it, and a lone value's label takes the chart's text color (core chartAreaLabels).
  // opf#1900: where a later series covers part of an area, the label stands in the part that shows (core chartAreaLabelSpans).
  const edgeOf = (value) => value === 0 ? crossing : at(value);
  const stacked = stacks.some((points) => points.some((point) => point && point.from !== 0));
  const spans = c.dataLabels && !stacked && series.length > 1 ? chartAreaLabelSpans(stacks.map((points) => points.map((point) => point ? point.to : null)), (from, to) => Math.abs(edgeOf(from) - edgeOf(to)), c.fontPx * 1.4) : undefined;
  if (c.dataLabels) series.forEach((s, j) => {
    const text = (i) => labelString(c, { category: c.rows[i][0] === null || c.rows[i][0] === undefined ? "" : String(c.rows[i][0]), value: s.values[i], format: s.format, group: s.group });
    const shows = (point, i) => Boolean(point) && s.values[i] !== null && c.stackValues?.[j]?.[i] !== false && labeled(c, j, i);
    const step = edge ? pointX(1) - pointX(0) : (pointX(1) - pointX(0)) || band;
    const places = chartAreaLabels(stacks[j].map((point) => point ? stacked ? 1 : point.to : null), stacks[j].map((point, i) => shows(point, i) ? c.width(text(i)) : 0), Math.abs(step), c.fontPx * 0.4);
    stacks[j].forEach((point, i) => {
      if (!shows(point, i)) return;
      const span = spans ? spans[j][i] : { from: point.from, to: point.to, behind: places[i].lone ? null : j };
      withSeriesLabels(c, j, () => drawCenteredLabel(c, text(i), pointX(i) + (places[i].shift ? places[i].shift * Math.sign(step) : 0), (edgeOf(span.from) + at(span.to)) / 2 + (moved?.[j]?.[i]?.dy ?? 0), `${c.path}.data.rows.${i}.${s.column}`, span.behind === null ? undefined : shapePaint(c, span.behind, -1, seriesColor(c, span.behind)).seen, moved?.[j]?.[i]));
    });
  });
}

// OPF 0.40 (opf#1955): the two lines and the four names of `quadrants`, over the grid and under the points, where core placed them.
function drawQuadrants(c, quadrants) {
  if (!quadrants) return;
  const path = `${c.path}.quadrants`, color = seenColor(c, c.labelColor, quadrantNameOpacity(c.labelColor, c.surface, c.bound.chartTextBackdrop !== undefined));
  for (const { name, ...ends } of quadrants.lines) c.mark("line", { ...ends, stroke: c.labelColor, "stroke-width": quadrants.strokeWidth }, `${path}.${name}`);
  for (const { index, text, box, align } of quadrants.names) c.text(text, box, `${path}.names.${index}`, align, color, 700, quadrants.fontSize / c.u);
}

// The brackets of `comparisons`: up from the first mark, across, and down with an arrow to the second, with the change on a pill in the accent.
function drawComparisons(c, comparisons) {
  for (const { index, mark, points, text, box, fontSize, strokeWidth: width } of comparisons ?? []) {
    // opf#250: a bracket comes with what it compares.
    c.with = mark;
    const path = `${c.path}.comparisons.${index}`, fill = c.colors[0], [x, y] = points[3], length = CHART_COMPARISON_ARROW.length * width, half = CHART_COMPARISON_ARROW.width * width / 2;
    const line = [...points.slice(0, 3), [x, y - length]];
    c.mark("polyline", { points: line.map(([a, b]) => `${c.num(a)},${c.num(b)}`).join(" "), fill: "none", stroke: c.labelColor, "stroke-width": width, "stroke-linejoin": "miter" }, path);
    c.mark("path", { d: `M ${c.num(x)} ${c.num(y)} L ${c.num(x - half)} ${c.num(y - length)} L ${c.num(x + half)} ${c.num(y - length)} Z`, fill: c.labelColor }, path);
    c.mark("rect", { ...box, rx: c.num(box.height / 2), fill }, path);
    c.text(text, box, `${path}.label`, "center", textColorForFill(fill, c.labelColor, c.bound.design.colors.background), 700, fontSize / c.u);
  }
  c.with = undefined;
}

// Explicit reference values and independent strokes, with optional labels at the endpoints core placed.
function drawReferenceLines(c, lines) {
  for (const line of lines ?? []) {
    const color=line.stroke.color===undefined?c.chartTextColor:c.resolveColorRef(line.stroke.color,c.chartTextColor);
    const width=line.strokeWidth,pattern=PRESET_DASHES[line.stroke.dash],dash=pattern?pattern.map(part=>part*width):undefined;
    if(width>0)c.mark('line',{x1:line.x1,y1:line.y1,x2:line.x2,y2:line.y2,stroke:color,'stroke-width':width,...(dash?{'stroke-dasharray':dash.map(c.num).join(' ')}:{})},c.path+'.referenceLines.'+line.index);
    // RR-105: a label core could not keep off the marks stands on a plate of the chart's surface (the PPTX export fills its label so).
    if(line.label!==undefined&&line.labelBox&&line.labelPlate)c.mark('rect',{...line.labelBox,fill:c.surface},c.path+'.referenceLines.'+line.index+'.label');
    if(line.label!==undefined&&line.labelBox)c.text(line.label,line.labelBox,c.path+'.referenceLines.'+line.index+'.label',line.labelAlign??'center',c.labelColor);
  }
}

// LH-125: the values at the first and last points of an edge-to-edge stacked area, inside the band at the plot's edges, in the color that
// contrasts with the series' fill, aligned to the edge, in the box core placed them.
function drawStackEnds(c, ends) {
  for (const entry of ends ?? []) {
    const s = c.series()[entry.series];
    if (!s) continue;
    c.text(entry.text, entry.box, `${c.path}.data.rows.${entry.row}.${s.column}`, entry.align, labelFill(c, "center", seriesColor(c, entry.series)));
  }
}

// LH-109: the series names beside a stacked chart's last column or band, each a swatch in the series color and the name in the chart
// text color (bold, in the text color, for a series the title names), in the box core placed it.
function drawStackNames(c, names) {
  for (const entry of names?.entries ?? []) {
    const s = c.series()[entry.series];
    if (!s) continue;
    const swatch = names.swatch, middle = entry.box.y + entry.box.height / 2, path = `${c.path}.data.columns.${s.column}`;
    const x = rtl(c) ? entry.box.x + entry.box.width - swatch : entry.box.x;
    c.mark("rect", { x, y: middle - swatch / 2, width: swatch, height: swatch, fill: seriesColor(c, entry.series) }, path);
    const textX = rtl(c) ? entry.box.x : entry.box.x + swatch + c.fontPx * 0.4;
    c.text(entry.name, { x: textX, y: entry.box.y, width: Math.max(1, entry.box.width - swatch - c.fontPx * 0.4), height: entry.box.height }, path, rtl(c) ? "right" : "left", entry.bold ? c.labelColor : c.chartTextColor, entry.bold ? 700 : 400);
  }
}

// LH-108: the value list beside a pie (core chartValueList): the unit over the values, then one row per category: a swatch in the
// slice's color, the category and its value at the row's end, a hairline between rows. The rows the title names are bold in the text
// color; the others (when some are bold) in the chart text color.
function drawValueList(c, list) {
  const end = rtl(c) ? "left" : "right", start = rtl(c) ? "right" : "left";
  const emphasis = list.rows.some((row) => row.bold);
  if (list.header) c.text(list.header.text, list.header.box, `${c.path}.data.columns.1`, end);
  list.rows.forEach((row, index) => {
    const { box } = row, middle = box.y + box.height / 2, path = `${c.path}.data.rows.${row.row}.1`;
    // opf#250: a row, with the line above it, comes with its slice.
    c.with = { category: row.row };
    if (index) gridline(c, box.x, box.y, box.x + box.width, box.y);
    const swatchX = rtl(c) ? box.x + box.width - list.swatch : box.x;
    c.mark("rect", { x: swatchX, y: middle - list.swatch / 2, width: list.swatch, height: list.swatch, fill: sliceColor(c, row.row) }, `${c.path}.data.rows.${row.row}.0`);
    const fill = row.bold || !emphasis ? c.labelColor : c.chartTextColor, weight = row.bold ? 700 : 400;
    const inner = { x: box.x + (rtl(c) ? 0 : list.swatch + list.gap), y: box.y, width: Math.max(1, box.width - list.swatch - list.gap), height: box.height };
    c.text(row.value, inner, path, end, fill, weight);
    const valueWidth = c.width(row.value) * (row.bold ? 1.08 : 1) + c.fontPx;
    c.text(row.name, { ...inner, x: rtl(c) ? inner.x + valueWidth : inner.x, width: Math.max(1, inner.width - valueWidth) }, `${c.path}.data.rows.${row.row}.0`, start, fill, weight);
  });
  c.with = undefined;
  // LH-125: a doughnut prints the value of the slice the title names in its hole, large and bold in the slice's color made legible as text,
  // its category under it in the chart text color.
  const hole = list.hole;
  if (hole) {
    const element = c.svg.renderTextBox(isolateNumerals(hole.value.text), hole.value.box, c.bound, {
      path: c.tracePath(`${c.path}.data.rows.${hole.row}.1`), fontSize: hole.value.size / c.u, fontFamily: c.bound.design.fonts.body, fontWeight: 700,
      fill: chartSeriesLabelColor(c.surface, sliceColor(c, hole.row)), options: c.options, align: "center", verticalAlign: "middle"
    });
    if (element) c.children.push(c.shown(`${c.path}.data.rows.${hole.row}.1`, element));
    if (hole.name) c.text(hole.name.text, hole.name.box, `${c.path}.data.rows.${hole.row}.0`, "center");
  }
}

// ---------------------------------------------------------------------------
// Combo (FA-15): clustered columns and line series with markers in one plot. Core's resolveChartData orders the series
// (column series first, then lines) and says which lines use the secondary value axis. That axis sits at the right (the left,
// right to left) with its own scale and its tick labels in the first secondary series' number format; the gridlines follow
// the primary axis, whose ticks take the first column series' format. The PPTX export writes the same plan natively.

/** The combo plan of a chart: core's, or (a core without it) every series a column except the last, a line, all on the primary axis. */
// ---------------------------------------------------------------------------
// FR-07: the bullet chart. One row per category, top to bottom in data order; within a row, from back to front: the bands across the
// full row height (one rectangle per band over every row), the measure bar (a third of the row, centered, in the series color) and the
// target tick (two thirds of the row, 2 reference pixels wide, in the text color). The value axis is core's (chartValueAxis: from 0,
// unless a value or band is negative, to the largest value, target or band end). Right to left, the category names stand at the right
// and the value axis runs from the right.

function renderBulletChart(c) {
  const { box, pad, fontPx } = c;
  const right2left = rtl(c);
  const [measure] = c.series();
  if (!measure) return;
  const format = measure.format;
  const categories = c.rows.map((row) => c.label(row[0]));
  const count = categories.length;
  const targets = c.target?.values ?? [];
  const extents = [...measure.values, ...targets].filter((value) => value !== null);
  const dataMin = Math.min(0, ...extents), dataMax = Math.max(0, ...extents, ...chartBands(c.item.value).map((band) => band.to));
  const tickGroup = format === undefined && c.valueAxis && groupsAxisTicks(c.valueAxis) ? { language: typeof c.language === "string" ? c.language : undefined } : undefined;
  const longestWord = Math.max(0, ...categories.flatMap((name) => categoryLabelLines(name).flatMap((line) => line.split(BREAKABLE)).map((word) => c.width(word)))) + fontPx * 0.5;
  const categoryWidth = Math.min(Math.max(box.width * 0.3, Math.min(box.width * 0.4, longestWord)), Math.max(0, ...categories.map((name) => categoryWidthOf(c, name))) + fontPx * 0.5);
  const top = box.y + pad + c.lineHeight / 2, bottom = box.y + box.height - pad - c.lineHeight;
  const gutterX = right2left ? box.x + box.width - pad - categoryWidth : box.x + pad;
  const x = right2left ? box.x + pad + fontPx : box.x + pad + categoryWidth + c.pad / 2;
  const width = Math.max(1, right2left ? gutterX - c.pad / 2 - x : box.x + box.width - pad - fontPx - x);
  const tickWidth = Math.max(c.width(formatTick(dataMax, false, format, tickGroup, c.language)), c.width(formatTick(dataMin, false, format, tickGroup, c.language))) + fontPx;
  const scale = categoryScale(c, dataMin, dataMax, width, tickWidth, false);
  // Core's plot (bulletPlot), which the PowerPoint export writes as the inner plot layout; the same arithmetic without it.
  const plot = c.plotBox ? { ...c.plotBox } : { x, y: top, width, height: Math.max(1, bottom - top) };
  c.plotArea = plot;
  const at = (value) => right2left ? plot.x + plot.width - axisFraction(value, scale) * plot.width : plot.x + axisFraction(value, scale) * plot.width;
  const rowBand = plot.height / count, rowTop = (i) => plot.y + i * rowBand;
  const entries = categories.map((name, i) => ({ name, path: `${c.path}.data.rows.${i}.0` }));
  drawRowLabels(c, planRowLabels(c, entries, rowBand, categoryWidth), entries, rowBand, categoryWidth, gutterX, rowTop, right2left ? "left" : "right");
  for (const tick of scale.ticks) {
    const position = at(tick), label = formatTick(tick, false, format, tickGroup, c.language);
    gridline(c, position, plot.y, position, plot.y + plot.height);
    const labelWidth = c.width(label) + fontPx;
    c.text(label, { x: position - labelWidth / 2, y: plot.y + plot.height, width: labelWidth, height: c.lineHeight }, c.path);
  }
  // The bands across every row, over the gridlines (as PowerPoint draws them) and behind the bars.
  drawBands(c, bandsOver(c, scale), { plot, at, horizontal: true, along: { start: plot.y, end: plot.y + plot.height } });
  const crossing = at(Math.min(scale.max, Math.max(scale.min, 0)));
  const barHeight = rowBand * BULLET_BAR_SHARE, tickHeight = rowBand * BULLET_TARGET_SHARE;
  const labels = [];
  measure.values.forEach((value, i) => {
    if (value === null) return;
    const end = at(Math.min(scale.max, Math.max(scale.min, value)));
    const rect = { x: Math.min(crossing, end), y: rowTop(i) + (rowBand - barHeight) / 2, width: Math.abs(end - crossing), height: barHeight };
    const path = `${c.path}.data.rows.${i}.${measure.column}`, color = markColor(c, 0, i);
    c.mark("rect", { ...rect, fill: color }, path);
    const grows = (value >= 0) !== right2left ? "right" : "left";
    if (c.dataLabels) labels.push({ rect, direction: grows, path, color, text: labelString(c, { category: categories[i], value, format, group: measure.group }) });
  });
  // The target ticks over the bars; a row without a target has none.
  targets.forEach((target, i) => {
    if (target === null || target < scale.min || target > scale.max) return;
    const position = at(target), middle = rowTop(i) + rowBand / 2;
    c.mark("line", { x1: position, y1: middle - tickHeight / 2, x2: position, y2: middle + tickHeight / 2, stroke: c.labelColor, "stroke-width": BULLET_TARGET_WIDTH_PX * c.u }, `${c.path}.mapping.target`);
  });
  for (const label of labels) drawBarLabel(c, label.text, label.rect, label.direction, label.path, label.color);
  axisLine(c, crossing, plot.y, crossing, plot.y + plot.height);
  axisLine(c, plot.x, plot.y + plot.height, plot.x + plot.width, plot.y + plot.height);
}

// ---------------------------------------------------------------------------
// OPF 0.40: the pictogram chart. One row of icons per category, laid out by core (chartPictogram): the icons up to the value in the row's
// color, a part of the last one for a value between two whole icons, and, with a total, the rest of the row in gray.

/** The SVG path data of a glyph's commands (a 24 by 24 box) in a square of `side` at `x`, `y`. */
function glyphPath(c, commands, x, y, side) {
  const unit = side / 24;
  return commands.map(([name, ...points]) => name + points.map((value, i) => c.num((i % 2 ? y : x) + value * unit)).join(" ")).join("");
}

/** The first `count` icons of a row (a whole number and the part of one more) in one color. */
function drawIconRow(c, layer, row, count, color, path) {
  if (!(count > 0)) return;
  const right2left = rtl(c), side = layer.step * pictogramIconShare(layer), inset = (layer.step - side) / 2, y = row.middle - side / 2;
  const left = (index) => (right2left ? row.x + row.width - (index + 1) * layer.step : row.x + index * layer.step) + inset;
  const icon = (index) => {
    const x = left(index);
    if (!layer.parts) return c.mark("circle", { cx: x + side / 2, cy: row.middle, r: side / 2, fill: color }, path);
    for (const part of layer.parts) c.mark("path", {
      d: glyphPath(c, part.commands, x, y, side), fill: part.fill ? color : "none", ...(part.evenOdd ? { "fill-rule": "evenodd" } : {}),
      ...(part.stroke === undefined ? {} : { stroke: color, "stroke-width": c.num(part.stroke * side / 24), ...(part.linecap ? { "stroke-linecap": part.linecap } : {}), ...(part.linejoin ? { "stroke-linejoin": part.linejoin } : {}) })
    }, path);
  };
  const whole = Math.floor(count + 1e-9), share = count - whole;
  for (let index = 0; index < whole; index += 1) icon(index);
  if (share <= 1e-6) return;
  // PowerPoint cuts the picture of the last icon at the bar's end, the empty margin around the glyph included.
  const width = share * layer.step, clip = `opf-${c.path.replace(/[^\w-]+/g, "-")}-icons-${row.index}`;
  c.children.push(`<clipPath id="${clip}"><rect x="${c.num(right2left ? left(whole) - inset + layer.step - width : left(whole) - inset)}" y="${c.num(row.middle - layer.step / 2)}" width="${c.num(width)}" height="${c.num(layer.step)}"/></clipPath><g clip-path="url(#${clip})">`);
  icon(whole);
  c.children.push("</g>");
}

function renderPictogramChart(c) {
  const layer = c.pictogram, [series] = c.series(), plot = c.plotBox;
  if (!layer || !series || !plot) return;
  const right2left = rtl(c), path = (i) => `${c.path}.data.rows.${i}.${series.column}`;
  c.plotArea = plot;
  const entries = c.rows.map((row, i) => ({ name: c.label(row[0]), path: `${c.path}.data.rows.${i}.0` }));
  const pitch = plot.height / entries.length, rowTop = (i) => plot.y + i * pitch;
  // The names stand in the gutter, where PowerPoint sets them.
  const nameGap = c.fontPx * PICTOGRAM_NAME_GAP, gutter = Math.max(1, layer.gutter - nameGap);
  drawRowLabels(c, planRowLabels(c, entries, pitch, gutter), entries, pitch, gutter, right2left ? plot.x + plot.width + nameGap : plot.x - layer.gutter, rowTop, right2left ? "left" : "right");
  layer.values.forEach((value, i) => {
    const row = { index: i, x: plot.x, width: plot.width, middle: rowTop(i) + pitch / 2 }, count = Math.max(0, value ?? 0) / layer.per, color = markColor(c, 0, i);
    if (layer.rest) drawIconRow(c, layer, row, layer.icons, metricGaugeTrackFill({ surface: c.surface, text: c.labelColor }), path(i));
    drawIconRow(c, layer, row, count, color, path(i));
    if (value === null || !layer.labels || !labeled(c, 0, i)) return;
    const text = labelString(c, { value, format: series.format, group: series.group }), size = layer.labels.fontSize, chip = c.labelStyle?.chip;
    const length = (layer.labels.after === "row" ? layer.icons : count) * layer.step + layer.labels.gap, height = size * 1.5, width = c.width(text) * size / c.fontPx * 1.15 + size * 0.5;
    const rect = { x: right2left ? plot.x + plot.width - length - width : plot.x + length, y: row.middle - height / 2, width, height };
    if (chip) c.mark("rect", { ...rect, rx: c.num(height / 6), fill: chip }, path(i));
    // The value in the color of its icons where that reads as text; a highlight and a color per row keep it in the text color.
    const strong = c.strongColors[0], fill = !c.highlight && !c.colorBy && (colorContrast(strong, c.surface) ?? 0) >= 4.5 ? strong : c.labelColor;
    const element = c.textElement(text, rect, path(i), chip ? "center" : right2left ? "right" : "left", c.labelStyle?.color ?? fill, 700, size / c.u, true);
    if (element) c.children.push(element);
  });
}

// OPF 0.40: the radial bar chart, laid out by core (chartRadialBars): a ring per category, the first outermost, each with a line in the color of
// the surface around its value and its rest, as PowerPoint draws the slices of the doughnut the export writes.
function renderRadialBarChart(c) {
  const layer = c.radialBars, [series] = c.series();
  if (!layer || !series) return;
  const { cx, cy, radius, step, gap, full } = layer, track = metricGaugeTrackFill({ surface: c.surface, text: c.labelColor });
  c.plotArea = { x: cx - radius, y: cy - radius, width: 2 * radius, height: 2 * radius };
  layer.values.forEach((value, i) => {
    const path = `${c.path}.data.rows.${i}.${series.column}`, outer = radius - i * step, inner = outer - step, share = Math.min(1, Math.max(0, value ?? 0) / full) * RADIAL_BAR_SWEEP;
    const at = (r, turn) => `${c.num(cx + r * Math.sin(turn * 2 * Math.PI))} ${c.num(cy - r * Math.cos(turn * 2 * Math.PI))}`;
    const band = (from, to, fill) => {
      if (to - from < 1e-6) return;
      const large = to - from > 0.5 ? 1 : 0, r = c.num(outer), s = c.num(inner);
      c.mark("path", { d: `M ${at(outer, from)} A ${r} ${r} 0 ${large} 1 ${at(outer, to)} L ${at(inner, to)} A ${s} ${s} 0 ${large} 0 ${at(inner, from)} Z`, fill, stroke: c.surface, "stroke-width": gap, "stroke-linejoin": "round" }, path);
    };
    band(share, RADIAL_BAR_SWEEP, track);
    band(0, share, markColor(c, 0, i));
  });
  for (const label of layer.labels) {
    const strong = c.highlight?.categories[label.row] === true;
    const element = c.textElement(radialBarLabel(label), label.box, `${c.path}.data.rows.${label.row}.0`, "right", c.labelColor, strong ? 700 : 400, layer.fontSize / c.u, true);
    if (element) c.children.push(element);
  }
}

function comboPlan(c, series) {
  if (Array.isArray(c.combo) && c.combo.length === series.length) return c.combo;
  return series.map((_, index) => ({ role: series.length > 1 && index === series.length - 1 ? "line" : "bar", axis: "primary" }));
}

/** Legend entries in series order: a wide key for a column series, a line with a marker for a line series. */
function comboLegendEntries(c, series) {
  const plan = comboPlan(c, series);
  return series.map((s, index) => ({ name: s.name, series: s.index, color: c.colors[s.index % c.colors.length], path: `${c.path}.data.columns.${s.column}`, ...(plan[index].role === "line" ? { key: "line", marker: true } : { wide: true }) }));
}

function renderComboChart(c, authored) {
  // OPF 0.40: `bars.arrange` stacks the columns.
  const spec = { ...authored, grouping: chartBarGrouping(c.item.value, authored.grouping) }, stacked = spec.grouping === "stacked";
  const { box, pad, fontPx } = c;
  const series = c.series();
  const plan = comboPlan(c, series), values = axisText(c, "value"), names = axisText(c, "category", values.fontPx * 0.75), others = axisText(c, "secondary");
  const bars = series.filter((_, index) => plan[index].role === "bar");
  const lines = series.filter((_, index) => plan[index].role === "line");
  const onSecondary = (s) => plan[s.index].axis === "secondary";
  const primaryLines = lines.filter((s) => !onSecondary(s)), secondaryLines = lines.filter(onSecondary);
  const categories = c.rows.map((row) => c.label(row[0]));
  const count = categories.length;
  // Right to left (RR-05): the categories run from the right, the primary value axis moves to the right and the secondary one to the left.
  const rtl = c.bound.geometry?.direction === "rtl";
  const categorySlot = (i) => rtl ? count - 1 - i : i;
  const extent = (list) => {
    const values = list.flatMap((s) => s.values).filter((value) => value !== null);
    return values.length ? [Math.min(...values), Math.max(...values)] : [0, 1];
  };
  const [primaryMin, primaryMax] = extent([...bars, ...primaryLines]);
  const [secondaryMin, secondaryMax] = extent(secondaryLines);
  const primaryFormat = (bars[0] ?? primaryLines[0])?.format, secondaryFormat = secondaryLines[0]?.format;
  // LH-153: each value axis groups its thousands when it has no format and its series are whole numbers of four digits (core `groupsDataRange`).
  const primaryGroup = dataGroup(c, primaryFormat, [...bars, ...primaryLines].flatMap((s) => s.values), { zeroBased: bars.length > 0 });
  const secondaryGroup = dataGroup(c, secondaryFormat, secondaryLines.flatMap((s) => s.values), { zeroBased: false });
  // The default legend sits at the far right, outside a right axis title (the secondary axis title, or right to left the primary
  // one), as PowerPoint places it: the legend is laid out against the box before the title band was carved, and the title moves in.
  const rightTitle = c.axisTitleBands?.some((band) => band.side === "right") && !c.legendManaged;
  let legendWidth = 0;
  if (series.length > 1) {
    const inner = c.box;
    if (rightTitle) c.box = { ...inner, width: inner.width + c.lineHeight };
    legendWidth = legendEntries(c, comboLegendEntries(c, series));
    c.box = inner;
    if (rightTitle) c.axisTitleRightInset = legendWidth + c.pad / 2;
  }
  const right = box.x + box.width - pad - legendWidth;
  const top = box.y + pad + Math.max(c.lineHeight, values.lineHeight) / 2;
  const entries = names.off ? [] : categories.map((name, i) => ({ name, path: `${c.path}.data.rows.${i}.0` }));
  if (rtl) entries.reverse();
  const tickWidthOf = (labels, scale, format, group) => labels.off ? 0 : Math.max(...scale.ticks.map((tick) => labels.width(formatTick(tick, false, format, group, c.language)))) + labels.fontPx * 0.5;
  const axis = planCategoryAxis(names, entries, (reserve) => {
    const height = Math.max(1, box.y + box.height - pad - reserve - top);
    const intervals = chartIntervalsFor(height, c.lineHeight * 1.2, c.u);
    // The two axes share the gridlines, so each ends on a tick (LH-59 endOnTick).
    const scale = composedScale(c.valueAxis) ?? niceScale(primaryMin, primaryMax, intervals, { endOnTick: true });
    const secondary = secondaryLines.length ? composedScale(c.secondaryValueAxis) ?? niceScale(secondaryMin, secondaryMax, intervals, { endOnTick: true }) : null;
    const primaryWidth = tickWidthOf(values, scale, primaryFormat, primaryGroup), secondaryWidth = secondary ? tickWidthOf(others, secondary, secondaryFormat, secondaryGroup) : 0;
    const leftWidth = rtl ? secondaryWidth : primaryWidth, rightWidth = rtl ? primaryWidth : secondaryWidth;
    const x = box.x + pad + (leftWidth || fontPx / 2);
    const plotRight = right - (rightWidth || fontPx / 2);
    return { scale, secondary, primaryWidth, secondaryWidth, plot: { x, y: top, width: Math.max(1, plotRight - x), height } };
  });
  const { scale, secondary } = axis;
  const plot=c.plotBox??axis.plot;
  const categoryLabels=c.plotBox?planBottomLabels(names,entries,plot,Math.max(names.lineHeight+names.textHeight,c.box.height*0.4),{minX:plot.x-fontPx*0.5,maxX:plot.x+plot.width+fontPx*0.5,rotatedMinX:c.box.x+c.pad}):axis.plan;
  drawBottomLabels(names, categoryLabels, plot, entries);
  c.plotArea = plot;
  const valueAt = (axisScale) => (value) => plot.y + axisFraction(value, axisScale, true) * plot.height;
  const at = valueAt(scale), atSecondary = secondary ? valueAt(secondary) : at;
  const crossing = at(Math.min(scale.max, Math.max(scale.min, 0)));
  const tickLabel = (labels, label, position, side, width) => side === "left"
    ? labels.text(label, { x: box.x + pad, y: position - labels.lineHeight / 2, width: Math.max(1, plot.x - box.x - pad - fontPx * 0.35), height: labels.lineHeight }, c.path, "right")
    : labels.text(label, { x: plot.x + plot.width + fontPx * 0.35, y: position - labels.lineHeight / 2, width: Math.max(1, width - fontPx * 0.35), height: labels.lineHeight }, c.path, "left");
  for (const tick of scale.ticks) {
    const position = at(tick);
    gridline(c, plot.x, position, plot.x + plot.width, position, "value", position === crossing);
    tickLabel(values, formatTick(tick, false, primaryFormat, primaryGroup, c.language), position, rtl ? "right" : "left", axis.primaryWidth);
  }
  if (secondary) for (const tick of secondary.ticks) {
    gridline(c, plot.x, atSecondary(tick), plot.x + plot.width, atSecondary(tick), "secondary", atSecondary(tick) === crossing);
    tickLabel(others, formatTick(tick, false, secondaryFormat, secondaryGroup, c.language), atSecondary(tick), rtl ? "left" : "right", axis.secondaryWidth);
  }
  const band = plot.width / count;
  for (let index = 1; index <= count; index++) { const x = rtl ? plot.x + plot.width - index * band : plot.x + index * band; gridline(c, x, plot.y, x, plot.y + plot.height, "category"); }
  // Column series come first in core's order, so a column's palette index is its series index.
  const point = (s, i, value) => [plot.x + (categorySlot(i) + 0.5) * band, (onSecondary(s) ? atSecondary : at)(value)];
  const radius = 3 * c.pt;
  const labelOf = (s, i) => labelString(c, { category: c.rows[i][0] === null || c.rows[i][0] === undefined ? "" : String(c.rows[i][0]), value: s.values[i], format: s.format, group: s.group });
  const labelPx = c.labelStyle?.fontPx ?? fontPx, labelWidth = (text) => c.measure(text, labelPx);
  // opf#1905: without a position of the author's, core places the labels of the columns and lines clear of each other, as the PPTX export writes them.
  let places;
  const stacks = stackCategoryValues(bars, count, "bar", spec.grouping, c.path);
  if (c.dataLabels?.placed && chartComboLabels) {
    const geometry = chartBarGeometry(band, bars.length, spec.grouping, chartBarGapWidth(c.item.value, bars.length, spec.grouping)), clamp = (value) => Math.min(scale.max, Math.max(scale.min, value));
    places = chartComboLabels({
      columns: bars.map((s, j) => s.values.map((value, i) => value === null ? null : {
        x: plot.x + categorySlot(i) * band + geometry.offset + chartBarSeriesOffset(geometry, j, bars.length, rtl) + geometry.width / 2, width: geometry.width,
        end: at(stacks[j][i].to), base: at(clamp(stacks[j][i].from)), label: labeled(c, j, i) ? labelWidth(labelOf(s, i)) : 0,
      })),
      lines: lines.map((s) => s.values.map((value, i) => { if (value === null) return null; const [x, y] = point(s, i, value); return { x, y, label: labeled(c, s.index, i) ? labelWidth(labelOf(s, i)) : 0 }; })),
      stacked, fontPx: labelPx, lineHeight: labelPx * 1.5, marker: radius, top: plot.y - c.lineHeight, bottom: plot.y + plot.height,
      // opf#2092: the trendlines of the columns run through the middle of each category, those of the lines through their points.
      strokes: chartTrendStrokes(c.item.value, { ok: true, columns: c.columns, rows: c.rows, formats: c.formats, hasX: false }, (index, x, y) => {
        const line = lines.find((s) => s.index === index), axisScale = line && onSecondary(line) && secondary ? secondary : scale;
        return [plot.x + (between(categorySlot, x - 1) + 0.5) * band, valueAt(axisScale)(Math.min(axisScale.max, Math.max(axisScale.min, y)))];
      }, c.u),
      references: (c.item.chart?.layer?.references?.lines ?? []).filter((line) => line.strokeWidth > 0).map(({ x1, y1, x2, y2, strokeWidth }) => ({ x1, y1, x2, y2, pad: strokeWidth / 2 })),
    });
  }
  if (bars.length) drawBars(c, spec, bars, stacks, { plot, band, at, horizontal: false, scale, categorySlot, labelPosition: places?.columns });
  for (const s of lines) {
    const color = c.colors[s.index % c.colors.length];
    drawSeriesLine(c, s.index, s.values.map((value, i) => value === null ? null : point(s, i, value)), color, `${c.path}.data.columns.${s.column}`);
    if (!showsMarkers(c, s.index, true)) continue;
    s.values.forEach((value, i) => {
      if (value === null) return;
      const [cx, cy] = point(s, i, value);
      drawMarker(c, s.index, cx, cy, radius, color, `${c.path}.data.rows.${i}.${s.column}`);
    });
  }
  for (const s of lines) drawTrendline(c, s.index, s.values.flatMap((value, i) => value === null ? [] : [[i + 1, value]]), (x, y) => {
    const own = onSecondary(s) ? secondary : scale;
    return [plot.x + (between(categorySlot, x - 1) + 0.5) * band, (onSecondary(s) ? atSecondary : at)(Math.min(own.max, Math.max(own.min, y)))];
  });
  // Line labels sit beside each point at the combo's line position (core: above unless a point position was asked for).
  if (c.dataLabels) lines.forEach((s, j) => s.values.forEach((value, i) => {
    if (value === null || !labeled(c, s.index, i)) return;
    const place = places?.lines[j][i], ground = place?.ground;
    withSeriesLabels(c, s.index, () => drawPointLabel(c, labelOf(s, i), point(s, i, value), `${c.path}.data.rows.${i}.${s.column}`, place?.position ?? c.dataLabels.linePosition ?? "above", markerRadius(c, s.index, radius),
      ground ? labelFill(c, "center", markColor(c, ground.series, ground.point)) : c.labelColor, place?.plate));
  }));
  const primaryX = rtl ? plot.x + plot.width : plot.x, secondaryX = rtl ? plot.x : plot.x + plot.width;
  axisLine(c, primaryX, plot.y, primaryX, plot.y + plot.height);
  if (secondary) axisLine(c, secondaryX, plot.y, secondaryX, plot.y + plot.height, "secondary");
  axisLine(c, plot.x, crossing, plot.x + plot.width, crossing, "category");
}

// ---------------------------------------------------------------------------
// Pie and doughnut: clockwise from 12 o'clock, one color per category; a doughnut of several series draws one ring per series (LH-60).

function renderCircularChart(c, spec) {
  const { box, pad } = c;
  const categories = c.rows.map((row) => c.label(row[0]));
  // LH-60: a doughnut of several series (core's nested-rings fallback, a pie of several series included) draws one ring per series, the
  // first innermost as PowerPoint orders a doughnut's rings; a pie and a one-series doughnut draw the first series.
  const columns = spec.kind === "doughnut" && c.columns.length > 2 ? c.columns.slice(1).map((_, j) => j + 1) : [1];
  const rings = columns.map((column) => {
    const values = c.rows.map((row) => Math.abs(chartNumber(row[column]) ?? 0));
    const total = values.reduce((sum, value) => sum + value, 0);
    if (!Number.isFinite(total)) throw chartAggregateError(c.path, "slice total");
    return { column, values, total };
  });
  const legendWidth = legendEntries(c, categories.map((name, i) => ({
    name, color: sliceColor(c, i), path: `${c.path}.data.rows.${i}.0`
  })));
  // LH-108: with a value list, the pie fills the square core gave it.
  const list = c.valueList;
  // LH-182: a doughnut in core's square (the PPTX export pins its plot there too).
  const area = c.plotBox ?? (list ? list.pie : spec.kind === "doughnut" && c.doughnut ? c.doughnut.pie : { x: box.x + pad, y: box.y + pad, width: Math.max(1, box.width - 2 * pad - legendWidth), height: Math.max(1, box.height - 2 * pad) });
  const cx = area.x + area.width / 2, cy = area.y + area.height / 2;
  // OPF 0.40: the hole, the first slice's angle and the slices pulled out (core chartSliceForm).
  const form = chartSliceForm(c.item.value, c.rows, rings.length), first = (form.startAngle - 90) * Math.PI / 180, pulled = new Set(form.pulled);
  // RR-35: a slice's label text (category, the signed value, the share of the total); outside-end labels shrink the pie to leave room.
  const ringTexts = c.dataLabels ? rings.map((ring, j) => ring.values.map((value, i) => !labeled(c, j, i) ? "" : labelString(c, { category: categories[i], value: chartNumber(c.rows[i][ring.column]) ?? 0, share: ring.total ? value / ring.total : 0, format: c.formats[ring.column], group: c.group(ring.column) }))) : null;
  // LH-105: core's slice labels say per slice whether the name sits inside or outside; only the outside names take room around the pie.
  const slicePosition = (i) => c.sliceLabels ? (c.sliceLabels.get(i) === "outside" ? "outside-end" : "inside-end") : undefined;
  const ringOutside = spec.kind === "doughnut" && rings.length === 1 && c.dataLabels?.position === "outside-end";
  const outsideTexts = !ringTexts || (spec.kind !== "pie" && !ringOutside) ? [] : c.sliceLabels ? ringTexts[0].filter((_, i) => c.sliceLabels.get(i) === "outside") : (c.dataLabels.position ?? "outside-end") === "outside-end" ? ringTexts[0] : [];
  const outside = outsideTexts.length > 0;
  const reserve = outside ? outsideLabelReserve(c, outsideTexts) : { x: 0, y: 0 };
  const full = c.plotBox || list || (spec.kind === "doughnut" && c.doughnut) ? Math.max(1, Math.min(area.width, area.height) / 2) : outside ? Math.max(1, Math.min(area.width / 2 - reserve.x, area.height / 2 - reserve.y)) : Math.max(1, Math.min(area.width, area.height) / 2 * 0.9);
  const r = chartSliceRadius(full, form);
  const hole = spec.kind === "doughnut" ? r * form.hole : 0;
  if (rings.every((ring) => !ring.total)) {
    c.text("No positive chart values", area, c.path);
    return;
  }
  // LH-161: a bordered pie separates its slices (the last from the first) by a surface-colored line.
  const border = c.sliceBordered ? { stroke: c.surface, "stroke-width": CHART_SLICE_SEPARATOR_PX * c.u } : { stroke: c.outlineColor, "stroke-width": 0.75 * c.pt };
  const thickness = (r - hole) / rings.length;
  // LH-182: the hole takes the surface the chart stands on, so a watermark or motif behind the chart does not show through it.
  if (hole && c.doughnut) c.mark("circle", { cx, cy, r: hole, fill: c.surface });
  rings.forEach((ring, j) => {
    const inner = hole + j * thickness, outer = inner + thickness;
    let angle = first;
    ring.values.forEach((value, i) => {
      if (!ring.total) return;
      const delta = value / ring.total * Math.PI * 2, end = angle + delta;
      const out = pulled.has(i) ? r * CHART_PULLED_SLICE : 0, px = cx + out * Math.cos(angle + delta / 2), py = cy + out * Math.sin(angle + delta / 2);
      const fill = sliceColor(c, i), path = `${c.path}.data.rows.${i}.${ring.column}`;
      if (delta >= Math.PI * 2 - 1e-9) {
        if (inner) c.mark("path", { d: `${circlePath(c, cx, cy, outer)} ${circlePath(c, cx, cy, inner)}`, fill, "fill-rule": "evenodd", ...border }, path);
        else c.mark("circle", { cx, cy, r: outer, fill, ...border }, path);
      } else if (delta > 0) {
        c.mark("path", { d: slicePath(c, px, py, outer, inner, angle, end), fill, ...border }, path);
      }
      angle = end;
    });
  });
  // LH-92: core names each ring on its largest slice (layer.rings): the series name, before that slice's own label text when it has one,
  // as PowerPoint writes a label that shows the series name.
  const named = new Map(rings.length > 1 ? (c.ringNames ?? []).map((entry) => [entry.series, entry]) : []);
  const separator = c.dataLabels?.separator ?? ", ";
  rings.forEach((ring, j) => {
    const name = named.get(ring.column - 1);
    if (!ringTexts && !name) return;
    const inner = hole + j * thickness;
    let start = first;
    ring.values.forEach((value, i) => {
      const delta = ring.total ? value / ring.total * Math.PI * 2 : 0;
      const own = ringTexts?.[j][i] ?? "";
      const text = name?.row === i ? (own ? `${name.name}${separator}${own}` : name.name) : own;
      const mid = start + delta / 2, out = pulled.has(i) ? r * CHART_PULLED_SLICE : 0;
      const slice = { cx: cx + out * Math.cos(mid), cy: cy + out * Math.sin(mid), r: inner + thickness, inner, mid }, path = `${c.path}.data.rows.${i}.${ring.column}`;
      if (delta > 0 && text && name?.row === i) drawRingName(c, text, slice, path, sliceColor(c, i), name.rotation);
      else if (delta > 0 && text) drawSliceLabel(c, text, slice, path, sliceColor(c, i), ringOutside ? "outside-end" : slicePosition(i));
      start += delta;
    });
  });
  if (list) drawValueList(c, list);
}

// LH-92: a ring's name, centered in its band at the slice's middle and turned along the ring by core's rotation (the PPTX label's
// custom angle), in the color that contrasts with the slice.
function drawRingName(c, text, { cx, cy, r, inner, mid }, path, fill, rotation = 0) {
  const radius = (r + inner) / 2, x = cx + radius * Math.cos(mid), y = cy + radius * Math.sin(mid);
  const width = c.width(text) + c.fontPx * 0.5, height = c.lineHeight;
  const element = c.textElement(text, { x: x - width / 2, y: y - height / 2, width, height }, path, "center", labelFill(c, "center", fill));
  if (element) c.children.push(rotation ? c.svg.tag("g", { transform: `rotate(${c.num(rotation)} ${c.num(x)} ${c.num(y)})` }, element) : element);
}

function polar(cx, cy, r, angle) {
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

function circlePath(c, cx, cy, r) {
  const n = c.num;
  return `M ${n(cx - r)} ${n(cy)} A ${n(r)} ${n(r)} 0 1 0 ${n(cx + r)} ${n(cy)} A ${n(r)} ${n(r)} 0 1 0 ${n(cx - r)} ${n(cy)} Z`;
}

function slicePath(c, cx, cy, r, inner, start, end) {
  const n = c.num, large = end - start > Math.PI ? 1 : 0;
  const [x1, y1] = polar(cx, cy, r, start), [x2, y2] = polar(cx, cy, r, end);
  if (!inner) return `M ${n(cx)} ${n(cy)} L ${n(x1)} ${n(y1)} A ${n(r)} ${n(r)} 0 ${large} 1 ${n(x2)} ${n(y2)} Z`;
  const [x3, y3] = polar(cx, cy, inner, end), [x4, y4] = polar(cx, cy, inner, start);
  return `M ${n(x1)} ${n(y1)} A ${n(r)} ${n(r)} 0 ${large} 1 ${n(x2)} ${n(y2)} L ${n(x3)} ${n(y3)} A ${n(inner)} ${n(inner)} 0 ${large} 0 ${n(x4)} ${n(y4)} Z`;
}

// ---------------------------------------------------------------------------
// Scatter: X from columns[1], Y series from columns[2..], markers only.

// LH-60: `hasX` is core's (resolveChartData, then chartDrawPlan): a scatter whose X column holds no number plots every series against the row position.
export function scatterSeries(rows, columns, formats = [], hasX = columns.length > 2) {
  const numericX = hasX;
  const xs = rows.map((row, i) => numericX ? chartNumber(row[1]) : i + 1);
  // A lone column is Y, with no category column. Keep the authored column
  // index for labels, trace paths and error bars, as in core's chartNumericAxes.
  const first = numericX ? 2 : columns.length > 1 ? 1 : 0;
  const series = columns.slice(first).map((name, offset) => ({
    name: name === null || name === undefined ? "" : String(name), column: first + offset, index: offset,
    ...(formats[first + offset] !== undefined ? { format: formats[first + offset] } : {}),
    points: rows.map((row, i) => ({ row: i, x: xs[i], y: chartNumber(row[first + offset]) })).filter((p) => p.x !== null && p.y !== null)
  }));
  return { series, xs };
}

function renderScatterChart(c, spec = {}) {
  const { box, pad, fontPx } = c, values = axisText(c, "value"), names = axisText(c, "category", values.fontPx * 0.75);
  const { series } = scatterSeries(c.rows, c.columns, c.formats, c.hasX);
  const yFormat = series[0]?.format, xFormat = c.hasX ? c.formats[1] : undefined;
  const points = series.flatMap((s) => s.points);
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  // 0.38: the scales hold the ends of the error bars, as core's composed axes do.
  const pointValue = (bar, row) => chartNumber(c.rows[row]?.[series[bar.series]?.column]);
  const xStart = (bar, row) => pointValue(bar, row) === null ? null : (c.hasX ? chartNumber(c.rows[row]?.[1]) : row + 1);
  ys.push(...chartErrorBarExtents(c.errorBars, pointValue, "value"));
  xs.push(...chartErrorBarExtents(c.errorBars, xStart, "x"));
  // LH-153: both value axes group their thousands (no format, whole numbers, one of four digits); the X axis only over a span of 1000 or more, so a column of years never reads "1,990".
  const yGroup = dataGroup(c, yFormat, ys, { zeroBased: false }), xGroup = c.hasX ? dataGroup(c, xFormat, xs, { zeroBased: false, minRange: 1000 }) : undefined;
  const legendWidth = seriesLegend(c, series, spec.lines ? "line" : "marker", spec.lines && spec.markers);
  const top = box.y + pad + Math.max(c.lineHeight, values.lineHeight) / 2, bottom = box.y + box.height - pad - names.lineHeight;
  const height = Math.max(1, bottom - top);
  const yScale = composedScale(c.numericAxes?.value) ?? niceScale(ys.length ? Math.min(...ys) : 0, ys.length ? Math.max(...ys) : 1, chartIntervalsFor(height, c.lineHeight * 1.2, c.u));
  const tickWidth = Math.max(...yScale.ticks.map((tick) => values.width(formatTick(tick, false, yFormat, yGroup, c.language)))) + (values.fontPx || fontPx) * 0.5;
  const plot = { x: box.x + pad + tickWidth, y: top, height };
  plot.width = Math.max(1, box.x + box.width - pad - legendWidth - fontPx - plot.x);
  const xLabelWidth = Math.max(c.width(formatTick(xs.length ? Math.max(...xs) : 1, false, xFormat, xGroup, c.language)), c.width(formatTick(xs.length ? Math.min(...xs) : 0, false, xFormat, xGroup, c.language))) + fontPx;
  const scaleForX = (w) => niceScale(xs.length ? Math.min(...xs) : 0, xs.length ? Math.max(...xs) : 1, chartIntervalsFor(w, xLabelWidth, c.u));
  let xScale = composedScale(c.numericAxes?.category) ?? scaleForX(plot.width);
  // RR-54: a formatted X axis keeps its end labels inside the chart, and one in powers of ten, whose last label is its widest.
  if (xFormat !== undefined || xScale.log) ({ x: plot.x, width: plot.width, scale: xScale } = insetForEndLabels(names, plot.x, plot.width, xFormat, w => composedScale(c.numericAxes?.category) ?? scaleForX(w), xGroup));
  if (c.plotBox) Object.assign(plot, c.plotBox);
  c.plotArea = plot;
  const xAt = (v) => plot.x + axisFraction(v, xScale) * plot.width;
  const yAt = (v) => plot.y + axisFraction(v, yScale, true) * plot.height;
  const yCross = yAt(Math.min(yScale.max, Math.max(yScale.min, 0))), xCross = xAt(Math.min(xScale.max, Math.max(xScale.min, 0)));
  for (const tick of yScale.ticks) {
    const y = yAt(tick);
    gridline(c, plot.x, y, plot.x + plot.width, y, "value", y === yCross);
    values.text(formatTick(tick, false, yFormat, yGroup, c.language), { x: box.x + pad, y: y - values.lineHeight / 2, width: plot.x - box.x - pad - fontPx * 0.35, height: values.lineHeight }, c.path, "right");
  }
  for (const tick of xScale.ticks) {
    gridline(c, xAt(tick), plot.y, xAt(tick), plot.y + plot.height, "category", xAt(tick) === xCross);
    const label = formatTick(tick, false, xFormat, xGroup, c.language), width = names.width(label) + names.fontPx;
    // The first power of ten is a wide label, which would touch the value axis's lowest one: it stands a little lower.
    names.text(label, { x: xAt(tick) - width / 2, y: plot.y + plot.height + (xScale.log ? names.fontPx * 0.35 : 0), width, height: names.lineHeight }, c.path);
  }
  axisLine(c, xCross, plot.y, xCross, plot.y + plot.height);
  axisLine(c, plot.x, yCross, plot.x + plot.width, yCross, "category");
  drawQuadrants(c, c.quadrants);
  // 0.38: a bubble chart's bubbles (core chartBubbleRadii: the export's bubbleScale over this plot), drawn largest first so a small bubble
  // stays visible over a large one, as PowerPoint orders them within a series.
  const radii = spec.bubble ? chartBubbleRadii(c.size?.values, c.rows.length, plot.width, plot.height) : undefined;
  // 0.38: a connected scatter's points are the chart designer's 12 pt circles (c:marker size 12 in the export); a plain scatter keeps 6 pt.
  const typeRadius = (spec.lines ? CHART_CONNECTED_MARKER_SIZE / 2 : 3) * c.pt;
  for (let j = 0; j < series.length; j++) {
    const s = series[j], color = seriesColor(c, j);
    // 0.38: the scatter-straight-lines types join the points by straight lines in row order; a row without a point breaks the line, as
    // PowerPoint draws a gap.
    if (spec.lines) {
      const byRow = new Map(s.points.map((point) => [point.row, point]));
      drawSeriesLine(c, j, c.rows.map((_, row) => { const point = byRow.get(row); return point ? [xAt(point.x), yAt(point.y)] : null; }), color, `${c.path}.data.columns.${s.column}`);
    }
    // 0.38: error bars under the markers and bubbles; the end cap as wide as a marker.
    if (c.errorBars) for (const axis of ["value", "x"]) drawErrorBars(c, j, {
      axis, value: (row) => axis === "value" ? pointValue({ series: j }, row) : xStart({ series: j }, row),
      place: (row, v) => axis === "value" ? [xAt(xStart({ series: j }, row)), yAt(v)] : [xAt(v), yAt(pointValue({ series: j }, row))],
      cap: radii ? undefined : markerRadius(c, j, typeRadius) * 2
    });
    const points = radii ? [...s.points].sort((a, b) => (radii[b.row] ?? 0) - (radii[a.row] ?? 0)) : s.points;
    for (const point of points) {
      const fill = markColor(c, j, point.row), path = `${c.path}.data.rows.${point.row}.${s.column}`;
      if (radii) {
        if (radii[point.row] === null) continue;
        const muted = c.highlight && !(c.highlight.series[j] || c.highlight.categories[point.row]) && !relatedMark(c, j, point.row);
        c.mark("circle", { cx: xAt(point.x), cy: yAt(point.y), r: radii[point.row], ...shapePaint(c, j, point.row, fill, muted ? CHART_BUBBLE_MUTED_OPACITY : CHART_BUBBLE_OPACITY).attributes }, path);
      } else if (showsMarkers(c, j, !spec.lines || spec.markers) || ((c.highlight?.categories[point.row] || c.highlight?.relatedCategories?.[point.row]) && !c.highlight.series[j])) {
        // A line without markers shows a marker only at a highlighted point, as a line chart does.
        drawMarker(c, j, xAt(point.x), yAt(point.y), typeRadius, fill, path);
      }
    }
  }
  for (let j = 0; j < series.length; j++) drawTrendline(c, j, series[j].points.map(({ x, y }) => [x, y]), (x, y) => [xAt(Math.min(xScale.max, Math.max(xScale.min, x))), yAt(Math.min(yScale.max, Math.max(yScale.min, y)))], Boolean(xScale.log || yScale.log));
  // RR-35: a scatter label shows the Y value, and the X value as its category. 0.38: a bubble or scatter-straight-lines label names its point (the
  // category column) as its category, as the chart designer labels the points it tells the story with.
  // 0.38: a bubble's or connected point's label takes its highlight color when the point is highlighted (the chart designer's named
  // story points); dataLabels.marks 'highlighted' labels only the points the authored highlight names (core keeps it only with a highlight).
  const textOf = (s, point) => labelString(c, { category: (spec.bubble || spec.lines) && c.columns.length > 1 ? c.label(c.rows[point.row]?.[0]) : formatChartValue(point.x, xFormat, c.language), value: point.y, format: s.format, group: c.group(s.column) });
  const pointAt = (j, row) => series[j]?.points.find((point) => point.row === row);
  const places = labelPlaces(c, { plot, value: yScale, category: xScale, text: (j, i) => textOf(series[j], pointAt(j, i)), shown: (j, i) => Boolean(pointAt(j, i)) && labeled(c, j, i) });
  if (c.dataLabels) series.forEach((s, j) => {
    for (const point of s.points) {
      if (radii && radii[point.row] === null) continue;
      const highlighted = c.highlight && (c.highlight.series[j] || c.highlight.categories[point.row]);
      if (!labeled(c, j, point.row)) continue;
      const place = places?.[j]?.[point.row];
      withSeriesLabels(c, j, () => drawPointLabel(c, textOf(s, point), [xAt(point.x), yAt(point.y)], `${c.path}.data.rows.${point.row}.${s.column}`, place?.position, radii ? radii[point.row] : markerRadius(c, j, typeRadius), highlighted && (spec.bubble || spec.lines) ? markColor(c, j, point.row) : undefined, place?.plate, place));
    }
  });
}

// ---------------------------------------------------------------------------
// Radar: categories clockwise from 12 o'clock, value axis on the vertical spoke.

function renderRadarChart(c, spec) {
  const { box, pad, fontPx } = c;
  const series = c.series();
  const valueFormat = series[0]?.format;
  const categories = c.rows.map((row) => c.label(row[0]));
  const count = categories.length;
  const values = series.flatMap((s) => s.values).filter((v) => v !== null);
  const legendWidth = seriesLegend(c, series, spec.style === "filled" ? undefined : "line", spec.markers);
  const labelWidth = Math.min(box.width * 0.2, Math.max(0, ...categories.map((name) => categoryWidthOf(c, name))) + fontPx * 0.5);
  // Spoke labels follow the same rules as other category labels (never broken
  // inside a word; one line, two lines at spaces, or an ellipsis). A chart with
  // two-line spoke labels keeps room for the second line above and below.
  const spokeLabels = labelCandidates(c, categories.map((name, i) => ({ name, path: `${c.path}.data.rows.${i}.0` })));
  const wraps = spokeLabels.some((label) => label.width > labelWidth + 0.01 && (twoLines(c, label)?.width ?? Infinity) <= labelWidth + 0.01);
  const area = { x: box.x + pad, y: box.y + pad, width: Math.max(1, box.width - 2 * pad - legendWidth), height: Math.max(1, box.height - 2 * pad) };
  const cx = area.x + area.width / 2, cy = area.y + area.height / 2;
  const radius = Math.max(1, Math.min(area.width / 2 - labelWidth, area.height / 2 - c.lineHeight - (wraps ? c.textHeight : 0)));
  const scale = (c.radar && composedScale(c.radar.axis)) ?? niceScale(values.length ? Math.min(...values) : 0, values.length ? Math.max(...values) : 1, maxIntervalsFor(radius, c.lineHeight), { endOnTick: true });
  const angle = (i) => -Math.PI / 2 + i / count * Math.PI * 2;
  const rAt = (v) => axisFraction(Math.min(scale.max, Math.max(scale.min, v)), scale) * radius;
  const point = (i, v) => polar(cx, cy, rAt(v), angle(i));
  const n = c.num;
  for (const tick of scale.ticks) {
    if (tick === scale.min) continue;
    const ring = categories.map((_, i) => point(i, tick).map(n).join(" "));
    c.mark("path", { d: `M ${ring.join(" L ")} Z`, fill: "none", stroke: c.gridColor, "stroke-width": c.pt });
  }
  // A spoke label that would collide with one already drawn is left out; the first is always kept.
  const drawn = [], truncated = [];
  categories.forEach((name, i) => {
    const [x, y] = polar(cx, cy, radius, angle(i));
    axisLine(c, cx, cy, x, y);
    const [lx, ly] = polar(cx, cy, radius + fontPx * 0.4, angle(i));
    const cos = Math.cos(angle(i)), sin = Math.sin(angle(i));
    const align = Math.abs(cos) < 0.2 ? "center" : cos > 0 ? "left" : "right";
    const label = spokeLabels[i];
    let { text, width } = label, lines = 1, shortened = false;
    if (width > labelWidth + 0.01) {
      const two = twoLines(c, label);
      if (two && two.width <= labelWidth + 0.01) ({ text, width } = two), lines = 2;
      else ({ text, width } = ellipsize(c, label.text, labelWidth)), lines = 1, shortened = true;
    }
    const height = c.lineHeight + (lines - 1) * c.textHeight;
    const rect = {
      x: align === "center" ? lx - labelWidth / 2 : align === "left" ? lx : lx - labelWidth,
      y: Math.abs(sin) < 0.2 ? ly - height / 2 : sin < 0 ? ly - height : ly,
      width: labelWidth, height
    };
    const left = align === "center" ? rect.x + (labelWidth - width) / 2 : align === "left" ? rect.x : rect.x + labelWidth - width;
    const ink = { left, right: left + width, top: rect.y + (height - lines * c.textHeight) / 2, bottom: rect.y + (height + lines * c.textHeight) / 2 };
    const gap = c.labelGap;
    if (drawn.some((other) => ink.left < other.right + gap && other.left < ink.right + gap && ink.top < other.bottom && other.top < ink.bottom)) {
      return;
    }
    if (shortened) truncated.push(label.path);
    drawn.push(ink);
    c.text(text, rect, label.path, align);
  });
  reportTruncatedLabels(c, truncated);
  for (let j = 0; j < series.length; j++) {
    const s = series[j], color = seriesColor(c, j), path = `${c.path}.data.columns.${s.column}`;
    if (spec.style === "filled") {
      const outline = s.values.map((v, i) => point(i, v ?? scale.min).map(n).join(" "));
      c.mark("path", { d: `M ${outline.join(" L ")} Z`, fill: color, "fill-opacity": CHART_FILLED_RADAR_OPACITY, stroke: color, "stroke-width": 2 * c.pt, "stroke-linejoin": "round" }, path);
      continue;
    }
    const at = (i) => point(i, s.values[i]).map(n).join(" ");
    let d = "";
    if (s.values.every((v) => v !== null)) d = `M ${s.values.map((_, i) => at(i)).join(" L ")}${count > 2 ? " Z" : ""}`;
    else for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      if (s.values[i] !== null && s.values[next] !== null && next !== i) d += `${d ? " " : ""}M ${at(i)} L ${at(next)}`;
    }
    if (d) c.mark("path", { d, fill: "none", stroke: color, "stroke-width": 2 * c.pt, "stroke-linejoin": "round", "stroke-linecap": "round" }, path);
    if (spec.markers) s.values.forEach((v, i) => {
      if (v === null) return;
      const [x, y] = point(i, v);
      c.mark("circle", { cx: x, cy: y, r: 3 * c.pt, fill: color, stroke: color, "stroke-width": 0.75 * c.pt }, `${c.path}.data.rows.${i}.${s.column}`);
    });
  }
  // Value axis labels sit on top of filled series, as in PowerPoint.
  for (const tick of scale.ticks) {
    const label = formatTick(tick, false, valueFormat, undefined, c.language), width = c.width(label) + fontPx * 0.5;
    c.text(label, { x: cx - width - fontPx * 0.2, y: cy - rAt(tick) - c.lineHeight / 2, width, height: c.lineHeight }, c.path, "right");
  }
  // RR-35: radar data labels sit above each point (PowerPoint has no position choice for a radar).
  if (c.dataLabels) series.forEach((s, j) => s.values.forEach((v, i) => {
    if (v !== null && labeled(c, j, i)) drawPointLabel(c, labelString(c, { category: categories[i], value: v, format: s.format, group: s.group }), point(i, v), `${c.path}.data.rows.${i}.${s.column}`);
  }));
}

// ---------------------------------------------------------------------------
// Chartex constructs (FF-22b). opf-pptx writes these as native Office 2016
// chartex parts (cx:series layoutId treemap, clusteredColumn with binning or
// aggregation, paretoLine, boxWhisker, waterfall, funnel, regionMap); the
// previews below draw the same data with the same colors and defaults.

/**
 * The plotted column of a chartex chart: [Category, Value, ...] plots the first
 * value column against its categories; a lone value column is plotted against
 * the row numbers (histogram and pareto bin the values instead).
 */
export function chartexValues(rows, columns) {
  const hasCategories = columns.length > 1;
  const column = hasCategories ? 1 : 0;
  const values = rows.map((row) => chartNumber(row[column]));
  const categories = rows.map((row, i) => hasCategories ? (row[0] === null || row[0] === undefined ? "" : String(row[0])) : String(i + 1));
  return { hasCategories, column, values, categories };
}

// LH-160: the bins (Scott's count, capped so their labels fit) and their edge labels are core's (chart-histogram.ts), shared with the PPTX export.
export { histogramBins, scottBinCount };

// WI-5: the plot is laid out before its axis is fitted, so the tick-label column is sized from the labels any of the axes the plot could end up with
// (one to CHART_MAX_INTERVALS intervals) would draw, not from a ten-interval scale that the final, sparser axis may exceed ("100" after "90").
function probeTicks(dataMin, dataMax) {
  return [...new Set(Array.from({ length: CHART_MAX_INTERVALS }, (_, index) => niceScale(dataMin, dataMax, index + 1).ticks).flat())];
}

// Vertical layout shared by the axis-bearing constructs: category labels below,
// value ticks on the left (and a percentage axis on the right for pareto).
function chartexPlot(c, { categories, legendWidth = 0, tickLabels = [], percentAxis = false, labelRoom = false }) {
  const { box, pad, fontPx } = c;
  // LH-107: a waterfall without its value axis keeps a line above the tallest bar for its label.
  const top = box.y + pad + (labelRoom ? c.lineHeight : c.lineHeight / 2);
  const tickWidth = Math.max(0, ...tickLabels.map((label) => c.width(label))) + fontPx * 0.5;
  const x = box.x + pad + tickWidth;
  const right = box.x + box.width - pad - legendWidth - (percentAxis ? c.width("100%") + fontPx : fontPx / 2);
  const { plot, plan } = planCategoryAxis(c, categories, (reserve) => ({
    plot: { x, y: top, width: Math.max(1, right - x), height: Math.max(1, box.y + box.height - pad - reserve - top) }
  }));
  drawBottomLabels(c, plan, plot, categories);
  c.plotArea = plot;
  return { plot, band: plot.width / Math.max(1, categories.length) };
}

function valueAxis(c, plot, scale, format, group) {
  const at = (value) => plot.y + axisFraction(value, scale, true) * plot.height;
  for (const tick of scale.ticks) {
    const y = at(tick);
    gridline(c, plot.x, y, plot.x + plot.width, y);
    c.text(formatTick(tick, false, format, group, c.language), { x: c.box.x + c.pad, y: y - c.lineHeight / 2, width: plot.x - c.box.x - c.pad - c.fontPx * 0.35, height: c.lineHeight }, c.path, "right");
  }
  const crossing = at(Math.min(scale.max, Math.max(scale.min, 0)));
  axisLine(c, plot.x, plot.y, plot.x, plot.y + plot.height);
  axisLine(c, plot.x, crossing, plot.x + plot.width, crossing);
  return { at, crossing };
}

// Histogram (cx:binning or cx:aggregation) and Pareto (sorted columns with the cumulative-percentage line on a percentage axis).
function renderHistogramChart(c, spec) {
  const pareto = spec.kind === "pareto";
  const { hasCategories, column, values, categories } = chartexValues(c.rows, c.columns);
  // A histogram of a lone column plots bin counts, which carry no number format; with categories the bars are the column's values.
  const format = hasCategories ? c.formats[column] : undefined;
  let bars;
  if (hasCategories) {
    bars = values.map((value, i) => ({ value, name: categories[i], path: `${c.path}.data.rows.${i}.${column}`, labelPath: `${c.path}.data.rows.${i}.0` })).filter((bar) => bar.value !== null);
  } else {
    bars = histogramBins(values, { count: c.histogram?.bins, decimals: c.histogram?.decimals }).map((bin) => ({ value: bin.count, name: bin.label, path: `${c.path}.data.columns.${column}`, labelPath: c.path }));
  }
  const cumulative = pareto ? paretoPlan(bars) : undefined;
  if (cumulative) bars = cumulative.bars;
  const total = cumulative?.total ?? bars.reduce((sum, bar) => sum + Math.max(0, bar.value), 0);
  if (!Number.isFinite(total)) throw chartAggregateError(c.path, "cumulative total");
  const dataMax = bars.length ? Math.max(...bars.map((bar) => bar.value)) : 1, dataMin = bars.length ? Math.min(0, ...bars.map((bar) => bar.value)) : 0;
  // RR-105: the value axis core composed (layer.histogram.valueAxis), which the PPTX export writes as the chartex cx:valScaling.
  const composed = composedScale(c.histogram?.valueAxis);
  const probe = { ticks: composed ? composed.ticks : probeTicks(dataMin, dataMax) };
  // LH-153: the labels and the value axis group their thousands (a histogram's bin counts too) unless the column has a format.
  const labelGroup = format === undefined && groupsThousands(bars.map((bar) => bar.value)), tickGroup = dataGroup(c, format, bars.map((bar) => bar.value), { zeroBased: true });
  const { plot, band } = chartexPlot(c, { categories: bars.map((bar) => ({ name: bar.name, path: bar.labelPath })), tickLabels: probe.ticks.map((tick) => formatTick(tick, false, format, tickGroup, c.language)), percentAxis: pareto });
  const scale = composed ?? niceScale(dataMin, dataMax, chartIntervalsFor(plot.height, c.lineHeight * 1.2, c.u));
  const { at, crossing } = valueAxis(c, plot, scale, format, tickGroup);
  const width = band / 1.06, offset = (band - width) / 2;
  bars.forEach((bar, i) => {
    const y = at(bar.value);
    c.mark("rect", { x: plot.x + i * band + offset, y: Math.min(y, crossing), width, height: Math.abs(crossing - y), fill: c.colors[0] }, bar.path);
  });
  // RR-35: data labels on the columns (a histogram label is the bin's count). LH-160: not where they would not fit beside each other (core).
  if (c.dataLabels && c.histogram?.valueLabels !== false) bars.forEach((bar, i) => {
    const y = at(bar.value);
    drawBarLabel(c, labelString(c, { category: bar.name, value: bar.value, format, group: labelGroup }), { x: plot.x + i * band + offset, y: Math.min(y, crossing), width, height: Math.abs(crossing - y) }, bar.value >= 0 ? "up" : "down", bar.path, c.colors[0]);
  });
  if (pareto && bars.length) {
    // Percentage axis on the right, 0-100%, and the cumulative line through the bar centers.
    // RR-105: the percentage step core composed (layer.histogram.percentUnit), which the PPTX export writes on the secondary axis.
    const percent = (c.histogram?.percentUnit > 0 ? composedScale({ min: 0, max: 1, majorUnit: c.histogram.percentUnit }) : undefined) ?? niceScale(0, 1, chartIntervalsFor(plot.height, c.lineHeight * 1.2, c.u), { percent: true });
    const right = plot.x + plot.width;
    axisLine(c, right, plot.y, right, plot.y + plot.height);
    for (const tick of percent.ticks) {
      const y = plot.y + axisFraction(tick, percent, true) * plot.height;
      c.text(formatTick(tick, true, undefined, undefined, c.language), { x: right + c.fontPx * 0.35, y: y - c.lineHeight / 2, width: c.box.x + c.box.width - c.pad - right - c.fontPx * 0.35, height: c.lineHeight }, c.path, "left");
    }
    const points = bars.map((bar, i) => {
      const fraction = cumulative.cumulative[i];
      return `${c.num(plot.x + (i + 0.5) * band)},${c.num(plot.y + axisFraction(fraction, percent, true) * plot.height)}`;
    });
    c.mark("polyline", { points: points.join(" "), fill: "none", stroke: c.colors[1 % c.colors.length], "stroke-width": 2 * c.pt, "stroke-linejoin": "round", "stroke-linecap": "round" }, `${c.path}.data.columns.${column}`);
  }
}

// Waterfall: floating bars from the running total, increases and decreases in the first two palette colors, connector lines between bars.
// LH-59: a last value equal to the running sum of the steps before it is a total (core's waterfallSteps): it stands on zero in the third
// palette color, as PowerPoint draws the cx:subtotals point the export writes.
// LH-107: core's roles (layer.waterfall): totals in the strong color, gains in the accent, losses in the context gray (core
// chartWaterfallColors), signed default labels (a total's bold and unsigned), dashed connectors and, with default labels, no value axis.
const waterfallColor = (bar, palette) => palette[(bar.total ? 2 : bar.value < 0 ? 1 : 0) % palette.length];
function renderWaterfallChart(c) {
  const { column, values, categories } = chartexValues(c.rows, c.columns);
  const format = c.formats[column];
  const layer = c.waterfall;
  const bars = waterfallSteps(values, c.path).map((step) => ({ ...step, i: step.index, role: layer?.roles[step.index] ?? null }));
  const roleColors = layer?.colors ? chartWaterfallColors(c.surface, c.strongColors[0], c.labelColor, c.bound.design.colorScheme?.dark2, { labeled: layer.labels }) : undefined;
  const colorOf = (bar) => roleColors && bar.role ? roleColors[bar.role] : waterfallColor(bar, c.colors);
  const hidden = layer?.valueAxis === false;
  const extents = bars.flatMap((bar) => [bar.from, bar.to]);
  const dataMin = extents.length ? Math.min(0, ...extents) : 0, dataMax = extents.length ? Math.max(0, ...extents) : 1;
  const probe = { ticks: hidden ? [] : probeTicks(dataMin, dataMax) };
  // LH-153: the labels group their thousands by the deck language (no format, whole numbers, one of four digits), and so does the axis.
  const labelGroup = c.group(column), tickGroup = dataGroup(c, format, extents, { zeroBased: true });
  const { plot, band } = chartexPlot(c, { categories: categories.map((name, i) => ({ name, path: `${c.path}.data.rows.${i}.0` })), tickLabels: probe.ticks.map((tick) => formatTick(tick, false, format, tickGroup, c.language)), labelRoom: hidden });
  const scale = composedScale(c.numericAxes?.value) ?? niceScale(dataMin, dataMax, chartIntervalsFor(plot.height, c.lineHeight * 1.2, c.u));
  let at;
  if (hidden) {
    // The category axis line stays, at zero; the labels carry the values.
    at = (value) => plot.y + axisFraction(value, scale, true) * plot.height;
    const crossing = at(Math.min(scale.max, Math.max(scale.min, 0)));
    axisLine(c, plot.x, crossing, plot.x + plot.width, crossing);
  } else ({ at } = valueAxis(c, plot, scale, format, tickGroup));
  const width = band / 1.5, offset = (band - width) / 2;
  bars.forEach((bar, k) => {
    const a = at(bar.from), b = at(bar.to);
    const x = plot.x + bar.i * band + offset;
    c.mark("rect", { x, y: Math.min(a, b), width, height: Math.abs(b - a), fill: colorOf(bar) }, `${c.path}.data.rows.${bar.i}.${column}`);
    const next = bars[k + 1];
    if (next) c.mark("line", { x1: x + width, y1: b, x2: plot.x + next.i * band + offset, y2: b, stroke: c.axisColor, "stroke-width": c.pt, ...(layer ? { "stroke-dasharray": `${c.num(4 * c.pt)} ${c.num(3 * c.pt)}` } : {}) });
  });
  // RR-35: data labels show each step's value (not the running total) on the floating bars.
  if (c.dataLabels) bars.forEach((bar) => {
    const a = at(bar.from), b = at(bar.to);
    const text = c.waterfallSigned ? waterfallLabelText(bar.value, format, bar.role, labelGroup ? { language: typeof c.language === "string" ? c.language : undefined } : undefined, c.language) : labelString(c, { category: categories[bar.i], value: bar.value, format, group: labelGroup });
    drawBarLabel(c, text, { x: plot.x + bar.i * band + offset, y: Math.min(a, b), width, height: Math.abs(b - a) }, bar.value >= 0 ? "up" : "down", `${c.path}.data.rows.${bar.i}.${column}`, colorOf(bar), c.waterfallSigned && bar.role === "total" ? 700 : 400);
  });
}

// Funnel: centered bars from the top, widths proportional to the value, value labels inside and category labels on the left.
function renderFunnelChart(c) {
  const { box, pad, fontPx } = c;
  const { column, values, categories } = chartexValues(c.rows, c.columns);
  const format = c.formats[column];
  const count = categories.length;
  // LH-153: the bar values group their thousands by the deck language (no format, whole numbers, one of four digits).
  const group = c.group(column), grouping = group ? { language: typeof c.language === "string" ? c.language : undefined } : undefined;
  const max = Math.max(0, ...values.filter((value) => value !== null));
  const labelWidth = Math.min(box.width * 0.3, Math.max(0, ...categories.map((name) => categoryWidthOf(c, name))) + fontPx * 0.5);
  const plot = { x: box.x + pad + labelWidth + pad / 2, y: box.y + pad, width: Math.max(1, box.width - 2 * pad - labelWidth - pad / 2), height: Math.max(1, box.height - 2 * pad) };
  c.plotArea = plot;
  const band = plot.height / count, height = band / 1.06, offset = (band - height) / 2;
  const entries = categories.map((name, i) => ({ name, path: `${c.path}.data.rows.${i}.0` }));
  drawRowLabels(c, planRowLabels(c, entries, band, labelWidth), entries, band, labelWidth, box.x + pad, (i) => plot.y + i * band);
  // FR-20 (E5): bar i takes entry i of chart.colors (core funnelPointColorCount); bars past the last entry, and every bar without colors, the first.
  const pointColors = funnelPointColorCount(c.item.value);
  // DD-41: a step the scheme colors leaves the band where PowerPoint's white label reads under 4.5:1 (core funnelStepColors), as the export does.
  const steps = funnelStepColors(c.surface, c.colors, chartSchemeSeries(c.item.value?.colors, c.bound.design.colorScheme, c.colorContext));
  const barColor = (i) => steps[i < pointColors ? i : 0];
  categories.forEach((name, i) => {
    const y = plot.y + i * band;
    const value = values[i];
    if (value === null || !(max > 0) || value <= 0) return;
    const width = plot.width * Math.min(1, value / max);
    const x = plot.x + (plot.width - width) / 2;
    c.mark("rect", { x, y: y + offset, width, height, fill: barColor(i) }, `${c.path}.data.rows.${i}.${column}`);
    // RR-35: the funnel labels its bars with values by default; dataLabels picks the content, false removes them.
    if (c.dataLabelsOff) return;
    // DD-31 (opf#1628): the label PowerPoint draws on this bar (core funnelLabelColor: white on a dark bar, else #111111), whatever
    // color the file writes; under 4.5:1 on its bar (only a color the deck writes) it is reported (funnel-label-contrast, info), as the PPTX export does.
    const label = funnelLabelColor(barColor(i), c.bound.design.colors.background);
    const labelPath = `${c.path}.data.rows.${i}.${column}`;
    const note = funnelLabelContrastDiagnostic(String(name), barColor(i), label, labelPath);
    if (note) c.svg.reportDiagnostic?.(note, c.options);
    insideText(c, c.dataLabels ? labelString(c, { category: name, value, format, group }) : formatTick(value, false, format, grouping, c.language), { x: plot.x, y: y + offset, width: plot.width, height }, labelPath, barColor(i), "center", label.color);
  });
}

/**
 * Squarified treemap layout (Bruls, Huizing and van Wijk): items are laid out
 * in rows along the shorter side, each row closed when adding the next item
 * would worsen its worst aspect ratio. Returns one rectangle per item, in the
 * item order given (null for items without area).
 */
export function squarify(items, x, y, width, height) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const rects = new Array(items.length).fill(null);
  if (!(total > 0) || !(width > 0) || !(height > 0)) return rects;
  const scale = width * height / total;
  const ordered = items.map((item, index) => ({ area: item.value * scale, index })).filter((item) => item.area > 0).sort((a, b) => b.area - a.area || a.index - b.index);
  let free = { x, y, width, height };
  let row = [];
  const worst = (candidates, side) => {
    const sum = candidates.reduce((s, item) => s + item.area, 0);
    const min = Math.min(...candidates.map((item) => item.area)), max = Math.max(...candidates.map((item) => item.area));
    return Math.max(side * side * max / (sum * sum), sum * sum / (side * side * min));
  };
  const layoutRow = () => {
    const sum = row.reduce((s, item) => s + item.area, 0);
    const horizontal = free.width >= free.height;
    const side = horizontal ? free.height : free.width;
    const thickness = side > 0 ? sum / side : 0;
    let offset = 0;
    for (const item of row) {
      const length = thickness > 0 ? item.area / thickness : 0;
      rects[item.index] = horizontal
        ? { x: free.x, y: free.y + offset, width: thickness, height: length }
        : { x: free.x + offset, y: free.y, width: length, height: thickness };
      offset += length;
    }
    free = horizontal
      ? { x: free.x + thickness, y: free.y, width: Math.max(0, free.width - thickness), height: free.height }
      : { x: free.x, y: free.y + thickness, width: free.width, height: Math.max(0, free.height - thickness) };
    row = [];
  };
  for (const item of ordered) {
    const side = Math.min(free.width, free.height);
    if (row.length && side > 0 && worst([...row, item], side) > worst(row, side)) layoutRow();
    row.push(item);
  }
  if (row.length) layoutRow();
  return rects;
}

// Treemap: one tile per category from the first value column (positive values only), one palette color per tile, category labels inside.
function renderTreemapChart(c) {
  const { box, pad, fontPx } = c;
  const { column, values, categories } = chartexValues(c.rows, c.columns);
  const format = c.formats[column];
  const items = values.map((value) => ({ value: value !== null && value > 0 ? value : 0 }));
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (!Number.isFinite(total)) throw chartAggregateError(c.path, "tile total");
  const area = { x: box.x + pad, y: box.y + pad, width: Math.max(1, box.width - 2 * pad), height: Math.max(1, box.height - 2 * pad) };
  if (!total) {
    c.text("No positive chart values", area, c.path);
    return;
  }
  const rects = squarify(items, area.x, area.y, area.width, area.height);
  rects.forEach((rect, i) => {
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
    c.mark("rect", { x: rect.x, y: rect.y, width: rect.width, height: rect.height, fill: c.colors[i % c.colors.length], stroke: c.outlineColor, "stroke-width": c.pt }, `${c.path}.data.rows.${i}.${column}`);
    // RR-35: the treemap labels its tiles with category names by default; dataLabels picks the content, false removes them. PowerPoint
    // draws the label at the bottom left of its tile whatever the position attribute says (native check 2026-10-01), so the preview does.
    if (!c.dataLabelsOff && rect.width >= fontPx * 2 && rect.height >= c.lineHeight) {
      insideText(c, c.dataLabels ? labelString(c, { category: categories[i], value: values[i], format, group: c.group(column) }) : categories[i], { x: rect.x + fontPx * 0.25, y: rect.y + rect.height - c.lineHeight - fontPx * 0.2, width: rect.width - fontPx * 0.5, height: c.lineHeight }, `${c.path}.data.rows.${i}.0`, c.colors[i % c.colors.length], "left");
    }
  });
}

// 0.38: a sunburst (core chartSunburstPlan): one ring per level, the category column innermost, around a hole as deep as a ring; each segment's angle is in
// proportion to the summed values below it, clockwise from twelve o'clock. A top-level branch takes palette color i and its segments a tint
// of it (core chartSunburstColors); with a highlight, the named segments and those inside them take the accent, the rest the muted color.
// Segments are separated by 1 pt surface-colored outlines; a segment's label is drawn on it when core found room for it.
function renderSunburstChart(c) {
  const { box, pad, fontPx } = c;
  // A lone value column is one ring over the row numbers, as the export plots it.
  const { column, values, categories } = chartexValues(c.rows, c.columns);
  const plan = chartSunburstPlan(categories, c.levels?.values ?? [], values);
  const area = { x: box.x + pad, y: box.y + pad, width: Math.max(1, box.width - 2 * pad), height: Math.max(1, box.height - 2 * pad) };
  if (!(plan.total > 0)) {
    c.text("No positive chart values", area, c.path);
    return;
  }
  if (!Number.isFinite(plan.total)) throw chartAggregateError(c.path, "segment total");
  const cx = area.x + area.width / 2, cy = area.y + area.height / 2, radius = Math.min(area.width, area.height) / 2;
  // opf#1733: the hole is as deep as a ring, as PowerPoint draws it.
  const hole = radius * chartSunburstHole(plan.depth), ring = (radius - hole) / plan.depth;
  const marked = c.highlight?.names ? chartSunburstHighlight(plan, c.highlight.names) : undefined;
  const fills = chartSunburstColors(plan, c.colors, c.surface, marked ? { marked, accent: c.highlight.accent, muted: c.highlight.muted } : undefined);
  plan.nodes.forEach((node, index) => {
    if (!(node.end > node.start)) return;
    const inner = hole + node.level * ring, outer = inner + ring;
    const start = node.start * 2 * Math.PI - Math.PI / 2, end = node.end * 2 * Math.PI - Math.PI / 2;
    const row = node.rows[0], path = `${c.path}.data.rows.${row}.${node.level === 0 ? 0 : column}`;
    const d = node.end - node.start >= 1 - 1e-9
      ? `${circlePath(c, cx, cy, outer)} ${circlePath(c, cx, cy, inner)}`
      : slicePath(c, cx, cy, outer, inner, start, end);
    c.mark("path", { d, fill: fills[index], "fill-rule": "evenodd", stroke: c.outlineColor, "stroke-width": c.pt }, path);
  });
  // The labels core found room for, along the radius, over every segment, in the white or black PowerPoint picks by the fill.
  for (const { node: index, lines, rotation } of c.item.chart?.layer?.sunburst?.labels ?? []) {
    const node = plan.nodes[index], size = c.item.chart.layer.sunburst.fontSizePx, height = size * c.u * 1.22 * lines.length, width = ring;
    if (!node) continue;
    const [x, y] = polar(cx, cy, hole + (node.level + 0.5) * ring, (node.start + node.end) * Math.PI - Math.PI / 2);
    const element = c.svg.renderTextBox(isolateNumerals(lines.join("\n")), { x: x - width / 2, y: y - height / 2, width, height }, c.bound, {
      path: c.tracePath(`${c.path}.data.rows.${node.rows[0]}.${node.level === 0 ? 0 : column}`), fontSize: size, fontFamily: c.bound.design.fonts.body, fontWeight: 400,
      fill: funnelLabelColor(fills[index], c.bound.design.colors.background).color, options: c.options, align: "center", verticalAlign: "middle"
    });
    if (element) c.children.push(c.svg.tag("g", { transform: `rotate(${c.num(rotation)} ${c.num(x)} ${c.num(y)})` }, element));
  }
}

/**
 * Box statistics as PowerPoint computes them with the exclusive quartile
 * method (Excel QUARTILE.EXC): the rank p(n + 1) interpolates between sorted
 * values and clamps to the extremes, whiskers reach the furthest values within
 * 1.5 IQR of the box, and values beyond are outliers.
 */
export function boxStatistics(values, path = "chart") {
  if (!values.some((value) => value !== null && Number.isFinite(value))) return null;
  const stats = chartBoxStatistics(values);
  if (!stats) throw chartAggregateError(path, "box statistics");
  return stats;
}

// Box and whisker: rows with the same category form one box per series; median line, mean marker and outliers, gap width 100%. Drawn as
// PowerPoint draws the exported chart: whiskers and outlines in the text color, caps BOX_CAP of the box wide and a small outlier dot.
const BOX_CAP = 0.3, BOX_OUTLIER = 1.5;
function renderBoxWhiskerChart(c) {
  const { fontPx } = c;
  // A lone value column has no category column: like the exporter, its values plot against their row numbers (one box per row).
  const lone = c.columns.length === 1;
  const series = lone ? [{ name: c.label(c.columns[0]), column: 0, index: 0, ...(c.formats[0] !== undefined ? { format: c.formats[0] } : {}), values: c.rows.map((row) => chartNumber(row[0])) }] : c.series();
  const format = series[0]?.format;
  const groups = [];
  c.rows.forEach((row, i) => {
    const name = lone ? String(i + 1) : c.label(row[0]);
    let group = groups.find((entry) => entry.name === name);
    if (!group) groups.push(group = { name, first: i, rows: [] });
    group.rows.push(i);
  });
  const boxes = series.map((s) => groups.map((group) => ({ stats: boxStatistics(group.rows.map((i) => s.values[i]), c.path), rows: group.rows })));
  const all = boxes.flat().flatMap((entry) => entry.stats ? [entry.stats.low, entry.stats.high, ...entry.stats.outliers] : []);
  const dataMin = all.length ? Math.min(...all) : 0, dataMax = all.length ? Math.max(...all) : 1;
  const legendWidth = seriesLegend(c, series);
  const probe = { ticks: probeTicks(dataMin, dataMax) };
  // LH-153: the value axis groups its thousands when the plotted values are whole numbers of four digits (the statistics between them do not decide).
  const tickGroup = dataGroup(c, format, series.flatMap((s) => s.values), { zeroBased: false });
  const { plot, band } = chartexPlot(c, { categories: groups.map((group) => ({ name: group.name, path: lone ? c.path : `${c.path}.data.rows.${group.first}.0` })), legendWidth, tickLabels: probe.ticks.map((tick) => formatTick(tick, false, format, tickGroup, c.language)) });
  const scale = composedScale(c.numericAxes?.value) ?? niceScale(dataMin, dataMax, chartIntervalsFor(plot.height, c.lineHeight * 1.2, c.u));
  const { at } = valueAxis(c, plot, scale, format, tickGroup);
  const group = band / 2, width = group / series.length, offset = (band - group) / 2;
  series.forEach((s, j) => {
    const color = c.colors[j % c.colors.length], path = `${c.path}.data.columns.${s.column}`;
    boxes[j].forEach((entry, i) => {
      const stats = entry.stats;
      if (!stats) return;
      const x = plot.x + i * band + offset + j * width, mid = x + width / 2;
      const top = at(stats.q3), bottom = at(stats.q1);
      c.mark("line", { x1: mid, y1: at(stats.high), x2: mid, y2: top, stroke: c.labelColor, "stroke-width": c.pt }, path);
      c.mark("line", { x1: mid, y1: bottom, x2: mid, y2: at(stats.low), stroke: c.labelColor, "stroke-width": c.pt }, path);
      c.mark("line", { x1: x + width * (1 - BOX_CAP) / 2, y1: at(stats.high), x2: x + width * (1 + BOX_CAP) / 2, y2: at(stats.high), stroke: c.labelColor, "stroke-width": c.pt }, path);
      c.mark("line", { x1: x + width * (1 - BOX_CAP) / 2, y1: at(stats.low), x2: x + width * (1 + BOX_CAP) / 2, y2: at(stats.low), stroke: c.labelColor, "stroke-width": c.pt }, path);
      c.mark("rect", { x, y: top, width, height: Math.max(c.pt, bottom - top), fill: color, stroke: c.labelColor, "stroke-width": c.pt }, path);
      c.mark("line", { x1: x, y1: at(stats.median), x2: x + width, y2: at(stats.median), stroke: c.labelColor, "stroke-width": c.pt }, path);
      const r = 3.25 * c.pt, my = at(stats.mean);
      c.mark("path", { d: `M ${c.num(mid - r)} ${c.num(my - r)} L ${c.num(mid + r)} ${c.num(my + r)} M ${c.num(mid - r)} ${c.num(my + r)} L ${c.num(mid + r)} ${c.num(my - r)}`, fill: "none", stroke: c.labelColor, "stroke-width": c.pt }, path);
      for (const value of stats.outliers) {
        const row = entry.rows.find((k) => s.values[k] === value);
        c.mark("circle", { cx: mid, cy: at(value), r: BOX_OUTLIER * c.pt, fill: color, stroke: c.labelColor, "stroke-width": 0.75 * c.pt }, `${c.path}.data.rows.${row}.${s.column}`);
      }
    });
  });
  // opf#1641: the labels core kept (layer.boxLabels), beside the box, the whisker's cap or the outlier's dot, where PowerPoint draws them.
  const { side, labels } = c.item.chart?.layer?.boxLabels ?? { labels: [] };
  for (const { group: i, part, value, text } of labels) {
    const reach = part === "outlier" ? 2 * c.pt : part === "low" || part === "high" ? width * BOX_CAP / 2 : width / 2, sign = side === "left" ? -1 : 1, labelWidth = c.width(text) + fontPx * 0.2;
    const edge = plot.x + (i + 0.5) * band + sign * (reach + fontPx * 0.25), row = groups[i].rows[0];
    c.text(text, { x: sign < 0 ? edge - labelWidth : edge, y: at(value) - c.lineHeight / 2, width: labelWidth, height: c.lineHeight }, `${c.path}.data.rows.${row}.${series[0].column}`, sign < 0 ? "right" : "left", c.labelColor);
  }
}

// LH-56: a label inside a mark (a treemap tile, a funnel bar, a map tile) takes core's markLabelColor for that fill: the full text color
// when it reaches 4.5:1 on the fill, else the slide background, else black or white, as the PPTX export writes the same labels. A funnel
// passes `color`, the one color of all its labels (DD-31).
function insideText(c, value, rect, path, fill, align = "center", color = markLabelColor(fill, c.labelColor, c.bound.design.colors.background)) {
  const element = c.textElement(value, rect, path, align, color);
  if (element) c.children.push(element);
}

/** Mix two hex colors (#RRGGBB) by `t` in [0, 1], rounded per channel. */
export function mixHex(from, to, t) {
  const channel = (hex, i) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const clamp = Math.min(1, Math.max(0, t));
  return `#${[0, 1, 2].map((i) => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * clamp).toString(16).toUpperCase().padStart(2, "0")).join("")}`;
}

// Region map. 0.38: when the category labels are US states or countries (core chartMapPlan), the chart is that map: every region's
// bundled outline, a named region shaded from a light tint to the series color by its value, and with a highlight the named regions in
// the highlight, related and muted colors. The PPTX export writes the same drawing as native shapes. Labels that are places of neither
// map (provinces, continents) keep the non-geographic preview below: one tile per place, which PowerPoint's own map chart then draws.
function renderRegionMapChart(c) {
  const geo = c.columns.length > 1 ? chartMapPlan(c.rows.map((row) => row[0]), placeLanguage(c.bound)) : undefined;
  if (geo) return renderGeoMap(c, geo);
  return renderRegionTiles(c);
}

/** The color of a region no data row names: the surface moved a little toward the text color. */
const mapEmptyColor = (c) => mixHex(/^#[0-9A-Fa-f]{6}$/.test(c.surface) ? c.surface : "#FFFFFF", /^#[0-9A-Fa-f]{6}$/.test(c.labelColor) ? c.labelColor : "#000000", 0.09);

function renderGeoMap(c, geo) {
  const { box, pad, fontPx } = c;
  const { column, values } = chartexValues(c.rows, c.columns);
  const format = c.formats[column];
  const highlight = c.errorHighlight;
  const surface = /^#[0-9A-Fa-f]{6}$/.test(c.surface) ? c.surface : "#FFFFFF";
  // The value scale (five steps from the lightest tint to the series color, with the lowest and highest value) stands under the map;
  // a highlighted map has two or three colors and no scale.
  const drawn = geo.regions.filter((region) => region.row !== undefined && values[region.row] !== null);
  const finite = drawn.map((region) => values[region.row]);
  const min = finite.length ? Math.min(...finite) : 0, max = finite.length ? Math.max(...finite) : 0;
  const scaleHeight = !highlight && finite.length > 1 && max > min ? c.lineHeight * 1.4 : 0;
  const area = { x: box.x + pad, y: box.y + pad, width: Math.max(1, box.width - 2 * pad), height: Math.max(1, box.height - 2 * pad - scaleHeight) };
  const k = Math.min(area.width / geo.width, area.height / geo.height);
  const dx = area.x + (area.width - geo.width * k) / 2, dy = area.y + (area.height - geo.height * k) / 2;
  const light = mixHex(surface, c.colors[0], 0.15), empty = mapEmptyColor(c);
  const fillOf = (region) => {
    const row = region.row;
    if (row === undefined || values[row] === null) return empty;
    if (highlight) return highlight.categories[row] ? highlight.accent : highlight.relatedCategories?.[row] ? highlight.related : highlight.muted;
    return mixHex(light, c.colors[0], max > min ? axisFraction(values[row], { min, max }) : 1);
  };
  // Unnamed regions first, so a named region's outline is never under a neighbor's.
  const ordered = [...geo.regions.filter((region) => region.row === undefined || values[region.row] === null), ...drawn];
  for (const region of ordered) {
    c.mark("path", { d: chartMapRegionPath(region, k, dx, dy), fill: fillOf(region), stroke: surface, "stroke-width": 0.75 * c.pt, "stroke-linejoin": "round" },
      region.row === undefined ? c.path : `${c.path}.data.rows.${region.row}.${column}`);
  }
  if (c.dataLabels) for (const region of drawn) {
    const row = region.row;
    if (!labeled(c, 0, row)) continue;
    const text = labelString(c, { category: c.label(c.rows[row][0]), value: values[row], format });
    const width = c.width(text);
    // A label is drawn where it fits its region's largest outline.
    if (width > region.labelBox.width * k * 0.9 || c.textHeight > region.labelBox.height * k * 0.9) continue;
    insideText(c, text, { x: region.label[0] * k + dx - width / 2 - fontPx * 0.1, y: region.label[1] * k + dy - c.lineHeight / 2, width: width + fontPx * 0.2, height: c.lineHeight }, `${c.path}.data.rows.${row}.${column}`, fillOf(region));
  }
  if (scaleHeight) {
    const steps = 5, swatch = fontPx * 1.1, low = formatTick(min, false, format, undefined, c.language), high = formatTick(max, false, format, undefined, c.language);
    const lowWidth = c.width(low), highWidth = c.width(high), gap = fontPx * 0.4;
    const total = lowWidth + gap + steps * swatch + gap + highWidth;
    const y = box.y + box.height - pad - c.lineHeight, x = area.x + area.width - total;
    c.text(low, { x, y, width: lowWidth, height: c.lineHeight }, c.path, "left");
    for (let i = 0; i < steps; i++) c.mark("rect", { x: x + lowWidth + gap + i * swatch, y: y + (c.lineHeight - fontPx * 0.6) / 2, width: swatch, height: fontPx * 0.6, fill: mixHex(light, c.colors[0], i / (steps - 1)) }, c.path);
    c.text(high, { x: x + lowWidth + gap + steps * swatch + gap, y, width: highWidth, height: c.lineHeight }, c.path, "left");
  }
}

function renderRegionTiles(c) {
  const { box, pad, fontPx } = c;
  const { column, values, categories } = chartexValues(c.rows, c.columns);
  const format = c.formats[column];
  const count = categories.length;
  const area = { x: box.x + pad, y: box.y + pad, width: Math.max(1, box.width - 2 * pad), height: Math.max(1, box.height - 2 * pad) };
  const columns = Math.max(1, Math.min(count, Math.round(Math.sqrt(count * area.width / Math.max(1, area.height)))));
  const rowsCount = Math.ceil(count / columns);
  const tileWidth = area.width / columns, tileHeight = area.height / rowsCount;
  const finite = values.filter((value) => value !== null);
  const min = finite.length ? Math.min(...finite) : 0, max = finite.length ? Math.max(...finite) : 0;
  const light = mixHex(/^#[0-9A-Fa-f]{6}$/.test(c.surface) ? c.surface : c.outlineColor, c.colors[0], 0.15);
  categories.forEach((name, i) => {
    const value = values[i];
    const t = value === null ? 0 : max > min ? axisFraction(value, {min, max}) : 1;
    const x = area.x + (i % columns) * tileWidth, y = area.y + Math.floor(i / columns) * tileHeight;
    const tile = value === null ? c.surface : mixHex(light, c.colors[0], t);
    c.mark("rect", { x, y, width: tileWidth, height: tileHeight, fill: tile, stroke: c.outlineColor, "stroke-width": c.pt }, `${c.path}.data.rows.${i}.${column}`);
    const inset = { x: x + fontPx * 0.25, width: Math.max(1, tileWidth - fontPx * 0.5) };
    if (tileHeight >= c.lineHeight * 2) {
      insideText(c, name, { ...inset, y: y + tileHeight / 2 - c.lineHeight, height: c.lineHeight }, `${c.path}.data.rows.${i}.0`, tile);
      if (value !== null) insideText(c, formatTick(value, false, format, undefined, c.language), { ...inset, y: y + tileHeight / 2, height: c.lineHeight }, `${c.path}.data.rows.${i}.${column}`, tile);
    } else if (tileHeight >= c.lineHeight) {
      insideText(c, name, { ...inset, y: y + (tileHeight - c.lineHeight) / 2, height: c.lineHeight }, `${c.path}.data.rows.${i}.0`, tile);
    }
  });
}
