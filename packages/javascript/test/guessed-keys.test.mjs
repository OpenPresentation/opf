// Keys that were never OPF but sound right: the finding says where the content goes, and its fix gives a deck that validates.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { applyPatch, validate } from "../dist/index.js";

const findings = (document) => validate(document, { only: ["format"] }).findings;
const at = (document, path) => findings(document).find((found) => found.path === path);
/** Applies the first fix of the finding at `path`, asserts that nothing is left to report, and returns the deck. */
const fixed = (document, path) => {
  const found = at(document, path);
  assert.ok(found?.fixes?.length, `${path}: no fix`);
  assert.equal(found.fixes[0].safe, false);
  const next = applyPatch(document, found.fixes[0].patch);
  assert.deepEqual(findings(next).map((entry) => `${entry.path} ${entry.message}`), []);
  return next;
};

describe("guessed keys", () => {
  test("a slide's points are list", () => {
    const deck = { slides: [{ title: "a", points: ["x", "y"] }] };
    assert.match(at(deck, "/slides/0/points").help, /^Write "list" for a list on a slide/);
    assert.deepEqual(fixed(deck, "/slides/0/points").slides[0], { title: "a", list: ["x", "y"] });
    assert.equal(at({ slides: [{ list: ["x"], points: ["y"] }] }, "/slides/0/points").fixes?.some((fix) => fix.id === "rename-to:list") ?? false, false);
  });
  test("a metric's fields on the block move into metric, from every finding of the mistake", () => {
    const deck = { slides: [{ title: "a", blocks: [{ type: "metric", value: "48,200", label: "Orders" }, { type: "text", text: "b" }] }] };
    const found = findings(deck);
    assert.ok(found.length >= 3);
    for (const entry of found) assert.match(entry.help, /^Write "value" and "label" inside "metric"/, entry.message);
    for (const path of ["/slides/0/blocks/0", "/slides/0/blocks/0/value", "/slides/0/blocks/0/label"]) {
      assert.deepEqual(fixed(deck, path).slides[0].blocks[0], { type: "metric", metric: { value: "48,200", label: "Orders" } });
    }
  });
  test("a field the metric already has is not overwritten", () => {
    const found = at({ slides: [{ title: "a", blocks: [{ type: "metric", value: 1, metric: { value: 2 } }] }] }, "/slides/0/blocks/0/value");
    assert.match(found.help, /inside "metric"/);
    assert.ok(!found.fixes?.some((fix) => fix.id === "move-into-metric"));
  });
  test("a label on a text block is not a metric's", () => {
    assert.match(at({ slides: [{ blocks: [{ type: "text", text: "a", label: "b" }] }] }, "/slides/0/blocks/0/label").help, /^Review "label"/);
  });
  test("region names on a slide with a layout become pinned blocks, all in one fix", () => {
    const deck = { slides: [{ title: "a", layout: "dashboard", lead: [{ type: "metric", metric: { value: 1 } }], body: { text: "b" } }] };
    assert.match(at(deck, "/slides/0/lead").help, /"region": "lead"/);
    assert.deepEqual(fixed(deck, "/slides/0/lead").slides[0], { title: "a", layout: "dashboard", blocks: [{ region: "lead", type: "metric", metric: { value: 1 } }, { region: "body", text: "b" }] });
  });
  test("content without a layout becomes plain blocks; beside a payload there is no single fix", () => {
    assert.deepEqual(fixed({ slides: [{ title: "a", content: ["x", "y"] }] }, "/slides/0/content").slides[0], { title: "a", blocks: [{ list: ["x", "y"] }] });
    const found = at({ slides: [{ title: "a", text: "t", content: "x" }] }, "/slides/0/content");
    assert.match(found.help, /"blocks"/);
    assert.ok(!found.fixes?.some((fix) => fix.id === "move-to-blocks"));
  });
  test("design keys written beside design", () => {
    assert.deepEqual(fixed({ slides: [{ title: "a", background: "dark1" }] }, "/slides/0/background").slides[0], { title: "a", design: { background: "dark1" } });
    assert.deepEqual(fixed({ theme: "night", design: { mirror: true }, slides: [{ title: "a" }] }, "/theme").design, { mirror: true, theme: "night" });
  });
  test("speaker notes", () => {
    assert.equal(fixed({ slides: [{ title: "a", speakerNotes: "say hi" }] }, "/slides/0/speakerNotes").slides[0].notes, "say hi");
  });
});

describe("guessed names of keys that kept theirs (0.39)", () => {
  const slides = [{ title: "a" }];
  test("on the deck: title, sources, tag", () => {
    assert.match(at({ title: "Q3", slides }, "/title").help, /"name".*"title" belongs to a slide/);
    assert.deepEqual(fixed({ title: "Q3", slides }, "/title"), { name: "Q3", slides });
    assert.deepEqual(fixed({ sources: [{ id: "r", text: "Report" }], slides }, "/sources").references, [{ id: "r", text: "Report" }]);
    assert.deepEqual(fixed({ tag: ["sales"], slides }, "/tag").keywords, ["sales"]);
  });
  test("on a slide and a block: step, arrange, position", () => {
    assert.deepEqual(fixed({ slides: [{ title: "a", step: "problem" }] }, "/slides/0/step").slides[0], { title: "a", beat: "problem" });
    assert.deepEqual(fixed({ slides: [{ title: "a", arrange: { mode: "grid" }, blocks: [{ text: "x" }, { text: "y" }] }] }, "/slides/0/arrange").slides[0].composition, { mode: "grid" });
    assert.equal(fixed({ slides: [{ title: "a", blocks: [{ text: "x", position: "end" }, { text: "y", region: "start" }] }] }, "/slides/0/blocks/0/position").slides[0].blocks[0].region, "end");
  });
  test("a deck that has the right key too gets no fix", () => {
    const found = at({ title: "Q3", name: "Q3 review", slides }, "/title");
    assert.match(found.help, /"name"/);
    assert.ok(!found.fixes?.some((fix) => fix.id === "rename-to:name"));
  });
});
