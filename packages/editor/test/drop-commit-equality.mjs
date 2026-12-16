// DD-46: a Studio drop commit skips work that cannot change its answer. Each skip is checked here against the full path, on the deck of
// the Studio perf suite (studio-perf-browser.mjs, 300 slides) and on examples:
// - the slide adapter hands the session the report it checked the prepared document with, and the session keeps it only for exactly that
//   document: every step leaves the same document and the same report as a session that checks the same patches itself;
// - the canvas draws a slide with `toSvg` (which validates) and then binds its geometry without validating the same document again: the
//   geometry equals the validated one, and a document the renderer refuses still throws from `toSvg`;
// - the slide adapter keeps the slide keys of one version of the document: the keys of this document after every step;
// - the conversion targets and the continuation read the session's frozen snapshot (the continuation keeps a frozen deck's key): the same
//   answers as from a mutable copy of the same document.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gallery } from "@openpresentation/gallery";
import { toIdPointer } from "@openpresentation/opf/ids";
import { resolvePresentation, toSvg } from "@openpresentation/opf-render/svg";
import { loadFonts } from "@openpresentation/opf-render/fonts-node";
import { checkFormat } from "../dist/checks.js";
import { createEditorSession } from "../dist/index.js";
import { createSlideAdapter } from "../dist/slide-adapter.js";
import { blockConversionTargets } from "../dist/block-convert.js";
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
// Every slide of a short deck; the first, middle and last of a long one.
const sample = (count) => (count > 16 ? [0, Math.floor(count / 2), count - 1] : Array.from({ length: count }, (_, index) => index));
const decks = [
  ["the perf suite's deck", perfDeck(300)],
  ...["kinds/cards.opf.json", "kinds/metrics.opf.json", "kinds/process.opf.json", "showcase/studio/studio.opf.json", "technical/block-composition.opf.json", "technical/columns.opf.json"].map((name) => [name, read(name)]),
];

// --- the prepared report ------------------------------------------------------------------------------------------------------------
// The adapter commits through a session that also applies every change to a control session without the report (the full path).
let reused = 0, given = 0;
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
        if (validated) given += 1;
        const change = target.applyPatch(patches, meta, applyOptions);
        if (validated && target.validation === validated.validation) reused += 1;
        control.applyPatch(patches, meta, rest);
        return change;
      };
    },
  });
  const adapter = createSlideAdapter(watched);
  const same = (step) => {
    assert.deepEqual(session.presentation, control.presentation, `${name} ${step}: the same document`);
    assert.deepEqual(session.validation, control.validation, `${name} ${step}: the same report as the session's own check`);
    assert.deepEqual(session.validation, checkFormat(session.presentation, { catalogs: session.catalogs }), `${name} ${step}: the report of this document`);
    const document = session.presentation;
    assert.deepEqual(adapter.slides().map((slide) => slide.key), document.slides.map((_, index) => toIdPointer(document, `/slides/${index}`)), `${name} ${step}: the slide keys of this document`);
  };
  const slideCount = session.presentation.slides.length;
  for (const index of sample(slideCount)) {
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
      same(`drop ${round}`);
    }
  }
  adapter.destroy();
}
assert.ok(given > 100, `the adapter handed the session its report on most commits (${given})`);
assert.equal(reused, given, "the session kept every report it was handed for exactly its document");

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
  for (const index of sample(count)) {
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
for (const [name, deck] of decks) {
  const session = createEditorSession(structuredClone(deck), { catalogs });
  session.assignIds();
  const frozen = session.snapshot().presentation;
  assert.ok(Object.isFrozen(frozen) && Object.isFrozen(frozen.slides), `${name}: the snapshot is frozen`);
  const copy = session.presentation;
  frozen.slides.forEach((slide, index) => {
    for (const path of (slide.blocks ?? []).map((_, at) => `slides.${index}.blocks.${at}`))
      assert.deepEqual(blockConversionTargets(frozen, path, { catalogs: session.catalogs }), blockConversionTargets(copy, path, { catalogs: session.catalogs }), `${name} ${path}: the same conversion targets`);
  });
  clearContinuations();
  const fromCopy = continuationOf(copy, { catalogs: session.catalogs });
  clearContinuations();
  const fromFrozen = continuationOf(frozen, { catalogs: session.catalogs });
  assert.deepEqual(fromFrozen, fromCopy, `${name}: the same continuation`);
  clearContinuations();
  assert.deepEqual(continuationOf(frozen, { catalogs: session.catalogs }), fromCopy, `${name}: the same continuation from the frozen deck's kept key`);
}
{
  // A continued slide, as host-continuation.mjs has it: the frozen deck's kept key follows each new version.
  const timeline = (index) => ({ timeline: { name: `Workstream ${index + 1}`, events: [{ when: "May", what: "Baseline" }, { when: "Jun", what: "Pilot" }, { when: "Jul", what: "Scale" }, { when: "Aug", what: "Embed" }] } });
  const session = createEditorSession({ name: "Plan", slides: [{ id: "intro", title: "Plan" }, { id: "plan", layout: "process", title: "Execution paths", blocks: Array.from({ length: 8 }, (_, index) => timeline(index)) }] }, { catalogs });
  clearContinuations();
  const first = continuationOf(session.snapshot().presentation, { catalogs: session.catalogs });
  clearContinuations();
  assert.deepEqual(first, continuationOf(session.presentation, { catalogs: session.catalogs }), "a continued deck: the same answer from the frozen snapshot");
  session.applyPatch([{ op: "replace", path: "/slides/1/blocks", value: session.presentation.slides[1].blocks.slice(0, 2) }]);
  const fewer = continuationOf(session.snapshot().presentation, { catalogs: session.catalogs });
  clearContinuations();
  assert.deepEqual(fewer, continuationOf(session.presentation, { catalogs: session.catalogs }), "after an edit: the answer of the new version");
}

console.log(`drop commit equality: ${given} prepared reports kept, the geometry, conversion targets and continuation equal over ${decks.length} decks`);
