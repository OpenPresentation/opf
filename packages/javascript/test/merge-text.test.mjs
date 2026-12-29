import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { merge, mergeText } from "../dist/diff.js";
import { loadExamples } from "./diff-support.mjs";

const bold = (text) => ({ text, bold: true });
const deck = (slide, extra = {}) => ({ name: "Deck", slides: [{ id: "a", ...slide }], ...extra });
const mergeSlide = (base, ours, theirs, options) => merge(deck(base), deck(ours), deck(theirs), options);

describe("merging text", () => {
  test("edits of different words are both kept", () => {
    assert.equal(mergeText("Sales grew 10% in Europe", "Sales grew 12% in Europe", "Sales grew 10% in Northern Europe"), "Sales grew 12% in Northern Europe");
    assert.equal(mergeText("One. Two. Three.", "One. Three.", "One. Two. Three. Four."), "One. Three. Four.");
    assert.equal(mergeText("a b c d", "a X c d", "a b c Y"), "a X c Y");
    assert.equal(mergeText("end", "start end", "end stop"), "start end stop");
    assert.equal(mergeText("the end", "at the end", "the end stop"), "at the end stop");
  });

  test("edits that meet are not merged", () => {
    assert.equal(mergeText("Sales grew", "Sales fell", "Sales rose"), undefined);
    assert.equal(mergeText("Hello world", "Hello big world", "Hello small world"), undefined);
    assert.equal(mergeText("Hello world", "Hello", "Hello wide world"), undefined);
    assert.equal(mergeText("", "a", "b"), undefined);
    assert.equal(mergeText("a b", { text: "a" }, "b"), undefined);
  });

  test("the same change on both sides is made once", () => {
    assert.equal(mergeText("one two three four", "one 2 three four", "one 2 three 4"), "one 2 three 4");
    assert.equal(mergeText("one two", "one 2", "one 2"), "one 2");
  });

  test("text without spaces, marks and emoji sequences stay whole", () => {
    assert.equal(mergeText("売上は増加した", "利益は増加した", "売上は減少した"), "利益は減少した");
    assert.equal(mergeText("Hi 👩‍💻 there you", "Hi 👨‍💻 there you", "Hi 👩‍🚀 there you"), undefined);
    assert.equal(mergeText("cafe\u0301 au lait", "cafe\u0301s au lait", "cafe\u0301 au the\u0301"), "cafe\u0301s au the\u0301");
  });

  test("runs keep their formatting, and a formatted word counts as changed", () => {
    assert.deepEqual(mergeText("Sales grew in Europe", ["Sales ", bold("grew"), " in Europe"], "Sales grew in Asia"), ["Sales ", bold("grew"), " in Asia"]);
    assert.deepEqual(mergeText(["Sales ", bold("grew"), " fast"], ["Sales ", bold("grew"), " slowly"], ["Revenue ", bold("grew"), " fast"]), ["Revenue ", bold("grew"), " slowly"]);
    assert.equal(mergeText("Sales grew", ["Sales ", bold("grew")], "Sales fell"), undefined);
    assert.deepEqual(mergeText([bold("a b c d")], [{ text: "a b", bold: true }, { text: " c d", bold: true }], [bold("a b c e")]), [bold("a b c e")], "splitting a run changes no text");
  });

  test("random edits of separate words always merge to both, either way round", () => {
    let seed = 3;
    const random = (count) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % count; };
    for (let round = 0; round < 400; round++) {
      const words = Array.from({ length: 6 + random(30) }, (_, index) => `w${index}`), who = words.map(() => random(4));
      const edited = (side) => words.map((word, index) => (who[index] === side ? `${word}x${side}` : word)).join(" ");
      const want = words.map((word, index) => (who[index] === 1 || who[index] === 2 ? `${word}x${who[index]}` : word)).join(" ");
      assert.equal(mergeText(words.join(" "), edited(1), edited(2)), want);
      assert.equal(mergeText(words.join(" "), edited(2), edited(1)), want);
    }
  });

  test("a very long text is merged in bounded time", () => {
    const words = Array.from({ length: 20000 }, (_, index) => `w${index}`), ours = [...words], theirs = [...words];
    ours[1] = "x"; ours[9000] = "y"; theirs[15000] = "z";
    const started = performance.now(), merged = mergeText(words.join(" "), ours.join(" "), theirs.join(" "));
    assert.equal(merged.split(" ")[15000], "z");
    assert.ok(performance.now() - started < 3000);
  });
});

describe("merging text in a deck", () => {
  test("prose merges word by word and is no conflict", () => {
    const result = mergeSlide({ title: "Sales grew in Europe", notes: "Say hello. Then stop.", bullets: ["Red apples fall", "Blue"] },
      { title: "Revenue grew in Europe", notes: "Say hello. Then stop. Thank all.", bullets: ["Green apples fall", "Blue"] },
      { title: "Sales grew in Asia", notes: "Say hi. Then stop.", bullets: ["Red apples rise", "Blue"] });
    assert.equal(result.clean, true);
    assert.deepEqual(result.merged.slides[0], { id: "a", title: "Revenue grew in Asia", notes: "Say hi. Then stop. Thank all.", bullets: ["Green apples rise", "Blue"] });
    assert.deepEqual(result.applied, { ours: 3, theirs: 3, both: 0 });
  });

  test("words both sides changed are one conflict with the whole texts", () => {
    const sides = [{ title: "Sales grew fast" }, { title: "Sales fell fast" }, { title: "Sales rose fast" }];
    for (const prefer of ["ours", "theirs"]) {
      const { merged, conflicts } = mergeSlide(...sides, { prefer });
      assert.equal(conflicts.length, 1);
      assert.deepEqual([conflicts[0].path, conflicts[0].ours, conflicts[0].theirs], ["/slides/0/title", "Sales fell fast", "Sales rose fast"]);
      assert.equal(merged.slides[0].title, prefer === "ours" ? "Sales fell fast" : "Sales rose fast");
    }
    const runs = mergeSlide({ title: ["Sales ", bold("grew"), " fast"] }, { title: ["Sales ", bold("fell"), " fast"] }, { title: ["Sales ", bold("rose"), " fast"] });
    assert.deepEqual(runs.conflicts.map((conflict) => conflict.path), ["/slides/0/title"], "one decision, not one per run");
  });

  test("ids, addresses, code and data stay whole values", () => {
    const blocks = (code) => ({ blocks: [{ id: "b", code: { source: code } }] });
    assert.equal(mergeSlide(blocks("let a = 1; let b = 2"), blocks("let a = 3; let b = 2"), blocks("let a = 1; let b = 4")).conflicts.length, 1);
    const data = (text) => deck({}, { datasets: { d: { title: text } } });
    assert.equal(merge(data("one two three four"), data("1 two three four"), data("one two three 4")).conflicts.length, 1);
  });

  test("text both sides left alone is never touched, in every example deck", () => {
    for (const document of loadExamples().map(({ raw }) => JSON.parse(raw))) assert.deepEqual(merge(document, document, document).merged, document);
  });
});
