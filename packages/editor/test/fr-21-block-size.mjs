// FR-21: the editor keeps a block's size. setImageTreatment and setShapeProperties write it as one undoable patch, check it as the
// schema does (fractions at most 1, pixels at most 1280, not both ways), remove it with null or an empty size, and every other edit of
// the block leaves it as it was.
import assert from "node:assert/strict";
import { BLOCK_SIZE_KEY } from "@openpresentation/opf/composition";
import { createEditorSession } from "../src/index.js";
import { IMAGE_TREATMENT_FIELDS, normalizeBlockSize, setImageTreatment } from "../src/image-options.js";
import { SHAPE_PROPERTY_KEYS, loadShapeEngine, setShapePreset, setShapeProperties } from "../src/shape-options.js";

const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const deck = () => ({
  name: "Sizes",
  language: "en-US",
  slides: [
    { title: "Our team lead", blocks: [{ composition: { mode: "column" }, blocks: [{ image: { src: png, alt: "A portrait of the team lead", shape: "ellipse" } }, { text: "Ada Park leads the field team." }] }, { text: "Beside" }] },
    { title: "Steps", blocks: [{ shape: "rightArrow", text: "Step three" }, { text: "The third step ships the plan." }] },
  ],
});
await loadShapeEngine();
const fails = (action, code) => assert.throws(action, (error) => error.code === code, code);

// The key is the one core constant, and both editors list it.
assert.equal(BLOCK_SIZE_KEY, "size");
assert.ok(IMAGE_TREATMENT_FIELDS.includes(BLOCK_SIZE_KEY));
assert.ok(SHAPE_PROPERTY_KEYS.includes(BLOCK_SIZE_KEY));

// Reading a size: numbers from a form's strings, blank members dropped, an empty size removes the key.
assert.deepEqual(normalizeBlockSize({ widthPx: "150", heightPx: "" }), { widthPx: 150 });
assert.equal(normalizeBlockSize({ width: "", widthPx: null }), null);
for (const value of [{ width: 1.2 }, { widthPx: 2000 }, { width: 0.5, widthPx: 150 }, { depth: 3 }, 150]) assert.throws(() => normalizeBlockSize(value), (error) => error.code === "invalid-image-treatment", JSON.stringify(value));

// A picture: set, kept through other edits, undone, removed.
{
  const editor = createEditorSession(deck());
  const path = "slides.0.blocks.0.blocks.0";
  const change = setImageTreatment(editor, path, { size: { widthPx: 150 } });
  assert.equal(change.changed, true);
  assert.deepEqual(change.patches, [{ op: "add", path: "/slides/0/blocks/0/blocks/0/size", value: { widthPx: 150 } }]);
  setImageTreatment(editor, path, { stroke: { color: "accent1", width: 3 }, fit: "cover" });
  editor.applyPatch([{ op: "replace", path: "/slides/0/blocks/0/blocks/1/text", value: "Ada Park leads the field team and plans every route." }]);
  assert.deepEqual(editor.get(`${path}.size`), { widthPx: 150 }, "other edits keep the size");
  assert.equal(setImageTreatment(editor, path, { size: { widthPx: 150 } }).changed, false, "the same size is no change");
  setImageTreatment(editor, path, { size: { widthPx: 180 } });
  assert.deepEqual(editor.get(`${path}.size`), { widthPx: 180 });
  editor.undo();
  assert.deepEqual(editor.get(`${path}.size`), { widthPx: 150 });
  setImageTreatment(editor, path, { size: {} });
  assert.equal(editor.get(`${path}.size`), undefined, "an empty size removes the key");
  editor.undo();
  setImageTreatment(editor, `${path}.image`, { size: null });
  assert.equal(editor.get(`${path}.size`), undefined, "null removes the key");
  fails(() => setImageTreatment(editor, path, { size: { width: 1.5 } }), "invalid-image-treatment");
  assert.equal(editor.get(`${path}.size`), undefined, "a refused size changes nothing");
}

// A placed picture takes no size: the document check refuses the edit.
{
  const editor = createEditorSession({ name: "Placed", language: "en-US", slides: [{ title: "Field", blocks: [{ image: { src: png, alt: "A field", placement: { edge: "start" } } }, { text: "Beside" }] }] });
  assert.throws(() => setImageTreatment(editor, "slides.0.blocks.0", { size: { widthPx: 150 } }));
  assert.equal(editor.get("slides.0.blocks.0.size"), undefined);
}

// A person's portrait takes no size either: its card sizes it.
{
  const editor = createEditorSession({ name: "Team", language: "en-US", slides: [{ title: "Team", blocks: [{ blocks: [{ image: { src: png, alt: "Ada Park", portrait: "top" } }, { text: "Ada Park" }] }, { blocks: [{ image: { src: png, alt: "Ben Ito" } }, { text: "Ben Ito" }] }] }] });
  assert.throws(() => setImageTreatment(editor, "slides.0.blocks.0.blocks.0", { size: { widthPx: 150 } }));
  assert.equal(editor.get("slides.0.blocks.0.blocks.0.size"), undefined);
}

// A shape block: set, kept through a preset change and other properties, removed.
{
  const editor = createEditorSession(deck());
  const path = "slides.1.blocks.0";
  setShapeProperties(editor, path, { size: { width: "0.6" } });
  assert.deepEqual(editor.get(`${path}.size`), { width: 0.6 });
  setShapePreset(editor, path, "chevron");
  setShapeProperties(editor, path, { fill: "accent2", rotate: 10 });
  assert.deepEqual(editor.get(path), { shape: { name: "chevron", fill: "accent2", rotate: 10 }, text: "Step three", size: { width: 0.6 } });
  editor.undo();
  editor.undo();
  assert.deepEqual(editor.get(path), { shape: "rightArrow", text: "Step three", size: { width: 0.6 } });
  setShapeProperties(editor, path, { size: { width: "" } });
  assert.equal(editor.get(`${path}.size`), undefined, "an empty size removes the key");
  fails(() => setShapeProperties(editor, path, { size: { widthPx: 150, width: 0.5 } }), "invalid-shape");
}

console.log("fr-21-block-size: ok");
