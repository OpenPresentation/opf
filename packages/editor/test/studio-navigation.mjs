import assert from "node:assert/strict";
import test from "node:test";
import { pathAt } from "@openpresentation/opf/source";
import { opfPathToJsonPointer, splitOpfPath } from "../dist/index.js";
import { chartStudio, contentStudios, studioSelection, studioSelectionParams } from "../dist/object-studio.js";
import { locateText } from "../dist/source-ranges.js";
import { studioExamples, studioKinds } from "../dist/studio-catalog.js";
import { focusStudioError, followStudioCursor, resolveStudioPointer, revealStudioObject } from "../dist/studio-navigation.js";

test("unnamed objects follow unique moves and keep ordinary edits at their own position", () => {
  const a = { chart: { type: "column", title: "Orders" } };
  const b = { chart: { type: "column", title: "Returns" } };
  const c = { chart: { title: "Returns", type: "column" } };
  const doc = (...blocks) => ({ slides: [{ blocks }] });
  const path = "/slides/0/blocks/1/chart";
  const from = doc(a, b);
  assert.equal(resolveStudioPointer(from, doc(c, a), path), "/slides/0/blocks/0/chart");
  assert.equal(resolveStudioPointer(from, doc({}, a, c), path), "/slides/0/blocks/2/chart");
  assert.equal(resolveStudioPointer(from, doc(a, { chart: { title: "Refunds" } }), path), path);
  assert.equal(resolveStudioPointer(from, doc(a), path), undefined);
  assert.equal(resolveStudioPointer(from, doc(c, b), path), undefined);
  assert.equal(resolveStudioPointer(doc(c, b), doc(a, b, c), path), undefined);
  assert.equal(resolveStudioPointer(from, doc({ chart: { title: "Refunds" } }, a), path), undefined);
});

test("a nested move can mix IDs with unnamed items without rewriting numeric record keys", () => {
  const wrap = blocks => ({ id: "root", blocks });
  const a = { text: "note" }, b = { chart: { title: "Sales" } };
  const deck = (...blocks) => ({ slides: [{ id: "start", blocks }] });
  const path = "/slides/0/blocks/0/blocks/1/chart";
  const from = deck(wrap([a, b]));
  assert.equal(resolveStudioPointer(from, deck(a, wrap([b, a])), path), "/slides/0/blocks/1/blocks/0/chart");
  assert.equal(resolveStudioPointer(from, deck({ blocks: [a, b] }), path), undefined);
  assert.equal(resolveStudioPointer(from, deck(wrap([a, b]), wrap([a, b])), path), undefined);
  const key = "/datasets/2026/rows";
  assert.equal(resolveStudioPointer({ datasets: { 2026: {} } }, { datasets: { 2026: { rows: [] } } }, key), key);
});

function workspace() {
  const input = {};
  const ownerDocument = { activeElement: input };
  const deck = { slides: [{}, { blocks: [{ chart: {} }, { blocks: [{ chart: {} }] }] }] };
  return {
    sourcePane: { element: { ownerDocument, contains: (node) => node === input } },
    sourceState: { status: { kind: "valid" } },
    readSource: () => ({ draft: false }),
    getDocument: () => deck,
    slideIndex: 0,
    setSlide(index) { this.slideIndex = index; return true; },
  };
}

test("each starter object has an exact source location that leads back to its controls", () => {
  for (const kind of studioKinds) {
    const adapter = contentStudios[kind];
    for (const { document: deck } of studioExamples(kind)) {
      const editor = workspace();
      editor.getDocument = () => deck;
      const text = JSON.stringify(deck, null, 2);
      for (const index of deck.slides.keys()) {
        for (const target of adapter.objects(deck, index)) {
          const name = kind + " " + target.path;
          const params = studioSelectionParams(index, target);
          assert.deepEqual(studioSelection(adapter, deck, new URLSearchParams(params.toString())),
            { slideIndex: index, initialObject: target.path }, name);
          const range = locateText("json", text, splitOpfPath(target.parts ?? target.path), "entry");
          assert.ok(range?.exact, name);
          const pointer = opfPathToJsonPointer(pathAt(text, "json", range.from).path);
          if (!pointer) assert.equal(target.path, "", name);
          else assert.equal(followStudioCursor(editor, adapter, pointer)?.path, target.path, name);
        }
      }
    }
  }
});

test("Studio links keep the chosen slide and chart and reject stale selections", () => {
  const deck = workspace().getDocument();
  const target = chartStudio.objects(deck, 1)[1];
  const params = studioSelectionParams(1, target);
  assert.equal(params.get("object"), "/slides/1/blocks/1/blocks/0/chart");
  assert.deepEqual(studioSelection(chartStudio, deck, params), { slideIndex: 1, initialObject: target.path });
  assert.equal(studioSelection(chartStudio, { slides: deck.slides.slice(1) }, new URLSearchParams()).initialObject, "slides.0.blocks.0.chart");
  for (const query of ["slide=2", "slide=1&slide=0", "slide=01", "slide=-1", "slide=1&object=/slides/1/blocks/0",
    "slide=1&object=/slides/1/blocks/0/chart&object=/slides/1/blocks/1/blocks/0/chart", "slide=1&object=/__proto__"]) {
    assert.throws(() => studioSelection(chartStudio, deck, new URLSearchParams(query)), /Studio link/);
  }
  deck.slides[1].blocks.pop();
  assert.throws(() => studioSelection(chartStudio, deck, params), /missing/);
});

test("source navigation switches slide and follows the nested chart, even from an empty slide", () => {
  const editor = workspace();
  const follow = (pointer) => followStudioCursor(editor, chartStudio, pointer)?.path;
  assert.equal(follow("/slides/1/blocks/1/blocks/0/chart/data/columns/1"), "slides.1.blocks.1.blocks.0.chart");
  assert.equal(editor.slideIndex, 1);
  assert.equal(follow("/slides/1/blocks/0/chart"), "slides.1.blocks.0.chart");
  assert.equal(follow("/slides/3/chart"), undefined);
  assert.equal(editor.slideIndex, 1);
  assert.equal(follow("/slides/0"), undefined);
  assert.equal(editor.slideIndex, 0);
});

test("late cursor notifications, rejected slide switches and drafts leave controls alone", () => {
  for (const change of [
    (editor) => { editor.sourcePane.element.ownerDocument.activeElement = {}; },
    (editor) => { editor.sourceState.status.kind = "error"; },
    (editor) => { editor.readSource = () => ({ draft: true }); },
    (editor) => { editor.setSlide = () => false; },
  ]) {
    const editor = workspace();
    change(editor);
    assert.equal(followStudioCursor(editor, chartStudio, "/slides/1/blocks/0/chart"), undefined);
    assert.equal(editor.slideIndex, 0);
  }
});

test("choose the deepest complete pointer and preserve custom IDs when revealing it", () => {
  const editor = workspace();
  const record = { parts: ["datasets", "report.v2/a~b"], path: "datasets.report.v2/a~b" };
  const parent = { path: "datasets" };
  const adapter = { objects: () => [record, parent] };
  const pointer = "/datasets/report.v2~1a~0b";
  assert.equal(followStudioCursor(editor, adapter, pointer + "/rows/1"), record);
  assert.equal(followStudioCursor(editor, adapter, pointer + "2/rows/1"), parent);
  const calls = [];
  const pane = { revealPath(...args) { calls.push(args); return { from: 14, to: 120 }; } };
  revealStudioObject(pane, record);
  assert.deepEqual(calls, [[pointer, { flash: true }]]);
  revealStudioObject(pane, record, true);
  assert.deepEqual(calls.at(-1), [{ from: 14 }, { focus: true, select: true }]);
});

test("jump to the first error past warnings and focus source if no range is available", () => {
  const editor = workspace();
  let selected;
  const errors = [{ severity: "warning" }, { severity: "error", message: "Missing type" }, { severity: "error" }];
  editor.sourcePane.getProblems = () => errors;
  editor.sourcePane.showProblem = (index) => { selected = index; return true; };
  editor.focus = (area) => { selected = area; };
  assert.equal(focusStudioError(editor), "Missing type");
  assert.equal(selected, 1);
  errors.length = 1;
  focusStudioError(editor);
  assert.equal(selected, "source");
});
