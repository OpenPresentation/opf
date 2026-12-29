// The one-file browser build (`dist/opf-render.min.js`, scripts/build-standalone.mjs): one classic script that defines the global
// `OPFRender`, loads with no module, no network and no code generated at run time, and draws and validates a deck.
// It runs here in a bare V8 context where `eval` and `new Function` throw, as under a Content Security Policy without `unsafe-eval`.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { STANDALONE_FILE, STANDALONE_GLOBAL } from "../scripts/build-standalone.mjs";

const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const source = await readFile(new URL(`../${STANDALONE_FILE}`, import.meta.url), "utf8");
const bytes = Buffer.byteLength(source);

// A public file host serves the file from the package: it is published, and the two hosts' default-file fields name it.
assert.ok(pkg.files.includes("dist"), "dist is published");
assert.equal(pkg.unpkg, STANDALONE_FILE);
assert.equal(pkg.jsdelivr, STANDALONE_FILE);
assert.equal(pkg.exports[`./${STANDALONE_FILE.replace(/^dist\//, "")}`], `./${STANDALONE_FILE}`);
assert.ok(source.startsWith(`/*! ${pkg.name} ${pkg.version} | MIT`), "the file opens with the package name, version and license");

// A page loads it whole before the first slide draws: keep it under the ceiling, and raise the ceiling only on purpose.
// opf#1865 raised it from 5,000,000: the validators and layout of views, clips and slide timing took the file to 5,004,269 bytes, and 3% is headroom.
// opf#1956 raised it from 5,155,000: the 0.40 format changes and the title settings took the file to 5,158,817 bytes, and 3% is headroom.
// 0.40: the settings inside shape and image, backgrounds as fills, extending themes, drawings and the table options (opf#1953) take it to 5,363,810 bytes; 3% above, rounded up.
// opf#1434, opf#1435, opf#250 and opf#509: locks, filled decks, reveals and equations (their engine is a second file) take it to 5,483,183 bytes; 3% above, rounded up.
const CEILING = 5_648_000;
assert.ok(bytes < CEILING, `${STANDALONE_FILE} is ${bytes} bytes, over the ${CEILING} byte ceiling`);

// No ES module syntax at the top level and no Node built-in: it is a classic script for a <script src> tag.
assert.ok(!/\brequire\(["']node:/.test(source), "no Node built-in is required");

// ASCII only: served without a charset to a page that is not UTF-8, the bytes still read the same.
assert.ok(!/[^\x00-\x7f]/.test(source), "the file is ASCII");

// The bundled packages' licenses ask for their notice in every copy.
const notices = source.slice(source.lastIndexOf("/*! This file includes the packages below."));
for (const name of ["ajv", "ajv-formats", "jsonc-parser", "pele"]) assert.match(notices, new RegExp(`^${name} \\d+\\.\\d+\\.\\d+$`, "m"), `the notices name ${name}`);
assert.ok((notices.match(/Copyright \(c\)/gi) ?? []).length >= 4, "each notice keeps its copyright line");

const context = vm.createContext({ console, TextEncoder, TextDecoder, URL, URLSearchParams, Intl, structuredClone, setTimeout, clearTimeout, queueMicrotask, atob, btoa }, { codeGeneration: { strings: false, wasm: false } });
assert.throws(() => vm.runInContext("eval('1')", context), /Code generation from strings disallowed/, "the test context forbids eval");
vm.runInContext(source, context, { filename: STANDALONE_FILE });
const api = context[STANDALONE_GLOBAL];
assert.equal(typeof api?.toSvg, "function", `the script defines ${STANDALONE_GLOBAL}.toSvg`);
assert.equal(typeof api.resolvePresentation, "function");

// It draws a slide with validation on (core's precompiled validators), and one slide's chart is a real drawing, not a placeholder.
const deck = {
	name: "One file",
	slides: [
		{ title: "Revenue grew 18% in Q3", blocks: [{ type: "text", text: "Driven by the enterprise plan." }] },
		{ title: "Flow", blocks: [{ type: "diagram", diagram: { source: "flowchart LR\n A[Alpha]-->B[Beta]" } }] },
		{ title: "Star", blocks: [{ type: "shape", shape: "star5", text: "Hello" }] },
		{ title: "By quarter", blocks: [{ type: "chart", chart: { type: "column", data: { columns: ["Quarter", "Revenue"], rows: [["Q1", 10], ["Q2", 12], ["Q3", 14]] } } }] },
	],
};
context.deck = deck;
const first = vm.runInContext(`${STANDALONE_GLOBAL}.toSvg(deck, 1)`, context);
assert.ok(first.startsWith("<svg") && first.includes("Revenue grew 18% in Q3"), "slide 1 is an SVG that holds its title");
const chart = vm.runInContext(`${STANDALONE_GLOBAL}.toSvg(deck, 4)`, context);
assert.ok(chart.includes("<rect") && chart.includes("Q3"), "slide 4 draws its chart");

// Diagrams and preset shapes draw on the first call: nothing here can await core's lazy engines.
const diagram = vm.runInContext(`${STANDALONE_GLOBAL}.toSvg(deck, 2)`, context);
assert.ok(!diagram.includes("Loading diagram") && diagram.includes("Alpha") && diagram.includes("Beta"), "slide 2 draws its diagram");
const star = vm.runInContext(`${STANDALONE_GLOBAL}.toSvg(deck, 3)`, context);
assert.ok(/<path[^>]* d="/.test(star) && star.includes("Hello"), "slide 3 draws its shape");

// An invalid deck is refused by validation, not by a code-generation error.
context.bad = { slides: [{ title: 1 }] };
const refusal = vm.runInContext(`(() => { try { ${STANDALONE_GLOBAL}.toSvg(bad, 1); return "drawn"; } catch (error) { return String(error && error.code); } })()`, context);
assert.equal(refusal, "invalid-opf");

// Imported as a module it defines the same global, and bundlers must not drop that import.
await import("@openpresentation/opf-render/opf-render.min.js");
assert.equal(typeof globalThis[STANDALONE_GLOBAL]?.toSvg, "function", "an import defines the global");
assert.ok(pkg.sideEffects.includes(`./${STANDALONE_FILE}`), "the file is marked as having side effects");

console.log(`${STANDALONE_FILE}: ${bytes} bytes, draws and validates with code generation off.`);
