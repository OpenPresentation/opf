import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { checkDirectory, checkScheme, contrast, DARK_GROUND_SCHEMES, markdownSummary, oklch } from "./check-palette.mjs";

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "check-palette.mjs");

// A scheme that passes every rule: toned neutrals, a body pair inside 7-13:1, accents that differ in lightness, no red/green pair.
const good = {
  id: "good",
  accent1: "#0B3C5D", accent2: "#E0A030", accent3: "#7A3B3B", accent4: "#2E8B57", accent5: "#D9D9D9", accent6: "#9A7BD0",
  dark1: "#2A2F34", dark2: "#1B2A41", light1: "#FAFAF7", light2: "#E8EDF3",
};
const rules = (record) => checkScheme({ ...good, ...record }).map((f) => `${f.level}:${f.rule}`);

test("the reference scheme passes every rule", () => {
  assert.deepEqual(checkScheme(good), []);
});

test("colour maths matches known values", () => {
  assert.equal(Math.round(contrast("#000000", "#FFFFFF")), 21);
  assert.ok(Math.abs(oklch("#FFFFFF").L - 1) < 1e-3);
  assert.ok(Math.abs(oklch("#000000").L) < 1e-3);
  assert.ok(Math.abs(oklch("#FF0000").h - 29) < 1);
});

test("contrast-base warns when dark1 on light1 is under 7:1", () => {
  // dark1 and light1 also carry the text on light2 and dark2, so a weak one fails the surface rule as well
  assert.ok(rules({ dark1: "#777777" }).includes("warn:contrast-base"));
  assert.ok(rules({ light1: "#444444" }).includes("warn:contrast-base"));
});

test("contrast-surface warns for a dark2 or light2 background under 4.5:1 with its text slot", () => {
  assert.deepEqual(rules({ dark2: "#8A8A8A" }), ["warn:contrast-surface"]);
  assert.deepEqual(rules({ light2: "#777777" }), ["warn:contrast-surface"]);
});

test("accent-lightness warns for accent1 and accent2 of one lightness, not for a distinct hue alone", () => {
  assert.deepEqual(rules({ accent1: "#997929", accent2: "#C15937" }), ["warn:accent-lightness", "report:accent-close"]);
});

test("accent-close only reports (any accent pair within 0.05 of lightness)", () => {
  const found = checkScheme({ ...good, accent3: "#4A8F6B", accent4: "#4A8F6A" });
  assert.deepEqual(found.map((f) => `${f.level}:${f.rule}`), ["report:accent-close"]);
  assert.match(found[0].message, /accent3\/accent4/);
});

test("pure-neutral warns for any slot that is pure white or pure black (DD-01, decision P0.6)", () => {
  assert.deepEqual(rules({ light2: "#FFFFFF" }), ["warn:pure-neutral"]);
  assert.deepEqual(rules({ hyperlink: "#000000" }), ["warn:pure-neutral"]);
  const both = checkScheme({ ...good, light1: "#ffffff", dark1: "#000000" }).filter((f) => f.rule === "pure-neutral");
  assert.equal(both.length, 1);
  assert.equal(both[0].level, "warn");
  assert.match(both[0].message, /dark1 is pure black.*light1 is pure white/);
});

test("contrast-band warns a body pair outside 7-13:1 on a light ground and 11-15:1 on a dark one (DD-01, decision P0.6)", () => {
  assert.deepEqual(rules({ dark1: "#111418" }), ["warn:contrast-band"]);
  assert.ok(rules({ dark1: "#777777" }).includes("warn:contrast-band"));
  // night draws on dark1: a pair that is soft on a light ground is too weak there
  const night = (record) => checkScheme({ ...good, id: "night", ...record }).map((f) => `${f.level}:${f.rule}`);
  assert.ok(DARK_GROUND_SCHEMES.has("night"));
  assert.deepEqual(night({ dark1: "#3A4046" }), ["warn:contrast-band"]);
  assert.deepEqual(night({ dark1: "#1F2429" }), []);
  assert.deepEqual(night({ dark1: "#111418" }), ["warn:contrast-band"]);
});

test("red-green reports a red and green accent1/accent2 of similar lightness, either order", () => {
  const red = "#C0392B";
  const green = "#2E8B3D";
  assert.ok(rules({ accent1: red, accent2: green }).includes("report:red-green"));
  assert.ok(rules({ accent1: green, accent2: red }).includes("report:red-green"));
  // a dark red with a light green differ in lightness, so the pair is distinguishable
  assert.ok(!rules({ accent1: "#7A1010", accent2: "#A8E6A1" }).includes("report:red-green"));
});

test("a missing or malformed slot fails", () => {
  const { accent3, ...rest } = good;
  assert.deepEqual(checkScheme(rest).map((f) => f.rule), ["slots"]);
  assert.deepEqual(checkScheme({ ...good, dark1: "black" }).map((f) => f.rule), ["slots"]);
});

function catalogWith(records) {
  const dir = mkdtempSync(path.join(tmpdir(), "palette-"));
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "index.json"), "{}");
  for (const r of records) writeFileSync(path.join(dir, `${r.id}.json`), JSON.stringify(r));
  return dir;
}

test("a directory run never fails on a color choice, only on a record that is not valid, and skips index.json", () => {
  const clean = catalogWith([good]);
  const weak = catalogWith([good, { ...good, id: "weak", dark1: "#777777" }]);
  const { accent3, ...rest } = good;
  const invalid = catalogWith([good, { ...rest, id: "invalid" }]);
  const run = (dir) => spawnSync(process.execPath, [script, "--dir", dir, "--quiet"], { encoding: "utf8" });
  try {
    assert.deepEqual(checkDirectory(clean).warnings, []);
    const result = checkDirectory(weak);
    assert.equal(result.ok, true);
    assert.ok(result.warnings.some((f) => f.id === "weak" && f.rule === "contrast-base"));
    assert.equal(run(clean).status, 0);
    assert.equal(run(weak).status, 0);
    assert.match(run(weak).stdout, /warn {3}weak \[contrast-base\]/);
    assert.equal(checkDirectory(invalid).ok, false);
    assert.equal(run(invalid).status, 1);
  } finally {
    for (const dir of [clean, weak, invalid]) rmSync(dir, { recursive: true, force: true });
  }
});

test("report-only findings do not fail and appear in the markdown summary", () => {
  const dir = catalogWith([{ ...good, id: "plain", accent3: "#4A8F6B", accent4: "#4A8F6A" }]);
  try {
    const result = checkDirectory(dir);
    assert.equal(result.ok, true);
    assert.match(markdownSummary(result), /\| plain \| accent-close \|/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("today's gallery catalog holds valid records", () => {
  assert.deepEqual(checkDirectory().failures, []);
});
