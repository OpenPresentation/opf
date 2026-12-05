// FR-15: the editor keeps a slide's and a group's place, distribute and tracks and a block's own place across composition edits,
// JSON Patch, undo and redo, and refuses an unknown value.
import assert from "node:assert/strict";
import { createEditorSession } from "../dist/index.js";

const deck = {
  slides: [{
    title: "Placement",
    composition: { mode: "row", tracks: "shared" },
    blocks: [
      { blocks: [{ text: "Name" }, { text: "What the plan includes." }], composition: { distribute: "between" } },
      { text: "A note", place: "end" }
    ]
  }]
};
const session = createEditorSession(structuredClone(deck));
const original = structuredClone(session.presentation);

session.setComposition(0, { mode: "row", tracks: "shared", place: "center" });
assert.deepEqual(session.get("slides.0.composition"), { mode: "row", tracks: "shared", place: "center" });
assert.equal(session.composeSlide(0).composition.place, "center");
session.setGroupComposition("slides.0.blocks.0", { mode: "column", distribute: "center" });
assert.equal(session.get("slides.0.blocks.0.composition.distribute"), "center");

session.applyPatch([{ op: "replace", path: "/slides/0/blocks/1/text", value: "A changed note" }]);
assert.equal(session.get("slides.0.blocks.1.place"), "end", "an unrelated patch keeps a block's place");
session.applyPatch([{ op: "replace", path: "/slides/0/blocks/1/place", value: "start" }]);
assert.equal(session.get("slides.0.blocks.1.place"), "start");

for (let step = 0; step < 4; step += 1) session.undo();
assert.deepEqual(session.presentation, original);
for (let step = 0; step < 4; step += 1) session.redo();
assert.equal(session.get("slides.0.composition.place"), "center");
assert.equal(session.get("slides.0.blocks.0.composition.distribute"), "center");
assert.equal(session.get("slides.0.blocks.1.place"), "start");

assert.throws(() => session.setComposition(0, { mode: "row", place: "middle" }));
assert.throws(() => session.setGroupComposition("slides.0.blocks.0", { distribute: "around" }));
assert.throws(() => session.setComposition(0, { tracks: "own" }));
console.log("FR-15 editor: place, distribute and tracks survive edits, patches, undo and redo");
