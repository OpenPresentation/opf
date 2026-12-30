// Chart options (RR-35): axis titles, legend position and data labels, plus (FA-09) the chart's text alternative `alt` and (FA-14) the
// highlight. A chart is `{ type, data, alt?, axes?, series?, legend?, dataLabels?, highlight? }`. These helpers read the fields as form
// state and edit them as one validated, undoable patch (a few add / replace / remove operations
// on the chart, one undo step), so the canvas redraws the legend, titles and labels and Undo
// restores the chart. Which fields a chart offers follows core's support table
// (`chartOptionSupport`): a pie has no axis titles, area and radar labels have no position
// choice, and only a pie or doughnut can show percent. A highlight names plotted series and category labels (the
// choices come from the chart's resolved data, so a dataset chart offers its dataset's columns and rows); a pie
// highlights slices (categories), an area only series. Nothing here invents text. A combo chart (FA-15) also offers which series are lines (`line`), which lines use the secondary value
// axis (`secondaryAxis`) and that axis's title. (RR-96) `colors` edits `chart.colors`, the series (or slice) colors by position, each a hex
// color, a scheme slot such as `accent3` (it keeps following the deck) or a `var:` color variable.
import { parseIconReference, resolveChartData, resolveSlideContext } from "@openpresentation/opf";
import { CHART_COMPARISON_TYPES, chartAxisLogged, chartOptionSupport, chartOptionTarget, chartSeriesEntries, chartSeriesPalette, chartSeriesRole, chartTakesStyle, chartTakesTrendline, dataLabelsForm, smallChart, withAxisTitles, withComboSeries } from "@openpresentation/opf/composition";
import { getValueAtPath, opfPathToJsonPointer, splitOpfPath } from "./index.js";
import { checkedDocument, fail, same } from "./edit-helpers.js";
import { checkFormat } from "./checks.js";
import { isColorRef } from "./background-options.js";
import { highlightChoices } from "./chart-highlight-choices.js";

export const CHART_LEGEND_POSITIONS = Object.freeze(["default", "none", "top", "bottom", "left", "right"]);
export const CHART_LABEL_CONTENT = Object.freeze(["category", "value", "percent"]);
/** The most colors `chart.colors` takes (the schema's maxItems). */
export const CHART_COLORS_MAX = 24;
/** The scheme slots a chart color is offered from, in palette order: the deck's accents. */
export const CHART_COLOR_SLOTS = Object.freeze(["accent1", "accent2", "accent3", "accent4", "accent5", "accent6"]);

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const CONTENT_ORDER = CHART_LABEL_CONTENT;
const POSITIONS = new Set(["center", "inside-end", "inside-base", "outside-end", "above", "below", "left", "right"]);

/** The chart path a selection path points at (`…chart`, `…chart.data.rows.0.1`), or undefined. */
export function parseChartPath(path) {
  let parts;
  try {
    parts = splitOpfPath(path);
  } catch {
    return undefined;
  }
  const index = parts.lastIndexOf("chart");
  return index >= 1 ? parts.slice(0, index + 1).join(".") : undefined;
}

function chartAt(presentation, chartPath) {
  const parts = splitOpfPath(chartPath);
  const chart = getValueAtPath(presentation, parts);
  if (!isObject(chart) || typeof chart.type !== "string") throw fail("chart-not-found", "Choose a chart (a path ending in .chart).", { chartPath });
  return { parts, chart };
}

// RR-96: what `chart.colors` positions mean on a chart. A series chart colors its plotted series, a pie, doughnut, treemap or funnel
// its slices or rows (one per data row, to the schema's 24), and a histogram, pareto or waterfall the colors it draws with.
const SERIES_KINDS = new Set(["bar", "line", "area", "scatter", "radar", "combo", "pictogram", "radial-bar"]);
const ROW_KINDS = new Set(["pie", "doughnut", "treemap", "funnel"]);
function colorPositions(chart, target, document, combo) {
  const kind = target?.kind;
  const label = (cell) => (cell === null || cell === undefined ? "" : String(cell));
  let by = "colors";
  let labels = [];
  if (SERIES_KINDS.has(kind)) {
    by = "series";
    labels = combo ? combo.map((entry) => entry.name) : highlightChoices(chart, document).series;
  } else if (ROW_KINDS.has(kind)) {
    by = "categories";
    try {
      const resolved = resolveChartData(chart, document);
      if (resolved?.ok) labels = resolved.rows.map((row) => label(row[0]));
    } catch { /* unresolved data: no positions to name */ }
  }
  if (!labels.length) { by = "colors"; labels = CHART_COLOR_SLOTS.map((_, index) => `Color ${index + 1}`); }
  return { by, labels: labels.slice(0, CHART_COLORS_MAX).map((text, index) => text || `Color ${index + 1}`), slots: CHART_COLOR_SLOTS };
}

// OPF 0.40: the chart kinds whose data labels take a size, a color and a box of their own (core resolveChartOptions).
const LABEL_STYLE_KINDS = new Set(["bar", "line", "area", "pie", "doughnut", "scatter", "radar", "combo", "pictogram"]);
const LABEL_STYLE = ["fontSize", "color", "chip"];

const names = (value) => (Array.isArray(value) ? [...new Set(value.filter((entry) => typeof entry === "string"))] : []);
// 0.38: `dataLabels.content` is a list of parts, or one part as a bare string.
const contentList = (value) => (typeof value === "string" ? [value] : Array.isArray(value) ? value : []);

/**
 * What the chart options offer for `chart`, and the form state of the fields. `presentation` (optional) resolves a dataset-backed
 * chart's columns and rows for the highlight choices.
 * `fields.axisTitles.category` and `.value` say whether the type has that axis; `fields.legend` whether it has a legend;
 * `fields.dataLabels` the contents and positions it accepts (`positions` is empty when labels have no position choice).
 * `fields.axisTitles.secondary` is true on a combo chart, whose `combo.series` lists the plotted series ({ name, role, axis });
 * pass the `presentation` for a dataset-backed chart.
 * LH-100: `options.layer` is the chart layer core composed for the chart (`item.chart.layer` of the slide's composition); a small chart
 * (LH-03) whose value labels core draws by default reads as labeled, so `fields.dataLabels.defaultOn` is true and switching labels off
 * writes `dataLabels: "none"`. Without a layer the rule is read without the chart's box (counts only, not whether the labels fit).
 */
export function readChartOptions(chart, presentation, options = {}) {
  const target = chartOptionTarget(chart?.type);
  // A chart type outside the catalog is never restricted: every field is offered (a secondary axis exists only on combo charts).
  const own = target ? chartOptionSupport(target) : {
    axisTitles: { category: true, value: true, secondary: false }, axisLimits: { category: false, value: true, secondary: false }, legend: true,
    dataLabels: { supported: true, content: CONTENT_ORDER, positions: [...POSITIONS], defaultPosition: null, defaultOn: false },
    highlight: { series: true, categories: true }, labelStyle: true,
    bars: { width: true, radius: true, arrange: false }, slices: { supported: true, hole: true },
  };
  const support = own.dataLabels.defaultOn || !defaultValueLabels(chart, presentation, options) ? own : { ...own, dataLabels: { ...own.dataLabels, defaultOn: true } };
  const axis = (name) => (isObject(chart?.axes) && isObject(chart.axes[name]) ? chart.axes[name] : {});
  const title = (name) => (typeof axis(name).title === "string" ? axis(name).title : "");
  const limits = (name) => ({ min: Number.isFinite(axis(name).min) ? axis(name).min : null, max: Number.isFinite(axis(name).max) ? axis(name).max : null });
  const labels = dataLabelsForm(chart?.dataLabels);
  const labelObject = isObject(labels) ? labels : {};
  const combo = target?.kind === "combo" ? comboSeries(chart, presentation) : undefined;
  const choices = highlightChoices(chart, presentation), styled = chartTakesStyle(chart?.type);
  return {
    target,
    fields: {
      axisTitles: { ...support.axisTitles, secondary: support.axisTitles.secondary === true },
      axisLimits: { ...support.axisLimits },
      legend: support.legend,
      dataLabels: { ...support.dataLabels, content: [...support.dataLabels.content], positions: [...support.dataLabels.positions] },
      highlight: { ...support.highlight },
      // OPF 0.40: the form of bars and slices, and the labels' own size, color and box.
      bars: { ...support.bars }, slices: { ...support.slices }, labelStyle: target ? LABEL_STYLE_KINDS.has(target.kind) : true,
      // OPF 0.40: the icons of a pictogram chart.
      pictogram: target?.kind === "pictogram",
      // OPF 0.40: the two lines that divide a scatter or bubble chart, and the brackets that state a change.
      quadrants: target?.kind === "scatter", comparisons: CHART_COMPARISON_TYPES.has(chart?.type),
      // OPF 0.40: the axes and the single series whose look the type takes.
      axes: { category: styled, value: styled, secondary: target?.kind === "combo", categoryStep: target?.kind === "scatter",
        // OPF 0.41: the axes that can count in powers of ten.
        log: Object.fromEntries(["value", "category"].map((name) => [name, styled && chartAxisLogged({ ...chart, axes: { [name]: { scale: "log" } } }, name)])) },
      series: styled, trendline: styled && chartTakesTrendline(chart),
    },
    // FA-15: a combo chart's plotted series, each drawn as columns ("bar") or as a line, on the primary or secondary value axis.
    ...(combo ? { combo: { series: combo } } : {}),
    choices,
    // OPF 0.40: how each series is drawn ("bar", "line", "area", "point" or "bubble"), where `series` can set its look.
    ...(styled ? { forms: Object.fromEntries(choices.series.map((name) => [name, chartSeriesRole(chart, name, choices.series)])) } : {}),
    colors: colorPositions(chart, target, presentation, combo),
    state: {
      // RR-96: `chart.colors` as written (a ColorRef per position); [] when absent, so the deck palette applies.
      colors: Array.isArray(chart?.colors) ? chart.colors.filter((entry) => typeof entry === "string") : [],
      // FA-09: the text alternative. `decorative` is the empty alt, a reviewed choice, not a missing one.
      alt: typeof chart?.alt === "string" ? chart.alt : "",
      decorative: chart?.alt === "",
      highlight: { series: names(chart?.highlight?.series), categories: names(chart?.highlight?.categories) },
      axisTitles: { category: title("category"), value: title("value"), secondary: title("secondary") },
      // OPF 0.40: the fixed ends of each axis (`null` = chosen from the data).
      axisLimits: { category: limits("category"), value: limits("value"), secondary: limits("secondary") },
      legend: typeof chart?.legend === "string" ? chart.legend : "default",
      dataLabels: {
        // Funnel and treemap label their marks by default, and so does a small chart (LH-03, LH-100), so `dataLabels: "none"` is what switches them off.
        on: labels === true || isObject(labels) || (labels === undefined && support.dataLabels.defaultOn),
        explicit: labels !== undefined,
        content: contentList(labelObject.content).length ? CONTENT_ORDER.filter((part) => contentList(labelObject.content).includes(part)) : (labels === undefined && support.dataLabels.defaultOn ? [target?.kind === "treemap" ? "category" : "value"] : ["value"]),
        position: typeof labelObject.position === "string" ? labelObject.position : "auto",
        separator: typeof labelObject.separator === "string" ? labelObject.separator : ", ",
        ...Object.fromEntries(LABEL_STYLE.filter((key) => labelObject[key] !== undefined).map((key) => [key, labelObject[key]])),
      },
      // OPF 0.40: `bars` and `slices` as written ({} when absent).
      bars: isObject(chart?.bars) ? structuredClone(chart.bars) : {},
      slices: isObject(chart?.slices) ? { ...structuredClone(chart.slices), pulled: names(chart.slices.pulled) } : { pulled: [] },
      // OPF 0.40: `pictogram` as written ({} when absent).
      pictogram: isObject(chart?.pictogram) ? structuredClone(chart.pictogram) : {},
      quadrants: isObject(chart?.quadrants) ? structuredClone(chart.quadrants) : undefined, comparisons: Array.isArray(chart?.comparisons) ? structuredClone(chart.comparisons) : [],
      // OPF 0.40: `axes` and `series` as written ({} and [] when absent).
      axes: isObject(chart?.axes) ? structuredClone(chart.axes) : {},
      series: Array.isArray(chart?.series) ? structuredClone(chart.series.filter(isObject)) : [],
    },
  };
}

// LH-100: whether core draws the chart's value labels when it has no `dataLabels` of its own: the small-chart treatment (LH-03) of the
// composed chart layer when the host passes one for a chart without `dataLabels` (an absent layer is no treatment), else core's
// small-chart rule on the resolved data alone (a layer composed with explicit labels no longer says what the default is).
function defaultValueLabels(chart, document, options) {
  if (!isObject(chart)) return false;
  if (chart.dataLabels === undefined && Object.hasOwn(options, "layer")) return options.layer?.small?.labels === true;
  const { dataLabels: _labels, ...plain } = chart;
  try {
    const resolved = resolveChartData(plain, document);
    return Boolean(resolved?.ok && smallChart(plain, resolved)?.labels);
  } catch {
    return false;
  }
}

/**
 * FA-15: a combo chart's plotted series ({ name, role, axis }) in the data's plotted order (the mapping, else the columns), with
 * the role and axis core resolves for each; [] when the data does not resolve.
 */
function comboSeries(chart, document) {
  const resolved = resolveChartData(chart, document);
  if (!resolved.ok || !Array.isArray(resolved.combo)) return [];
  const plan = new Map(resolved.columns.slice(1).map((name, index) => [name, resolved.combo[index]]));
  const { series: _series, ...plain } = chart;
  const plotted = resolveChartData({ ...plain, type: "column" }, document);
  const names = plotted.ok ? plotted.columns.slice(1) : [...plan.keys()];
  return names.filter((name) => plan.has(name)).map((name) => ({ name, role: plan.get(name)?.role ?? "bar", axis: plan.get(name)?.axis ?? "primary" }));
}

// FA-15: `series` for a combo chart from the wanted line and secondary-axis names. Which series are lines is written only when it
// differs from the default (the last plotted series) or a line uses the secondary axis; names keep the data's order, and only a line can use the secondary axis.
function comboFields(chart, change, document) {
  const series = comboSeries(chart, document);
  const plotted = series.map((entry) => entry.name);
  const currentLines = series.filter((entry) => entry.role === "line").map((entry) => entry.name);
  const currentSecondary = series.filter((entry) => entry.axis === "secondary").map((entry) => entry.name);
  const wanted = (value, current, field) => {
    if (value === undefined) return current;
    if (!Array.isArray(value) || value.some((name) => typeof name !== "string")) throw fail("invalid-chart-option", `${field} is a list of series names.`, { [field]: value });
    const unknown = value.filter((name) => !plotted.includes(name));
    if (unknown.length) throw fail("invalid-chart-option", `${unknown.map((name) => `'${name}'`).join(", ")} ${unknown.length === 1 ? "is not a plotted series" : "are not plotted series"} of this chart.`, { [field]: value });
    return value;
  };
  const lines = wanted(change.lineSeries, currentLines, "lineSeries");
  if (!lines.length) throw fail("invalid-chart-option", "A combo chart draws at least one series as a line; choose a column chart for columns only.", { lineSeries: change.lineSeries });
  if (lines.length >= plotted.length) throw fail("invalid-chart-option", "A combo chart keeps at least one series as columns.", { lineSeries: change.lineSeries });
  const ordered = plotted.filter((name) => lines.includes(name));
  const secondary = plotted.filter((name) => ordered.includes(name) && wanted(change.secondaryAxis, currentSecondary, "secondaryAxis").includes(name));
  const defaultLine = !secondary.length && ordered.length === 1 && ordered[0] === plotted[plotted.length - 1];
  return withComboSeries(chart.series, { lines: defaultLine ? undefined : ordered, secondary });
}

// OPF 0.40: `chart.axes` with the ends in `change` set (a number) or left to the data (null); an axis the type cannot fix keeps none.
function withAxisLimits(axes, change, support, current) {
  const out = structuredClone(isObject(axes) ? axes : {});
  for (const name of ["category", "value", "secondary"]) {
    if (change?.[name] === undefined) continue;
    const ends = support[name] ? { ...current[name], ...change[name] } : { min: null, max: null };
    for (const end of ["min", "max"]) if (ends[end] !== null && !Number.isFinite(ends[end])) throw fail("invalid-chart-option", `The ${name} axis ${end} is a number, or null to choose it from the data.`, { axis: name, [end]: ends[end] });
    if (ends.min !== null && ends.max !== null && ends.min >= ends.max) throw fail("invalid-chart-option", `The ${name} axis must start below where it ends.`, { axis: name, ...ends });
    const { min: _min, max: _max, ...rest } = isObject(out[name]) ? out[name] : {};
    const next = { ...rest, ...(ends.min === null ? {} : { min: ends.min }), ...(ends.max === null ? {} : { max: ends.max }) };
    if (Object.keys(next).length) out[name] = next; else delete out[name];
  }
  return Object.keys(out).length ? out : undefined;
}

// The desired value of each field (undefined removes it), from the chart and a patch.
function desired(chart, change, support, choices, current, document, parts) {
  const out = {};
  const combo = support.axisTitles.secondary === true;
  if (change.lineSeries !== undefined || change.secondaryAxis !== undefined) {
    // Only a combo chart has line series; elsewhere the settings are removed.
    out.series = combo ? comboFields(chart, change, document) : withComboSeries(chart.series, {});
  }
  // The secondary axis title exists only while a series uses the secondary axis.
  const hasSecondary = combo && chartSeriesEntries(Object.hasOwn(out, "series") ? { series: out.series } : chart).some((entry) => entry.axis === "secondary");
  if (change.axisTitles !== undefined || (current.axisTitles.secondary && !hasSecondary)) {
    const titles = {};
    for (const axis of ["category", "value", "secondary"]) {
      const value = change.axisTitles?.[axis] !== undefined ? change.axisTitles[axis] : current.axisTitles[axis];
      if (typeof value === "string" && value.trim() && support.axisTitles[axis] && (axis !== "secondary" || hasSecondary)) titles[axis] = value.trim();
    }
    out.axes = withAxisTitles(chart.axes, titles);
  }
  if (change.axisLimits !== undefined) out.axes = withAxisLimits(Object.hasOwn(out, "axes") ? out.axes : chart.axes, change.axisLimits, support.axisLimits, current.axisLimits);
  if (change.decorative === true) out.alt = "";
  else if (change.alt !== undefined) out.alt = typeof change.alt === "string" && change.alt.trim() ? change.alt.trim() : undefined;
  else if (change.decorative === false && chart.alt === "") out.alt = undefined;
  if (change.legend !== undefined) {
    if (change.legend !== "default" && !CHART_LEGEND_POSITIONS.includes(change.legend)) throw fail("invalid-chart-option", `'${change.legend}' is not a legend position.`, { legend: change.legend });
    out.legend = change.legend === "default" || !support.legend ? undefined : change.legend;
  }
  if (change.dataLabels !== undefined) {
    const labels = change.dataLabels;
    if (labels === null || labels === "none") {
      // "none" is only meaningful where a construct labels its marks by default; elsewhere no labels is the absence of the field.
      out.dataLabels = support.dataLabels.defaultOn && labels !== null ? "none" : undefined;
    } else if (!support.dataLabels.supported) {
      out.dataLabels = undefined;
    } else {
      const form = dataLabelsForm(chart.dataLabels), base = isObject(form) ? form : {};
      const merged = labels === "all" ? {} : { ...base, ...dataLabelsForm(labels) };
      const next = {};
      const content = CONTENT_ORDER.filter((part) => contentList(merged.content).includes(part) && support.dataLabels.content.includes(part));
      if (content.length && !(content.length === 1 && content[0] === "value")) next.content = content;
      if (typeof merged.position === "string" && merged.position !== "auto" && support.dataLabels.positions.includes(merged.position)) next.position = merged.position;
      if (typeof merged.separator === "string" && merged.separator !== ", " && merged.separator !== "") next.separator = merged.separator.replace(/[\r\n]+/g, " ");
      // 0.38: which marks carry a label is kept while the other label settings change.
      if (merged.marks !== undefined && merged.marks !== "all") next.marks = structuredClone(merged.marks);
      // OPF 0.40: the labels' own size, color and box are kept (or set; null or "" removes one) while the other settings change.
      if (support.labelStyle) for (const key of LABEL_STYLE) {
        const value = typeof merged[key] === "string" ? merged[key].trim() : merged[key];
        if (value === undefined || value === null || value === "") continue;
        if (key === "fontSize" ? !(typeof value === "number" && value >= 1 && value <= 400) : !isColorRef(value)) throw fail("invalid-chart-option", key === "fontSize" ? "The label size is a number of points from 1 to 400." : `The label ${key === "chip" ? "box" : "text"} color must be a hex color such as #7B241C, a scheme color such as accent3, or var:<id>.`, { [key]: value });
        next[key] = value;
      }
      out.dataLabels = Object.keys(next).length ? next : "all";
    }
  }
  if (change.highlight !== undefined) {
    if (change.highlight === null) out.highlight = undefined;
    else {
      const next = {};
      for (const part of ["series", "categories"]) {
        const requested = change.highlight[part] !== undefined ? change.highlight[part] : current.highlight[part];
        if (!Array.isArray(requested) || requested.some((entry) => typeof entry !== "string")) throw fail("invalid-chart-option", `Highlight ${part} must be a list of names.`, { part });
        const listed = names(requested);
        // A part the chart type cannot highlight is never written (a pie highlights slices, not series).
        if (!support.highlight[part] || !listed.length) continue;
        const unknown = choices[part].length ? listed.find((entry) => !choices[part].includes(entry)) : undefined;
        if (unknown !== undefined) throw fail("invalid-chart-option", `'${unknown}' is not a ${part === "series" ? "plotted series" : "category label"} of this chart.`, { part, name: unknown });
        next[part] = listed;
      }
      // FR-20: the highlight's own colors are kept (or set: a ColorRef string; null or "" removes it) while the names change.
      // 0.38: the related names are kept (or set: a list of names; null or an empty list removes them) while the highlight has names.
      if (Object.keys(next).length) {
        const related = Object.hasOwn(change.highlight, "related") ? change.highlight.related : chart?.highlight?.related;
        if (related !== null && related !== undefined) {
          if (!Array.isArray(related) || related.some((entry) => typeof entry !== "string")) throw fail("invalid-chart-option", "Highlight related must be a list of names.", { part: "related" });
          if (related.length) next.related = names(related);
        }
      }
      if (Object.keys(next).length) for (const key of ["color", "mutedColor", "relatedColor"]) {
        const requested = Object.hasOwn(change.highlight, key) ? change.highlight[key] : chart?.highlight?.[key];
        if (requested === null || requested === undefined || (typeof requested === "string" && !requested.trim())) continue;
        if (typeof requested !== "string") throw fail("invalid-chart-option", `Highlight ${key} must be a color.`, { part: key });
        next[key] = requested.trim();
      }
      out.highlight = Object.keys(next).length ? next : undefined;
    }
  }
  // OPF 0.40: the form of the bars and slices, each part merged over the chart's own (null removes one); a part the type cannot draw is not written.
  if (change.bars !== undefined) out.bars = change.bars === null ? undefined : formParts({ ...current.bars, ...change.bars }, {
    width: support.bars.width && ((value) => value > 0 && value <= 1), radius: support.bars.radius && ((value) => value >= 0 && value <= 1000),
    arrange: support.bars.arrange && ((value) => value === "stacked" || value === "side-by-side"),
  }, "bars");
  if (change.slices !== undefined) {
    const merged = { ...current.slices, ...change.slices };
    const unknown = choices.categories.length ? names(merged.pulled).find((name) => !choices.categories.includes(name)) : undefined;
    if (unknown !== undefined) throw fail("invalid-chart-option", `'${unknown}' is not a category label of this chart.`, { name: unknown });
    out.slices = change.slices === null || !support.slices.supported ? undefined : formParts({ ...merged, pulled: names(merged.pulled).length ? names(merged.pulled) : null }, {
      hole: support.slices.hole && ((value) => value >= 0.1 && value <= 0.9), startAngle: (value) => value >= 0 && value <= 360, pulled: Array.isArray,
    }, "slices");
  }
  // OPF 0.40: the icon of a pictogram chart, what one icon stands for and how many a full row holds.
  if (change.pictogram !== undefined) out.pictogram = change.pictogram === null || !support.pictogram ? undefined : formParts({ ...current.pictogram, ...change.pictogram }, {
    icon: (value) => typeof value === "string" && parseIconReference(value) !== undefined, per: (value) => Number.isFinite(value) && value > 0,
    total: (value) => Number.isInteger(value) && value >= 1 && value <= 100,
  }, "pictogram");
  // OPF 0.40: the four fields of a scatter or bubble chart: null removes them, a part replaces that part, and nothing stated is the middle.
  if (change.quadrants !== undefined) {
    const parts = change.quadrants === null || !support.quadrants ? undefined : withoutEmpty({ ...current.quadrants, ...change.quadrants });
    if (parts?.names && !(Array.isArray(parts.names) && parts.names.some((name) => typeof name === "string" && name.trim()))) delete parts.names;
    out.quadrants = parts;
  }
  // The changes the chart states, the whole list.
  if (change.comparisons !== undefined) {
    if (change.comparisons !== null && !Array.isArray(change.comparisons)) throw fail("invalid-chart-option", "comparisons is a list of { from, to, ... }, or null to remove it.", { comparisons: change.comparisons });
    const list = support.comparisons ? (change.comparisons ?? []).map(withoutEmpty) : [];
    for (const entry of list) {
      const unknown = [entry.from, entry.to].find((name) => !choices.categories.includes(name)) ?? (entry.series !== undefined && !choices.series.includes(entry.series) ? entry.series : undefined);
      if (unknown !== undefined || entry.from === entry.to) throw fail("invalid-chart-option", entry.from === entry.to ? "A change needs two different categories." : `'${unknown}' is not in this chart.`, { name: unknown });
    }
    out.comparisons = list.length ? list : undefined;
  }
  // OPF 0.40: the look of the axes and of single series. A part replaces that part, and null removes it. The titles and fixed ends of the axes, and
  // which series of a combo chart are lines, are choices of their own (above) and stay when the looks go.
  if (change.axes !== undefined) {
    const now = Object.hasOwn(out, "axes") ? out.axes ?? {} : current.axes;
    const plain = ({ title, min, max } = {}) => withoutEmpty({ title, min, max });
    const axes = change.axes === null ? Object.fromEntries(Object.entries(now).map(([axis, parts]) => [axis, plain(parts)])) : { ...now };
    for (const [axis, parts] of Object.entries(change.axes ?? {})) {
      if (support.axes[axis] !== true) continue;
      axes[axis] = parts === null ? plain(axes[axis]) : withoutEmpty({ ...axes[axis], ...parts });
      if (axis === "category" && !support.axes.categoryStep) delete axes[axis]?.step;
    }
    out.axes = filled(Object.fromEntries(Object.entries(axes).filter(([, parts]) => isObject(parts) && Object.keys(parts).length)));
  }
  if (change.series !== undefined) {
    if (change.series !== null && (!Array.isArray(change.series) || change.series.some((entry) => typeof entry?.name !== "string"))) throw fail("invalid-chart-option", "series is a list of { name, ... }, or null to remove it.", { series: change.series });
    const now = Object.hasOwn(out, "series") ? out.series ?? [] : current.series;
    const entries = change.series === null ? now.map(({ name, draw, axis }) => withoutEmpty({ name, draw, axis })) : [...now];
    for (const entry of support.series ? change.series ?? [] : []) {
      if (choices.series.length && !choices.series.includes(entry.name)) throw fail("invalid-chart-option", `'${entry.name}' is not a series of this chart.`, { name: entry.name });
      const at = entries.findIndex((other) => other.name === entry.name), next = withoutEmpty({ ...entries[at], ...entry });
      if (at < 0) entries.push(next); else entries[at] = next;
    }
    const kept = entries.filter((entry) => Object.keys(entry).length > 1);
    out.series = kept.length ? kept : undefined;
  }
  if (change.colors !== undefined) out.colors = chartColors(change.colors, document, parts);
  return out;
}

// The parts that hold something: null, undefined and an empty object remove a part.
const withoutEmpty = (parts) => Object.fromEntries(Object.entries(parts).filter(([, value]) => value !== null && value !== undefined && !(isObject(value) && !Object.keys(value).length)));
const filled = (parts) => Object.keys(parts).length ? parts : undefined;

// The parts of `bars`, `slices` or `pictogram` to write: `rules` holds a check per part, or false for a part the chart type cannot draw.
function formParts(parts, rules, field) {
  const next = {};
  for (const [key, valid] of Object.entries(rules)) {
    const value = parts[key];
    if (!valid || value === undefined || value === null) continue;
    if (!valid(value)) throw fail("invalid-chart-option", `${field}.${key} cannot be ${JSON.stringify(value)}.`, { [key]: value });
    // What the default already draws is not written.
    if (!(key === "radius" && value === 0) && !(key === "arrange" && value === "side-by-side") && !(key === "startAngle" && value % 360 === 0)) next[key] = value;
  }
  return Object.keys(next).length ? next : undefined;
}

// RR-96: the `chart.colors` list to write (undefined removes the field). A position left to the deck palette (null or "") is only
// expressible as the palette color itself, so a gap before a chosen color is filled with the accent slot (the palette's own color for
// the first six; later ones are its tints, written as that hex), and trailing gaps are dropped, which keeps the palette.
function chartColors(wanted, document, parts) {
  if (wanted === null) return undefined;
  if (!Array.isArray(wanted)) throw fail("invalid-chart-option", "colors is a list of colors by position, or null to remove it.", { colors: wanted });
  if (wanted.length > CHART_COLORS_MAX) throw fail("invalid-chart-option", `A chart takes at most ${CHART_COLORS_MAX} colors.`, { count: wanted.length });
  const entries = wanted.map((entry, index) => {
    if (entry === null || entry === undefined || entry === "") return undefined;
    if (!isColorRef(entry)) throw fail("invalid-chart-option", `Color ${index + 1} must be a hex color such as #7B241C, a scheme color such as accent3, or var:<id>.`, { index, color: entry });
    return /^#/.test(entry) ? entry.toUpperCase() : entry;
  });
  while (entries.length && entries[entries.length - 1] === undefined) entries.pop();
  if (!entries.length) return undefined;
  let palette;
  return entries.map((entry, index) => {
    if (entry !== undefined) return entry;
    if (index < CHART_COLOR_SLOTS.length) return CHART_COLOR_SLOTS[index];
    palette ??= paletteOf(document, parts);
    return palette[index];
  });
}

// The deck palette of the slide a chart is on (`chartSeriesPalette` of its resolved color scheme), for positions past the six accents.
function paletteOf(document, parts) {
  let scheme = {};
  try {
    const slide = parts[0] === "slides" ? Number(parts[1]) : 0;
    scheme = resolveSlideContext(document, Number.isInteger(slide) ? slide : 0, {}).resolved?.colorScheme ?? {};
  } catch { /* the engine default palette */ }
  return chartSeriesPalette(scheme);
}

/**
 * Prepare one validated patch for a change to the chart's options. `change` is
 * `{ alt?, decorative?, axisTitles?: { category?, value?, secondary? }, axisLimits?: { category?, value?, secondary? }, legend?, dataLabels?, highlight?, colors?, lineSeries?, secondaryAxis? }`: `alt` is the text alternative (trimmed; empty or `null`
 * removes it), `decorative: true` writes the empty alt (and wins over `alt`), `decorative: false` removes an empty alt; `axisTitles` entries are strings (empty removes a title), each `axisLimits` entry is `{ min?, max? }` with a number, or `null` for an end chosen from the data,
 * `legend` is `"default"` (remove the field), `"none"`, `"top"`, `"bottom"`, `"left"` or `"right"`, and `dataLabels` is
 * `true`, `false` (or `null`, which removes the field), or `{ content?, position?, separator? }` merged over the current labels, and
 * `highlight` is `null` (remove the field) or `{ series?, categories?, related?, color?, mutedColor?, relatedColor? }` (FR-20: the colors and the related names are kept unless the change
 * names them; `null` removes one): each list replaces that part (an empty list removes it, a name the
 * chart does not have is refused) and the other part is kept. On a combo chart (FA-15), `lineSeries` lists the series drawn as lines and
 * `secondaryAxis` the lines on the secondary value axis, by name; at least one series stays columns and at least one is a line; both are written into `chart.series`, the lines
 * only when they differ from the default (the last series) or use the secondary axis, and the secondary axis title goes when no series uses that axis.
 * `colors` (RR-96) is `null` (remove the field) or a list of colors by position (a hex color, a scheme color such as `accent3` that keeps following the deck, or
 * `var:<id>`; `null` or `""` leaves that position to the deck palette), at most 24; it replaces the whole list, and trailing positions left to the palette are dropped.
 * `bars` and `slices` (OPF 0.40) are `null` (remove the field) or parts merged over the chart's own: `{ width?, radius?, arrange? }` and
 * `{ hole?, startAngle?, pulled? }`, where `null` removes a part; `dataLabels` also takes `fontSize`, `color` and `chip`.
 * `pictogram` (OPF 0.40) is `null` or the parts `{ icon?, per?, total? }` in the same way: an icon name such as `lucide:user`, the value of one icon, the icons of a full row.
 * `quadrants` (OPF 0.40) is `null` or the parts `{ x?, y?, names? }`, and `comparisons` is `null` or the whole list of `{ from, to, series?, as?, label? }`.
 * `axes` (OPF 0.40) is `null` (removes the looks; titles and fixed ends stay) or the parts of each axis (`category`, `value`, `secondary`): `{ gridlines?, labels?, step?, scale?, line? }`; `series` is `null` or a list
 * of `{ name, stroke?, forecastFrom?, curve?, trendline?, marker?, fill?, opacity?, dataLabels? }`, each merged over the entry of that name. `null` removes a part.
 * Fields the chart type cannot show are never written. The document is not modified.
 */
export function prepareChartOptions(presentation, chartPath, change, options = {}) {
  const before = checkFormat(presentation);
  const { parts, chart } = chartAt(presentation, chartPath);
  const read = readChartOptions(chart, presentation, options);
  const wanted = desired(chart, change, read.fields, read.choices, read.state, presentation, parts);
  const patches = [];
  for (const [key, value] of Object.entries(wanted)) {
    const path = opfPathToJsonPointer([...parts, key]);
    const present = Object.hasOwn(chart, key);
    if (value === undefined) {
      if (present) patches.push({ op: "remove", path });
    } else if (!present) patches.push({ op: "add", path, value: structuredClone(value) });
    else if (!same(chart[key], value)) patches.push({ op: "replace", path, value: structuredClone(value) });
  }
  const next = checkedDocument(presentation, patches, before);
  return { action: "chart-options", chartPath, changed: patches.length > 0, patches, presentation: next };
}

function checkEditor(editor) {
  if (!editor || typeof editor.applyPatch !== "function" || typeof editor.subscribe !== "function") throw fail("invalid-editor", "Expected an editor session created by createEditorSession.");
}

/** Apply a chart option change to an editor session as one undoable edit. Returns the editor change. `meta.layer` (LH-100) is the chart layer core composed for the chart, as `readChartOptions` takes it; the rest of `meta` goes with the edit. */
export function setChartOptions(editor, chartPath, change, meta = {}) {
  checkEditor(editor);
  const { layer, ...rest } = meta;
  const prepared = prepareChartOptions(editor.presentation, chartPath, change, Object.hasOwn(meta, "layer") ? { layer } : {});
  const { presentation, patches, ...summary } = prepared;
  void presentation;
  if (!prepared.changed) return { ...summary, presentation: editor.presentation, patches: [], inversePatches: [], validation: editor.validation };
  const applied = editor.applyPatch(patches, { ...rest, source: rest.source ?? "chart-option", action: prepared.action, path: chartPath });
  return { ...applied, ...summary };
}
