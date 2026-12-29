// A file for a later version of OPF exports as this version can draw it (core's deckForThisVersion), and one for a later line is refused.
import assert from "node:assert/strict";
import { FORMAT_VERSION, validate } from "@openpresentation/opf";
import { fromPptx, toPptx } from "../dist/index.js";

const [major, minor] = FORMAT_VERSION.split(".").map(Number);
const slides = [{ title: "Known", somethingNew: true, list: ["One", "Two"] }, { title: "New", blocks: [{ list: ["Kept"] }, { scene3d: { src: "robot.glb" } }] }];
const deck = { opf: `${major}.${minor + 1}`, name: "Later", slides }, before = structuredClone(deck);

const presentation = await fromPptx(await toPptx(deck));
assert.deepEqual(deck, before, "the file is not changed");
assert.deepEqual(presentation.slides[0].list, ["One", "Two"]);
assert.match(JSON.stringify(presentation.slides[1]), /Not shown: scene3d\. It needs a tool for OPF /);
const { opf: _opf, ...current } = presentation;
assert.equal(validate(current, { only: ["format"] }).valid, true, "the import is a deck of this version");
await assert.rejects(toPptx({ ...deck, opf: undefined }), (error) => error.code === "invalid-opf");
await assert.rejects(toPptx({ ...deck, opf: "99.0" }), (error) => error.code === "invalid-opf" && error.findings[0].ruleId === "opf/unsupported-version");
console.log("later-version ok");
