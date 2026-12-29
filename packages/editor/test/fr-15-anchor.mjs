// FR-15: the editor keeps a slide's and a group's anchor, distribute and tracks and a block's own anchor across composition edits,
// JSON Patch, undo and redo, and refuses an unknown value. A shape block's verticalAlign places its text in the shape (decision C,
// 2026-12-16) and its anchor places the shape in its cell; both survive the same edits.
import assert from "node:assert/strict";
import { createEditorSession } from "../dist/index.js";

const deck = {
  slides: [{
    title: "Placement",
    composition: { mode: "row", tracks: "shared" },
    blocks: [
      { blocks: [{ text: "Name" }, { text: "What the plan includes." }], composition: { distribute: "between" } },
      { text: "A note", anchor: { y: "bottom" } },
      { shape: { name: "ellipse", aspectRatio: 1, verticalAlign: "bottom" }, text: "Mark", anchor: { x: "end" } }
    ]
  }]
};
const session = createEditorSession(structuredClone(deck));
const original = structuredClone(session.presentation);

session.setComposition(0, { mode: "row", tracks: "shared", anchor: { y: "middle" } });
assert.deepEqual(session.get("slides.0.composition"), { mode: "row", tracks: "shared", anchor: { y: "middle" } });
assert.deepEqual(session.composeSlide(0).composition.anchor, { y: "middle" });
session.setGroupComposition("slides.0.blocks.0", { mode: "column", anchor: { x: "center", y: "middle" } });
assert.deepEqual(session.get("slides.0.blocks.0.composition.anchor"), { x: "center", y: "middle" });

session.applyPatch([{ op: "replace", path: "/slides/0/blocks/1/text", value: "A changed note" }]);
assert.deepEqual(session.get("slides.0.blocks.1.anchor"), { y: "bottom" }, "an unrelated patch keeps a block's anchor");
session.applyPatch([{ op: "replace", path: "/slides/0/blocks/1/anchor", value: { y: "top" } }]);
assert.deepEqual(session.get("slides.0.blocks.1.anchor"), { y: "top" });

for (let step = 0; step < 4; step += 1) session.undo();
assert.deepEqual(session.presentation, original);
for (let step = 0; step < 4; step += 1) session.redo();
assert.deepEqual(session.get("slides.0.composition.anchor"), { y: "middle" });
assert.deepEqual(session.get("slides.0.blocks.0.composition.anchor"), { x: "center", y: "middle" });
assert.deepEqual(session.get("slides.0.blocks.1.anchor"), { y: "top" });

assert.throws(() => session.setComposition(0, { mode: "row", anchor: { y: "center" } }));
assert.throws(() => session.setComposition(0, { mode: "row", anchor: "middle" }));
assert.throws(() => session.setGroupComposition("slides.0.blocks.0", { distribute: "center" }));
assert.throws(() => session.setComposition(0, { tracks: "own" }));
const shape = () => session.composeSlide(0).items.find((item) => item.path === "slides.0.blocks.2.shape");
assert.equal(shape().shape.anchor, "bottom", "verticalAlign places the shape's text");
session.applyPatch([{ op: "replace", path: "/slides/0/blocks/2/shape/verticalAlign", value: "top" }]);
assert.equal(session.get("slides.0.blocks.2.shape.verticalAlign"), "top");
assert.equal(shape().shape.anchor, "top");
assert.deepEqual(session.get("slides.0.blocks.2.anchor"), { x: "end" }, "the shape's own anchor stays");
session.undo();
assert.equal(session.get("slides.0.blocks.2.shape.verticalAlign"), "bottom");
console.log("FR-15 editor: anchor, distribute, tracks and a shape's verticalAlign survive edits, patches, undo and redo");
