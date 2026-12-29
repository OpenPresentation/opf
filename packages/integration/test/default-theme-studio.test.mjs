// DD-07b (P0.2): a deck that names no theme draws as `studio`. The engine defaults (spec/reference/engine-defaults.json) are the drawing
// fields of the gallery's studio theme, its studio color scheme and the figtree font scheme, so the same deck with and without
// `design.theme: "studio"` composes, previews and exports the same slides. What may differ is only what names the theme: the PPTX theme
// part's name (`OpenPresentation` for the engine default) and the document tag that records the reference.
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { test } from "node:test";
import { ENGINE_DEFAULT_COLOR_SCHEME, ENGINE_DEFAULT_FONT_SCHEME, ENGINE_DEFAULT_THEME, convert, resolveSlideContext } from "@openpresentation/opf";
import { composeSlide } from "@openpresentation/opf/composition";
import { gallery } from "@openpresentation/gallery";
import { loadFonts } from "@openpresentation/opf-render/fonts-node";

const catalogs = [gallery];
const slots = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "dark1", "dark2", "light1", "light2", "hyperlink", "followedHyperlink"];
const pick = (record, keys) => Object.fromEntries(keys.filter((key) => record[key] !== undefined).map((key) => [key, record[key]]));

// Eight slides of an invented organization: a cover, a list, a chart, a table, a lone message (LH-164's accent surface), a slide on
// studio's ink variant, a quote and a closing.
const deck = (design) => ({
	name: "Harbor Lantern Cooperative",
	language: "en-US",
	...(design ? { design } : {}),
	slides: [
		{ layout: "cover", title: "Lighting the harbor walk", subtitle: "Annual members' meeting, spring" },
		{ title: "What we did this year", bullets: ["Replaced 140 lamps with low-glare fixtures", "Opened two new volunteer crews", "Cut energy use by a third"] },
		{
			title: "Lamps maintained per quarter",
			chart: { type: "column", data: { columns: ["Quarter", "North pier", "South pier"], rows: [["Q1", 32, 21], ["Q2", 41, 27], ["Q3", 38, 30], ["Q4", 45, 34]] } },
		},
		{
			title: "Crews by district",
			table: { columns: ["District", "Crews", "Volunteers"], rows: [["Old town", "4", "38"], ["Waterfront", "3", "26"], ["Hillside", "2", "15"]] },
		},
		{ title: "Next", text: "Every lamp on the walk is lit by volunteers." },
		{ title: "Where the money went", text: "Fixtures, ladders and a winter reserve.", design: { variant: { background: "dark2", accents: ["accent2", "accent1", "accent6", "accent4", "accent5", "accent3"] } } },
		{ layout: "quote", quote: { text: "The walk feels like ours again.", attribution: "A member since the first season" } },
		{ layout: "closing", title: "Thank you", subtitle: "Join a crew this summer" },
	],
});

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

test("the engine defaults are the drawing fields of studio, its color scheme and figtree", () => {
	const studio = gallery.themes.studio;
	assert.deepEqual(ENGINE_DEFAULT_THEME, pick(studio, ["background", "dimensions", "design", "variants"]));
	assert.deepEqual(ENGINE_DEFAULT_COLOR_SCHEME, pick(gallery.colorSchemes[studio.colorScheme], slots));
	assert.deepEqual(ENGINE_DEFAULT_FONT_SCHEME, pick(gallery.fontSchemes[studio.fontScheme], ["heading", "body", "scriptGroup"]));
});

const fonts = await loadFonts({ pack: "office", substitutionPolicy: "visual", scripts: "auto", presentation: deck({ theme: "studio" }) });

test("a deck that names no theme composes every slide as the same deck naming studio", () => {
	for (const withCatalog of [true, false]) {
		// Without a catalog the layouts resolve nowhere too, so both decks compose automatically there: the theme is what is compared.
		const options = withCatalog ? { catalogs, fonts } : { fonts };
		const unlaid = (document) => (withCatalog ? document : { ...document, slides: document.slides.map(({ layout: _layout, ...slide }) => slide) });
		const named = unlaid(deck({ theme: "studio" })),
			bare = unlaid(deck());
		for (let index = 0; index < bare.slides.length; index++) {
			const a = resolveSlideContext(named, index, { catalogs, fonts }),
				b = resolveSlideContext(bare, index, options);
			assert.deepEqual(b.diagnostics, [], `slide ${index + 1}: no diagnostics`);
			assert.deepEqual(pick(b.resolved.colorScheme, slots), pick(a.resolved.colorScheme, slots), `slide ${index + 1}: color scheme`);
			assert.deepEqual(b.resolved.roles, a.resolved.roles, `slide ${index + 1}: roles`);
			assert.deepEqual(b.resolved.messageSurface, a.resolved.messageSurface, `slide ${index + 1}: message surface`);
			assert.deepEqual(b.options.fontFamilies, a.options.fontFamilies, `slide ${index + 1}: fonts`);
			assert.deepEqual(composeSlide(b.slide, b.options), composeSlide(a.slide, a.options), `slide ${index + 1}: composition`);
		}
	}
});

test("the preview draws the same pictures", async () => {
	const named = await convert(deck({ theme: "studio" }), { format: "svg", fonts, catalogs, date: "2026-12-05" });
	const bare = await convert(deck(), { format: "svg", fonts, catalogs, date: "2026-12-05" });
	assert.equal(bare.files.length, 8);
	const text = (file) => new TextDecoder().decode(file.bytes);
	for (const [index, file] of bare.files.entries()) assert.equal(text(file), text(named.files[index]), `slide ${index + 1}`);
});

test("the PowerPoint export writes the same slides and theme colors and fonts", async () => {
	const named = unzip((await convert(deck({ theme: "studio" }), { format: "pptx", fonts, catalogs, date: "2026-12-05" })).files[0].bytes);
	const bare = unzip((await convert(deck(), { format: "pptx", fonts, catalogs, date: "2026-12-05" })).files[0].bytes);
	const slideParts = [...named.keys()].filter((name) => /^ppt\/(slides|slideLayouts|slideMasters|charts)\/[^/]+\.xml$/.test(name)).sort();
	assert.ok(slideParts.filter((name) => name.startsWith("ppt/slides/")).length === 8);
	assert.deepEqual([...bare.keys()].sort(), [...named.keys()].sort(), "the same parts");
	for (const name of slideParts) assert.equal(bare.get(name), named.get(name), name);
	// The theme part differs only in the names: the theme's (Studio or the engine default's) and its family's.
	const unnamed = (xml) => xml.replace(/\bname="[^"]*"/g, 'name=""').replace(/\bid="\{[^"]*\}"/g, 'id=""').replace(/\bvid="\{[^"]*\}"/g, 'vid=""');
	assert.equal(unnamed(bare.get("ppt/theme/theme1.xml")), unnamed(named.get("ppt/theme/theme1.xml")));
});
