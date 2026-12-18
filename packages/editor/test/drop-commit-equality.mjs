// DD-46: a Studio drop commit skips work that cannot change its answer. Each skip is checked here against the full path, on the deck of
// the Studio perf suite (studio-perf-browser.mjs, 300 slides) and on examples:
// - the slide adapter hands the session the report it checked the prepared document with, and the session keeps it only for exactly that
//   document: every step leaves the same document and the same report as a session that checks the same patches itself;
// - the canvas draws a slide with `toSvg` (which validates) and then binds its geometry without validating the same document again: the
//   geometry equals the validated one, and a document the renderer refuses still throws from `toSvg`;
//   (moves, reorders, groups, duplicates, deletes, pastes, undo and redo, a theme and a variant between drops, a catalog change during a
//   gesture: the gesture's report has the old catalogs and is not kept, the next one has the new catalogs and is);
// - the slide adapter keeps the slide keys of one version of the document: the keys of this document after every step;
// - the conversion targets and the continuation read the session's snapshot (the continuation keeps such a deck's key): the same answers
//   as from a mutable copy of the same document, for blocks, implicit content, metric groups and dataset tables; a different date,
//   measurement or document asks again.
// The Studio's own caches (Convert to, the cell layouts) are in studio-browser.mjs section 18.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gallery } from "@openpresentation/gallery";
import { documentHash, toIdPointer } from "@openpresentation/opf/ids";
import { resolvePresentation, toSvg } from "@openpresentation/opf-render/svg";
import { loadFonts } from "@openpresentation/opf-render/fonts-node";
import { checkFormat } from "../dist/checks.js";
import { createEditorSession } from "../dist/index.js";
import { createSlideAdapter } from "../dist/slide-adapter.js";
import { blockConversionTargets } from "../dist/block-convert.js";
import { switchDimension } from "../dist/switches.js";
import { setDesignVariant } from "../dist/design-variants.js";
import { clearContinuations, continuationOf } from "../dist/continuation.js";

const catalogs = [gallery];
const examples = new URL("../../../examples/", import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, examples), "utf8"));
const perfDeck = (count) => ({
  name: "Three hundred slides",
  language: "en-US",
  design: { theme: "studio", fontScheme: "roboto" },
  slides: Array.from({ length: count }, (_, index) => ({
    id: `s${index + 1}`,
    title: `Slide ${index + 1}`,
    composition: { mode: "row" },
    blocks: [
      { id: `s${index + 1}-a`, text: `First block on slide ${index + 1}` },
      { id: `s${index + 1}-b`, items: ["One point", "Another point"] },
      { id: `s${index + 1}-c`, metric: { value: index + 1, label: "Slide number" } },
    ],
  })),
});
// Every slide of a short deck; the first, middle and last of a long one (`few`: only the middle one).
const sample = (count, few = false) => (count > 16 ? (few ? [Math.floor(count / 2)] : [0, Math.floor(count / 2), count - 1]) : Array.from({ length: count }, (_, index) => index));
const decks = [
  ["the perf suite's deck", perfDeck(300)],
  ...["kinds/cards.opf.json", "kinds/metrics.opf.json", "kinds/process.opf.json", "showcase/studio/studio.opf.json", "technical/block-composition.opf.json", "technical/columns.opf.json"].map((name) => [name, read(name)]),
];

// --- the prepared report ------------------------------------------------------------------------------------------------------------
// The adapter commits through a session that also applies every change to a control session without the report (the full path).
let reused = 0, given = 0, lastGiven = null, catalogChecked = false;
for (const [name, deck] of decks) {
  const session = createEditorSession(structuredClone(deck), { catalogs, rejectInvalid: true });
  session.assignIds();
  const control = createEditorSession(session.presentation, { catalogs, rejectInvalid: true });
  const watched = new Proxy(session, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property !== "applyPatch") return typeof value === "function" ? value.bind(target) : value;
      return (patches, meta, applyOptions = {}) => {
        const { validated, ...rest } = applyOptions;
        if (validated) { given += 1; lastGiven = validated; }
        const change = target.applyPatch(patches, meta, applyOptions);
        if (validated && target.validation === validated.validation) reused += 1;
        control.applyPatch(patches, meta, rest);
        return change;
      };
    },
  });
  const adapter = createSlideAdapter(watched);
  const big = session.presentation.slides.length > 16;
  const same = (step, keys = !big) => {
    assert.deepEqual(session.presentation, control.presentation, `${name} ${step}: the same document`);
    assert.deepEqual(session.validation, control.validation, `${name} ${step}: the same report as the session's own check`);
    assert.deepEqual(session.validation, checkFormat(session.presentation, { catalogs: session.catalogs }), `${name} ${step}: the report of this document`);
    if (!keys) return;
    const document = session.presentation;
    assert.deepEqual(adapter.slides().map((slide) => slide.key), document.slides.map((_, index) => toIdPointer(document, `/slides/${index}`)), `${name} ${step}: the slide keys of this document`);
  };
  const slideCount = session.presentation.slides.length;
  for (const index of sample(slideCount, big)) {
    adapter.setSlide(index);
    const scene = adapter.scene();
    for (const container of scene.nodes.filter((node) => ["slide", "group", "region"].includes(node.kind))) {
      const children = scene.contentChildren(container.key).filter((node) => node.kind !== "region");
      const steps = [];
      if (children.length >= 2) {
        steps.push(["move later", "moveBy", [children[0].key], 1], ["move earlier", "moveBy", [children[0].key], -1]);
        steps.push(["reorder", "move", [children.at(-1).key], container.key, 0]);
        steps.push(["group", "group", [children[0].key, children[1].key]]);
      }
      if (children.length) steps.push(["duplicate", "duplicate", [children[0].key]], ["delete", "delete", [children.at(-1).key]], ["paste", "paste", adapter.copy([children[0].key]), { target: container.key, index: 0 }]);
      for (const [label, command, ...args] of steps) {
        const result = adapter.apply(command, ...args);
        same(`slide ${index} ${label}`);
        if (result.changed) {
          adapter.undo();
          control.undo();
          same(`slide ${index} ${label} undone`);
          adapter.redo();
          control.redo();
          same(`slide ${index} ${label} redone`);
          adapter.undo();
          control.undo();
          same(`slide ${index} ${label} undone again`);
        }
        adapter.setSlide(index);
      }
    }
  }
  // Thirty moves of one block, as the perf suite's drop commit makes them.
  if (name === "the perf suite's deck") {
    adapter.setSlide(150);
    const key = adapter.scene().contentChildren(adapter.scene().nodes[0].key).find((node) => node.kind !== "region" && node.kind !== "heading").key;
    for (let round = 0; round < 30; round += 1) {
      const moved = adapter.apply("moveBy", [key], round % 2 ? -1 : 1);
      assert.equal(moved.changed, true, `move ${round} applies`);
      same(`drop ${round}`, round % 10 === 9);
      // A theme, then a variant between drops (through the watched session, so the control session takes them too).
      if (round === 10) assert.equal(switchDimension(watched, "themes", "night").changed, true, "the theme changes");
      if (round === 20) assert.equal(setDesignVariant(watched, { background: "dark1", accents: ["accent2", "accent1", "accent3", "accent4", "accent5", "accent6"] }).changed, true, "the variant changes");
      if (round === 10 || round === 20) same(`design change after drop ${round}`, true);
    }
  }
  // A catalog change while a gesture previews a move.
  if (name === "kinds/cards.opf.json") {
    // The children of the first container on the slide that holds two or more.
    const movable = () => {
      const scene = adapter.scene();
      for (const container of scene.nodes.filter((node) => ["slide", "group", "region"].includes(node.kind))) {
        const children = scene.contentChildren(container.key).filter((node) => node.kind !== "region");
        if (children.length >= 2) return children;
      }
      return [];
    };
    const slide = sample(slideCount).find((index) => adapter.setSlide(index) && movable().length >= 2);
    const children = slide === undefined ? [] : (adapter.setSlide(slide), movable());
    if (children.length >= 2) {
      // The gesture's document is unchanged (a catalog change edits no document), so it lands; its report was made with the old catalogs,
      // so the session checks the document itself.
      adapter.begin("Move");
      adapter.preview(adapter.prepare("moveBy", [children[0].key], 1));
      const extra = { source: "https://example.test/dd-46", themes: {} };
      session.setCatalogs([gallery, extra]);
      control.setCatalogs([gallery, extra]);
      let before = given;
      assert.equal(adapter.commit(), true, "the gesture lands");
      assert.equal(given, before + 1, "it hands its report");
      assert.notEqual(lastGiven.catalogs, session.catalogs, "made with the old catalogs");
      assert.notEqual(session.validation, lastGiven.validation, "so the session checks the document itself");
      same("gesture across the catalog change");
      before = given;
      assert.equal(adapter.apply("moveBy", [children[0].key], 1).changed, true);
      assert.equal(given, before + 1, "the next move hands its report");
      assert.equal(lastGiven.catalogs, session.catalogs, "checked with the session's new catalogs");
      assert.equal(session.validation, lastGiven.validation, "and the session keeps it");
      same("move after the catalog change");
      catalogChecked = true;
    }
  }
  adapter.destroy();
}
assert.ok(given > 100, `the adapter handed the session its report on most commits (${given})`);
assert.equal(reused, given - 1, "the session kept every report it was handed for exactly its document and catalogs (all but the gesture's)");
assert.ok(catalogChecked, "the catalog change was checked");

// A report for another document, or for other catalogs, is not used.
{
  const session = createEditorSession(perfDeck(3), { catalogs, rejectInvalid: true });
  const before = session.validation;
  const other = perfDeck(3);
  other.slides[0].title = "Another title";
  const report = checkFormat(other, { catalogs: session.catalogs });
  session.applyPatch([{ op: "replace", path: "/slides/0/title", value: "Changed" }], {}, { validated: { document: other, validation: report, catalogs: session.catalogs } });
  assert.notEqual(session.validation, report, "a report for another document is not used");
  assert.notEqual(session.validation, before);
  const elsewhere = checkFormat(session.presentation, { catalogs: [gallery] });
  session.applyPatch([{ op: "replace", path: "/slides/0/title", value: "Changed again" }], {}, { validated: { document: session.presentation, validation: elsewhere, catalogs: [gallery] } });
  assert.notEqual(session.validation, elsewhere, "a report for other catalogs is not used");
}

// --- the canvas geometry ------------------------------------------------------------------------------------------------------------
const fonts = await loadFonts({ pack: "office", substitutionPolicy: "visual" });
for (const [name, deck] of decks) {
  const session = createEditorSession(structuredClone(deck), { catalogs });
  const presentation = session.snapshot().presentation;
  const options = (extra) => ({ variables: false, catalogs: session.catalogs, fonts, text: "system", ...extra });
  const count = presentation.slides.length;
  for (const index of sample(count, true)) {
    const svg = toSvg(presentation, index + 1, options({ trace: true }));
    assert.equal(svg, toSvg(structuredClone(presentation), index + 1, options({ trace: true })), `${name} slide ${index}: the same SVG from the snapshot`);
    const checked = resolvePresentation(presentation, options(), { slides: [index] }).slides[index].geometry;
    const unchecked = resolvePresentation(presentation, options({ validate: false }), { slides: [index] }).slides[index].geometry;
    assert.deepEqual(unchecked, checked, `${name} slide ${index}: the geometry without the second check equals the checked one`);
  }
}
{
  const invalid = perfDeck(2);
  invalid.slides[1].blocks[0].text = 42;
  assert.throws(() => toSvg(invalid, 2, { variables: false, catalogs, fonts, text: "system", trace: true }), { code: "invalid-opf" }, "the canvas's toSvg still refuses an invalid document before any geometry is bound");
}

// --- conversion targets and continuation ---------------------------------------------------------------------------------------------
// A timeline that, eight to a slide, overflows and continues (host-continuation.mjs).
const longTimeline = (index) => ({ timeline: { name: `Workstream ${index + 1} execution path`, description: `Major milestones for workstream ${index + 1}.`, events: [
  { when: "May", what: "Baseline", description: "Confirm current state, owners, and constraints." },
  { when: "Jun", what: "Pilot", description: "Run a narrow pilot with visible success criteria." },
  { when: "Jul", what: "Scale", description: "Expand the approach after risk review." },
  { when: "Aug", what: "Embed", description: "Move reporting and routines into steady-state operations." },
] } });
// Every content path: the slide itself (implicit content, a slide of metrics), each block and each block of a group.
const contentPaths = (slide, index) => {
  const out = [`slides.${index}`];
  const walk = (blocks, prefix) => (blocks ?? []).forEach((block, at) => { out.push(`${prefix}.blocks.${at}`); if (Array.isArray(block?.blocks)) walk(block.blocks, `${prefix}.blocks.${at}`); });
  walk(slide.blocks, `slides.${index}`);
  return out;
};
const convertible = new Set();
for (const [name, deck] of [...decks, ...["technical/data-sources.opf.json", "technical/computed-metrics.opf.json"].map((file) => [file, read(file)])]) {
  const session = createEditorSession(structuredClone(deck), { catalogs });
  session.assignIds();
  const frozen = session.snapshot().presentation;
  assert.ok(Object.isFrozen(frozen) && Object.isFrozen(frozen.slides), `${name}: the snapshot is frozen`);
  const copy = session.presentation;
  frozen.slides.forEach((slide, index) => {
    for (const path of contentPaths(slide, index)) {
      const targets = blockConversionTargets(frozen, path, { catalogs: session.catalogs });
      assert.deepEqual(targets, blockConversionTargets(copy, path, { catalogs: session.catalogs }), `${name} ${path}: the same conversion targets`);
      if (targets.length) convertible.add(`${name} ${path}`);
    }
  });
  // The 300-slide deck's continuation composes every slide; the continued deck below checks it across a theme and a variant change.
  if (frozen.slides.length > 16) continue;
  clearContinuations();
  const fromCopy = continuationOf(copy, { catalogs: session.catalogs });
  clearContinuations();
  const fromFrozen = continuationOf(frozen, { catalogs: session.catalogs });
  assert.deepEqual(fromFrozen, fromCopy, `${name}: the same continuation`);
  clearContinuations();
  assert.deepEqual(continuationOf(frozen, { catalogs: session.catalogs }), fromCopy, `${name}: the same continuation from the frozen deck's kept key`);
}
// The paths the review asked for: implicit content holding a dataset table, a slide of metrics (a group), blocks.
assert.ok(convertible.has("technical/data-sources.opf.json slides.1"), "a slide's own table of a dataset has conversion targets from the snapshot");
assert.ok(convertible.has("kinds/cards.opf.json slides.2"), "a slide of metric blocks (a group) has conversion targets from the snapshot");
let continuedDeck;
{
  // A continued slide, as host-continuation.mjs has it: the frozen deck's kept key follows each new version.
  const timeline = longTimeline;
  const session = createEditorSession({ name: "Plan", slides: [{ id: "intro", title: "Plan" }, { id: "plan", layout: "process", title: "Execution paths", blocks: Array.from({ length: 8 }, (_, index) => timeline(index)) }] }, { catalogs });
  clearContinuations();
  const first = continuationOf(session.snapshot().presentation, { catalogs: session.catalogs });
  assert.ok(first, "the eight timelines continue");
  continuedDeck = first;
  clearContinuations();
  assert.deepEqual(first, continuationOf(session.presentation, { catalogs: session.catalogs }), "a continued deck: the same answer from the frozen snapshot");
  session.applyPatch([{ op: "replace", path: "/slides/1/blocks", value: session.presentation.slides[1].blocks.slice(0, 2) }]);
  const fewer = continuationOf(session.snapshot().presentation, { catalogs: session.catalogs });
  clearContinuations();
  assert.deepEqual(fewer, continuationOf(session.presentation, { catalogs: session.catalogs }), "after an edit: the answer of the new version");
  // A theme change: the answer of the new version. (Each answer for the eight timelines takes about half a second to compose, so the
  // variant change is checked against the control session above, not here.)
  session.undo();
  assert.equal(switchDimension(session, "themes", "night").changed, true);
  const themed = continuationOf(session.snapshot().presentation, { catalogs: session.catalogs });
  clearContinuations();
  assert.deepEqual(themed, continuationOf(session.presentation, { catalogs: session.catalogs }), "after a theme change: the answer of the new version");
  session.undo();
  // The kept key is the deck's: another date, another measurement or another document asks again.
  const frozen = session.snapshot().presentation;
  clearContinuations();
  const dated = continuationOf(frozen, { catalogs: session.catalogs, date: "2026-01-15" });
  assert.equal(continuationOf(frozen, { catalogs: session.catalogs, date: "2026-01-15" }), dated, "the same date: the kept answer");
  const otherDate = continuationOf(frozen, { catalogs: session.catalogs, date: "2026-06-15" });
  assert.ok(otherDate, "another date: an answer");
  assert.notEqual(otherDate, dated, "another date asks again");
  // Two equal measurements (a width per character: the real faces take seconds here), told apart by their objects only.
  const measurer = () => { const counted = { calls: 0, textMeasurement: { measure: (text, size) => { counted.calls += 1; return text.length * size * 0.5; } } }; return counted; };
  const measured = measurer(), remeasured = measurer();
  clearContinuations();
  const measuredOnce = continuationOf(frozen, { catalogs: session.catalogs, fonts: measured });
  assert.ok(measured.calls > 0, "the measurement measures");
  const calls = measured.calls;
  assert.equal(continuationOf(frozen, { catalogs: session.catalogs, fonts: measured }), measuredOnce, "the same measurement: the kept answer");
  assert.equal(measured.calls, calls, "and nothing measured again");
  const again = continuationOf(frozen, { catalogs: session.catalogs, fonts: remeasured });
  assert.ok(remeasured.calls > 0, "another measurement object asks again");
  assert.notEqual(again, measuredOnce, "and gives its own answer");
  assert.deepEqual(again, measuredOnce, "the same as the first, as the two measure alike");
}
{
  // A deck with no block units has no continuation, and its kept key does not outlive an edit that adds a slide of eight timelines.
  const timeline = longTimeline;
  const session = createEditorSession({ name: "Plan", slides: [{ id: "intro", title: "Plan" }] }, { catalogs });
  clearContinuations();
  assert.equal(continuationOf(session.snapshot().presentation, { catalogs: session.catalogs }), null, "no block units: no continuation");
  session.applyPatch([{ op: "add", path: "/slides/1", value: { id: "plan", layout: "process", title: "Execution paths", blocks: Array.from({ length: 8 }, (_, index) => timeline(index)) } }]);
  const added = continuationOf(session.snapshot().presentation, { catalogs: session.catalogs });
  assert.ok(added, "the added slide continues");
  assert.deepEqual(added, continuedDeck, "the answer of the new version: the continued deck's above");
}

console.log(`drop commit equality: ${given} prepared reports kept, the geometry, conversion targets and continuation equal over ${decks.length} decks`);
