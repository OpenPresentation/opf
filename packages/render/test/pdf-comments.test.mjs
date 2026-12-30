// The review comments of a page as notes of the PDF: where they stand, what answers what, and what each says.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PDFDocument, PDFName } from "pdf-lib";
import { loadFonts } from "../dist/fonts-node.js";
import { toPdf, toSvg } from "../dist/index.js";

const deck = { name: "Review", slides: [{ title: "One", text: "Words" }, { title: "Two" }] };
const fonts = (await loadFonts({ pack: "office", scripts: "auto", presentation: deck })).registry;
const pages = toSvg(deck, { fonts: { textMeasurement: fonts.textMeasurement, embeddedFonts: fonts.embeddedFonts }, trace: true });
const save = (options) => toPdf(pages, { fonts: { fontFiles: fonts.fontFiles, useBundledFonts: false }, ...options });
const notes = async (bytes, kind = "Text") => {
  const file = await PDFDocument.load(bytes, { updateMetadata: false });
  return file.getPages().map((page) => (page.node.Annots()?.asArray() ?? []).map((ref) => ({ ref: String(ref), dict: file.context.lookup(ref) })).filter(({ dict }) => dict.get(PDFName.of("Subtype")) === PDFName.of(kind)).map(({ ref, dict }) => ({
    ref, words: dict.lookup(PDFName.of("Contents"))?.decodeText(), rich: dict.lookup(PDFName.of("RC"))?.decodeText(), drawn: dict.has(PDFName.of("AP")), hidden: (dict.lookup(PDFName.of("F"))?.asNumber() & 2) > 0, author: dict.lookup(PDFName.of("T"))?.decodeText(), answers: dict.has(PDFName.of("IRT")) ? String(dict.get(PDFName.of("IRT"))) : undefined, state: dict.lookup(PDFName.of("State"))?.decodeText?.(), rect: dict.lookup(PDFName.of("Rect")).asArray().map((value) => value.asNumber()), size: file.getPages()[0].getSize(),
  })));
};

test("one note holds a comment, its replies and its state, so that every reader shows them", async () => {
  const [one, two] = await notes(await save({ comments: [[{ x: 100, y: 100, author: "Dana", created: "2026-12-20T10:00:00Z", text: "Is it <final>? ✓", resolved: true, replies: [{ author: "Sam", created: "2026-12-21T10:00:00Z", text: "Yes\n\nit is" }] }], []] }));
  assert.equal(two.length, 0);
  assert.deepEqual(one.map(({ words, author }) => [words, author]), [["Is it <final>? ✓\nSam (2026-12-21): Yes\nit is\n[Resolved]", "Dana"], ["Resolved", "Dana"]]);
  assert.match(one[0].rich, /font-size:16pt.*Is it &lt;final&gt;\?/s, "the text a reader opens has a readable size");
  assert.deepEqual([one[1].answers, one[1].state, one[1].hidden], [one[0].ref, "Completed", true]);
});

test("the marker is drawn in the file at the place it is given, and grows with the slide", async () => {
  const [[note]] = await notes(await save({ comments: [[{ x: 100, y: 200, author: "A", text: "x" }], []] }));
  assert.ok(note.drawn);
  const [left, bottom, right, top] = note.rect, unit = note.size.height / 720;
  assert.deepEqual([left, note.size.height - top, right - left, top - bottom].map((value) => Math.round(value / unit)), [100, 200, 30, 30]);
});

test("notes and the windows they open stay on the page, and two at one place do not cover one another", async () => {
  const bytes = await save({ comments: [[{ x: 0, y: 0, author: "A", text: "first" }, { x: 0, y: 0, author: "B", text: "second" }, { x: 1e6, y: 1e6, author: "C", text: "far ".repeat(400) }, { x: 1e6, y: 1e6, author: "D", text: "far too" }], []] });
  const [one] = await notes(bytes), [windows] = await notes(bytes, "Popup");
  assert.equal(windows.length, 4);
  for (const { rect: [left, bottom, right, top], size } of [...one, ...windows]) assert.ok(left >= 0 && bottom >= 0 && right <= size.width && top <= size.height);
  assert.ok(one[1].rect[3] <= one[0].rect[1], "the second stands under the first");
  assert.ok(one[3].rect[2] <= one[2].rect[0] || one[3].rect[3] <= one[2].rect[1] || one[3].rect[1] >= one[2].rect[3], "at the foot of the page it stands beside it");
});

test("without comments the file is the same, and a page of pixels takes none", async () => {
  assert.deepEqual(await save({ comments: [[], []] }), await save({}));
  await assert.rejects(async () => save({ raster: true, comments: [[{ x: 0, y: 0, author: "A", text: "x" }], []] }), /comments/);
});
