// FR-18: the editor keeps design.titleRule and a block's `rule` through its patches (text edits, moves, duplicates, replacement,
// conversion, undo), sets design.titleRule as a design option (a word or the object form, deck or slide), and the preview follows.
import assert from "node:assert/strict";
import { toSvg } from "@openpresentation/opf-render/svg";
import { gallery as defaultCatalog } from "@openpresentation/gallery";
import { createEditorSession } from "../dist/index.js";
import { prepareBlockDuplicate, prepareBlockMove, prepareBlockReplace } from "../dist/blocks.js";
import { convertBlock } from "../dist/block-convert.js";
import { DESIGN_OPTIONS, TITLE_RULES, getDesignOption, setDesignOption } from "../dist/design-options.js";

const catalogs = [defaultCatalog];
const deck = () => ({
  name: "Rules fixture",
  design: { titleRule: { position: "below", length: 64, color: "accent2" } },
  slides: [
    {
      title: "Notes from the site walk",
      blocks: [
        { text: "The north span closed early.", rule: "below" },
        { text: "The south ramp waits on a permit.", rule: { position: "below", color: "accent1", thickness: 2 } },
        { blocks: [{ text: "Budget holds." }, { text: "Hiring on plan." }], rule: "above" },
      ],
    },
    { title: "Plain", design: { titleRule: "none" }, text: "No rule here." },
  ],
});
const session = () => createEditorSession(deck(), { rejectInvalid: true, catalogs });
const rules = (presentation) => presentation.slides[0].blocks.map((block) => block.rule);

// The design option: listed, validated, scoped, and undone in one step.
{
  const option = DESIGN_OPTIONS.find((entry) => entry.id === "titleRule");
  assert.deepEqual([option.type, [...option.values], option.path, option.scopes], ["rule", [...TITLE_RULES], "design.titleRule", ["deck", "slide"]]);
  const editor = session();
  assert.deepEqual(getDesignOption(editor.presentation, "titleRule").value, { position: "below", length: 64, color: "accent2" });
  setDesignOption(editor, "titleRule", "above");
  assert.equal(editor.presentation.design.titleRule, "above");
  setDesignOption(editor, "titleRule", { position: "below", length: "full", thickness: 1 }, { slideIndex: 0 });
  assert.deepEqual(editor.presentation.slides[0].design.titleRule, { position: "below", length: "full", thickness: 1 });
  setDesignOption(editor, "titleRule", null, { slideIndex: 1 });
  assert.equal(editor.presentation.slides[1].design?.titleRule, undefined, "null removes the slide's value");
  for (const value of [true, "left", { position: "below", width: 80 }]) assert.throws(() => setDesignOption(editor, "titleRule", value), /Title rule is one of above, below, none/);
  editor.undo();
  assert.equal(editor.presentation.slides[1].design.titleRule, "none", "one undo step");
  // The preview follows the document: a slide's "none" draws no title rule, the deck's object form draws one.
  const svg = (presentation, slide) => toSvg(presentation, slide, { catalogs, trace: true });
  assert.ok(svg(editor.presentation, 1).includes("data-opf-title-rule="));
  assert.ok(!svg(editor.presentation, 2).includes("data-opf-title-rule="));
}

// Block rules survive every block patch.
{
  const editor = session();
  editor.applyPatch([{ op: "replace", path: "/slides/0/blocks/0/text", value: "The north span closed a week early." }]);
  assert.deepEqual(rules(editor.presentation), ["below", { position: "below", color: "accent1", thickness: 2 }, "above"], "a text edit keeps them");
  const moved = prepareBlockMove(editor.presentation, "/slides/0/blocks/0", "/slides/0", 3);
  editor.applyPatch(moved.patches);
  assert.deepEqual(rules(editor.presentation), [{ position: "below", color: "accent1", thickness: 2 }, "above", "below"], "a move carries the rule with its block");
  const duplicated = prepareBlockDuplicate(editor.presentation, "/slides/0/blocks/2");
  editor.applyPatch(duplicated.patches);
  assert.deepEqual(rules(editor.presentation).slice(2), ["below", "below"], "a duplicate copies it");
  const replaced = prepareBlockReplace(editor.presentation, "/slides/0/blocks/3", { items: ["One", "Two"] });
  editor.applyPatch(replaced.patches);
  assert.equal(editor.presentation.slides[0].blocks[3].rule, "below", "a replaced block keeps its rule when the new block sets none");
  convertBlock(editor, "slides.0.blocks.0", "list");
  assert.deepEqual(editor.presentation.slides[0].blocks[0].rule, { position: "below", color: "accent1", thickness: 2 }, "a conversion keeps it");
  editor.applyPatch([{ op: "replace", path: "/slides/0/blocks/1/rule", value: "below" }]);
  editor.applyPatch([{ op: "remove", path: "/slides/0/blocks/2/rule" }]);
  assert.deepEqual(rules(editor.presentation).slice(1, 3), ["below", undefined]);
  editor.undo();
  editor.undo();
  assert.deepEqual(rules(editor.presentation).slice(1, 3), ["above", "below"], "undo restores both");
  assert.throws(() => editor.applyPatch([{ op: "replace", path: "/slides/0/blocks/1/rule", value: "none" }], { rejectInvalid: true }), "none is not a block rule");
  assert.deepEqual(editor.presentation.design.titleRule, { position: "below", length: 64, color: "accent2" }, "the deck rule is untouched throughout");
}
console.log("fr-18-rules: ok");
