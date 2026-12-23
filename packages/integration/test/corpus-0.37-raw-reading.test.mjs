// OPF 0.38 (title keys, opf#1690): what a 0.37 deck draws like when it is read without `opf fix`, pinned as the documented upgrade
// behavior. decisions.md, "Title keys": one order for every design key, slide > layout record > deck > theme (until 0.37 the deck and the
// theme beat the layout record). A 0.37 deck that embeds its 0.37 copy of a gallery record keeps that record's old values, and in the
// new order they beat the deck: the embedded `dashboard` says surface "none" and the embedded `image` says imageFit "auto", so the
// deck's surface "card" and imageFit "cover" no longer reach those slides. `opf fix` keeps the 0.37 drawing: the keep step
// (keep-design-keys) writes the deck's value on each slide whose record sets the key, under the marker-only rule (plain `opf fix` does it
// for a deck that carries a key only 0.37 wrote, as these decks' design.titleAlignment), and use-current-record refreshes the copies.
// The corpus reader (fixtures/corpus-0.37/index.mjs) applies those safe fixes, so the engine tests and the raster goldens draw these
// slides as 0.37 did.
import assert from "node:assert/strict";
import { test } from "node:test";
import { gallery } from "@openpresentation/gallery";
import { renameRecordKeys, validate } from "@openpresentation/opf";
import { resolvePresentation } from "@openpresentation/opf-render";
import { frozenDeck, rawFrozenDeck } from "../fixtures/corpus-0.37/index.mjs";

const file = "examples/gallery/business-functions/compliance-readiness-review.opf.json";
const DASHBOARD = 6;
const IMAGE = 7;
const catalogs = [gallery];

/** Whether each body block of the dashboard slide is on a card, and the fit the picture of the image slide draws with. */
function drawn(deck) {
	const { slides } = resolvePresentation(deck, { catalogs }, { slides: [DASHBOARD, IMAGE] });
	const blocks = slides[DASHBOARD].geometry.items.filter((item) => item.path.startsWith(`slides.${DASHBOARD}.blocks.`));
	const picture = slides[IMAGE].geometry.items.find((item) => item.path === `slides.${IMAGE}.image`);
	return { cards: blocks.map((item) => Boolean(item.frameBox)), fit: picture?.image?.fit };
}

/** FR-15's region anchor, a value change the rename table does not make: a 0.37 "bottom" is { y: "bottom" } (opf fix: use-anchor-y). */
function anchorsY(value, inRegions = false) {
	if (Array.isArray(value)) return value.map((item) => anchorsY(item, inRegions));
	if (!value || typeof value !== "object") return value;
	return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, inRegions && key === "anchor" && typeof child === "string" ? { y: child } : anchorsY(child, key === "regions")]));
}

test("a 0.37 corpus deck read without the safe fixes is refused, and with only the renames draws in the new order", () => {
	const raw = rawFrozenDeck(file);
	assert.equal(raw.design.surface, "card");
	assert.equal(raw.design.imageFit, "cover");
	assert.equal(raw.catalogs.default.layouts.dashboard.design.surface, "none");
	assert.equal(raw.catalogs.default.layouts.image.design.imageFit, "auto");
	// As written, the 0.37 keys (design.titleAlignment, a title region's rule) are errors, so a renderer refuses the deck.
	const report = validate(raw, { catalogs });
	assert.equal(report.valid, false);
	assert.ok(report.findings.some((finding) => finding.severity === "error" && finding.path === "/design/titleAlignment"));
	// With only the renamed keys moved (the rename table, as the PowerPoint importer reads a stored record) and FR-15's region anchors
	// written { y }, the embedded records win.
	const renamed = drawn(anchorsY(renameRecordKeys(raw)));
	assert.equal(renamed.cards.length, 3);
	assert.ok(!renamed.cards.some(Boolean), "the embedded dashboard's surface none beats the deck's card: no cards");
	assert.equal(renamed.fit, "contain", "the embedded image's imageFit auto beats the deck's cover: the picture is contained");
});

test("a 0.37 corpus deck after the safe fixes keeps its cards and its cropped picture", () => {
	const deck = frozenDeck(file);
	assert.deepEqual(deck.slides[DASHBOARD].design, { surface: "card" });
	assert.deepEqual(deck.slides[IMAGE].design, { image: { fit: "cover" } });
	const fixed = drawn(deck);
	assert.deepEqual(fixed.cards, [true, true, true]);
	assert.equal(fixed.fit, "cover");
});
