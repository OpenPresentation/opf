// opf#506, opf#1951: decks written by hand for Marp, Slidev and reveal.js open as OPF decks, without a renderer.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fromMarp, toMarp } from "../dist/marp.js";
import { fromReveal } from "../dist/reveal.js";
import { fromSlidev } from "../dist/slidev.js";

const lines = (...list) => list.join("\n");

test("a Marp deck: theme, footer, page number, background picture, notes, table", () => {
	const { presentation, valid, findings } = fromMarp(lines("---", "marp: true", "theme: gaia", "paginate: true", "footer: Acme", "---", "", "# Hello", "", "## World", "", "---", "", "<!-- _class: invert -->", "# Plan", "", "- One", "- Two **bold**", "", "![bg right](side.png)", "", "<!-- Say this. -->", "", "---", "", "# Data", "", "| A | B |", "| --- | --- |", "| 1 | 2 |", "", "<script>alert(1)</script>", ""));
	assert.equal(valid, true);
	assert.deepEqual(presentation.design.footer, { start: { text: "Acme" }, end: { text: "{{slide.number}}" } });
	assert.equal(presentation.design.colorScheme.light1, "#FFF8E1");
	const [hello, plan, data] = presentation.slides;
	assert.deepEqual(hello, { title: "Hello", subtitle: "World" });
	assert.equal(plan.notes, "Say this.");
	assert.deepEqual(plan.design, { variant: "dark1" });
	assert.deepEqual(plan.blocks, [{ image: { src: "./side.png", placement: { edge: "end", size: 0.5 } } }, { list: ["One", ["Two ", { text: "bold", bold: true }]] }]);
	assert.deepEqual(data.table, { columns: ["A", "B"], rows: [["1", "2"]] });
	assert.deepEqual(findings.map(({ ruleId, path, location }) => [ruleId, path, location.line]), [["marp/left-out", "/slides/2", 32]]);
});

test("a Slidev deck: cover, two columns, notes, transition, and a page of another file", () => {
	const { presentation, valid, findings } = fromSlidev(lines("---", "theme: default", "title: Talk", "transition: fade", "---", "", "# Talk", "", "Intro", "", "---", "layout: two-cols", "---", "", "# Left", "", "- One", "", "::right::", "", "Right words", "", "<v-click>Later</v-click>", "", "<!-- Notes here -->", "", "---", "src: ./pages/more.md", "---", ""));
	assert.equal(valid, true);
	assert.equal(presentation.name, "Talk");
	assert.equal(presentation.design.transition, "fade");
	assert.deepEqual(presentation.slides[0], { title: "Talk", subtitle: "Intro", layout: "cover" });
	assert.equal(presentation.slides[1].notes, "Notes here");
	assert.deepEqual(presentation.slides[1].composition, { mode: "row" });
	assert.deepEqual(presentation.slides[1].blocks.map((block) => block.list ?? block.blocks), [["One"], [{ text: "Right words" }, { text: "Later", reveal: { step: 1 } }]]);
	const left = findings.find(({ ruleId }) => ruleId === "slidev/left-out");
	assert.match(left.message, /pages\/more\.md/);
	assert.equal(left.path, "/slides/2");
});

test("a Slidev page with a web page on one side: the frame stands in a column", () => {
	const { presentation, valid } = fromSlidev(lines("---", "layout: iframe-left", "url: https://example.org", "---", "", "# Site", "", "Words", "", "---", "layout: iframe-right", "url: https://example.org", "---", "", "# Site", ""));
	assert.equal(valid, true);
	assert.deepEqual(presentation.slides[0], { title: "Site", composition: { mode: "row" }, blocks: [{ embed: "https://example.org" }, { text: "Words" }] });
	assert.deepEqual(presentation.slides[1], { title: "Site", embed: "https://example.org" });
});

test("a reveal.js page: vertical slides in a row, notes, a colored slide, Markdown inside", () => {
	const { presentation, valid } = fromReveal(`<html lang="fr"><head><title>Exposé</title></head><body><div class="reveal"><div class="slides"><section><section><h1>Un</h1><p>Texte</p><aside class="notes">Note</aside></section><section data-transition="fade" data-background-color="#102030"><h2>Deux</h2><ul><li class="fragment">a</li><li>b</li></ul></section></section><section data-markdown><textarea data-template>\n## Trois\n- x\n- y\n---\n## Quatre\n</textarea></section></div></div></body></html>`);
	assert.equal(valid, true);
	assert.equal(presentation.name, "Exposé");
	assert.equal(presentation.language, "fr");
	assert.deepEqual(presentation.slides.map(({ title }) => title), ["Un", "Deux", "Trois", "Quatre"]);
	assert.equal(presentation.slides[0].notes, "Note");
	assert.deepEqual(presentation.slides[1].design, { background: "#102030", transition: "fade" });
	assert.deepEqual(presentation.slides[2].list, ["x", "y"]);
});

test("Marp: a list written with `*` or `1)` comes one point at a time, one written with `-` is there at once", () => {
	const { presentation, valid } = fromMarp(lines("---", "marp: true", "---", "", "# A", "", "* one", "* two", "  - part", "* three", "", "---", "", "# B", "", "- x", "- y", "", "Words", "", "1) p", "2) q"));
	assert.equal(valid, true);
	assert.deepEqual(presentation.slides[0], { title: "A", list: ["one", "two", { text: "part", level: 1 }, "three"], reveal: "items" });
	assert.deepEqual(presentation.slides[1].blocks.map(({ reveal }) => reveal), [undefined, undefined, "items"]);
});

test("Slidev: v-click, v-clicks and v-after become the clicks of OPF", () => {
	const { presentation, valid } = fromSlidev(lines("# A", "", "<v-clicks>", "", "- one", "- two", "", "</v-clicks>", "", "---", "", "# B", "", "<v-click>", "", "First", "", "</v-click>", "", '<div v-click="3">Third</div>', "", "<div v-after>With it</div>", "", '<div v-click="+2" class="wipe">Fifth</div>', "", "---", "", "# C", "", "Always", "", "<v-clicks>", "", "Hello", "", "World", "", "</v-clicks>", "", "---", "", "# D", "", '<p v-click.hide="1">Goes</p>'));
	assert.equal(valid, true);
	const [a, b, c, d] = presentation.slides;
	assert.equal(a.reveal, "items");
	assert.deepEqual(b.blocks.map(({ reveal }) => reveal), [{ step: 1 }, { step: 3 }, { step: 3 }, { step: 5, effect: "wipe" }]);
	assert.deepEqual(c.blocks.map(({ reveal }) => reveal), [undefined, { step: 1 }, { step: 2 }]);
	assert.doesNotMatch(JSON.stringify(d), /reveal/, "what goes away on a click is there from the start");
});

test("reveal.js: fragments become the clicks of OPF, in the order of their numbers", () => {
	const section = (body) => `<section>${body}</section>`;
	const { presentation, valid } = fromReveal(`<div class="reveal"><div class="slides">${section('<h2>A</h2><ul><li class="fragment">one</li><li class="fragment">two</li></ul>')}${section('<h2>B</h2><p class="fragment" data-fragment-index="1">Late</p><p class="fragment" data-fragment-index="0">Early</p><p class="fragment highlight-red">Red</p>')}${section('<h2>C</h2><p class="fragment">One</p><p class="fragment">Two</p>')}</div></div>`);
	assert.equal(valid, true);
	const [a, b, c] = presentation.slides;
	assert.equal(a.reveal, "items");
	assert.deepEqual(b.blocks.map(({ reveal }) => reveal), [{ step: 2 }, { step: 1 }, undefined], "a fragment that only stands out is there from the start");
	assert.equal(c.reveal, "blocks");
});

test("odd input never throws: it opens, or a finding says why not", () => {
	const odd = ["", "---", "---\n---", "---\nmarp: [\n---\n# x", "# a\n\n---\n\n---\n\n", "<div><p>open", "<!--", "```\nnever closed\n---\n# in code", "<section><section></section>", "\u0000\ud800", "| a |\n| - |", "[x][y]\n\n[y]: javascript:alert(1)", '<p v-click="x">a</p>', '<v-clicks at="-9">\n\n- a\n\n</v-clicks>', '<ul><li class="fragment" data-fragment-index="1e999">a</li></ul>', "* \n* "];
	for (const read of [fromMarp, fromSlidev, fromReveal]) for (const text of odd) {
		const { presentation, valid, findings } = read(text);
		assert.equal(valid, !findings.some(({ severity }) => severity === "error"), JSON.stringify(text));
		if (valid) assert.ok(presentation.slides.length >= 1);
		else assert.match(findings[0].ruleId, /^(?:slidev|reveal|marp)\/no-slides$|^markdown\/fence-unterminated$/, JSON.stringify(text));
		assert.doesNotMatch(JSON.stringify(presentation), /javascript:/);
	}
});

test("saving says what it needs", () => {
	assert.throws(() => toMarp({ slides: [{ title: "x" }] }), /needs \{ renderer \}/);
});
