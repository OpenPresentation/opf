// OPF 0.40: the look of a chart's axes (`chart.axes`) and of its single series (`chart.series`) in the preview. Core resolves both
// (chartAxisStyle, chartSeriesStyles); this module turns them into SVG marks. The PPTX export writes the same lines, markers and sizes.
import { CHART_AXIS_LINE_WIDTH, CHART_MARKER_SIZE, CHART_SERIES_LINE_WIDTH, CHART_SERIES_OUTLINE_WIDTH, chartAxisFontPx, chartAxisStyle, chartSeriesStyles } from "@openpresentation/opf/composition";
import { chartTextRef, labelStyleOf } from "./chart-options.js";
import { PRESET_DASHES } from "./shapes.js";

/** Resolves the chart's axis and series looks onto its context: `c.axisStyles`, `c.seriesStyles` (by series index). */
export function resolveChartStyle(c, categories) {
  const chart = c.item.value;
  c.axisStyles = Object.fromEntries(["category", "value", "secondary"].map((axis) => [axis, chartAxisStyle(chart, axis)]));
  c.seriesStyles = chartSeriesStyles(chart, c.columns.slice(c.hasX ? 2 : 1).map((name) => c.label(name)), categories);
}

const colorOf = (c, reference, fallback) => reference === undefined ? fallback : c.resolveColorRef(reference, fallback) ?? fallback;

/** A line's SVG attributes, `{ stroke, "stroke-width", "stroke-dasharray"?, "stroke-opacity"? }`, or null for no line. */
export function lineAttributes(c, style, { color, width, dash = "solid" }) {
  if (style === false) return null;
  const size = (style?.width ?? width) * c.u, pattern = PRESET_DASHES[style?.dash ?? dash];
  return { stroke: colorOf(c, style?.color, color), "stroke-width": size, ...(pattern ? { "stroke-dasharray": pattern.map((part) => c.num(part * size)).join(" ") } : {}) };
}

/**
 * A gridline of an axis; an axis that states none has thin ones on the value axis alone. `covered`: the line of the other axis stands there, so
 * a stated look is not drawn under it, as in PowerPoint.
 */
export function gridline(c, x1, y1, x2, y2, axis = "value", covered = false) {
  const style = c.axisStyles?.[axis]?.gridlines;
  if (style === undefined ? axis !== "value" : covered) return;
  const line = lineAttributes(c, style, { color: c.gridColor, width: CHART_AXIS_LINE_WIDTH });
  if (line) c.mark("line", { x1, y1, x2, y2, ...line });
}

/** The line of an axis. */
export function axisLine(c, x1, y1, x2, y2, axis = "value") {
  const line = lineAttributes(c, c.axisStyles?.[axis]?.line, { color: c.axisColor, width: CHART_AXIS_LINE_WIDTH });
  if (line) c.mark("line", { x1, y1, x2, y2, ...line });
}

/**
 * The chart's context for the labels of one axis: its text size, line height, measure and color where `axes.<axis>.labels` states them, the
 * chart's own context where it does not. An axis without labels (`off`) measures and draws nothing; `room` is the line height it keeps.
 */
export function axisText(c, axis, room = 0) {
  const labels = c.axisStyles?.[axis]?.labels;
  if (labels === undefined) return c;
  const fontPx = chartAxisFontPx(c.item.value, axis, c.fontPx, c.u), own = Object.create(c), color = (labels && labels.color !== undefined ? chartTextRef(c, labels.color) : undefined) ?? c.chartTextColor;
  return Object.assign(own, {
    fontPx, off: fontPx === 0, lineHeight: fontPx ? fontPx * 1.5 : room, textHeight: fontPx * 1.22, labelGap: fontPx * 0.1,
    width: (value) => fontPx ? c.measure(String(value), fontPx) : 0,
    textElement: (value, rect, path, align = "center", fill = color, weight = 400) => fontPx ? c.textElement(value, rect, path, align, fill, weight, fontPx / c.u) : "",
    text: (...given) => {
      const element = own.textElement(...given);
      if (element) c.children.push(element);
    },
  });
}

// ---------------------------------------------------------------------------
// Series

export const seriesStyle = (c, j) => c.seriesStyles?.[j];

/** The color a mark shows where it is see-through: `color` at `opacity` over the chart's surface. */
export function seenColor(c, color, opacity = 1) {
  if (opacity >= 1 || !/^#[0-9a-f]{6}/i.test(color) || !/^#[0-9a-f]{6}/i.test(c.surface)) return color;
  const part = (hex, at) => Number.parseInt(hex.slice(at, at + 2), 16);
  return `#${[1, 3, 5].map((at) => Math.round(part(color, at) * opacity + part(c.surface, at) * (1 - opacity)).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/**
 * How a filled mark (a bar, an area, a bubble) of series `j` at row `i` is painted: `{ attributes, outlined, seen }`. `outlined` marks have
 * an edge; `seen` is the color a label on the mark stands on. A forecast bar is an outline, as is a series without a fill.
 */
export function shapePaint(c, j, i, color, opacity = 1) {
  const style = seriesStyle(c, j);
  if (!style) return { attributes: { fill: color, ...(opacity < 1 ? { "fill-opacity": opacity } : {}) }, outlined: false, seen: color };
  const solid = style.opacity ?? opacity, hollow = style.hollow === true || (style.forecastFrom !== undefined && i >= style.forecastFrom);
  const line = style.stroke === undefined && !hollow ? null : lineAttributes(c, style.stroke, { color, width: CHART_SERIES_OUTLINE_WIDTH });
  return {
    attributes: { fill: hollow ? "none" : color, ...(solid < 1 && !hollow ? { "fill-opacity": solid } : {}), ...line, ...(line && style.opacity !== undefined ? { "stroke-opacity": style.opacity } : {}) },
    outlined: hollow || line !== null, seen: hollow ? c.surface : seenColor(c, color, solid),
  };
}

// A smooth line through its points, as PowerPoint draws c:smooth: cubic curves whose handles run along the chord between a point's two
// neighbors, a sixth of it long and never longer than half the segment they lie on.
function smoothPath(c, points) {
  const n = c.num, at = (index) => points[Math.max(0, Math.min(points.length - 1, index))];
  let d = `M ${n(points[0][0])} ${n(points[0][1])}`;
  for (let index = 0; index + 1 < points.length; index++) {
    const from = at(index), to = at(index + 1), segment = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const handle = (before, after, sign, origin) => {
      const x = after[0] - before[0], y = after[1] - before[1], length = Math.hypot(x, y) / 6, share = (length > segment / 2 ? segment / 2 / length : 1) / 6;
      return [origin[0] + sign * x * share, origin[1] + sign * y * share];
    };
    const first = handle(at(index - 1), to, 1, from), second = handle(from, at(index + 2), -1, to);
    d += ` C ${n(first[0])} ${n(first[1])} ${n(second[0])} ${n(second[1])} ${n(to[0])} ${n(to[1])}`;
  }
  return d;
}

/**
 * Draws the line of series `j` through `points`: an [x, y] per row, or null at a gap, which breaks it. From its first forecast point on the
 * line is dashed, from the point before.
 */
export function drawSeriesLine(c, j, points, color, path) {
  const style = seriesStyle(c, j), line = lineAttributes(c, style?.stroke && { ...style.stroke, color: undefined }, { color, width: CHART_SERIES_LINE_WIDTH });
  if (!line || style?.stroke === false) return;
  const round = { "stroke-linejoin": "round", "stroke-linecap": "round" }, faint = style?.opacity === undefined ? {} : { "stroke-opacity": style.opacity };
  const draw = (run, attributes, whole, start = 0) => {
    if (run.length < 2) return;
    // Dashes keep square ends, or the round ones would close the gaps between them.
    const look = { fill: "none", ...attributes, ...round, ...(attributes["stroke-dasharray"] ? { "stroke-linecap": "butt" } : {}), ...faint };
    if (style?.smooth) {
      // The curve of the whole run, so a forecast part continues it without a kink.
      const curves = smoothPath(c, whole).split(" C "), d = `M ${c.num(run[0][0])} ${c.num(run[0][1])}${curves.slice(start + 1, start + run.length).map((curve) => ` C ${curve}`).join("")}`;
      c.mark("path", { d, ...look }, path);
    } else c.mark("polyline", { points: run.map(([x, y]) => `${c.num(x)},${c.num(y)}`).join(" "), ...look }, path);
  };
  let run = [], first = 0;
  const flush = () => {
    const split = style?.forecastFrom === undefined ? run.length : Math.max(1, style.forecastFrom - first);
    if (split >= run.length) draw(run, line, run);
    else {
      draw(run.slice(0, split), line, run);
      draw(run.slice(split - 1), lineAttributes(c, { ...(style.stroke ? style.stroke : {}), color: undefined, dash: style.stroke?.dash && style.stroke.dash !== "solid" ? style.stroke.dash : "dash" }, { color, width: CHART_SERIES_LINE_WIDTH }), run, split - 1);
    }
    run = [];
  };
  points.forEach((point, row) => { if (!point) { flush(); return; } if (!run.length) first = row; run.push(point); });
  flush();
}

/** Whether series `j` draws its markers: its own say, or `shown`, what the chart type draws. */
export const showsMarkers = (c, j, shown) => { const shape = seriesStyle(c, j)?.marker?.shape; return shape === undefined ? shown : shape !== "none"; };

/** The half width of the markers of series `j`; `radius` is the chart type's own. */
export const markerRadius = (c, j, radius) => { const size = seriesStyle(c, j)?.marker?.size; return size === undefined ? radius : size / 2 * c.pt; };

/** One marker of series `j` centered on (x, y), in its own shape, size and color; `most`: its largest radius, which PowerPoint keeps in a legend. */
export function drawMarker(c, j, x, y, radius, fill, path, most = Infinity) {
  const style = seriesStyle(c, j), marker = style?.marker, r = Math.min(most, markerRadius(c, j, radius)), own = marker?.fill === undefined ? fill : colorOf(c, marker.fill, fill);
  // A marker with a fill of its own keeps the edge of its series, wide enough to be seen.
  const paint = { fill: own, stroke: fill, "stroke-width": (own === fill ? 0.75 : 1.5) * c.pt, ...(style?.opacity === undefined ? {} : { "fill-opacity": style.opacity, "stroke-opacity": style.opacity }) };
  if (marker?.shape === "square") c.mark("rect", { x: x - r, y: y - r, width: 2 * r, height: 2 * r, ...paint }, path);
  else if (marker?.shape === "diamond") c.mark("path", { d: `M ${c.num(x)} ${c.num(y - r)} L ${c.num(x + r)} ${c.num(y)} L ${c.num(x)} ${c.num(y + r)} L ${c.num(x - r)} ${c.num(y)} Z`, ...paint }, path);
  else c.mark("circle", { cx: x, cy: y, r, ...paint }, path);
}

/** The size of a marker where the type draws none and the series states no size. */
export const CHART_MARKER_RADIUS = CHART_MARKER_SIZE / 2;

/** The legend key of series `j` in its own look: a line with its dash and marker, or a painted square. `key` is the shape the type gives it. */
export function legendLook(c, j, color, key, marker) {
  const style = seriesStyle(c, j);
  if (!style) return {};
  if (key === "line" || key === "marker") return {
    line: key === "line" && style.stroke !== false ? lineAttributes(c, style.stroke && { ...style.stroke, color: undefined }, { color, width: CHART_SERIES_LINE_WIDTH }) : null,
    opacity: style.opacity, marker: showsMarkers(c, j, key === "marker" || marker),
  };
  return { paint: shapePaint({ ...c, seriesStyles: { [j]: { ...style, forecastFrom: undefined } } }, j, 0, color).attributes };
}

/** Draws the labels of series `j` in their own size, color and box (series[].dataLabels), over the chart's. */
export function withSeriesLabels(c, j, draw) {
  const own = seriesStyle(c, j)?.dataLabels, chart = c.labelStyle;
  if (own && Object.keys(own).length) c.labelStyle = labelStyleOf(c, { ...c.dataLabels, ...own });
  try { return draw(); } finally { c.labelStyle = chart; }
}
