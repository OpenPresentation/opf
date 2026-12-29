// A file for a later version of OPF can be edited: the session keeps every part it does not know, and a saved deck that names a version names the right one.
import assert from "node:assert/strict";
import { FORMAT_VERSION } from "@openpresentation/opf";
import { createEditorSession, prepareSave } from "../dist/index.js";

const [major, minor] = FORMAT_VERSION.split(".").map(Number), later = `${major}.${minor + 1}`;
const deck = { opf: later, slides: [{ title: "Before", somethingNew: { a: 1 }, blocks: [{ list: ["One"] }, { scene3d: { src: "robot.glb" } }] }] };
const session = createEditorSession(deck);
assert.equal(session.validation.valid, true);
assert.deepEqual(session.validation.findings.filter((finding) => finding.ruleId === "opf/newer-version").map((finding) => finding.path), ["/slides/0/somethingNew", "/slides/0/blocks/1/scene3d"]);
session.set("slides.0.title", "After");
assert.deepEqual(session.presentation, { ...deck, slides: [{ ...deck.slides[0], title: "After" }] });
assert.doesNotThrow(() => session.composeSlide(0));
session.undo();
assert.deepEqual(session.presentation, deck);

assert.equal(prepareSave(deck).document.opf, later, "a later version is never lowered");
assert.equal(prepareSave({ opf: "0.1", slides: [{ title: "T" }] }).document.opf, FORMAT_VERSION);
assert.deepEqual(prepareSave({ slides: [{ title: "T" }] }).document, { slides: [{ title: "T" }] }, "the version is optional: saving never adds it");
assert.equal(createEditorSession({ slides: deck.slides }).validation.valid, false);
console.log("later-version ok");
