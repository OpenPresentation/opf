// opf#1764: a slide that names a record of a document catalog group (`group:id`) paginates as it validates. paginate
// checks each slide and each page it makes as a one-slide document, which must carry the deck's catalogs groups.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { paginate } from "../dist/index.js";
import { check, errorsOf } from "./support/validation.mjs";

const { $schema: _schema, id: _id, ...listLayout } = JSON.parse(readFileSync(new URL("../../gallery/catalog/layouts/list.json", import.meta.url), "utf8"));

const deck = (items) => ({
	name: "Named catalog group",
	catalogs: { brand: { source: "https://example.org/brand-catalog", layouts: { "my-list": listLayout } } },
	slides: [{ title: "Points", layout: "brand:my-list", blocks: [{ list: items }] }],
});

test("a slide that names a layout of a document catalog group paginates as it validates", () => {
	const input = deck(["One point", "Another point"]);
	assert.deepEqual(errorsOf(check(input)), []);
	const { presentation } = paginate(input);
	assert.equal(presentation.slides.length, 1);
	assert.equal(presentation.slides[0].layout, "brand:my-list");
});

test("the pages made from an overflowing slide that names a group's layout are accepted too", () => {
	const input = deck(Array.from({ length: 60 }, (_, index) => `Point ${index}: ${"detail ".repeat(11)}`));
	assert.deepEqual(errorsOf(check(input)), []);
	const { presentation } = paginate(input);
	assert.ok(presentation.slides.length > 1, `expected the list to split, got ${presentation.slides.length} slide(s)`);
	for (const slide of presentation.slides) assert.equal(slide.layout, "brand:my-list");
	assert.deepEqual(errorsOf(check(presentation)), []);
});
