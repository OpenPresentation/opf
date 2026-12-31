// RR-35: chart options in the preview (axis titles, legend position, data labels).
//
// Core owns the normalization and the per-type support table (`resolveChartOptions`); this module owns the drawing.
// A chart that carries none of the three fields resolves to `active: false` and never reaches any code here, so
// its SVG is exactly what it was before.
import { chartLabelText, formatChartLabelNumber, formatChartLabelPercent, formatDataNumber, resolveChartOptions, resolveColorRef, textColorForFill } from "@openpresentation/opf/composition";

const INACTIVE = Object.freeze({ active: false, axisTitles: {}, diagnostics: [] });

/**
 * The resolved options of a chart. `spec` is the catalog spec this module's charts.js resolved (`kind`, `grouping`).
 */
export function resolveOptions(chart, spec) {
  if (!chart || typeof chart !== "object") return INACTIVE;
  // FR-07: a bullet chart takes a horizontal bar chart's options (core chartOptionTarget('bullet') is a bar).
  // 0.38: a stock chart is drawn as a line chart, but takes a stock chart's options (no highlight, no data labels), as the PPTX export does.
  return resolveChartOptions(chart, { kind: spec.kind === "bullet" ? "bar" : spec.stock ? "stock" : spec.kind, stacked: spec.grouping === "stacked" || spec.grouping === "percentStacked" });
}

export function reportOptionDiagnostics(c, resolved) {
  for (const diagnostic of resolved.diagnostics) {
    c.svg.reportDiagnostic?.({ ...diagnostic, path: `${c.path}.${diagnostic.option}` }, c.options);
  }
}

/**
 * Which edge carries which axis title: the category axis of a bar or funnel chart is vertical (left). A combo chart titles its
 * secondary value axis at the right, next to that axis; right to left, its two value axes trade sides (FA-15).
 */
function titleSides(spec, rtl = false) {
  const verticalCategory = (spec.kind === "bar" && spec.dir === "bar") || spec.kind === "funnel" || spec.kind === "bullet";
  if (spec.kind === "combo") return rtl ? { category: "bottom", value: "right", secondary: "left" } : { category: "bottom", value: "left", secondary: "right" };
  return verticalCategory ? { category: "left", value: "bottom" } : { category: "bottom", value: "left" };
}

/**
 * Carve the axis title bands out of the chart box (the legend is carved first, by charts.js, from the outer edge).
 * The renderers lay the plot out inside `c.box`, so they need no knowledge of the bands.
 */
export function reserveAxisTitles(c, spec, titles) {
  const sides = titleSides(spec, spec.kind === "combo" && c.bound.geometry?.direction === "rtl");
  const bands = { left: 0, bottom: 0, right: 0 };
  c.axisTitleBands = [];
  for (const axis of ["category", "value", "secondary"]) {
    const text = titles[axis];
    // A secondary title is drawn only when the combo chart has a secondary axis (core reports the title it drops).
    if (!text || !sides[axis] || (axis === "secondary" && !c.combo?.some((entry) => entry.axis === "secondary"))) continue;
    const side = sides[axis];
    bands[side] = c.lineHeight;
    c.axisTitleBands.push({ axis, side, text });
  }
  if (!c.axisTitleBands.length) return;
  const outer = c.box;
  c.axisTitleOuter = outer;
  c.box = { x: outer.x + bands.left, y: outer.y, width: Math.max(1, outer.width - bands.left - bands.right), height: Math.max(1, outer.height - bands.bottom) };
}

/**
 * Draw the axis titles after the chart: the bottom title centered under the plot, the left title rotated 270 degrees
 * (reading upwards, as PowerPoint draws a vertical axis title) and centered on the plot. `c.plotArea` is the plot the
 * renderer laid out; without one the title centers on the reserved band. A bar chart drawn on a table's rows (LH-115, `c.alignedRows`)
 * has a plot shorter than its box: its bottom title sits right under the tick labels (core keeps the chart's parts together around the
 * rows, as PowerPoint sets an axis title beside its axis), not at the foot of the box.
 */
export function drawAxisTitles(c) {
  if (!c.axisTitleBands?.length) return;
  const outer = c.axisTitleOuter, inner = c.box, plot = c.plotArea;
  for (const { axis, side, text } of c.axisTitleBands) {
    const path = `${c.path}.axes.${axis}.title`;
    if (side === "bottom") {
      const span = plot ? { x: plot.x, width: plot.width } : { x: inner.x, width: inner.width };
      const foot = outer.y + outer.height - c.lineHeight;
      const y = c.alignedRows && plot ? Math.min(foot, plot.y + plot.height + (c.valueAxisHidden ? 0 : c.lineHeight)) : foot;
      const rect = { x: span.x, y, width: span.width, height: c.lineHeight };
      c.text(text, rect, path, "center");
    } else {
      const span = plot ? { y: plot.y, height: plot.height } : { y: inner.y, height: inner.height };
      // The rotated text box is laid out horizontally, `length` wide and one line tall, then turned about its center. A right title
      // (a combo chart's secondary axis) is rotated the same way, as PowerPoint draws every vertical axis title by default.
      const length = Math.max(1, span.height), centerY = span.y + span.height / 2;
      const centerX = side === "right" ? outer.x + outer.width - (c.axisTitleRightInset ?? 0) - c.lineHeight / 2 : outer.x + c.lineHeight / 2;
      const rect = { x: centerX - length / 2, y: centerY - c.lineHeight / 2, width: length, height: c.lineHeight };
      const element = c.textElement(text, rect, path, "center");
      if (element) c.children.push(c.svg.tag("g", { transform: `rotate(-90 ${c.num(centerX)} ${c.num(centerY)})` }, element));
    }
  }
}

// ---------------------------------------------------------------------------
// Data labels

const INSIDE = new Set(["center", "inside-end", "inside-base"]);

/** The label text for one mark: the selected parts, the series' number format (General when it has none; LH-141: grouped by the deck language when `group`), integer percent. */
export function labelString(c, { category, value, share, format, group }) {
  const labels = c.dataLabels;
  const parts = {};
  if (category !== undefined && category !== null) parts.category = String(category);
  // LH-106: the value and the percentage are in the numbering system of the deck (or slide) language.
  const language = typeof c.language === "string" ? c.language : undefined;
  if (typeof value === "number" && Number.isFinite(value)) parts.value = format !== undefined ? formatDataNumber(value, format, language) : formatChartLabelNumber(value, group ? { language } : undefined, language);
  if (typeof share === "number" && Number.isFinite(share)) parts.percent = formatChartLabelPercent(share, language);
  return chartLabelText(parts, labels.content, labels.separator);
}

/** A color a chart states for its text: a named color of the scheme keeps 4.5:1 on the chart's surface, or on `ground`, the box behind the text. */
export function chartTextRef(c, reference, ground = c.surface) {
  const color = resolveColorRef(reference, { colorScheme: c.bound.design.colorScheme, ...c.colorContext, fallback: "", namedColorContrast: 4.5, namedColorGround: String(ground).slice(0, 7) });
  return color || undefined;
}

/** OPF 0.40: the labels' own size (canvas pixels), text color and box color (`dataLabels.fontSize`, `color`, `chip`); undefined without any. */
export function labelStyleOf(c, labels) {
  if (labels.fontSize === undefined && labels.color === undefined && labels.chip === undefined) return undefined;
  const resolve = (value) => value === undefined ? undefined : c.resolveColorRef(value, undefined);
  const chip = resolve(labels.chip), color = labels.color === undefined ? undefined : chartTextRef(c, labels.color, chip) ?? resolve(labels.color);
  const drawn = color ?? (chip ? textColorForFill(chip.slice(0, 7), c.labelColor, c.bound.design.colors.background) : undefined);
  return { fontPx: labels.fontSize === undefined ? c.fontPx : labels.fontSize * c.pt, size: labels.fontSize === undefined ? undefined : labels.fontSize * 4 / 3, color: drawn, chip };
}

const labelPx = (c) => c.labelStyle?.fontPx ?? c.fontPx;
const labelWidth = (c, text) => c.measure(String(text), labelPx(c));
const labelLine = (c) => c.lineHeight * labelPx(c) / c.fontPx;
const labelSize = (c, text) => ({ width: labelWidth(c, text) + labelPx(c) * 0.5, height: labelLine(c) });

// One label's text, over its box where the labels have one: a rounded rectangle, as PowerPoint draws the label's own shape.
function placeLabel(c, text, rect, path, fill, weight) {
  const style = c.labelStyle;
  if (style?.chip) c.mark("rect", { ...rect, rx: c.num(rect.height / 6), fill: style.chip }, path);
  const element = c.textElement(text, rect, path, "center", style?.color ?? fill, weight, style?.size);
  if (element) c.children.push(element);
}

function drawLabel(c, text, rect, path, fill, weight = 400, outside = false) {
  if (!text) return;
  // A value a reference line runs through stands over the line on a plate of the chart's surface, as PowerPoint draws a filled data label
  // above every series: it waits until the lines are drawn (drawCrossedLabels).
  if (outside && c.referenceLines?.some((line) => rect.y < line.y1 && line.y1 < rect.y + rect.height && rect.x < line.x2 && line.x1 < rect.x + rect.width)) {
    (c.crossedLabels ??= []).push({ text, rect, path, fill, weight });
    return;
  }
  placeLabel(c, text, rect, path, fill, weight);
}

// opf#1276: a label inside its mark that no place in the mark keeps off a reference line waits for the lines and stands over them on a plate of
// the mark's color, as PowerPoint draws a filled data label over every series.
function drawOverLines(c, text, rect, path, fill, weight, plate) {
  if (!c.referenceLines?.length || !text) return false;
  (c.crossedLabels ??= []).push({ text, rect, path, fill, weight, plate });
  return true;
}

/** The labels held back because a reference line crosses them, over the drawn lines, each on a plate of the chart's surface. */
export function drawCrossedLabels(c) {
  for (const { text, rect, path, fill, weight, plate } of c.crossedLabels ?? []) {
    if (!c.labelStyle?.chip) c.mark("rect", { ...rect, fill: plate ?? c.surface }, path);
    placeLabel(c, text, rect, path, fill, weight);
  }
  c.crossedLabels = undefined;
}

/** The text color for a label placed inside a mark of color `fill`: the contrasting one; outside marks keep the chart text color. */
export function labelFill(c, position, fill) {
  // DD-01: a label inside a mark takes the text color, else the slide's background color (the scheme's own light or dark), else black or white.
  return INSIDE.has(position) && fill ? textColorForFill(fill, c.labelColor, c.bound.design.colors.background) : c.labelColor;
}

/**
 * A label on a bar or column. `rect` is the mark, `direction` the way the bar grows from its base
 * ("up", "down", "right" or "left"), so inside-end and outside-end follow the sign of the value.
 */
export function drawBarLabel(c, text, rect, direction, path, fill, weight = 400, position = c.dataLabels.position ?? "center", place) {
  const { width, height } = labelSize(c, text);
  let x, y;
  const vertical = direction === "up" || direction === "down";
  const toEnd = direction === "up" || direction === "left" ? "start" : "end"; // which edge of the rect is the end
  const centerX = rect.x + rect.width / 2 - width / 2, centerY = rect.y + rect.height / 2 - height / 2;
  if (vertical) {
    x = centerX;
    const endEdge = toEnd === "start" ? rect.y : rect.y + rect.height, baseEdge = toEnd === "start" ? rect.y + rect.height : rect.y;
    const sign = toEnd === "start" ? -1 : 1; // growth direction along y
    if (position === "outside-end") y = sign < 0 ? endEdge - height : endEdge;
    else if (position === "inside-end") y = sign < 0 ? endEdge : endEdge - height;
    else if (position === "inside-base") y = sign < 0 ? baseEdge - height : baseEdge;
    else y = centerY;
  } else {
    y = centerY;
    const endEdge = toEnd === "start" ? rect.x : rect.x + rect.width, baseEdge = toEnd === "start" ? rect.x + rect.width : rect.x;
    const sign = toEnd === "start" ? -1 : 1;
    if (position === "outside-end") x = sign < 0 ? endEdge - width : endEdge;
    else if (position === "inside-end") x = sign < 0 ? endEdge : endEdge - width;
    else if (position === "inside-base") x = sign < 0 ? baseEdge - width : baseEdge;
    else x = centerX;
  }
  // opf#2092: a label core moved off a line, or one on a plate of its bar's color.
  if (place?.dx) x += place.dx;
  if (place?.dy) y += place.dy;
  if (place?.plate && drawOverLines(c, text, { x, y, width, height }, path, labelFill(c, position, fill), weight, fill)) return;
  drawLabel(c, text, { x, y, width, height }, path, labelFill(c, position, fill), weight, position === "outside-end");
}

/** `text` broken at spaces into lines at most `limit` wide (a longer word keeps its own line). */
function wrapLabel(c, text, limit) {
  const lines = [];
  for (const word of String(text).split(" ")) {
    const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && labelWidth(c, joined) <= limit) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines;
}

/**
 * Where a point's label is drawn (#1735): at its position beside the mark, moved inside the chart's own box (`c.frame`) where it would cross
 * an edge, as PowerPoint moves it. A label that would cover its mark there takes the opposite side when that one stays clear of it.
 */
function pointLabelRect(c, { width, height }, [px, py], position, gap, markRadius) {
  const frame = c.frame;
  const beside = {
    above: [px - width / 2, py - gap - height],
    below: [px - width / 2, py + gap],
    left: [px - gap - width, py - height / 2],
    right: [px + gap, py - height / 2],
    center: [px - width / 2, py - height / 2],
  };
  const inside = ([x, y]) => [Math.max(frame.x, Math.min(x, frame.x + frame.width - width)), Math.max(frame.y, Math.min(y, frame.y + frame.height - height))];
  const covers = ([x, y]) => x < px + markRadius && x + width > px - markRadius && y < py + markRadius && y + height > py - markRadius;
  const wanted = beside[position] ?? beside.above, kept = inside(wanted);
  if (position === "center" || !covers(kept) || covers(wanted)) return kept;
  const other = inside(beside[{ below: "above", left: "right", right: "left" }[position] ?? "below"]);
  return covers(other) ? kept : other;
}

/** A label beside a point mark (line and scatter): above, below, left, right or centered on it. `position` overrides the chart's (a combo chart's line series). */
export function drawPointLabel(c, text, point, path, position = c.dataLabels.position ?? "above", markRadius = 3 * c.pt, color = c.labelColor, plate = false, place) {
  if (!text) return;
  let { width, height } = labelSize(c, text);
  // A label wider than the whole chart is set on as many lines as it needs.
  if (width > c.frame.width) {
    const lines = wrapLabel(c, text, c.frame.width - labelPx(c) * 0.5);
    text = lines.join("\n");
    width = c.frame.width;
    height = labelLine(c) * lines.length;
  }
  // 0.38: a bubble's label stands off the bubble's edge (`markRadius` is the bubble's radius); every other point marker is 3 pt.
  let [x, y] = pointLabelRect(c, { width, height }, point, position, markRadius + c.fontPx * 0.25, markRadius);
  // opf#2092: a label core moved further off a line the chart draws.
  if (place?.dx) x += place.dx;
  if (place?.dy) y += place.dy;
  if (plate && !c.labelStyle?.chip) c.mark("rect", { x, y, width, height, fill: c.surface }, path);
  drawLabel(c, text, { x, y, width, height }, path, color, 400, position !== "center");
}

/** A label at the middle of an area (or any mark with no position choice), centered on (x, y). */
export function drawCenteredLabel(c, text, x, y, path, fill, place) {
  const { width, height } = labelSize(c, text);
  if (place?.plate && drawOverLines(c, text, { x: x - width / 2, y: y - height / 2, width, height }, path, fill ? labelFill(c, "center", fill) : c.labelColor, 400, fill)) return;
  drawLabel(c, text, { x: x - width / 2, y: y - height / 2, width, height }, path, fill ? labelFill(c, "center", fill) : c.labelColor);
}

/** A label on a pie or doughnut slice at the angle `mid`; `inner` is the ring's inner radius (0 for a pie). `own` is the slice's own position (LH-105). */
export function drawSliceLabel(c, text, { cx, cy, r, inner, mid }, path, fill, own) {
  const { width, height } = labelSize(c, text);
  const cos = Math.cos(mid), sin = Math.sin(mid);
  const position = inner && own !== "outside-end" ? "center" : own ?? c.dataLabels.position ?? "outside-end";
  const half = (width * Math.abs(cos) + height * Math.abs(sin)) / 2;
  let radius;
  if (inner && position === "center") radius = (r + inner) / 2;
  else if (position === "center") radius = r / 2;
  else if (position === "inside-end") radius = Math.max(0, r - half - c.fontPx * 0.25);
  else radius = r + half + c.fontPx * 0.25;
  const x = cx + radius * cos, y = cy + radius * sin;
  drawLabel(c, text, { x: x - width / 2, y: y - height / 2, width, height }, path, position === "outside-end" ? c.labelColor : labelFill(c, position, fill));
}

/** The room a pie needs around it for outside-end labels: the widest label and one line. */
export function outsideLabelReserve(c, texts) {
  const widest = Math.max(0, ...texts.map((text) => labelWidth(c, text) + labelPx(c) * 0.5));
  return { x: widest + labelPx(c) * 0.25, y: labelLine(c) + labelPx(c) * 0.25 };
}
