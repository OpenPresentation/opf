// The output comparison without a browser: the slide set and its records fit together, each rule tells its difference from
// antialiasing, and every seeded fault is found in the drawing and in the Node PNG. The nightly job proves the same in every engine.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { KINDS, LIMITS, applyExceptions, clusters, compareDimensions, compareText, measureText, solidDifference } from "./analyze.mjs";
import { ENGINES } from "./capture.mjs";
import { readApproved } from "./compare.mjs";
import { FAULTS } from "./faults.mjs";
import { EXPORTS, compareExports } from "./pptx.mjs";
import { prove } from "./run.mjs";
import { here, loadCases } from "./set.mjs";

const cases = loadCases();
const canvas = (width, height, boxes = []) => {
  const data = new Uint8Array(width * height * 3).fill(255);
  for (const [x0, y0, x1, y1, shade = 0] of boxes) for (let y = y0; y < y1; y++) data.fill(shade, (y * width + x0) * 3, (y * width + x1) * 3);
  return { data, width, height };
};
const segment = (id, box, extra = {}) => ({ id, path: id.split("~")[0], text: id, size: 20, baseline: box[3], box, core: box, rotated: false, chart: null, ...extra });

test("every case has an approved drawing, picture and export", () => {
  for (const name of ["drawing", ...Object.keys(ENGINES)]) assert.deepEqual(Object.keys(readApproved(name).cases).sort(), cases.map(({ id }) => id).sort(), `approved/${name}.json: run pnpm compare:output --update in the pinned image`);
  const { exports } = readApproved("pptx");
  for (const name of Object.keys(EXPORTS)) for (const { deck, slide } of cases) assert.ok(exports[name][deck].slides[slide], `${name} ${deck} ${slide}`);
});

test("an expected difference names one engine, real slides and kinds, and why", () => {
  const { expected } = JSON.parse(readFileSync(path.join(here, "expected.json"), "utf8"));
  for (const entry of expected) {
    assert.ok(ENGINES[entry.engine], entry.engine);
    assert.ok(entry.reason?.length > 20 && entry.cases.length && entry.kinds.length, JSON.stringify(entry));
    for (const id of entry.cases) assert.ok(cases.some((candidate) => candidate.id === id && !candidate.control), `${id} is a case and not a control`);
    for (const kind of entry.kinds) assert.ok(KINDS[kind], kind);
  }
});

test("an exception covers its own engine, slide and kind only, never a change from the approved output, and is stale when unused", () => {
  const finding = (extra) => ({ case: "a", stage: "pdf", against: "node-png", kind: "missing-ink", places: [{ path: "p" }], ...extra });
  const exception = { engine: "pdf", cases: ["a"], kinds: ["missing-ink"], reason: "known" };
  const findings = [finding(), finding({ case: "b" }), finding({ stage: "firefox" }), finding({ kind: "baseline" }), finding({ against: "approved" })];
  assert.deepEqual(applyExceptions(findings, [exception]), []);
  assert.deepEqual(findings.map(({ status }) => status), ["expected", "new", "new", "new", "new"]);
  assert.deepEqual(applyExceptions([finding({ case: "b" })], [exception]), [exception]);
});

test("antialiasing is not a difference; a moved line, a missing shape and a new color are", () => {
  const edge = canvas(60, 60, [[10, 10, 40, 40]]), soft = canvas(60, 60, [[10, 10, 40, 40], [40, 10, 41, 40, 128]]);
  assert.deepEqual(clusters(solidDifference(edge, soft)), []);
  assert.ok(solidDifference(edge, soft).antialias > 0);
  const line = (y) => canvas(60, 60, [[5, y, 55, y + 1]]);
  assert.deepEqual(clusters(solidDifference(line(20), line(21))), [], "one pixel is rounding");
  assert.equal(clusters(solidDifference(line(20), line(26))).reduce((sum, { pixels }) => sum + pixels, 0), 100, "both places of a moved hairline");
  assert.deepEqual(clusters(solidDifference(edge, canvas(60, 60))).map(({ box }) => box), [[10, 10, 40, 40]]);
  assert.equal(clusters(solidDifference(edge, canvas(60, 60, [[10, 10, 40, 40, 90]]))).length, 1);
});

test("missing, cut and lowered text are told apart, and a lost line counts", () => {
  const segments = [segment("a~0", [0, 0, 80, 20]), segment("a~1", [0, 30, 80, 50])], page = canvas(100, 60);
  const kinds = (boxes) => compareText(segments, measureText(canvas(100, 60, [[5, 5, 70, 15], [5, 35, 70, 45]]), page, segments), measureText(canvas(100, 60, boxes), page, segments), LIMITS.own).map(({ kind }) => kind);
  assert.deepEqual(kinds([[5, 5, 70, 15], [5, 35, 70, 45]]), []);
  assert.deepEqual(kinds([[5, 5, 70, 15]]), ["missing-ink", "line-count"]);
  assert.deepEqual(kinds([[5, 5, 40, 15], [5, 35, 70, 45]]), ["clipping"]);
  assert.deepEqual(kinds([[5, 7, 70, 17], [5, 35, 70, 45]]), ["baseline"]);
});

test("a fractional page may round either way; another size is reported", () => {
  const entry = { width: 1122.528, height: 793.728 };
  assert.deepEqual(compareDimensions(entry, { width: 1123, height: 794 }), []);
  assert.deepEqual(compareDimensions(entry, { width: 1122, height: 793 }), []);
  assert.equal(compareDimensions(entry, { width: 1280, height: 794 })[0].kind, "dimensions");
});

test("a changed slide is reported for the export it changed in", () => {
  const { exports } = readApproved("pptx"), changed = structuredClone(exports), [entry] = cases;
  changed.keynote[entry.deck].slides[entry.slide] = "0";
  assert.deepEqual(compareExports(cases, exports, exports), []);
  assert.deepEqual(compareExports(cases, exports, changed).map(({ case: id, stage }) => [id, stage]), [[entry.id, "pptx (opt-in: reader keynote)"]]);
});

test("every seeded fault is found at its stage in the drawing and the Node PNG", async () => {
  const out = mkdtempSync(path.join(tmpdir(), "opf-faults-"));
  try {
    const results = await prove({ engines: ["node-png"], out });
    assert.equal(results.length, FAULTS.length * 2);
    assert.deepEqual(results.filter(({ ok }) => !ok), []);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
