// DD-42: a ruled list (rows of a bold label and a detail) draws its label and detail at the sizes the composition gives them, in the
// SVG preview and in the PPTX export alike, on studio (Figtree, ink variant), night (Red Hat Text) and gazette (Figtree, moss
// variant). With real font metrics studio and gazette grow the rows past night's sizes, so a preview composed without the fonts
// handle (heuristic widths) draws them smaller than the export that measured with it: the sizes agree only when every side measures
// with the same handle, which is what this test does.
import assert from "node:assert/strict";
import { test } from "node:test";
import { inflateRawSync } from "node:zlib";
import { convert, resolveSlideContext } from "@openpresentation/opf";
import { composeSlide } from "@openpresentation/opf/composition";
import { gallery } from "@openpresentation/gallery";
import { loadFonts } from "@openpresentation/opf-render/fonts-node";

const catalogs = [gallery];
const swapped = { background: "dark2", accents: ["accent2", "accent1", "accent6", "accent4", "accent5", "accent3"] };
const rows = [
	{ text: "Paper lanterns in October", description: "Folded three weeks early, before the damp set in." },
	{ text: "A second launch pier", description: "Two piers halved the queue on the opening night." },
	{ text: "Volunteer rota", description: "Forty volunteers now cover every evening shift." },
];
const deck = (theme, variant) => ({
	name: "Harbor Lights Guild",
	language: "en-US",
	design: { theme },
	slides: [{ layout: "list", title: "Three changes made the festival work", design: { variant, list: { style: "rows" } }, blocks: [{ items: rows }] }],
});
const themes = { studio: swapped, night: "dark1", gazette: swapped };

function unzip(bytes) {
	const b = Buffer.from(bytes),
		parts = new Map();
	let end = b.length - 22;
	while (end >= 0 && b.readUInt32LE(end) !== 0x06054b50) end--;
	assert(end >= 0, "PPTX central directory exists");
	let offset = b.readUInt32LE(end + 16);
	for (let i = 0; i < b.readUInt16LE(end + 10); i++) {
		const method = b.readUInt16LE(offset + 10),
			size = b.readUInt32LE(offset + 20),
			length = b.readUInt16LE(offset + 28),
			extra = b.readUInt16LE(offset + 30),
			comment = b.readUInt16LE(offset + 32),
			local = b.readUInt32LE(offset + 42),
			name = b.toString("utf8", offset + 46, offset + 46 + length),
			start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28),
			data = b.subarray(start, start + size);
		parts.set(name, (method === 8 ? inflateRawSync(data) : data).toString("utf8"));
		offset += 46 + length + extra + comment;
	}
	return parts;
}

// The size the SVG draws a text at: the last font-size before the text's first characters (px).
function svgSize(svg, text) {
	const at = svg.indexOf(`>${text}<`);
	assert.ok(at > 0, `the preview draws "${text}"`);
	const sizes = [...svg.slice(0, at).matchAll(/font-size="([\d.]+)"/g)];
	return Number(sizes.at(-1)[1]);
}

// The size the slide XML writes a run at: the sz of the run whose a:t is the text (pt).
function pptxSize(xml, text) {
	const at = xml.indexOf(`<a:t>${text}</a:t>`);
	assert.ok(at > 0, `the export writes "${text}"`);
	const run = xml.slice(xml.lastIndexOf("<a:r>", at), at);
	return Number(run.match(/<a:rPr[^>]*\ssz="(\d+)"/)[1]) / 100;
}

for (const [theme, variant] of Object.entries(themes)) {
	test(`${theme}: the ruled list's label and detail sizes are the composition's in the preview and the export`, async () => {
		const document = deck(theme, variant);
		const fonts = await loadFonts({ pack: "office", substitutionPolicy: "visual", scripts: "auto", presentation: document, renderOptions: { catalogs } });
		const context = resolveSlideContext(document, 0, { catalogs, fonts });
		const entries = composeSlide(context.slide, context.options).items.find((item) => item.field === "items").text.listEntries;
		assert.equal(entries.length, rows.length);
		const svg = new TextDecoder().decode((await convert(document, { format: "svg", fonts, catalogs, date: "2026-12-05" })).files[0].bytes);
		const xml = unzip((await convert(document, { format: "pptx", fonts, catalogs, date: "2026-12-05" })).files[0].bytes).get("ppt/slides/slide1.xml");
		for (const [index, entry] of entries.entries()) {
			for (const [text, fit] of [
				[rows[index].text, entry.text],
				[rows[index].description, entry.description],
			]) {
				assert.ok(Math.abs(svgSize(svg, text) - fit.fontSize) < 0.01, `${theme}: the preview draws "${text}" at the composed ${fit.fontSize}px`);
				// The export writes whole hundredths of a point: 1px is 0.75pt.
				assert.ok(Math.abs(pptxSize(xml, text) - fit.fontSize * 0.75) < 0.01, `${theme}: the export writes "${text}" at the composed ${fit.fontSize * 0.75}pt`);
			}
		}
	});
}
