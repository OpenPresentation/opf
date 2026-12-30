// The chart options panel (RR-35): axis titles, legend position and data labels for the selected chart, plus (FA-09) its alt text and
// (FA-14) which series and categories to highlight.
// It mounts into any host element over an editor session; every control commits one undoable change through
// `setChartOptions` (src/chart-options.js), the canvas redraws, and The panel shows only what
// the selected chart type can show (core's support table), and hides itself when no chart is selected. On a combo chart
// (FA-15) a "Series" group sets which series are lines and which lines use the secondary value axis, and a secondary axis
// title field appears while a line uses that axis. (RR-96) A "Colors" group sets the color of each series (or slice) from the deck's accent
// swatches or a hex color; a swatch writes the scheme slot, so the chart keeps following the deck.
import { CHART_LABEL_CONTENT, CHART_LEGEND_POSITIONS, parseChartPath, readChartOptions, setChartOptions } from "./chart-options.js";
import { readSchemeSlots } from "./color-slots.js";
import { isColorRef } from "./background-options.js";

const LEGEND_LABELS = { default: "Default", none: "None", top: "Top", bottom: "Bottom", left: "Left", right: "Right" };
const CONTENT_LABELS = { category: "Category", value: "Value", percent: "Percent" };
const POSITION_LABELS = { auto: "Automatic", center: "Center", "inside-end": "Inside end", "inside-base": "Inside base", "outside-end": "Outside end", above: "Above", below: "Below", left: "Left", right: "Right" };

const LINE_CHOICES = { "": "Automatic", none: "None", solid: "Solid", dot: "Dotted", dash: "Dashed" };
const MARKER_CHOICES = { "": "Automatic", none: "None", circle: "Circle", square: "Square", diamond: "Diamond" };
const TREND_CHOICES = { "": "None", linear: "Straight", exponential: "Exponential", logarithmic: "Logarithmic", polynomial: "Curved (polynomial)", power: "Power", "moving-average": "Moving average" };
const FIELD_NAMES = ["Top left", "Top right", "Bottom left", "Bottom right"];
const AXIS_NAMES = { value: "Value axis", category: "Category axis" };

let counter = 0;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

const optionsOf = (choices) => Object.entries(choices).map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
// A line or marker with parts of its own (a color, a width) keeps them when its name changes.
const nameOf = (value, key, absent) => typeof value === "string" ? value : value && typeof value === "object" ? value[key] ?? absent : "";
const renamed = (value, key, name) => value && typeof value === "object" ? name === "none" ? "none" : name ? { ...value, [key]: name } : null : name || null;
// A series' stroke is an object, or none.
const strokeNamed = (value, name) => name === "" || name === "none" ? name || null : { ...(value && typeof value === "object" ? value : {}), dash: name };

/**
 * Mount the panel in `host`. `getSelectedPath()` returns the selected OPF path (any path inside a chart selects it);
 * `onStatus(message)` receives a short message after each change. Returns `{ element, refresh, destroy }`;
 * call `refresh()` when the selection changes (the panel also refreshes on every editor change). `getGeometry(slideIndex)` (optional)
 * returns the slide's composition as the canvas drew it; without it the panel composes the slide through the session. LH-100: the
 * "Data labels" box reads the chart layer core composed, so it is checked on a small chart whose value labels are drawn by default.
 */
export function createChartOptionsPanel(host, { editor, getSelectedPath, getGeometry, onStatus = () => {} }) {
  const id = `opf-chart-options-${++counter}`;
  const root = document.createElement("section");
  root.className = "opf-chart-options";
  root.setAttribute("aria-label", "Chart options");
  root.hidden = true;
  root.innerHTML = `
    <h3 class="opf-co-title">Chart options</h3>
    <div class="opf-co-group" data-group="alt">
      <label class="opf-co-row"><span>Alt text</span><input type="text" id="${id}-alt" aria-label="Chart alt text" data-opf-chart-option="alt" autocomplete="off" placeholder="What the chart shows"></label>
      <label class="opf-co-row opf-co-check"><input type="checkbox" id="${id}-decorative" aria-label="Decorative chart" data-opf-chart-option="alt.decorative"><span>Decorative (no alt text)</span></label>
    </div>
    <div class="opf-co-group" data-group="axisTitles">
      <label class="opf-co-row" data-axis="category"><span>Category axis title</span><input type="text" id="${id}-category" aria-label="Category axis title" data-opf-chart-option="axisTitles.category" autocomplete="off"></label>
      <label class="opf-co-row" data-axis="value"><span>Value axis title</span><input type="text" id="${id}-value" aria-label="Value axis title" data-opf-chart-option="axisTitles.value" autocomplete="off"></label>
      <label class="opf-co-row" data-axis="secondary"><span>Secondary axis title</span><input type="text" id="${id}-secondary" aria-label="Secondary axis title" data-opf-chart-option="axisTitles.secondary" autocomplete="off"></label>
    </div>
    <div class="opf-co-group" data-group="axisLimits">
      <div class="opf-co-row" data-limits="category"><span>X axis from, to</span><span class="opf-co-ends"><input type="text" inputmode="decimal" id="${id}-category-min" aria-label="X axis from, to minimum" placeholder="Auto" data-opf-chart-option="axisLimits.category.min" autocomplete="off"><input type="text" inputmode="decimal" id="${id}-category-max" aria-label="X axis from, to maximum" placeholder="Auto" data-opf-chart-option="axisLimits.category.max" autocomplete="off"></span></div>
      <div class="opf-co-row" data-limits="value"><span>Value axis from, to</span><span class="opf-co-ends"><input type="text" inputmode="decimal" id="${id}-value-min" aria-label="Value axis from, to minimum" placeholder="Auto" data-opf-chart-option="axisLimits.value.min" autocomplete="off"><input type="text" inputmode="decimal" id="${id}-value-max" aria-label="Value axis from, to maximum" placeholder="Auto" data-opf-chart-option="axisLimits.value.max" autocomplete="off"></span></div>
      <div class="opf-co-row" data-limits="secondary"><span>Secondary axis from, to</span><span class="opf-co-ends"><input type="text" inputmode="decimal" id="${id}-secondary-min" aria-label="Secondary axis from, to minimum" placeholder="Auto" data-opf-chart-option="axisLimits.secondary.min" autocomplete="off"><input type="text" inputmode="decimal" id="${id}-secondary-max" aria-label="Secondary axis from, to maximum" placeholder="Auto" data-opf-chart-option="axisLimits.secondary.max" autocomplete="off"></span></div>
    </div>
    <fieldset class="opf-co-group opf-co-series" data-group="combo"><legend>Series</legend><div data-row="combo-series"></div></fieldset>
    <div class="opf-co-group" data-group="axes">${["value", "category"].map((axis) => `
      <fieldset class="opf-co-group" data-axis-look="${axis}"><legend>${AXIS_NAMES[axis]}</legend>
        <label class="opf-co-row"><span>Gridlines</span><select aria-label="${AXIS_NAMES[axis]} gridlines" data-opf-chart-option="axes.${axis}.gridlines">${optionsOf(LINE_CHOICES)}</select></label>
        <label class="opf-co-row opf-co-check"><input type="checkbox" aria-label="${AXIS_NAMES[axis]} labels" data-opf-chart-option="axes.${axis}.labels"><span>Show labels</span></label>
        <label class="opf-co-row"><span>Label size (pt)</span><input type="number" min="1" max="400" step="1" aria-label="${AXIS_NAMES[axis]} label size in points" data-opf-chart-option="axes.${axis}.labels.fontSize" placeholder="Automatic"></label>
        <label class="opf-co-row" data-row="axes.${axis}.step"><span>Step</span><input type="number" min="0" step="any" aria-label="${AXIS_NAMES[axis]} step" data-opf-chart-option="axes.${axis}.step" placeholder="Automatic"></label>
        <label class="opf-co-row opf-co-check" data-row="axes.${axis}.scale"><input type="checkbox" aria-label="${AXIS_NAMES[axis]} in powers of ten" data-opf-chart-option="axes.${axis}.scale"><span>Powers of ten (logarithmic)</span></label>
      </fieldset>`).join("")}
    </div>
    <fieldset class="opf-co-group" data-group="series"><legend>Series look</legend>
      <label class="opf-co-row"><span>Series</span><select id="${id}-series-pick" aria-label="Series to change" data-opf-chart-option="series.name"></select></label>
      <label class="opf-co-row" data-forms="line bar area bubble"><span data-row="series.stroke.name">Line</span><select id="${id}-series-line" aria-label="Line of the series" data-opf-chart-option="series.stroke">${optionsOf(LINE_CHOICES)}</select></label>
      <label class="opf-co-row" data-forms="line point"><span>Markers</span><select id="${id}-series-marker" aria-label="Markers of the series" data-opf-chart-option="series.marker">${optionsOf(MARKER_CHOICES)}</select></label>
      <label class="opf-co-row opf-co-check" data-forms="line"><input type="checkbox" id="${id}-series-smooth" aria-label="Smooth line" data-opf-chart-option="series.curve"><span>Smooth line</span></label>
      <label class="opf-co-row" data-row="series.trendline"><span>Trendline</span><select id="${id}-series-trendline" aria-label="Trendline of the series" data-opf-chart-option="series.trendline">${optionsOf(TREND_CHOICES)}</select></label>
      <label class="opf-co-row" data-forms="line bar"><span>Forecast from</span><select id="${id}-series-forecast" aria-label="First forecast category of the series" data-opf-chart-option="series.forecastFrom"></select></label>
    </fieldset>
    <div class="opf-co-group" data-group="bars">
      <label class="opf-co-row" data-row="bars.width"><span>Bar width (%)</span><input type="number" min="1" max="100" step="1" id="${id}-bar-width" aria-label="Bar width in percent" data-opf-chart-option="bars.width" placeholder="Automatic"></label>
      <label class="opf-co-row" data-row="bars.radius"><span>Rounded corners</span><input type="number" min="0" max="1000" step="1" id="${id}-bar-radius" aria-label="Corner radius of the bars" data-opf-chart-option="bars.radius" placeholder="0"></label>
      <label class="opf-co-row opf-co-check" data-row="bars.arrange"><input type="checkbox" id="${id}-bar-stacked" aria-label="Stack the columns" data-opf-chart-option="bars.arrange"><span>Stack the columns</span></label>
    </div>
    <div class="opf-co-group" data-group="slices">
      <label class="opf-co-row" data-row="slices.hole"><span>Hole size (%)</span><input type="number" min="10" max="90" step="1" id="${id}-hole" aria-label="Hole size in percent" data-opf-chart-option="slices.hole" placeholder="50"></label>
      <label class="opf-co-row"><span>First slice at (degrees)</span><input type="number" min="0" max="360" step="1" id="${id}-angle" aria-label="Angle of the first slice" data-opf-chart-option="slices.startAngle" placeholder="0"></label>
      <fieldset class="opf-co-content" data-row="slices.pulled"><legend>Pulled out</legend><div data-choices="pulled"></div></fieldset>
    </div>
    <div class="opf-co-group" data-group="pictogram">
      <label class="opf-co-row"><span>Icon</span><input type="text" id="${id}-icon" aria-label="Icon of the chart" data-opf-chart-option="pictogram.icon" autocomplete="off" placeholder="A circle, or a name such as lucide:user"></label>
      <label class="opf-co-row"><span>One icon stands for</span><input type="number" min="0" step="any" id="${id}-per" aria-label="Value of one icon" data-opf-chart-option="pictogram.per" placeholder="Automatic"></label>
      <label class="opf-co-row"><span>Icons in a full row</span><input type="number" min="1" max="100" step="1" id="${id}-total" aria-label="Icons in a full row" data-opf-chart-option="pictogram.total" placeholder="None"></label>
    </div>
    <fieldset class="opf-co-group" data-group="quadrants"><legend>Four fields</legend>
      <label class="opf-co-row opf-co-check"><input type="checkbox" id="${id}-quadrants" aria-label="Divide the chart into four fields" data-opf-chart-option="quadrants.on"><span>Divide into four fields</span></label>
      <div data-row="quadrants">
        <label class="opf-co-row"><span>Upright line at</span><input type="number" step="any" aria-label="Upright line at" data-opf-chart-option="quadrants.x" placeholder="Middle"></label>
        <label class="opf-co-row"><span>Level line at</span><input type="number" step="any" aria-label="Level line at" data-opf-chart-option="quadrants.y" placeholder="Middle"></label>
        ${FIELD_NAMES.map((name, index) => `<label class="opf-co-row"><span>${name}</span><input type="text" aria-label="Name of the ${name.toLowerCase()} field" data-opf-chart-option="quadrants.names" data-index="${index}" autocomplete="off"></label>`).join("\n        ")}
      </div>
    </fieldset>
    <fieldset class="opf-co-group" data-group="comparisons"><legend>Change between two categories</legend>
      <label class="opf-co-row"><span>From</span><select aria-label="Change from" data-opf-chart-option="comparisons.from"></select></label>
      <label class="opf-co-row"><span>To</span><select aria-label="Change to" data-opf-chart-option="comparisons.to"></select></label>
      <label class="opf-co-row" data-row="comparisons.series"><span>Of</span><select aria-label="Series of the change" data-opf-chart-option="comparisons.series"></select></label>
      <label class="opf-co-row"><span>Shown as</span><select aria-label="Change shown as" data-opf-chart-option="comparisons.as"><option value="percentage">Percent (+63%)</option><option value="difference">Difference (+20)</option></select></label>
      <label class="opf-co-row"><span>Own text</span><input type="text" aria-label="Own text of the change" data-opf-chart-option="comparisons.label" autocomplete="off" placeholder="Computed"></label>
    </fieldset>
    <div class="opf-co-group" data-group="legend">
      <label class="opf-co-row"><span>Legend</span><select id="${id}-legend" aria-label="Legend" data-opf-chart-option="legend">${CHART_LEGEND_POSITIONS.map((value) => `<option value="${value}">${LEGEND_LABELS[value]}</option>`).join("")}</select></label>
    </div>
    <div class="opf-co-group" data-group="dataLabels">
      <label class="opf-co-row opf-co-check"><input type="checkbox" id="${id}-labels" aria-label="Data labels" data-opf-chart-option="dataLabels.on"><span>Data labels</span></label>
      <fieldset class="opf-co-content"><legend>Label shows</legend>${CHART_LABEL_CONTENT.map((part) => `<label class="opf-co-check"><input type="checkbox" value="${part}" aria-label="Label shows ${CONTENT_LABELS[part].toLowerCase()}" data-opf-chart-option="dataLabels.content.${part}"><span>${CONTENT_LABELS[part]}</span></label>`).join("")}</fieldset>
      <label class="opf-co-row" data-row="position"><span>Label position</span><select id="${id}-position" aria-label="Label position" data-opf-chart-option="dataLabels.position"></select></label>
      <label class="opf-co-row" data-row="separator"><span>Separator</span><input type="text" id="${id}-separator" aria-label="Label separator" data-opf-chart-option="dataLabels.separator" autocomplete="off"></label>
      <div data-row="labelStyle">
        <label class="opf-co-row"><span>Label size (pt)</span><input type="number" min="1" max="400" step="1" id="${id}-label-size" aria-label="Label size in points" data-opf-chart-option="dataLabels.fontSize" placeholder="Automatic"></label>
        <label class="opf-co-row"><span>Label color</span><input type="text" id="${id}-label-color" aria-label="Label text color" data-opf-chart-option="dataLabels.color" autocomplete="off" placeholder="#RRGGBB or accent3"></label>
        <label class="opf-co-row"><span>Label box</span><input type="text" id="${id}-label-chip" aria-label="Color of the box behind the labels" data-opf-chart-option="dataLabels.chip" autocomplete="off" placeholder="None"></label>
      </div>
    </div>
    <fieldset class="opf-co-group opf-co-colors" data-group="colors"><legend>Colors</legend><div data-row="colors"></div><button type="button" class="opf-co-reset" data-opf-chart-option="colors.reset" aria-label="Reset chart colors to the deck palette">Reset to deck palette</button></fieldset>
    <div class="opf-co-group" data-group="highlight">
      <fieldset class="opf-co-highlight" data-part="series"><legend>Highlight series</legend><div class="opf-co-choices" data-choices="series"></div></fieldset>
      <fieldset class="opf-co-highlight" data-part="categories"><legend>Highlight categories</legend><div class="opf-co-choices" data-choices="categories"></div></fieldset>
    </div>`;
  host.append(root);
  const $ = (selector) => root.querySelector(selector);
  const fields = {
    alt: $(`#${id}-alt`), decorative: $(`#${id}-decorative`), category: $(`#${id}-category`), value: $(`#${id}-value`), secondary: $(`#${id}-secondary`), legend: $(`#${id}-legend`), labels: $(`#${id}-labels`),
    barWidth: $(`#${id}-bar-width`), barRadius: $(`#${id}-bar-radius`), barStacked: $(`#${id}-bar-stacked`), hole: $(`#${id}-hole`), angle: $(`#${id}-angle`), pulled: $("[data-choices='pulled']"),
    axes: $("[data-group='axes']"), pick: $(`#${id}-series-pick`), line: $(`#${id}-series-line`), marker: $(`#${id}-series-marker`), smooth: $(`#${id}-series-smooth`), trendline: $(`#${id}-series-trendline`), forecast: $(`#${id}-series-forecast`),
    quadrants: $("[data-group='quadrants']"), comparisons: $("[data-group='comparisons']"),
    icon: $(`#${id}-icon`), per: $(`#${id}-per`), total: $(`#${id}-total`),
    labelSize: $(`#${id}-label-size`), labelColor: $(`#${id}-label-color`), labelChip: $(`#${id}-label-chip`),
    series: $("[data-row='combo-series']"), colors: $("[data-row='colors']"), colorsReset: $("[data-opf-chart-option='colors.reset']"),
    position: $(`#${id}-position`), separator: $(`#${id}-separator`), contents: [...root.querySelectorAll("[data-opf-chart-option^='dataLabels.content.']")],
    highlight: { series: $("[data-choices='series']"), categories: $("[data-choices='categories']") },
  };
  const limitFields = Object.fromEntries(["category", "value", "secondary"].map((axis) => [axis, { min: $(`#${id}-${axis}-min`), max: $(`#${id}-${axis}-max`) }]));
  let chartPath;
  let colorState = { entries: [], count: 0 };

  // LH-100: `{ layer }` of the chart as composed on its slide (the layer is undefined when core gave it none), or `{}` when the slide
  // cannot be composed here, which reads core's small-chart rule on the data alone.
  function layerOptions(path) {
    const slideIndex = Number(/^slides\.(\d+)\./.exec(path)?.[1]);
    if (!Number.isInteger(slideIndex)) return {};
    try {
      const geometry = getGeometry ? getGeometry(slideIndex) : editor.composeSlide?.(slideIndex);
      const item = geometry?.items?.find((entry) => entry.field === "chart" && entry.path === path);
      return item ? { layer: item.chart?.layer } : {};
    } catch {
      return {};
    }
  }

  function refresh() {
    const path = parseChartPath(getSelectedPath?.() ?? "");
    let chart;
    try { chart = path ? editor.get(path) : undefined; } catch { chart = undefined; }
    if (!path || !chart || typeof chart !== "object" || typeof chart.type !== "string") {
      root.hidden = true;
      chartPath = undefined;
      return;
    }
    chartPath = path;
    const { fields: support, state, choices, combo, colors, forms } = readChartOptions(chart, editor.presentation, layerOptions(path));
    root.hidden = false;
    const setValue = (input, value) => { if (input !== document.activeElement && input.value !== value) input.value = value; };
    setValue(fields.alt, state.alt);
    fields.decorative.checked = state.decorative;
    fields.alt.disabled = state.decorative;
    const secondaryInUse = Boolean(combo?.series.some((entry) => entry.axis === "secondary"));
    for (const axis of ["category", "value", "secondary"]) {
      $(`[data-axis="${axis}"]`).hidden = !support.axisTitles[axis] || (axis === "secondary" && !secondaryInUse);
      setValue(fields[axis], state.axisTitles[axis]);
      $(`[data-limits="${axis}"]`).hidden = !support.axisLimits[axis] || (axis === "secondary" && !secondaryInUse);
      for (const end of ["min", "max"]) setValue(limitFields[axis][end], state.axisLimits[axis][end] === null ? "" : String(state.axisLimits[axis][end]));
    }
    // FA-15: one row per plotted series of a combo chart: "Line" and, for a line, "Secondary axis".
    $("[data-group='combo']").hidden = !combo;
    const series = combo?.series ?? [];
    const signature = JSON.stringify(series.map((entry) => entry.name));
    if (fields.series.dataset.series !== signature) {
      fields.series.innerHTML = series.map((entry, index) => `<div class="opf-co-row opf-co-series-row" data-series="${index}"><span>${escapeHtml(entry.name)}</span>` +
        `<label class="opf-co-check"><input type="checkbox" data-opf-chart-option="line" value="${escapeHtml(entry.name)}" aria-label="${escapeHtml(entry.name)} as a line"><span>Line</span></label>` +
        `<label class="opf-co-check"><input type="checkbox" data-opf-chart-option="secondaryAxis" value="${escapeHtml(entry.name)}" aria-label="${escapeHtml(entry.name)} on the secondary axis"><span>Secondary axis</span></label></div>`).join("");
      fields.series.dataset.series = signature;
    }
    series.forEach((entry, index) => {
      const row = fields.series.querySelector(`[data-series="${index}"]`);
      const line = row.querySelector("[data-opf-chart-option='line']"), secondary = row.querySelector("[data-opf-chart-option='secondaryAxis']");
      line.checked = entry.role === "line";
      secondary.checked = entry.axis === "secondary";
      secondary.disabled = entry.role !== "line";
    });
    $("[data-group='axisTitles']").hidden = !support.axisTitles.category && !support.axisTitles.value;
    $("[data-group='axisLimits']").hidden = !Object.values(support.axisLimits).some(Boolean);
    $("[data-group='legend']").hidden = !support.legend;
    fields.legend.value = state.legend;
    $("[data-group='dataLabels']").hidden = !support.dataLabels.supported;
    fields.labels.checked = state.dataLabels.on;
    const off = !state.dataLabels.on;
    for (const input of fields.contents) {
      input.closest("label").hidden = !support.dataLabels.content.includes(input.value);
      input.checked = state.dataLabels.content.includes(input.value);
      input.disabled = off;
    }
    const positions = ["auto", ...support.dataLabels.positions];
    $("[data-row='position']").hidden = support.dataLabels.positions.length === 0;
    if (fields.position.dataset.options !== positions.join()) {
      fields.position.innerHTML = positions.map((value) => `<option value="${value}">${POSITION_LABELS[value]}</option>`).join("");
      fields.position.dataset.options = positions.join();
    }
    fields.position.value = positions.includes(state.dataLabels.position) ? state.dataLabels.position : "auto";
    fields.position.disabled = off;
    setValue(fields.separator, state.dataLabels.separator);
    fields.separator.disabled = off || state.dataLabels.content.length < 2;
    $("[data-row='separator']").hidden = support.dataLabels.content.length < 2;
    // OPF 0.40: the labels' own size, color and box, and the form of the bars and slices.
    $("[data-row='labelStyle']").hidden = !support.labelStyle;
    for (const [input, value] of [[fields.labelSize, state.dataLabels.fontSize], [fields.labelColor, state.dataLabels.color], [fields.labelChip, state.dataLabels.chip]]) {
      setValue(input, value === undefined ? "" : String(value));
      input.disabled = off;
    }
    const percent = (value) => value === undefined ? "" : String(Math.round(value * 100));
    for (const part of ["width", "radius", "arrange"]) $(`[data-row='bars.${part}']`).hidden = !support.bars[part];
    $("[data-group='bars']").hidden = !support.bars.width && !support.bars.radius && !support.bars.arrange;
    setValue(fields.barWidth, percent(state.bars.width));
    setValue(fields.barRadius, state.bars.radius === undefined ? "" : String(state.bars.radius));
    fields.barStacked.checked = state.bars.arrange === "stacked";
    fields.barRadius.disabled = state.bars.arrange === "stacked";
    $("[data-group='slices']").hidden = !support.slices.supported;
    $("[data-row='slices.hole']").hidden = !support.slices.hole;
    setValue(fields.hole, percent(state.slices.hole));
    setValue(fields.angle, state.slices.startAngle === undefined ? "" : String(state.slices.startAngle));
    $("[data-group='pictogram']").hidden = !support.pictogram;
    setValue(fields.icon, state.pictogram.icon ?? "");
    for (const part of ["per", "total"]) setValue(fields[part], state.pictogram[part] === undefined ? "" : String(state.pictogram[part]));
    refreshOverlays(support, state, choices);
    refreshLooks(support, state, choices, forms ?? {});
    // Only a lone ring has slices to pull out.
    const slices = support.slices.supported && choices.series.length < 2 ? choices.categories : [];
    $("[data-row='slices.pulled']").hidden = slices.length === 0;
    if (fields.pulled.dataset.options !== JSON.stringify(slices)) {
      fields.pulled.innerHTML = slices.map((name) => `<label class="opf-co-check"><input type="checkbox" data-opf-chart-option="slices.pulled" value="${escapeHtml(name)}" aria-label="Pull out ${escapeHtml(name)}"><span>${escapeHtml(name)}</span></label>`).join("");
      fields.pulled.dataset.options = JSON.stringify(slices);
    }
    for (const input of fields.pulled.querySelectorAll("input")) input.checked = state.slices.pulled.includes(input.value);
    // Highlight: one checkbox per plotted series and per category label the chart type can highlight.
    for (const part of ["series", "categories"]) {
      const offered = support.highlight[part] && choices[part].length > 0;
      $(`[data-part='${part}']`).hidden = !offered;
      const list = fields.highlight[part];
      if (!offered) continue;
      if (list.dataset.options !== JSON.stringify(choices[part])) {
        list.replaceChildren(...choices[part].map((name) => {
          const label = document.createElement("label");
          label.className = "opf-co-check";
          const input = document.createElement("input");
          input.type = "checkbox";
          input.value = name;
          input.setAttribute("aria-label", `Highlight ${part === "series" ? "series" : "category"} ${name}`);
          input.setAttribute("data-opf-chart-option", `highlight.${part}`);
          const text = document.createElement("span");
          text.textContent = name;
          label.append(input, text);
          return label;
        }));
        list.dataset.options = JSON.stringify(choices[part]);
      }
      for (const input of list.querySelectorAll("input")) input.checked = state.highlight[part].includes(input.value);
    }
    $("[data-group='highlight']").hidden = $("[data-part='series']").hidden && $("[data-part='categories']").hidden;
    refreshColors(colors, state.colors, chartPath);
  }

  // OPF 0.40: the four fields of a scatter or bubble chart, and the first change the chart states (any others stay as they are).
  let changes = [];
  const quadrant = (part) => [...fields.quadrants.querySelectorAll(`[data-opf-chart-option='quadrants.${part}']`)];
  const comparison = (part) => fields.comparisons.querySelector(`[data-opf-chart-option='comparisons.${part}']`);
  function refreshOverlays(support, state, choices) {
    const put = (input, value) => { if (input !== document.activeElement) input.value = value ?? ""; };
    fields.quadrants.hidden = !support.quadrants;
    quadrant("on")[0].checked = state.quadrants !== undefined;
    $("[data-row='quadrants']").hidden = state.quadrants === undefined;
    for (const part of ["x", "y"]) put(quadrant(part)[0], state.quadrants?.[part]);
    quadrant("names").forEach((input, index) => put(input, state.quadrants?.names?.[index]));
    changes = state.comparisons;
    fields.comparisons.hidden = !support.comparisons || choices.categories.length < 2;
    const fill = (select, names, first) => {
      if (select.dataset.options === JSON.stringify(names)) return;
      select.innerHTML = `<option value="">${first}</option>${names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("")}`;
      select.dataset.options = JSON.stringify(names);
    };
    fill(comparison("from"), choices.categories, "None");
    fill(comparison("to"), choices.categories, "None");
    fill(comparison("series"), choices.series, "Automatic");
    $("[data-row='comparisons.series']").hidden = choices.series.length < 2;
    // A change half chosen keeps what is chosen until its other end is.
    if (changes.length) for (const part of ["from", "to"]) comparison(part).value = changes[0][part];
    for (const part of ["series", "label"]) put(comparison(part), changes[0]?.[part]);
    comparison("as").value = changes[0]?.as ?? "percentage";
    for (const part of ["series", "as", "label"]) comparison(part).disabled = changes.length === 0;
  }
  function commitChange() {
    const [from, to] = ["from", "to"].map((part) => comparison(part).value);
    if (!from || !to || from === to) {
      if (changes.length && (!from || !to)) commit({ comparisons: changes.slice(1) }, "Removed the change.");
      else if (from && from === to) onStatus("Choose two different categories.");
      return;
    }
    const as = comparison("as").value;
    commit({ comparisons: [{ from, to, series: comparison("series").value || null, as: as === "difference" ? as : null, label: comparison("label").value.trim() || null }, ...changes.slice(1)] }, `The chart states the change from ${from} to ${to}.`);
  }

  // OPF 0.40: the look of the two axes, and of the series picked in the list.
  let looks = { axes: {}, series: [] };
  function refreshLooks(support, state, choices, forms) {
    looks = state;
    fields.axes.hidden = !support.axes.value;
    for (const axis of ["value", "category"]) {
      const own = state.axes[axis] ?? {}, field = (part) => fields.axes.querySelector(`[data-opf-chart-option='axes.${axis}.${part}']`);
      field("gridlines").value = Object.hasOwn(LINE_CHOICES, nameOf(own.gridlines, "dash", "solid")) ? nameOf(own.gridlines, "dash", "solid") : "dash";
      field("labels").checked = own.labels !== "none";
      const size = field("labels.fontSize"), step = field("step");
      if (size !== document.activeElement) size.value = own.labels?.fontSize ?? "";
      size.disabled = own.labels === "none";
      if (step !== document.activeElement) step.value = own.step ?? "";
      field("scale").checked = own.scale === "log";
      step.disabled = support.axes.log[axis] && own.scale === "log";
      $(`[data-row='axes.${axis}.scale']`).hidden = !support.axes.log[axis];
      $(`[data-row='axes.${axis}.step']`).hidden = axis === "category" && !support.axes.categoryStep;
    }
    const named = support.series ? choices.series : [];
    $("[data-group='series']").hidden = named.length === 0;
    const fill = (select, names, first = "") => {
      const signature = JSON.stringify(names);
      if (select.dataset.options === signature) return;
      const was = select.value;
      select.innerHTML = first + names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("");
      select.dataset.options = signature;
      if (names.includes(was)) select.value = was;
    };
    fill(fields.pick, named);
    // The first category cannot start a forecast: nothing would come before it.
    fill(fields.forecast, choices.categories.slice(1), '<option value="">None</option>');
    $("[data-row='series.trendline']").hidden = !support.trendline;
    refreshSeries(forms);
  }
  let formsNow = {};
  function refreshSeries(forms = formsNow) {
    formsNow = forms;
    const own = looks.series.find((entry) => entry.name === fields.pick.value) ?? {}, form = forms[fields.pick.value];
    for (const row of root.querySelectorAll("[data-group='series'] [data-forms]")) row.hidden = !row.dataset.forms.split(" ").includes(form);
    $("[data-row='series.stroke.name']").textContent = form === "line" ? "Line" : "Outline";
    const line = nameOf(own.stroke, "dash", "solid"), marker = nameOf(own.marker, "shape", "circle");
    fields.line.value = Object.hasOwn(LINE_CHOICES, line) ? line : "dash";
    fields.marker.value = marker;
    fields.smooth.checked = own.curve === "smooth";
    fields.trendline.value = nameOf(own.trendline, "type", "");
    fields.forecast.value = own.forecastFrom ?? "";
  }

  // RR-96: one row per position of `chart.colors`: the deck's accent swatches, a "Default" choice and a hex field. The swatches are the
  // deck's own colors (the resolved scheme of the chart's slide), and choosing one writes its slot name.
  function refreshColors(positions, entries, path) {
    colorState = { entries, count: positions.labels.length };
    const slide = Number(/^slides\.(\d+)/.exec(path)?.[1] ?? 0);
    const slots = readSchemeSlots(editor.presentation, { slideIndex: slide, catalogs: editor.catalogs });
    const signature = JSON.stringify([positions.labels, positions.slots.map((slot) => slots[slot] ?? ""), entries]);
    $("[data-group='colors']").hidden = positions.labels.length === 0;
    fields.colorsReset.hidden = entries.length === 0;
    if (fields.colors.dataset.signature === signature) return;
    fields.colors.dataset.signature = signature;
    fields.colors.replaceChildren(...positions.labels.map((name, index) => {
      const entry = entries[index] ?? "";
      const row = document.createElement("div");
      row.className = "opf-co-row opf-co-color-row";
      row.dataset.position = String(index);
      const label = document.createElement("span");
      label.textContent = name;
      const group = document.createElement("span");
      group.className = "opf-co-swatches";
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", `${name} color`);
      const choose = (value, text, color) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "opf-co-swatch";
        button.dataset.opfChartOption = "colors.choose";
        button.dataset.color = value;
        button.setAttribute("aria-label", `${name}: ${text}`);
        button.setAttribute("aria-pressed", String(entry === value));
        if (color) button.style.background = color;
        else button.textContent = "Default";
        return button;
      };
      group.append(choose("", "deck palette", undefined), ...positions.slots.map((slot, k) => choose(slot, `accent ${k + 1}`, slots[slot])));
      const hex = document.createElement("input");
      hex.type = "text";
      hex.className = "opf-co-hex";
      hex.dataset.opfChartOption = "colors.hex";
      hex.setAttribute("aria-label", `${name} hex color`);
      hex.placeholder = "#RRGGBB";
      hex.autocomplete = "off";
      hex.value = entry && !positions.slots.includes(entry) ? entry : "";
      row.append(label, group, hex);
      return row;
    }));
  }

  // The `colors` list with position `index` set to `value` ("" leaves it to the deck palette); other positions keep what the chart has.
  function colorsWith(index, value) {
    const next = Array.from({ length: Math.max(colorState.entries.length, index + 1) }, (_, k) => colorState.entries[k] ?? null);
    next[index] = value || null;
    return next;
  }

  function commit(change, message) {
    if (!chartPath) return;
    try {
      const result = setChartOptions(editor, chartPath, change, { source: "chart-options-panel", ...layerOptions(chartPath) });
      if (result.changed) onStatus(message);
    } catch (error) {
      onStatus(error?.message ?? String(error));
    }
    refresh();
  }

  // The number in a field, in parts of `whole`; null for an empty one, which removes the setting.
  const numberOf = (input, whole = 1) => input.value.trim() === "" ? null : Number(input.value) / whole;
  const seriesLook = () => looks.series.find((entry) => entry.name === fields.pick.value) ?? {};
  const commitSeries = (parts, message) => commit({ series: [{ name: fields.pick.value, ...parts }] }, message);
  const checkedNames = (part) => [...fields.highlight[part].querySelectorAll("input:checked")].map((input) => input.value);
  const selectedContent = () => fields.contents.filter((input) => input.checked && !input.closest("label").hidden).map((input) => input.value);
  const listeners = [
    [fields.alt, "change", () => commit({ alt: fields.alt.value }, "Changed the chart's alt text.")],
    [fields.decorative, "change", () => commit({ decorative: fields.decorative.checked }, fields.decorative.checked ? "Marked the chart decorative." : "The chart is no longer decorative.")],
    [fields.category, "change", () => commit({ axisTitles: { category: fields.category.value } }, "Changed the category axis title.")],
    [fields.value, "change", () => commit({ axisTitles: { value: fields.value.value } }, "Changed the value axis title.")],
    [fields.secondary, "change", () => commit({ axisTitles: { secondary: fields.secondary.value } }, "Changed the secondary axis title.")],
    ...Object.entries(limitFields).flatMap(([axis, ends]) => Object.entries(ends).map(([end, input]) => [input, "change", () => {
      const text = input.value.trim(), value = text === "" ? null : Number(text);
      if (value !== null && !Number.isFinite(value)) { onStatus("Use a plain number, or leave it empty."); refresh(); return; }
      commit({ axisLimits: { [axis]: { [end]: value } } }, value === null ? "The axis follows the data." : `Set where the axis ${end === "min" ? "starts" : "ends"}.`);
    }])),
    [fields.series, "change", () => {
      const checked = (option) => [...fields.series.querySelectorAll(`[data-opf-chart-option='${option}']`)].filter((input) => input.checked).map((input) => input.value);
      const line = checked("line");
      commit({ lineSeries: line, secondaryAxis: checked("secondaryAxis").filter((name) => line.includes(name)) }, "Changed which series are lines.");
    }],
    [fields.legend, "change", () => commit({ legend: fields.legend.value }, "Changed the legend.")],
    [fields.labels, "change", () => commit({ dataLabels: fields.labels.checked ? "all" : "none" }, fields.labels.checked ? "Showing data labels." : "Hid the data labels.")],
    [fields.position, "change", () => commit({ dataLabels: { position: fields.position.value } }, "Moved the data labels.")],
    [fields.separator, "change", () => commit({ dataLabels: { separator: fields.separator.value } }, "Changed the label separator.")],
    [fields.axes, "change", (event) => {
      const [, axis, ...rest] = (event.target.dataset.opfChartOption ?? "").split("."), part = rest.join("."), own = looks.axes[axis] ?? {};
      if (part === "gridlines") commit({ axes: { [axis]: { gridlines: renamed(own.gridlines, "dash", event.target.value) } } }, "Changed the gridlines.");
      else if (part === "labels") commit({ axes: { [axis]: { labels: event.target.checked ? null : "none" } } }, event.target.checked ? "Showing the axis labels." : "Hid the axis labels.");
      else if (part === "labels.fontSize") {
        const { fontSize: _size, ...labels } = typeof own.labels === "object" ? own.labels : {}, size = numberOf(event.target);
        commit({ axes: { [axis]: { labels: size === null ? labels : { ...labels, fontSize: size } } } }, "Changed the size of the axis labels.");
      } else if (part === "step") commit({ axes: { [axis]: { step: numberOf(event.target) } } }, "Changed the step of the axis.");
      else if (part === "scale") commit({ axes: { [axis]: { scale: event.target.checked ? "log" : null } } }, event.target.checked ? "The axis counts in powers of ten." : "The axis counts in equal steps.");
    }],
    [fields.pick, "change", () => refreshSeries()],
    [fields.line, "change", () => commitSeries({ stroke: strokeNamed(seriesLook().stroke, fields.line.value) }, "Changed the line of a series.")],
    [fields.marker, "change", () => commitSeries({ marker: renamed(seriesLook().marker, "shape", fields.marker.value) }, "Changed the markers of a series.")],
    [fields.smooth, "change", () => commitSeries({ curve: fields.smooth.checked ? "smooth" : null }, fields.smooth.checked ? "Smoothed the line." : "Straightened the line.")],
    [fields.trendline, "change", () => commitSeries({ trendline: renamed(seriesLook().trendline, "type", fields.trendline.value || null) }, fields.trendline.value ? "Added a trendline." : "Removed the trendline.")],
    [fields.forecast, "change", () => commitSeries({ forecastFrom: fields.forecast.value || null }, fields.forecast.value ? "Marked the forecast." : "Removed the forecast.")],
    [fields.barWidth, "change", () => commit({ bars: { width: numberOf(fields.barWidth, 100) } }, "Changed the width of the bars.")],
    [fields.barRadius, "change", () => commit({ bars: { radius: numberOf(fields.barRadius) } }, "Changed the corners of the bars.")],
    [fields.barStacked, "change", () => commit({ bars: { arrange: fields.barStacked.checked ? "stacked" : null } }, fields.barStacked.checked ? "Stacked the columns." : "Set the columns side by side.")],
    [fields.hole, "change", () => commit({ slices: { hole: numberOf(fields.hole, 100) } }, "Changed the size of the hole.")],
    [fields.angle, "change", () => commit({ slices: { startAngle: numberOf(fields.angle) } }, "Turned the chart.")],
    [fields.quadrants, "change", (event) => {
      const part = event.target.dataset.opfChartOption?.slice("quadrants.".length);
      if (part === "on") commit({ quadrants: event.target.checked ? {} : null }, event.target.checked ? "Divided the chart into four fields." : "Removed the four fields.");
      else if (part === "names") commit({ quadrants: { names: quadrant("names").map((input) => input.value.trim()) } }, "Changed the name of a field.");
      else commit({ quadrants: { [part]: numberOf(event.target) } }, "Moved a line of the four fields.");
    }],
    [fields.comparisons, "change", commitChange],
    [fields.icon, "change", () => commit({ pictogram: { icon: fields.icon.value.trim() || null } }, "Changed the icon.")],
    [fields.per, "change", () => commit({ pictogram: { per: numberOf(fields.per) } }, "Changed what one icon stands for.")],
    [fields.total, "change", () => commit({ pictogram: { total: numberOf(fields.total) } }, "Changed the icons in a full row.")],
    [fields.pulled, "change", () => commit({ slices: { pulled: [...fields.pulled.querySelectorAll("input:checked")].map((input) => input.value) } }, "Changed which slices are pulled out.")],
    [fields.labelSize, "change", () => commit({ dataLabels: { fontSize: numberOf(fields.labelSize) } }, "Changed the size of the data labels.")],
    [fields.labelColor, "change", () => commit({ dataLabels: { color: fields.labelColor.value.trim() || null } }, "Changed the color of the data labels.")],
    [fields.labelChip, "change", () => commit({ dataLabels: { chip: fields.labelChip.value.trim() || null } }, "Changed the box behind the data labels.")],
    [fields.colors, "click", (event) => {
      const button = event.target.closest?.("[data-opf-chart-option='colors.choose']");
      if (!button) return;
      const index = Number(button.closest("[data-position]").dataset.position);
      commit({ colors: colorsWith(index, button.dataset.color) }, button.dataset.color ? "Changed a chart color." : "Returned a chart color to the deck palette.");
    }],
    [fields.colors, "change", (event) => {
      const input = event.target.closest?.("[data-opf-chart-option='colors.hex']");
      if (!input) return;
      const index = Number(input.closest("[data-position]").dataset.position);
      const value = input.value.trim();
      if (value && !isColorRef(value)) { onStatus("Use a hex color such as #7B241C."); refresh(); return; }
      commit({ colors: colorsWith(index, value) }, "Changed a chart color.");
    }],
    [fields.colorsReset, "click", () => commit({ colors: null }, "Returned the chart colors to the deck palette.")],
    ...["series", "categories"].map((part) => [fields.highlight[part], "change", () => {
      const names = checkedNames(part);
      commit({ highlight: { [part]: names } }, names.length ? `Highlighted ${names.join(", ")}.` : `Cleared the ${part} highlight.`);
    }]),
    ...fields.contents.map((input) => [input, "change", () => {
      const content = selectedContent();
      // A label always shows something: unticking the last part keeps it.
      if (!content.length) { input.checked = true; return; }
      commit({ dataLabels: { content } }, "Changed what the data labels show.");
    }]),
  ];
  for (const [element, type, handler] of listeners) element.addEventListener(type, handler);
  const unsubscribe = editor.subscribe?.(refresh);
  refresh();
  return {
    element: root,
    refresh,
    destroy() {
      for (const [element, type, handler] of listeners) element.removeEventListener(type, handler);
      if (typeof unsubscribe === "function") unsubscribe();
      root.remove();
    },
  };
}
