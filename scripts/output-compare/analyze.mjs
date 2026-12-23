// Measures drawn slides and names what differs (docs/output-comparison.md). Text is measured as ink: the whole picture minus the
// one with its text hidden. Each kind of difference has its own rule and limit; there is no overall similarity score.
import { linesByPath } from "./geometry.mjs";

/** What a finding can be. `stage` says where it was first seen: layout (the drawing itself), an engine, or the PPTX export. */
export const KINDS = Object.freeze({
  dimensions: "The picture is not the size of the page",
  "missing-ink": "Text the drawing places is not there",
  "line-count": "A text has more or fewer lines",
  clipping: "Text is cut off at one side",
  "chart-coordinates": "A chart's marks or axis moved",
  baseline: "Text sits higher or lower",
  "text-extent": "Text starts or ends somewhere else",
  "text-color": "Text or emoji has another color",
  glyphs: "Letters have another shape, weight or spacing",
  drawing: "Something other than text is drawn differently",
  pixels: "Pixels changed with none of the above: antialiasing",
  export: "The exported PowerPoint slide changed",
});

/** Limits in slide units (pixels at scale 1). `own` compares an engine with its approved run, `cross` with another engine. */
export const LIMITS = Object.freeze({
  own: { ink: 0.9, edge: 0.75, edgeEm: 0, baseline: 0.3, baselineEm: 0, color: 8, amount: [0.96, 1.04], amountPixels: 2, glyphs: 0.02, glyphPixels: 1 },
  cross: { ink: 0.25, edge: 2, edgeEm: 0.06, baseline: 1.25, baselineEm: 0.012, color: 40, amount: [0.7, 1.4], amountPixels: 40, glyphs: 0.12, glyphPixels: 16 },
});
const INK = 32, SOLID = 40, MIN_INK = 6, CELL = 8, MIN_CLUSTER = 16;

const difference = (a, i, b, j) => Math.max(Math.abs(a[i] - b[j]), Math.abs(a[i + 1] - b[j + 1]), Math.abs(a[i + 2] - b[j + 2]));
const tidy = (value) => Math.round(value * 100) / 100;

/** The ink of every segment: { id: [ink, x0, y0, x1, y1, centerX, centerY, r, g, b] }; no ink is [0]. `whole` and `textless` are { data, width, height } RGB. */
export function measureText(whole, textless, segments) {
  const { width } = whole, height = Math.min(whole.height, textless.height), measured = {};
  for (const segment of segments) {
    const [bx0, by0, bx1, by1] = segment.box;
    let ink = 0, weight = 0, sx = 0, sy = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    const color = [0, 0, 0, 0], neighbors = segments.filter((other) => other !== segment && overlaps(other.core, segment.box, 0)).map((other) => other.core);
    for (let y = Math.max(0, Math.floor(by0)); y < Math.min(height, Math.ceil(by1)); y++) {
      for (let x = Math.max(0, Math.floor(bx0)); x < Math.min(width, Math.ceil(bx1)); x++) {
        const i = (y * width + x) * 3, d = difference(whole.data, i, textless.data, i);
        if (d < INK || (neighbors.length && !inside(x + 0.5, y + 0.5, segment.core) && neighbors.some((core) => inside(x + 0.5, y + 0.5, core)))) continue;
        ink++;
        weight += d;
        sx += d * (x + 0.5);
        sy += d * (y + 0.5);
        if (x < x0) x0 = x;
        if (x >= x1) x1 = x + 1;
        if (y < y0) y0 = y;
        if (y >= y1) y1 = y + 1;
        for (let c = 0; c < 3; c++) color[c] += d * whole.data[i + c];
        color[3] += d;
      }
    }
    measured[segment.id] = ink ? [ink, x0, y0, x1, y1, tidy(sx / weight), tidy(sy / weight), ...color.slice(0, 3).map((sum) => Math.round(sum / color[3]))] : [0];
  }
  return measured;
}

/** Compares two measurements of the same segments; returns findings without an engine or a case. */
export function compareText(segments, reference, drawn, limits) {
  const places = {}, missing = new Set();
  const add = (kind, segment, detail) => put(places, kind, { path: segment.path, text: segment.text, box: segment.box, detail });
  for (const segment of segments) {
    const before = reference[segment.id], after = drawn[segment.id];
    if (!before || !after) continue;
    if (before[0] < MIN_INK && after[0] < MIN_INK) continue;
    if (after[0] < before[0] * Math.min(limits.ink, 0.25)) {
      missing.add(segment.id);
      add("missing-ink", segment, `${after[0]} of ${before[0]} ink pixels`);
      continue;
    }
    if (before[0] < MIN_INK) {
      add("glyphs", segment, `ink where there was none (${after[0]} pixels)`);
      continue;
    }
    const ratio = after[0] / before[0], edge = Math.max(limits.edge, limits.edgeEm * segment.size);
    const moved = [after[1] - before[1], after[2] - before[2], after[3] - before[3], after[4] - before[4]];
    // A cut removes ink and pulls in the side it cut; the opposite side stays.
    const cut = [["left", moved[0], moved[2]], ["top", moved[1], moved[3]], ["right", -moved[2], moved[0]], ["bottom", -moved[3], moved[1]]]
      .filter(([, inward, opposite]) => inward > edge && Math.abs(opposite) <= edge);
    if (ratio < 0.93 && cut.length) {
      add("clipping", segment, `${cut.map(([side, inward]) => `${side} by ${tidy(inward)}`).join(", ")}; ${Math.round(ratio * 100)}% of the ink`);
      continue;
    }
    const rise = after[6] - before[6];
    if (Math.abs(rise) > (segment.rotated ? edge : Math.max(limits.baseline, limits.baselineEm * segment.size))) add("baseline", segment, `${tidy(Math.abs(rise))} ${rise < 0 ? "higher" : "lower"}`);
    if (Math.abs(moved[0]) > edge || Math.abs(moved[2]) > edge) add("text-extent", segment, `start ${signed(moved[0])}, end ${signed(moved[2])}`);
    const color = Math.max(...[7, 8, 9].map((i) => Math.abs(after[i] - before[i])));
    if (color > limits.color) add("text-color", segment, `rgb ${before.slice(7).join(",")} is ${after.slice(7).join(",")}`);
    if ((ratio < limits.amount[0] || ratio > limits.amount[1]) && Math.abs(after[0] - before[0]) > limits.amountPixels) add("glyphs", segment, `${Math.round(ratio * 100)}% of the ink`);
  }
  // Lines with no ink left change how many lines a reader sees.
  const lines = linesByPath(segments), left = linesByPath(segments.filter((segment) => !missing.has(segment.id)));
  for (const [path, baselines] of Object.entries(lines)) {
    const now = left[path]?.length ?? 0;
    if (baselines.length > 1 && now !== baselines.length) add("line-count", segments.find((segment) => segment.path === path), `${baselines.length} lines are ${now}`);
  }
  return Object.entries(places).map(([kind, list]) => ({ kind, places: list }));
}
const inside = (x, y, box) => x >= box[0] && x < box[2] && y >= box[1] && y < box[3];
/** Adds a place to its kind, in the order the kinds are first seen. */
function put(places, kind, place) {
  if (!places[kind]) places[kind] = [];
  places[kind].push(place);
}
const signed = (value) => `${value > 0 ? "+" : ""}${tidy(value)}`;

/**
 * Pixels that no antialiasing explains: a pixel whose color lies outside what the 3 by 3 pixels around the same place in the
 * other picture hold, in either direction. An edge drawn up to a pixel away stays inside that range; a moved, missing or
 * recolored shape does not. Returns { solid: Uint8Array, antialias }, where antialias counts the other changed pixels.
 */
export function solidDifference(a, b) {
  const width = Math.min(a.width, b.width), height = Math.min(a.height, b.height), solid = new Uint8Array(width * height);
  let antialias = 0;
  const within = (from, i, to, x, y) => {
    for (let c = 0; c < 3; c++) {
      let low = 255, high = 0;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
        const value = to.data[(ny * to.width + nx) * 3 + c];
        if (value < low) low = value;
        if (value > high) high = value;
      }
      if (from.data[i + c] < low - SOLID || from.data[i + c] > high + SOLID) return false;
    }
    return true;
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * a.width + x) * 3, j = (y * b.width + x) * 3, d = difference(a.data, i, b.data, j);
    if (!d) continue;
    if (d < SOLID || (within(a, i, b, x, y) && within(b, j, a, x, y))) antialias++;
    else solid[y * width + x] = 1;
  }
  return { solid, antialias, width, height };
}

/** Groups solid pixels that lie within a cell of each other: [{ box, pixels }], largest first. */
export function clusters({ solid, width, height }) {
  const columns = Math.ceil(width / CELL), rows = Math.ceil(height / CELL), cells = new Map();
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!solid[y * width + x]) continue;
    const key = Math.floor(y / CELL) * columns + Math.floor(x / CELL), cell = cells.get(key);
    if (cell) {
      cell.pixels++;
      cell.box = [Math.min(cell.box[0], x), Math.min(cell.box[1], y), Math.max(cell.box[2], x + 1), Math.max(cell.box[3], y + 1)];
    } else cells.set(key, { pixels: 1, box: [x, y, x + 1, y + 1] });
  }
  const seen = new Set(), found = [];
  for (const start of cells.keys()) {
    if (seen.has(start)) continue;
    seen.add(start);
    const group = { pixels: 0, box: [Infinity, Infinity, -1, -1] }, queue = [start];
    while (queue.length) {
      const key = queue.pop(), cell = cells.get(key), cx = key % columns, cy = Math.floor(key / columns);
      group.pixels += cell.pixels;
      group.box = [Math.min(group.box[0], cell.box[0]), Math.min(group.box[1], cell.box[1]), Math.max(group.box[2], cell.box[2]), Math.max(group.box[3], cell.box[3])];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy, next = ny * columns + nx;
        if (nx < 0 || ny < 0 || nx >= columns || ny >= rows || seen.has(next) || !cells.has(next)) continue;
        seen.add(next);
        queue.push(next);
      }
    }
    if (group.pixels >= MIN_CLUSTER) found.push(group);
  }
  return found.sort((a, b) => b.pixels - a.pixels);
}

const overlaps = (a, b, slack = 3) => a[0] < b[2] + slack && a[2] > b[0] - slack && a[1] < b[3] + slack && a[3] > b[1] - slack;

/** Shapes, pictures, fills and chart marks that differ between two pictures without their text. */
export function compareShapes(reference, drawn, charts) {
  const compared = solidDifference(reference, drawn), places = {};
  for (const { box, pixels } of clusters(compared)) {
    const chart = charts.find((candidate) => candidate.box && overlaps(box, candidate.box));
    put(places, chart ? "chart-coordinates" : "drawing", { path: chart?.path ?? null, box, detail: `${pixels} pixels` });
  }
  return { antialias: compared.antialias, findings: Object.entries(places).map(([kind, list]) => ({ kind, places: list })) };
}

/** Letters whose pixels differ although their ink has the right place, amount and color (another shape, weight or spacing). */
export function compareGlyphs(reference, drawn, segments, measured, skip, limits) {
  const { solid, width, height } = solidDifference(reference, drawn), places = [];
  for (const segment of segments) {
    if (skip.has(segment.path) || !measured[segment.id]?.[0]) continue;
    const [x0, y0, x1, y1] = segment.box;
    let count = 0;
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(height, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(width, x1); x++) count += solid[y * width + x];
    if (count >= limits.glyphPixels && count / measured[segment.id][0] > limits.glyphs) places.push({ path: segment.path, text: segment.text, box: segment.box, detail: `${Math.round((100 * count) / measured[segment.id][0])}% of the ink differs` });
  }
  return places.length ? [{ kind: "glyphs", places }] : [];
}

/** A picture's size against its page. An engine may round a fractional page either way; anything else is reported before the comparison. */
export function compareDimensions({ width, height }, picture) {
  if (Math.abs(picture.width - width) < 1 && Math.abs(picture.height - height) < 1) return [];
  return [{ kind: "dimensions", places: [{ path: null, box: null, detail: `${picture.width} x ${picture.height} for a page of ${tidy(width)} x ${tidy(height)}` }] }];
}

/** What a case's drawing is approved as: its page, fonts, lines and chart marks. */
export function layoutRecord(entry, hash) {
  return {
    sha256: hash, width: tidy(entry.width), height: tidy(entry.height), fonts: entry.families, lines: linesByPath(entry.geometry.segments),
    ...(entry.geometry.charts.length ? { charts: entry.geometry.charts.map(({ path, type, marks }) => ({ path, type, marks })) } : {}),
  };
}

/** The drawing against its approved record, before any engine draws it. */
export function compareLayout(entry, record, now) {
  if (record.sha256 === now.sha256) return [];
  const places = {}, segmentAt = (path) => entry.geometry.segments.find((segment) => segment.path === path);
  const add = (kind, path, detail, box = segmentAt(path)?.box ?? null) => put(places, kind, { path, text: segmentAt(path)?.text, box, detail });
  if (record.width !== now.width || record.height !== now.height) add("dimensions", null, `${record.width} x ${record.height} is ${now.width} x ${now.height}`, null);
  for (const path of new Set([...Object.keys(record.lines), ...Object.keys(now.lines)])) {
    const before = record.lines[path] ?? [], after = now.lines[path] ?? [];
    if (!after.length) add("missing-ink", path, "the drawing no longer has this text");
    else if (before.length !== after.length) add("line-count", path, `${before.length} lines are ${after.length}`);
    else {
      const moved = Math.max(...after.map((baseline, i) => Math.abs(baseline - before[i])));
      if (moved > LIMITS.own.baseline) add("baseline", path, `moved by ${tidy(moved)}`);
    }
  }
  const charts = entry.geometry.charts;
  for (let i = 0; i < Math.max(record.charts?.length ?? 0, charts.length); i++) {
    const before = record.charts?.[i]?.marks ?? [], after = charts[i]?.marks ?? [];
    const changed = after.filter((mark, k) => mark !== before[k]).length + Math.max(0, before.length - after.length);
    if (changed) add("chart-coordinates", charts[i]?.path ?? record.charts[i].path, `${changed} of ${Math.max(before.length, after.length)} marks moved`, charts[i]?.box ?? null);
  }
  if (!Object.keys(places).length) add("drawing", null, "the drawing changed in something other than its lines and chart marks", null);
  return Object.entries(places).map(([kind, list]) => ({ kind, places: list }));
}

const matches = (pattern, value) => pattern === undefined || pattern === "*" || (Array.isArray(pattern) ? pattern.includes(value) : pattern === value);

/** Marks findings an exception covers. An exception names an engine, cases and kinds, with a reason; one that covers nothing is returned as stale. */
export function applyExceptions(findings, exceptions) {
  const used = new Set();
  for (const finding of findings) {
    const rest = finding.places.filter((place) => {
      const index = finding.against === "approved" ? -1 : exceptions.findIndex((entry) => entry.engine === finding.stage && matches(entry.cases, finding.case) && matches(entry.kinds, finding.kind) && (entry.path === undefined || entry.path === place.path));
      if (index < 0) return true;
      used.add(index);
      finding.expected ??= exceptions[index].reason;
      return false;
    });
    finding.status = rest.length ? "new" : "expected";
    if (rest.length) finding.places = rest;
  }
  return exceptions.filter((_, index) => !used.has(index));
}
