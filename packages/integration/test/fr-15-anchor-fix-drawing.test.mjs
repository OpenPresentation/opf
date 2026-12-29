// FR-15 (decision C, 2026-12-16): `opf fix` reads a 0.37 `anchor` string by where it is written. On a box that holds text (a shape block,
// an overlay shape, a table cell) it placed the text, so it becomes `verticalAlign`; on a layout record, a split and a region it placed the
// content, so it becomes `{ y }`. Each 0.37 fixture (test/fixtures/fr-15-037/), once fixed, draws exactly as the 0.38 form written by hand:
// the same SVG and the same PPTX parts but the stored document (opfDocument, opfSlide, opfLayout, opfData, opfCard tags, which keep the
// keys as written). The fixed drawing is not the default one (the anchor is honored), and fixing twice is fixing once. The comparison with
// 0.37.1's own drawing is in the PR's evidence: the engine's defaults changed since 0.37.1, so its bytes differ for reasons of their own.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { toSvg } from "@openpresentation/opf-render";
import { shapeNameOf } from "@openpresentation/opf/composition";
import { toPptx } from "@openpresentation/opf-pptx";
import { inflateRawSync } from "node:zlib";

const here = path.dirname(fileURLToPath(import.meta.url));
const opf = await import(pathToFileURL(path.join(here, "..", "..", "javascript", "dist", "index.js")).href);
const fixture = (name) => JSON.parse(readFileSync(path.join(here, "fixtures", "fr-15-037", `${name}.opf.json`), "utf8"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
// The parts of a ZIP archive by name (stored or deflated entries, read from the central directory).
const unzipSync = (bytes) => {
	const data = Buffer.from(bytes), parts = {};
	let end = data.length - 22;
	while (end >= 0 && data.readUInt32LE(end) !== 0x06054b50) end--;
	let at = data.readUInt32LE(end + 16);
	for (let index = data.readUInt16LE(end + 10); index > 0; index--) {
		const method = data.readUInt16LE(at + 10), size = data.readUInt32LE(at + 20), nameLength = data.readUInt16LE(at + 28), extra = data.readUInt16LE(at + 30), comment = data.readUInt16LE(at + 32), local = data.readUInt32LE(at + 42);
		const name = data.toString("utf8", at + 46, at + 46 + nameLength), start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28), raw = data.subarray(start, start + size);
		parts[name] = method === 8 ? inflateRawSync(raw) : raw;
		at += 46 + nameLength + extra + comment;
	}
	return parts;
};
const STORED = /^ppt\/tags\/opf|^docProps\//;
const drawing = async (deck) => {
	const svg = sha(toSvg(structuredClone(deck)).join("\n"));
	const parts = unzipSync(await toPptx(structuredClone(deck), { seed: 15, timestamp: "2026-12-16T12:00:00Z", zipDate: "2026-12-16T12:00:00Z" }));
	return { svg, parts: Object.fromEntries(Object.entries(parts).filter(([name]) => !STORED.test(name)).map(([name, bytes]) => [name, sha(bytes)])) };
};
// The 0.38 form of each fixture, written by hand, and the same deck without the anchor.
const set = (deck, keys, edit) => { const copy = structuredClone(deck); let at = copy; for (const key of keys.slice(0, -1)) at = at[key]; edit(at, keys.at(-1)); return copy; };
const rename = (to) => (owner, key) => { owner[to] = owner[key]; delete owner[key]; };
// OPF 0.40: a shape holds its own settings, and its name is spelled out.
const intoShape = (owner, key) => {
	const { shape, fill, [key]: verticalAlign } = owner;
	delete owner[key];
	delete owner.fill;
	owner.shape = { name: shapeNameOf(shape), ...(fill === undefined ? {} : { fill }), verticalAlign };
};
const toY = (owner, key) => { owner[key] = { y: owner[key] }; };
const drop = (owner, key) => { delete owner[key]; };
const CASES = {
	shape: { at: [["slides", 0, "blocks", 0, "anchor"]], form: intoShape },
	overlay: { at: [["slides", 0, "shapes", 0, "anchor"]], form: intoShape },
	cell: { at: [["slides", 0, "table", "rows", 0, 0, "style", "anchor"], ["slides", 0, "table", "rows", 2, 1, "style", "anchor"]], form: rename("verticalAlign") },
	record: { at: [["catalogs", "custom", "layouts", "low", "anchor"]], form: toY },
	split: { at: [["catalogs", "custom", "layouts", "low", "regions", 1, "anchor"]], form: toY },
	region: { at: [["catalogs", "custom", "layouts", "low", "regions", 1, "regions", 0, "anchor"]], form: toY },
};

for (const [name, { at, form }] of Object.entries(CASES)) {
	test(`0.37 ${name}: opf fix draws it as the 0.38 form, in SVG and PPTX, and fixing twice is fixing once`, async () => {
		const old = fixture(name), result = opf.fix(old);
		assert.equal(result.stopped, "stable");
		const written = at.reduce((deck, keys) => set(deck, keys, form), old);
		assert.deepEqual(result.document, written, "the fix writes the 0.38 form");
		assert.deepEqual(opf.validate(result.document).findings.filter((finding) => finding.severity === "error"), []);
		assert.deepEqual(await drawing(result.document), await drawing(written));
		const bare = opf.fix(at.reduce((deck, keys) => set(deck, keys, drop), old)).document;
		assert.notDeepEqual((await drawing(result.document)).svg, (await drawing(bare)).svg, "the anchor is honored: not the default drawing");
		const again = opf.fix(structuredClone(result.document));
		assert.deepEqual(again.document, result.document);
		assert.deepEqual(again.applied, []);
	});
}
