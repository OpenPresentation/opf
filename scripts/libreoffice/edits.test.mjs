// Portable tests of the LibreOffice edit cases: whether an edit is found in the deck that comes back, and the report. LibreOffice
// itself runs only in the nightly leg (docs/libreoffice.md, "Edits").
import assert from "node:assert/strict";
import test from "node:test";
import { fixedNumbers, landed } from "./edit-checks.mjs";
import { EDIT_CASES, editsMarkdown, split } from "./edits.mjs";
import { readFileSync } from "node:fs";

const deck = (...slides) => ({ slides });
const shape = (name, x, extra = {}) => ({ name, kind: "text", box: { x, y: 0, width: 10, height: 10 }, paragraphs: [], ...extra });
const none = { before: [], after: [] };

test("a typed text, a link and a color are looked for on the edited slide only", () => {
  const after = deck({ title: "One" }, { blocks: [{ text: [{ text: "Retyped in LibreOffice", link: "https://example.com/x", color: "#ffc000" }] }] });
  for (const expect of [{ text: "Retyped in LibreOffice" }, { link: "https://example.com/x" }, { color: "FFC000" }]) {
    assert.equal(landed({ slide: 2, ...expect }, { after, shapes: none }).ok, true);
    assert.equal(landed({ slide: 1, ...expect }, { after, shapes: none }).ok, false);
  }
  assert.match(landed({ slide: 3, text: "x" }, { after, shapes: none }).detail, /no slide 3/);
  assert.throws(() => landed({ slide: 1 }, { after, shapes: none }), /nothing to look for/);
});

test("a table must have the new number of rows", () => {
  const after = deck({ blocks: [{ type: "table", table: { rows: [["a"], ["b"], ["c"]] } }] });
  assert.equal(landed({ slide: 1, rows: 3 }, { after, shapes: none }).ok, true);
  assert.match(landed({ slide: 1, rows: 4 }, { after, shapes: none }).detail, /found: 3/);
});

test("a chart's new number must replace the old one, also when two charts share numbers", () => {
  const charts = [{ slide: 1, chart: "A", before: 4, after: 8 }, { slide: 1, chart: "B", before: 8, after: 16 }];
  const before = deck({ blocks: [{ data: [4, 5] }, { data: [8, 9] }] });
  assert.equal(landed({ charts }, { before, after: deck({ blocks: [{ data: [8, 5] }, { data: [16, 9] }] }), shapes: none }).ok, true);
  const lost = landed({ charts }, { before, after: deck({ blocks: [{ data: [8, 5] }, { data: [8, 9] }] }), shapes: none });
  assert.equal(lost.ok, false);
  assert.match(lost.detail, /B on slide 1: 16/);
});

test("a moved shape moves 36 pt, a group moves its members, and nothing else moves", () => {
  const check = (before, after, moved = "A") => landed({ slide: 1, moved }, { after: deck({}), shapes: { before, after } });
  assert.equal(check([shape("A", 0), shape("B", 5)], [shape("A", 36), shape("B", 5)]).ok, true);
  assert.equal(check([shape("A", 0), shape("B", 5)], [shape("A", 36), shape("B", 41)], "Group").ok, true);
  assert.equal(check([shape("A", 0), shape("B", 5)], [shape("A", 0), shape("B", 5)]).ok, false);
  assert.match(check([shape("A", 0), shape("B", 5)], [shape("A", 36), shape("B", 9)]).detail, /so did B/);
  assert.match(check([shape("A", 0)], [shape("A", 36), shape("B", 9)]).detail, /2 shapes/);
});

test("numbers that OPF draws over a chart are counted, names are not", () => {
  const over = (name, text) => shape(name, 0, { paragraphs: [{ text }] });
  assert.equal(fixedNumbers([over("OPF chart 1 mark over 1 stack-end", "128"), over("OPF chart 1 mark over 2 stack-name", "Enterprise"), over("OPF chart 10 mark over 1 stack-end", "7")], "OPF chart 1"), 1);
});

test("every edit case has a function in LibreOffice's script", () => {
  const script = readFileSync(new URL("../native-acceptance/apps/impress/impress-edits.py", import.meta.url), "utf8");
  const listed = [...script.matchAll(/^ {4}'([a-z-]+)': [a-z_]+,$/gmu)].map((match) => match[1]);
  assert.deepEqual(listed.sort(), EDIT_CASES.map((edit) => edit.id).sort());
});

test("files are shared out by size, and the report names what did not arrive", () => {
  const file = (id, size) => ({ id, size });
  assert.deepEqual(split([file("a", 1), file("b", 9), file("c", 5), file("d", 4)], 2).map((group) => group.map((entry) => entry.id)), [["b", "a"], ["c", "d"]]);
  assert.equal(split([file("a", 1)], 4).length, 1);
  const report = editsMarkdown([{ id: "x", edit: "move-shape", result: "kept" }, { id: "y", edit: "move-shape", result: "lost", detail: "did not move" }, { id: "z", edit: "move-shape", result: "not-applicable" }]);
  assert.match(report, /\| move a shape \| 2 \| 1 \| 1 \| 0 \|/);
  assert.match(report, /- y, move-shape: did not move/);
});
