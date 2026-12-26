import assert from "node:assert/strict";
import { gallery } from "@openpresentation/gallery";
import { createEditorSession } from "../dist/index.js";
import { structureObjects } from "../dist/studio-structure.js";
import { studioExamples } from "../dist/studio-catalog.js";
import { trackWeightPlan } from "../dist/studio-track-weights.js";

function open(deck, kind = "composition", index = 0) {
  const session = createEditorSession(deck, { catalogs: [gallery], rejectInvalid: true });
  const editor = { session, slideIndex: 0, getDocument: () => session.snapshot().presentation };
  const plan = () => trackWeightPlan(structureObjects(editor.getDocument(), 0, kind)[index], editor);
  return { session, plan };
}

const deck = { slides: [{
  id: "tide", notes: "Call before seven.", composition: { mode: "row", gap: 0.02, weights: [1, 10] },
  blocks: [{ text: "Keep the east pier clear." }, { metric: { value: "8:15", label: "Ferry arrival" } }],
}] };
{
  const { session, plan } = open(deck);
  const original = plan();
  assert.deepEqual(original.initial, [1, 10]);
  assert.equal(original.vertical, false);
  for (const bad of [[1], [2, 1, 1], [0, 1], [NaN, 5], [101, 1], [-1, 2]]) {
    assert.throws(() => original.apply(bad), /weight/);
  }
  original.apply([1, 10]);
  assert.equal(session.canUndo, false);
  original.apply([3, 2]);
  const repaired = structuredClone(deck);
  repaired.slides[0].composition.weights = [3, 2];
  assert.deepEqual(session.presentation, repaired);
  assert.deepEqual(plan().initial, [3, 2]);
  assert.throws(() => original.apply([1, 2]), /changed/);
  session.undo();
  assert.deepEqual(session.presentation, deck);
  assert.equal(session.canUndo, false);
  session.redo();
  plan().apply(null);
  assert.deepEqual(session.presentation.slides[0].composition, { mode: "row", gap: 0.02 });
  session.undo();
  assert.deepEqual(session.presentation, repaired);
}
{
  const grid = structuredClone(studioExamples("composition")[0].document);
  grid.slides[0].composition.weights = [1, 2, 7];
  const { session, plan } = open(grid);
  assert.deepEqual(plan().initial, [1, 2]);
  plan().apply([0.001, 100]);
  assert.deepEqual(session.presentation.slides[0].composition.weights, [0.001, 100, 7]);
  session.undo();
  assert.deepEqual(session.presentation, grid);
}
{
  const auto = structuredClone(deck);
  auto.slides[0].composition = { mode: "auto", columns: 2 };
  const { session, plan } = open(auto);
  assert.ok(plan().automatic);
  plan().apply([2, 3]);
  assert.deepEqual(session.presentation.slides[0].composition, { mode: "grid", columns: 2, weights: [2, 3] });
  session.undo();
  assert.deepEqual(session.presentation, auto);
}
{
  const nested = studioExamples("group")[0].document;
  for (const [kind, index] of [["group", 1], ["composition", 2]]) {
    const { session, plan } = open(nested, kind, index);
    const { initial, vertical, apply } = plan();
    assert.equal(vertical, true);
    assert.equal(initial.length, 2);
    assert.ok(initial.every(n => n > 0 && n <= 100));
    apply(initial);
    assert.equal(session.canUndo, false);
    apply([2, 5]);
    const expected = structuredClone(nested);
    expected.slides[0].blocks[1].composition.weights = [2, 5];
    assert.deepEqual(session.presentation, expected);
    session.undo();
    assert.deepEqual(session.presentation, nested);
  }
}
for (const count of [1, 13]) {
  const slide = { composition: { mode: "row" }, blocks: Array.from({ length: count }, () => ({ text: "One" })) };
  assert.equal(open({ slides: [slide] }).plan(), undefined);
}
