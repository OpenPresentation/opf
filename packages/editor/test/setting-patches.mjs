// Where the editor writes a setting (src/setting-patches.js): inside `shape`, `image` or `connector`, with the short form when nothing is left.
import assert from "node:assert/strict";
import { flatSettings, settingPatches, shapeNameIn } from "../src/setting-patches.js";

const at = ["slides", 0, "blocks", 0];
const patches = (payload, holder, changes) => settingPatches(at, payload, holder, changes);

// The first setting turns the short form into an object; the last one gone turns it back.
assert.deepEqual(patches({ shape: "chevron" }, "shape", { fill: "accent2" }), [{ op: "replace", path: "/slides/0/blocks/0/shape", value: { name: "chevron", fill: "accent2" } }]);
assert.deepEqual(patches({ shape: { name: "chevron", fill: "accent2" } }, "shape", { fill: null }), [{ op: "replace", path: "/slides/0/blocks/0/shape", value: "chevron" }]);
assert.deepEqual(patches({ image: "a.png" }, "image", { fit: "cover" }), [{ op: "replace", path: "/slides/0/blocks/0/image", value: { src: "a.png", fit: "cover" } }]);
// Between two objects only what changed is written.
assert.deepEqual(patches({ shape: { name: "chevron", fill: "accent2", rotate: 5 } }, "shape", { rotate: null, opacity: 0.5 }), [
  { op: "remove", path: "/slides/0/blocks/0/shape/rotate" }, { op: "add", path: "/slides/0/blocks/0/shape/opacity", value: 0.5 },
]);
assert.deepEqual(patches({ connector: { from: "a", to: "b" } }, "connector", { stroke: { width: 2 } }), [{ op: "add", path: "/slides/0/blocks/0/connector/stroke", value: { width: 2 } }]);
assert.deepEqual(patches({ shape: { name: "chevron", fill: "accent2" } }, "shape", { fill: "accent2" }), []);
assert.deepEqual(patches({ shape: "chevron" }, "shape", { fill: undefined }), []);

// Read back flat, with the format's own shape names.
assert.deepEqual(flatSettings({ shape: { name: "roundedRectangle", fill: "accent2" }, text: "T" }), { shape: "roundedRectangle", fill: "accent2", text: "T" });
assert.equal(flatSettings({ image: { src: "a.png", alt: "A", shape: "ellipse" } }).alt, "A");
assert.equal(shapeNameIn({ shape: { name: "ellipse" } }), "ellipse");
assert.equal(shapeNameIn({ shape: { path: "M0 0L1 1Z" } }), undefined);
console.log("Setting patches: short and object forms, single changes, flat reading.");
