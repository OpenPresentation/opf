// Where the drawing says its text and chart marks are, in slide units (docs/output-comparison.md). Pure: it reads the parsed
// SVG that every engine is given, so a changed layout is told apart from an engine that draws the same layout differently.
const number = (value) => (value === undefined ? undefined : Number.parseFloat(value));
const round = (value) => Math.round(value * 100) / 100;
const IDENTITY = [1, 0, 0, 1, 0, 0];
const multiply = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export function parseTransform(value) {
  let matrix = IDENTITY;
  for (const [, name, list] of (value ?? "").matchAll(/(\w+)\(([^)]*)\)/gu)) {
    const n = list.trim().split(/[\s,]+/u).map(Number);
    if (name === "translate") matrix = multiply(matrix, [1, 0, 0, 1, n[0], n[1] ?? 0]);
    else if (name === "scale") matrix = multiply(matrix, [n[0], 0, 0, n[1] ?? n[0], 0, 0]);
    else if (name === "matrix") matrix = multiply(matrix, n);
    else if (name === "rotate") {
      const angle = (n[0] * Math.PI) / 180, cos = Math.cos(angle), sin = Math.sin(angle), cx = n[1] ?? 0, cy = n[2] ?? 0;
      matrix = multiply(multiply(multiply(matrix, [1, 0, 0, 1, cx, cy]), [cos, sin, -sin, cos, 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    }
  }
  return matrix;
}

const bounds = (points) => {
  const xs = points.map((point) => point[0]), ys = points.map((point) => point[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const boxOf = (matrix, [x0, y0, x1, y1]) => bounds([[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => apply(matrix, x, y)));

/** The end points and control points of an absolute path (what the renderer writes); null for relative commands. */
export function pathPoints(d) {
  const points = [];
  let x = 0, y = 0;
  const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  for (const [, command, list] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/gu)) {
    if (!(command in size)) return null;
    const n = [...list.matchAll(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gu)].map((match) => Number(match[0]));
    for (let i = 0; i < n.length; i += size[command]) {
      const part = n.slice(i, i + size[command]);
      if (command === "H") x = part[0];
      else if (command === "V") y = part[0];
      else if (command === "A") [x, y] = part.slice(5);
      else {
        for (let j = 0; j + 1 < part.length; j += 2) points.push([part[j], part[j + 1]]);
        [x, y] = part.slice(-2);
        continue;
      }
      points.push([x, y]);
    }
  }
  return points;
}

function markBox(node) {
  const a = node.attrs, n = (key) => number(a[key]) ?? 0;
  if (node.name === "rect" || node.name === "image") return [n("x"), n("y"), n("x") + n("width"), n("y") + n("height")];
  if (node.name === "line") return [Math.min(n("x1"), n("x2")), Math.min(n("y1"), n("y2")), Math.max(n("x1"), n("x2")), Math.max(n("y1"), n("y2"))];
  if (node.name === "circle") return [n("cx") - n("r"), n("cy") - n("r"), n("cx") + n("r"), n("cy") + n("r")];
  if (node.name === "ellipse") return [n("cx") - n("rx"), n("cy") - n("ry"), n("cx") + n("rx"), n("cy") + n("ry")];
  if (node.name === "polyline" || node.name === "polygon") {
    const list = (a.points ?? "").trim().split(/[\s,]+/u).map(Number);
    return list.length > 1 ? bounds(list.flatMap((value, i) => (i % 2 ? [] : [[value, list[i + 1]]]))) : null;
  }
  const points = node.name === "path" ? pathPoints(a.d ?? "") : null;
  return points?.length ? bounds(points) : null;
}

const textOf = (node) => (node.text !== undefined ? node.text : (node.children ?? []).map(textOf).join(""));
const WIDE = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]|\p{Extended_Pictographic}/u;

/**
 * { width, height, segments, charts } of a slide's SVG.
 * segments: every stretch of text the drawing places at its own x: { id, path, text, size, baseline, box, core, rotated }.
 *   `box` is where its ink may be: the pinned width, from an ascent over the baseline to a descent under it;
 *   `core` is the tighter box its letters normally fill, which decides whose ink a pixel is where two boxes overlap.
 * charts: [{ path, box, marks }]; a mark is "name x0 y0 x1 y1" in slide units.
 */
export function drawingGeometry(svg) {
  const segments = [], charts = [], counts = new Map();
  const root = { width: number(svg.attrs.width), height: number(svg.attrs.height) };
  const addSegment = (text, attrs, inherited, matrix, path) => {
    const content = text.replace(/[\s\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/gu, "");
    const size = number(attrs["font-size"]) ?? inherited.size;
    if (!content || !size) return;
    const pinned = number(attrs.textLength);
    const estimate = [...new Intl.Segmenter().segment(text)].reduce((sum, { segment }) => sum + (WIDE.test(segment) ? 1.1 : 0.62), 0) * size;
    const width = pinned ?? estimate, x = number(attrs.x) ?? inherited.x, y = number(attrs.y) ?? inherited.y;
    const anchor = attrs["text-anchor"] ?? inherited.anchor, origin = anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x;
    // Spaces at either end have no ink; what is drawn there belongs to the neighboring stretch.
    const [before, after] = [/^ */u, / *$/u].map((edge) => (pinned === undefined ? 0 : edge.exec(text)[0].length * size * 0.2));
    const start = origin + before, end = origin + width - after;
    const slack = pinned === undefined ? size * 0.3 : size * 0.12;
    const [, baseline] = apply(matrix, x, y);
    const count = counts.get(path) ?? 0;
    counts.set(path, count + 1);
    segments.push({
      id: `${path}~${count}`, path, text: text.trim().slice(0, 40), size: round(size * Math.hypot(matrix[2], matrix[3])), baseline: round(baseline),
      box: boxOf(matrix, [start - slack, y - size * 1.05, end + slack, y + size * 0.4]).map(round),
      core: boxOf(matrix, [start, y - size * 0.8, end, y + size * 0.25]).map(round),
      open: pinned === undefined && anchor === "start", rotated: Math.abs(matrix[1]) > 1e-6 || Math.abs(matrix[2]) > 1e-6, chart: inherited.chart ?? null,
    });
  };
  const visit = (node, inherited, outer) => {
    if (node.text !== undefined || ["defs", "style", "metadata", "title", "desc", "clipPath", "mask", "filter"].includes(node.name)) return;
    const attrs = node.attrs, matrix = attrs.transform ? multiply(outer, parseTransform(attrs.transform)) : outer;
    const path = attrs["data-opf-path"] ?? inherited.path;
    let { chart } = inherited;
    if (attrs["data-opf-chart"]) {
      chart = { path, type: attrs["data-opf-chart"], marks: [], box: null };
      charts.push(chart);
    }
    const next = { path, chart, size: number(attrs["font-size"]) ?? inherited.size, anchor: attrs["text-anchor"] ?? inherited.anchor, x: number(attrs.x) ?? inherited.x, y: number(attrs.y) ?? inherited.y };
    if (node.name === "text") {
      const spans = node.children.filter((child) => child.name === "tspan");
      if (spans.length && spans.every((span) => span.attrs.x !== undefined)) for (const span of spans) addSegment(textOf(span), span.attrs, { ...next, chart: chart?.path }, matrix, path);
      else addSegment(textOf(node), attrs, { ...next, chart: chart?.path }, matrix, path);
      return;
    }
    if (chart) {
      const box = markBox(node);
      if (box) {
        const placed = boxOf(matrix, box).map(round);
        chart.marks.push(`${node.name} ${placed.map((value) => value.toFixed(1)).join(" ")}`);
        chart.box = chart.box ? [Math.min(chart.box[0], placed[0]), Math.min(chart.box[1], placed[1]), Math.max(chart.box[2], placed[2]), Math.max(chart.box[3], placed[3])] : placed;
      }
    }
    for (const child of node.children) visit(child, next, matrix);
  };
  visit({ ...svg, attrs: { "data-opf-path": svg.attrs["data-opf-path"] } }, { path: "slide", size: 16, anchor: "start", x: 0, y: 0 }, IDENTITY);
  // A stretch with no pinned width ends where the next one on its line starts, not where the estimate says.
  for (const segment of segments) {
    if (!segment.open || segment.rotated) continue;
    const next = segments.filter((other) => !other.rotated && Math.abs(other.baseline - segment.baseline) < 1 && other.core[0] > segment.core[0]).sort((a, b) => a.core[0] - b.core[0])[0];
    if (next && next.core[0] < segment.core[2] + segment.size) segment.core[2] = next.core[0];
  }
  for (const segment of segments) delete segment.open;
  return { ...root, segments, charts };
}

/** The baselines of each text path: a changed length is a changed line count. */
export function linesByPath(segments) {
  const lines = {};
  for (const segment of segments) {
    if (segment.rotated) continue;
    if (!lines[segment.path]) lines[segment.path] = [];
    const list = lines[segment.path];
    if (!list.some((baseline) => Math.abs(baseline - segment.baseline) < segment.size * 0.3)) list.push(segment.baseline);
  }
  return lines;
}
