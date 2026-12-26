// opf#1777: a picture at a file path is placed exactly as the same picture embedded in the deck, in the preview and in the PPTX: `convert`
// reads each file's size once and gives both engines the same answer (`pictureSizes`).
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inflateRawSync } from "node:zlib";
import sharp from "sharp";

const coreRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "javascript");
const opf = await import(pathToFileURL(path.join(coreRoot, "dist", "index.js")).href);
const picture = (width, height) => sharp({ create: { width, height, channels: 3, background: { r: 30, g: 90, b: 120 } } }).png().toBuffer();
const wide = await picture(600, 250), tall = await picture(300, 520);
const uri = (bytes) => `data:image/png;base64,${bytes.toString("base64")}`;
const deck = (wideSrc, tallSrc) => ({ name: "Pictures", slides: [
	{ id: "card", title: "A card hugs its picture", blocks: [{ image: { src: wideSrc, alt: "Wide" }, size: { width: 0.4 }, surface: { preset: "card" } }] },
	{ id: "whole", title: "A whole picture beside text", blocks: [{ text: "The site opened in May. The rest follow by the end of the year." }, { image: { src: tallSrc, alt: "Tall" }, fit: "contain" }] },
	{ id: "line", title: "The line is on the picture", blocks: [{ items: ["One", "Two"] }, { image: { src: wideSrc, alt: "Wide" }, fit: "contain", stroke: { width: 4 } }] },
] });
const folder = await mkdtemp(path.join(tmpdir(), "opf-sizes-"));
await writeFile(path.join(folder, "wide.png"), wide);
await writeFile(path.join(folder, "tall.png"), tall);
const files = deck("./wide.png", "./tall.png"), embedded = deck(uri(wide), uri(tall));

/** Every shape's place on every slide, in order. */
function places(bytes) {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), found = [];
	let end = bytes.length - 22;
	while (view.getUint32(end, true) !== 0x06054b50) end--;
	for (let at = view.getUint32(end + 16, true), count = view.getUint16(end + 10, true); count--;) {
		const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), nameLength = view.getUint16(at + 28, true), local = view.getUint32(at + 42, true);
		const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
		const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true), data = bytes.subarray(start, start + size);
		if (/^ppt\/slides\/slide\d+\.xml$/.test(name)) found.push([name, new TextDecoder().decode(method === 8 ? inflateRawSync(data) : data).match(/<a:off [^>]*\/><a:ext [^>]*\/>/g)]);
		at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
	}
	return found.sort(([a], [b]) => a.localeCompare(b));
}

test("the preview of a file picture is the preview of the embedded one", async () => {
	const svgs = async (input) => (await opf.convert(input, { format: "svg", assetDir: folder })).files.map((file) => new TextDecoder().decode(file.bytes));
	assert.deepEqual(await svgs(files), await svgs(embedded));
});

test("the PPTX places a file picture where it places the embedded one", async () => {
	const pptx = async (input) => places((await opf.convert(input, { format: "pptx", assetDir: folder })).files[0].bytes);
	const got = await pptx(files);
	assert.equal(got.length, 3);
	assert.deepEqual(got, await pptx(embedded));
});

test("a file that cannot be read keeps its whole cell", async () => {
	const missing = await opf.convert(deck("./none.png", "./none.png"), { format: "svg", assetDir: folder });
	assert.equal(missing.files.length, 3);
});
