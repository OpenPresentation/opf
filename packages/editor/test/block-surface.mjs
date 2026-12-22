// FR-14 (OPF 0.38): `surface` on a block, a group or a layout region survives every patch, and the editor sets it as one validated,
// undoable step: a preset, a surface object, or null to remove it. A region's surface is written to the deck's own copy of the layout.
import assert from "node:assert/strict";
import { gallery as defaultCatalog } from "@openpresentation/gallery";
import { createEditorSession } from "../dist/index.js";
import { SURFACE_PRESETS, getSurface, prepareSurface, regionSurfacePath, setSurface } from "../dist/design-options.js";

const panel = { name: "With a panel", direction: "column", regions: [{ name: "title" }, { direction: "row", regions: [{ name: "body", size: 3 }, { name: "aside", size: 2 }] }] };
const deck = () => ({
  name: "Surfaces",
  design: { theme: "studio", surface: "card" },
  catalogs: { custom: { layouts: { "with-panel": panel } } },
  slides: [
    { title: "Three options", blocks: [{ surface: { fill: "light2", padding: 20 }, blocks: [{ text: "Shadow" }, { text: "Two weeks." }] }, { surface: "none", text: "Slice" }, { text: "Switch" }] },
    { title: "What we decide", layout: "with-panel", blocks: [{ text: "Keep the pilot running." }, { region: "aside", text: "Owner: operations." }] },
  ],
});
const editor = createEditorSession(deck(), { rejectInvalid: true, catalogs: [defaultCatalog] });
assert.deepEqual(SURFACE_PRESETS, ["card", "emphasis", "none"]);

// Unrelated patches keep every surface.
editor.applyPatch([{ op: "replace", path: "/slides/0/blocks/2/text", value: "Switch on one date" }, { op: "replace", path: "/slides/0/blocks/0/blocks/0/text", value: "Shadow run" }]);
assert.deepEqual(getSurface(editor.presentation, "slides.0.blocks.0"), { fill: "light2", padding: 20 });
assert.equal(getSurface(editor.presentation, "slides.0.blocks.1"), "none");

// A preset, an object and null, each one undoable step.
const original = structuredClone(editor.presentation);
const preset = setSurface(editor, "slides.0.blocks.2", "emphasis");
assert.deepEqual(preset.patches, [{ op: "add", path: "/slides/0/blocks/2/surface", value: "emphasis" }]);
const object = setSurface(editor, "slides.0.blocks.2", { variant: "accent1", stroke: { color: "accent2", width: 2 } });
assert.equal(object.patches[0].op, "replace");
assert.deepEqual(getSurface(editor.presentation, "slides.0.blocks.2"), { variant: "accent1", stroke: { color: "accent2", width: 2 } });
setSurface(editor, "slides.0.blocks.1", null);
assert.equal(Object.hasOwn(editor.presentation.slides[0].blocks[1], "surface"), false);
assert.equal(setSurface(editor, "slides.0.blocks.0", { fill: "light2", padding: 20 }).patches.length, 0, "an unchanged surface is no step");
editor.undo();
editor.undo();
editor.undo();
assert.deepEqual(editor.presentation, original);

// An invalid surface is refused before it reaches the document.
assert.throws(() => prepareSurface(editor.presentation, "slides.0.blocks.2", "glass"), /surface/);
// OPF 0.38 (FR-14) made radius a surface key; a key the surface does not declare, or radius beside adjust, is refused.
assert.throws(() => setSurface(editor, "slides.0.blocks.2", { fill: "light2", cornerRadius: 12 }));
assert.throws(() => setSurface(editor, "slides.0.blocks.2", { fill: "light2", radius: 12, adjust: { adj: 0.2 } }));
assert.deepEqual(editor.presentation, original);
// A radius is a valid surface key: one undo step puts the block back.
setSurface(editor, "slides.0.blocks.2", { fill: "light2", radius: 12 });
assert.deepEqual(getSurface(editor.presentation, "slides.0.blocks.2"), { fill: "light2", radius: 12 });
editor.undo();
assert.deepEqual(editor.presentation, original);

// A layout region: the path of the region in the deck's copy of the layout record.
const path = regionSurfacePath(editor.presentation, 1, "aside");
assert.equal(path, "catalogs.custom.layouts.with-panel.regions.1.regions.1");
assert.equal(regionSurfacePath(editor.presentation, 1, "missing"), undefined);
assert.equal(regionSurfacePath(editor.presentation, 0, "aside"), undefined, "a slide without a layout");
const region = setSurface(editor, path, { fill: "accent2", padding: 24 });
assert.equal(region.scope, "deck");
assert.deepEqual(editor.presentation.catalogs.custom.layouts["with-panel"].regions[1].regions[1].surface, { fill: "accent2", padding: 24 });
assert.equal(editor.validation.valid, true);
console.log("block surface: presets, objects, removal, undo, invalid values and a region surface");
