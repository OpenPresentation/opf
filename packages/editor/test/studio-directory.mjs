import assert from "node:assert/strict";
import { searchStudios, studioKinds } from "../dist/studio-catalog.js";

const all = searchStudios();
assert.deepEqual(all.map(item => item.kind).sort(), [...studioKinds].sort());
assert.equal(new Set(all.map(item => item.family)).size, 12);
assert.ok(all.every(item => item.description.length > 0));
const find = query => searchStudios(query).map(item => item.kind);
assert.deepEqual(find("  ERROR bars "), ["chart"]);
assert.deepEqual(find("crop"), ["image"]);
assert.deepEqual(find("data-source-studio"), ["data-source"]);
assert.deepEqual(find("font scheme"), ["font-scheme"]);
assert.deepEqual(find("branding"), ["furniture", "logo", "watermark"]);
assert.deepEqual(find("Citations"), ["reference"]);
assert.deepEqual(find("[.*]"), []);
