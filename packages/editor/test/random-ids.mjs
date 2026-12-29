// The session option `randomIds`: what two people add at the same moment never gets the same id. (A file of its own: the option holds for the page.)
import assert from "node:assert/strict";
import test from "node:test";
import { createEditorSession } from "../src/index.js";
import { addSlide, duplicateSlides } from "../src/slides.js";
import { merge } from "@openpresentation/opf/diff";
import { collectReservedPresentationIds } from "../src/presentation-ids.js";

const deck = () => ({ $schema: "https://openpresentation.org/schema/opf/v1", name: "Plan", slides: [{ id: "a", title: "First", blocks: [{ id: "a1", text: "One" }] }] });
const pixel = (letter) => `data:image/png;base64,iVBORw0KGgo${letter.repeat(4000)}`;

test("two people adding, copying and pasting at once can be merged", () => {
  const counted = createEditorSession(deck());
  addSlide(counted, { index: 0 });
  assert.equal(counted.presentation.slides[1].id, "slide-2", "ids are counted by default");

  const work = (letter) => {
    const session = createEditorSession(deck(), { randomIds: true });
    addSlide(session, { index: 0 });
    duplicateSlides(session, [0]);
    session.applyPatch([{ op: "add", path: "/slides/0/blocks/-", value: { id: `p${letter}`, image: pixel(letter) } }]);
    return session.presentation;
  };
  const ours = work("A"), theirs = work("B"), { merged } = merge(deck(), ours, theirs);
  const ids = collectReservedPresentationIds(merged);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(merged.slides.length, 5);
  assert.equal(Object.keys(merged.assets).length, 2, "both pictures are kept");
  assert.ok(ours.slides.some((slide) => /^slide-[0-9a-v]{8}$/.test(slide.id)));
  assert.equal(createEditorSession(merged).validation.valid, true);
});
