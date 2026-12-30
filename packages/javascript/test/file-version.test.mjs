import assert from "node:assert/strict";
import { test } from "node:test";
import { FORMAT_VERSION, deckForThisVersion, documentVersion, fix, starterDeck, stringify, validate, withFormatVersion } from "@openpresentation/opf";
import { fromMarkdown, toMarkdown } from "@openpresentation/opf/markdown";
import { fromYaml, toYaml } from "@openpresentation/opf/yaml";

const [major, minor] = FORMAT_VERSION.split(".").map(Number);
const LATER = `${major}.${minor + 1}`;
const NEXT_LINE = `${Math.max(major, 1) + 1}.0`;
const chart = { type: "column", data: { columns: ["Quarter", "Sales"], rows: [["Q1", 3], ["Q2", 5]] } };
const format = (deck, options = {}) => validate(deck, { only: ["format"], ...options });
const newer = (deck) => format(deck).findings.filter((finding) => finding.ruleId === "opf/newer-version");

test("a file names the version it is written for", () => {
  assert.equal(documentVersion({ slides: [] }), "current");
  assert.equal(documentVersion({ opf: "0.1", slides: [] }), "current");
  assert.equal(documentVersion({ opf: FORMAT_VERSION, slides: [] }), "current");
  assert.equal(documentVersion({ opf: LATER, slides: [] }), "later");
  // 1.x belongs to the line every 0.x release leads up to; a number is compared as a number (1.10 comes after 1.9).
  assert.equal(documentVersion({ opf: "1.999", slides: [] }), "later");
  assert.equal(documentVersion({ opf: `${major}.${minor}0`, slides: [] }), minor ? "later" : "current");
  assert.equal(documentVersion({ opf: NEXT_LINE, slides: [] }), "unsupported");
  assert.equal(documentVersion({ $schema: "https://openpresentation.org/schema/opf/v2", slides: [] }), Math.max(major, 1) < 2 ? "unsupported" : "current");
  for (const opf of [1, "1", "v1.0", "1.0.0", "01.0", ""]) assert.equal(format({ opf, slides: [{ title: "T" }] }).valid, false, JSON.stringify(opf));
});

test("an unknown key is an error unless the file is for a later version", () => {
  for (const opf of [undefined, "0.1", FORMAT_VERSION]) {
    const report = format({ ...(opf ? { opf } : {}), slides: [{ title: "T", somethingNew: true }] });
    assert.equal(report.valid, false);
    assert.equal(report.findings[0].ruleId, "opf/schema");
  }
  const report = format({ opf: LATER, slides: [{ title: "T", somethingNew: true }] });
  assert.equal(report.valid, true);
  assert.deepEqual(report.findings.map(({ ruleId, severity, path }) => [ruleId, severity, path]), [["opf/newer-version", "warning", "/slides/0/somethingNew"]]);
  assert.match(report.findings[0].message, new RegExp(`"somethingNew" is not part of OPF ${FORMAT_VERSION.replace(".", "\\.")}, and this file is written for OPF ${LATER.replace(".", "\\.")}\\. It is left out\\.`));
});

test("a file for a later line is refused with the version it needs, and nothing else is said about it", () => {
  const report = format({ opf: NEXT_LINE, slides: [{ headline: "T" }], extra: 1 });
  assert.equal(report.valid, false);
  assert.deepEqual(report.findings.map((finding) => finding.ruleId), ["opf/unsupported-version"]);
  assert.match(report.findings[0].message, new RegExp(`written for OPF ${NEXT_LINE.replace(".", "\\.")}`));
  assert.deepEqual(format({ $schema: "https://openpresentation.org/schema/opf/v9", slides: [{ title: "T" }] }).findings.map(({ ruleId, path }) => [ruleId, path]), [["opf/unsupported-version", "/$schema"]]);
});

test("a setting is left out, a value takes the default, content becomes a labeled box", () => {
  const deck = {
    opf: LATER,
    design: { theme: "studio", glow: "soft" },
    slides: [
      { title: "Setting", chart: { ...chart, sparkle: true } },
      { title: "Value", blocks: [{ shape: { name: "spaceship", fill: "accent1" }, text: "Go" }, { text: "Words" }] },
      { title: "Block", blocks: [{ list: ["One"] }, { scene3d: { src: "robot.glb" }, id: "robot", region: "body" }] },
      { title: "Chart type", id: "s4", notes: "Say this.", chart: { ...chart, type: "spiral" } },
      { title: "Slide", quiz: { question: "?" } },
      { title: "Overlay", shapes: [{ portal: {}, x: 0.6, y: 0.5, width: 0.3, height: 0.3 }] },
      { title: "Lists", list: ["One", { hologram: "x" }, "Three"] },
      { title: "Cells", table: { columns: ["A", "B"], rows: [["1", { gauge: 3 }], ["2", "4"]] } },
    ],
  };
  const before = structuredClone(deck);
  const { presentation, parts } = deckForThisVersion(deck);
  assert.deepEqual(deck, before, "the file is not changed");
  assert.deepEqual(parts.map(({ path, kind, name, value }) => [path, kind, name, value]).sort(), [
    ["/design/glow", "setting", "glow", undefined],
    ["/slides/0/chart/sparkle", "setting", "sparkle", undefined],
    ["/slides/1/blocks/0/shape/name", "value", "name", "spaceship"],
    ["/slides/2/blocks/1/scene3d", "content", "scene3d", undefined],
    ["/slides/3/chart/type", "content", "spiral chart", undefined],
    ["/slides/4/quiz", "content", "quiz", undefined],
    ["/slides/5/shapes/0/portal", "content", "portal", undefined],
    ["/slides/6/list/1", "value", "list", undefined],
    ["/slides/7/table/rows/0/1", "value", "rows", undefined],
  ]);
  assert.deepEqual(presentation.slides[0].chart, chart);
  assert.deepEqual(presentation.slides[1].blocks[0], { shape: { fill: "accent1" }, text: "Go" });
  assert.deepEqual(Object.keys(presentation.slides[2].blocks[1]), ["id", "region", "text", "shape"]);
  assert.equal(presentation.slides[2].blocks[1].text, `Not shown: scene3d. It needs a tool for OPF ${LATER}.`);
  assert.deepEqual({ ...presentation.slides[3], blocks: undefined }, { id: "s4", title: "Chart type", notes: "Say this.", blocks: undefined });
  assert.equal(presentation.slides[5].shapes[0].x, 0.6);
  assert.deepEqual(presentation.slides[6].list, ["One", "Three"]);
  assert.deepEqual(presentation.slides[7].table.rows, [["1", ""], ["2", "4"]]);
  const { opf: _opf, ...current } = presentation;
  assert.equal(format(current).valid, true, "the copy is a deck of this version");
  const whole = validate(deck);
  assert.equal(whole.valid, true);
  assert.equal(whole.findings.filter((finding) => finding.ruleId === "opf/newer-version").length, parts.length);
});

test("a later file with nothing new in it, and any other file, is the same object", () => {
  for (const deck of [{ opf: LATER, slides: [{ title: "T" }] }, { slides: [{ title: "T", nope: 1 }] }, { opf: NEXT_LINE, slides: [] }, null, "text"]) {
    const read = deckForThisVersion(deck);
    assert.equal(read.presentation, deck);
    assert.deepEqual(read.parts, []);
  }
});

test("a deck changed in place is read again", () => {
  const deck = { opf: LATER, slides: [{ title: "T", a: 1 }] };
  assert.equal(deckForThisVersion(deck).parts.length, 1);
  deck.slides.push({ title: "U", b: 2 });
  assert.equal(deckForThisVersion(deck).parts.length, 2);
});

test("the records a file embeds are read the same way", () => {
  const deck = { opf: LATER, design: { colorScheme: "acme" }, catalogs: { custom: { colorSchemes: { acme: { name: "Acme", accent1: "#0000C0", accent9: "#FF0000" } } } }, slides: [{ title: "T" }] };
  assert.deepEqual(newer(deck).map((finding) => finding.path), ["/catalogs/custom/colorSchemes/acme/accent9"]);
  assert.equal(validate(deck, { only: ["format", "references"] }).valid, true);
});

test("a fault that is not about the version stays an error", () => {
  const deck = { opf: LATER, slides: [{ title: "T", chart: { type: "column", data: { dataset: "missing" } } }, { title: "U", new: 1 }] };
  const report = validate(deck, { only: ["format", "references"] });
  assert.equal(report.valid, false);
  assert.ok(report.findings.some((finding) => finding.severity === "error" && finding.path.startsWith("/slides/0/chart/data")));
});

test("the copy of a file whose every part is new still draws", () => {
  const deck = { opf: LATER, slides: [{ title: { form: 1 }, blocks: [7, { chart: 3 }, { blocks: [{ hologram: 1 }] }], design: 4 }, "x"] };
  const { opf: _opf, ...current } = deckForThisVersion(deck).presentation;
  assert.equal(format(current).valid, true, JSON.stringify(current));
});

test("the version is optional: saving never adds it, raises an earlier one and never lowers a later one", () => {
  const plain = { $schema: "x", name: "N", slides: [] };
  assert.equal(withFormatVersion(plain), plain);
  assert.equal("opf" in starterDeck(), false);
  assert.equal(withFormatVersion({ opf: "0.1", slides: [] }).opf, FORMAT_VERSION);
  for (const opf of [FORMAT_VERSION, LATER, NEXT_LINE]) {
    const deck = { opf, slides: [] };
    assert.equal(withFormatVersion(deck), deck);
  }
});

test("the unknown parts survive fix, JSON, YAML and Markdown", () => {
  const deck = { opf: LATER, slides: [{ title: "T", somethingNew: { a: [1] } }, { title: "U", blocks: [{ list: ["One"] }, { scene3d: { src: "robot.glb" } }] }] };
  assert.deepEqual(fix(deck).document, deck);
  assert.deepEqual(JSON.parse(stringify(deck, { format: "json" })), deck);
  assert.deepEqual(fromYaml(toYaml(deck).yaml).presentation, deck);
  assert.deepEqual(fromMarkdown(toMarkdown(deck).markdown).presentation, deck);
});

test("the version is text in YAML and Markdown, with or without quotes", () => {
  for (const written of ["1.10", '"1.10"', "'1.10'"]) {
    assert.equal(fromYaml(`opf: ${written}\nslides:\n  - title: T\n`).presentation.opf, "1.10");
    assert.equal(fromMarkdown(`---\nopf: ${written}\n---\n\n# T\n`).presentation.opf, "1.10");
  }
  const deck = { opf: "1.10", slides: [{ title: "T" }] };
  assert.match(toYaml(deck).yaml, /^opf: "1\.10"$/m);
  assert.match(toMarkdown(deck).markdown, /^opf: "1\.10"$/m);
});
