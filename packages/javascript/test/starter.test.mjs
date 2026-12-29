// DD-08: the starter deck, the one source for `opf create`, the MCP server's `open_editor` and the first-deck tutorial.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { STARTER_NAME, STARTER_TITLE, starterDeck, validate } from "../dist/index.js";
import * as browser from "../dist/browser.js";

const ROLES = ["cover", "agenda", "idea", "numbers", "chart", "statement", "closing"];

/** The words a slide shows: titles, text, list items with their descriptions, and a metric's value, label and note. */
function words(slide) {
	const texts = [slide.title, slide.subtitle];
	for (const block of slide.blocks ?? []) {
		if (block.text) texts.push(block.text);
		for (const item of block.list ?? []) texts.push(...(typeof item === "string" ? [item] : [item.text, item.description]));
		if (block.metric) texts.push(String(block.metric.value), block.metric.label, block.metric.description);
	}
	return texts.filter(Boolean).join(" ").split(/\s+/u).filter(Boolean).length;
}

test("the starter is seven slides on studio that name a layout each and set no design", () => {
	const deck = starterDeck();
	assert.equal(deck.name, STARTER_NAME);
	assert.equal(deck.language, "en-US");
	assert.equal(deck.id, undefined, "whoever stores the deck gives it an id");
	assert.deepEqual(deck.design, { theme: "studio" });
	assert.deepEqual(deck.slides.map((slide) => slide.id), ROLES);
	assert.deepEqual(deck.slides.map((slide) => slide.layout), ["cover", "agenda-beside", "hero", "numbers", "chart-beside", "statement", "closing"]);
	assert.equal(deck.slides[0].title, STARTER_TITLE);
	for (const slide of deck.slides) {
		for (const key of ["design", "composition", "header", "footer", "background"]) assert.equal(slide[key], undefined, `${slide.id} sets no ${key}`);
		for (const block of slide.blocks ?? []) for (const key of ["design", "style", "placement", "fontSize", "color"]) assert.equal(block[key], undefined, `a block of ${slide.id} sets no ${key}`);
	}
	assert.doesNotMatch(JSON.stringify(deck), /#[0-9a-f]{6}\b/iu, "no color is written into the deck");
});

test("the starter's words stay between 15 and 36 a slide, and the first three slides show a photograph of packages/photos", () => {
	const deck = starterDeck();
	for (const slide of deck.slides) {
		const count = words(slide);
		assert.ok(count >= 15 && count <= 36, `${slide.id} has ${count} words`);
	}
	const manifest = JSON.parse(readFileSync(new URL("../../photos/photos.manifest.json", import.meta.url), "utf8")), records = manifest.photos ?? manifest;
	const pictures = deck.slides.map((slide) => (slide.blocks ?? []).filter((block) => block.image).map((block) => block.image));
	assert.deepEqual(pictures.map((list) => list.length), [1, 1, 1, 0, 0, 0, 0]);
	for (const [image] of pictures.slice(0, 3)) {
		const [, id, hash] = image.src.match(/^https:\/\/media\.opf\.gallery\/starter-photos\/([a-z-]+)\.([0-9a-f]{12})\.jpg$/u), record = records.find((photo) => photo.id === id);
		assert.ok(record.sha256.startsWith(hash), `${id}: the unchanged file of the package`);
		assert.deepEqual([image.alt, image.focus], [record.alt, record.focal.portrait], id);
	}
	const plain = starterDeck({ pictures: false });
	assert.doesNotMatch(JSON.stringify(plain), /"image"|https:\/\/media/u, "a host that loads no pictures leaves them out");
	assert.deepEqual(plain.slides.map((slide) => slide.title), deck.slides.map((slide) => slide.title));
});

test("a title names the deck and its cover, a name only the deck, and every call returns a new deck", () => {
	const titled = starterDeck({ title: "Quarterly review", language: "de-DE" });
	assert.equal(titled.name, "Quarterly review");
	assert.equal(titled.slides[0].title, "Quarterly review");
	assert.equal(titled.language, "de-DE");
	const named = starterDeck({ name: "Untitled deck" });
	assert.equal(named.name, "Untitled deck");
	assert.equal(named.slides[0].title, STARTER_TITLE);
	const both = starterDeck({ name: "Board pack", title: "Our best quarter" });
	assert.deepEqual([both.name, both.slides[0].title], ["Board pack", "Our best quarter"]);
	const first = starterDeck();
	first.slides.length = 0;
	assert.equal(starterDeck().slides.length, 7);
	assert.deepEqual(browser.starterDeck(), starterDeck(), "the browser build hands out the same deck");
});

test("the starter validates with no finding at all", () => {
	const report = validate(starterDeck());
	assert.equal(report.valid, true);
	assert.deepEqual(report.findings, []);
});
