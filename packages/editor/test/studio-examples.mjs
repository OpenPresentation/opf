import assert from "node:assert/strict";
import test from "node:test";
import { gallery } from "@openpresentation/gallery";
import { loadFonts } from "@openpresentation/opf-render/fonts-node";
import { toSvg } from "@openpresentation/opf-render/svg";
import { studioExamples } from "../dist/studio-catalog.js";
import { exampleSvg, indexStudioExamples, matchingExamples } from "../dist/studio-examples.js";

test("search matches topics and type names without changing the inputs or merging duplicate names", () => {
  const charts = studioExamples("chart");
  const duplicate = { ...charts[1], label: charts[0].label };
  const entries = indexStudioExamples([...charts, duplicate]);
  assert.equal(entries.at(-1).name, "column (2)");
  assert.equal(duplicate.label, "column");
  assert.equal(entries.at(-1).document, charts[1].document);
  assert.deepEqual(matchingExamples(entries, " 100%   Stacked "), entries.filter(entry => entry.name.startsWith("100pct")));
  assert.deepEqual(matchingExamples(entries, "profit markers").map(entry => entry.name), ["scatter-straight-lines-with-markers"]);
  assert.deepEqual(matchingExamples(entries, "no-match"), []);
  assert.deepEqual(matchingExamples(entries, ""), entries);
});

test("gallery paths render the featured slide with the editor fonts, preserving the original document", async () => {
  const fonts = await loadFonts({ pack: "office", substitutionPolicy: "visual" });
  const item = studioExamples("chart").find(entry => entry.label === "bubble");
  const deck = { ...item.document, name: "Market review", slides: [{ title: "Opening" }, ...item.document.slides] };
  const before = structuredClone(deck);
  const [imported, named, first] = indexStudioExamples([
    { label: "Imported", document: deck },
    { label: "Tour", document: deck, slideIndex: 1 },
    { label: "Opening", document: deck },
  ], 1);
  assert.equal(imported.slide, 1);
  assert.equal(named.slide, 1);
  assert.equal(first.slide, 0);
  assert.deepEqual(matchingExamples([imported, first], "Central"), [imported]);
  const options = { catalogs: [gallery] };
  const preview = await exampleSvg(imported, fonts, options);
  assert.match(preview, /^<svg/);
  assert.match(preview, /<path/);
  assert.equal(preview, toSvg(deck, 2, { ...options, fonts, text: "paths", trace: false }));
  assert.notEqual(preview, await exampleSvg(first, fonts, options));
  assert.deepEqual(deck, before);
});

test("obsolete gallery requests stop before drawing even if fonts finish after a search", async () => {
  const [entry] = indexStudioExamples(studioExamples("chart"));
  let current = true;
  let loaded = false;
  const fonts = {
    pending: () => loaded ? [] : ["Example"],
    ensure: async () => { current = false; loaded = true; },
  };
  assert.equal(await exampleSvg(entry, fonts, {}, () => current), undefined);
  assert.ok(loaded);
  assert.equal(await exampleSvg(entry, undefined, {}, () => false), undefined);
});
