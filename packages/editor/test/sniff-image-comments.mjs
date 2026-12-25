// An SVG file is recognized behind any number of comments, and a file that only starts with comments is refused at once: each further
// comment used to double the time.
import assert from "node:assert/strict";
import { sniffImageType } from "../dist/assets.js";

const sniff = (text) => sniffImageType(new TextEncoder().encode(text));
const start = performance.now();
assert.equal(sniff(`${"<!---->".repeat(280)}x`), undefined);
assert.ok(performance.now() - start < 1000, "a file of comments is read at once");
for (const text of ["<svg>", "<!-- a --><svg >", '<?xml version="1.0"?>\n<!-- a - b -->\n<!-- <svg> -->\n<!DOCTYPE svg>\n<svg xmlns="x"/>']) assert.equal(sniff(text), "image/svg+xml", text);
assert.equal(sniff("<!-- <svg/> -->"), undefined);
console.log("Image type behind comments: read in one pass.");
