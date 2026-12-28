// A file for a later version of OPF draws as this version can (core's deckForThisVersion): what it does not know is left out or a labeled box.
import assert from "node:assert/strict";
import { FORMAT_VERSION } from "@openpresentation/opf";
import { toSvg } from "../dist/index.js";

const [major, minor] = FORMAT_VERSION.split(".").map(Number);
const later = `${major}.${minor + 1}`;
const known = [
  { title: "Plain", blocks: [{ list: ["One", "Two"] }] },
  { title: "Chart", chart: { type: "column", data: { columns: ["Q", "Sales"], rows: [["Q1", 3], ["Q2", 5]] } } },
];
const deck = { opf: later, slides: [{ ...known[0], somethingNew: true }, { title: "Chart", chart: { ...known[1].chart, sparkle: "high" } }, { title: "New", blocks: [{ list: ["Kept"] }, { scene3d: { src: "robot.glb" } }] }] };

const drawn = toSvg(deck);
assert.deepEqual(drawn.slice(0, 2), toSvg({ slides: [...known, { title: "Third" }] }).slice(0, 2), "an unknown setting changes nothing");
const words = [...drawn[2].matchAll(/<tspan[^>]*>([^<]*)<\/tspan>|<text[^>]*>([^<]*)<\/text>/g)].map((match) => match[1] ?? match[2]).join(" ").replace(/\s+/g, " ");
assert.match(words, /Kept/);
assert.match(words, new RegExp(`Not shown: scene3d\\. It needs a tool for OPF ${later.replace(".", "\\.")}\\.`));

for (const [opf, rule] of [[undefined, "opf/schema"], [FORMAT_VERSION, "opf/schema"], ["99.0", "opf/unsupported-version"]])
  assert.throws(() => toSvg({ ...(opf ? { opf } : {}), slides: deck.slides }), (error) => error.code === "invalid-opf" && error.findings[0].ruleId === rule);
console.log("later-version ok");
