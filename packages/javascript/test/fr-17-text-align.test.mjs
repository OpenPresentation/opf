import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeSlide } from "../dist/composition.js";
import { fromMarkdown, toMarkdown } from "../dist/markdown.js";
import { validate } from "../dist/validator.js";
import { fromYaml, toYaml } from "../dist/yaml.js";

// FR-17: `align` (start, center, end) on text, metric and shape blocks and on overlay shapes, and on a run for its paragraph.
const deckOf = (slide, language = "en-US") => ({ $schema: "https://openpresentation.org/schema/opf/v1", name: "Align", language, slides: [slide] });
const compose = (slide, language) => composeSlide(slide, { presentation: deckOf(slide, language) });
const formatErrors = (document) => validate(document, { only: ["format"] }).findings.filter((finding) => finding.severity === "error");
const item = (composition, path) => composition.items.find((entry) => entry.path === path);

describe("FR-17 text alignment: composition", () => {
  test("a text block's align wins over the design's and logical start is the left edge", () => {
    const slide = { title: "Plan", blocks: [{ text: "Aligned at the end", align: "end" }, { text: "Aligned in the middle", align: "center" }, { text: "Aligned at the start", align: "start" }] };
    const composed = compose(slide);
    assert.deepEqual(["blocks.0", "blocks.1", "blocks.2"].map((block) => item(composed, `slides.0.${block}.text`).alignment), ["right", "center", "left"]);
  });

  test("the block wins over a slide's contentAlignment", () => {
    const slide = { title: "Plan", design: { contentAlignment: "center" }, blocks: [{ text: "Centered by the slide" }, { text: "Started by the block", align: "start" }] };
    const composed = compose(slide);
    assert.equal(item(composed, "slides.0.blocks.0.text").alignment, "center");
    assert.equal(item(composed, "slides.0.blocks.1.text").alignment, "left");
  });

  test("a text block without align is composed as before", () => {
    const plain = { title: "Plan", blocks: [{ text: "One" }, { text: "Two" }] }, withStart = { title: "Plan", blocks: [{ text: "One" }, { text: "Two", align: "start" }] };
    const before = compose(plain), after = compose(withStart);
    assert.deepEqual(after.items.map((entry) => entry.alignment), before.items.map((entry) => entry.alignment));
  });

  test("a metric's align sets the alignment of its value, label and change", () => {
    const slide = { title: "Plan", blocks: [{ metric: { value: "42%", label: "Margin" }, align: "start" }, { metric: { value: "7", label: "Regions" }, align: "end" }] };
    const composed = compose(slide);
    assert.equal(item(composed, "slides.0.blocks.0.metric").alignment, "left");
    assert.equal(item(composed, "slides.0.blocks.1.metric").alignment, "right");
    assert.equal(item(composed, "slides.0.blocks.0.metric").metricLayout.alignment, "left");
    assert.equal(item(composed, "slides.0.blocks.1.metric").metricLayout.alignment, "right");
  });

  test("a shape block and an overlay shape align their text; the default stays centered", () => {
    const slide = {
      title: "Plan",
      blocks: [{ shape: "roundRect", text: "Start", align: "start" }, { shape: "roundRect", text: "Default" }],
      shapes: [{ shape: "rightArrow", x: 0.04, y: 0.55, width: 0.47, height: 0.12, align: "start", padding: { left: 24 }, text: "Plan the rollout" }, { shape: "rect", x: 0.6, y: 0.55, width: 0.3, height: 0.12, align: "end", text: "At the end" }, { shape: "rect", x: 0.6, y: 0.75, width: 0.3, height: 0.1, text: "Default" }],
    };
    const composed = compose(slide);
    assert.equal(item(composed, "slides.0.blocks.0.shape").alignment, "left");
    assert.equal(item(composed, "slides.0.blocks.1.shape").alignment, "center");
    const [arrow, end, plain] = composed.overlayShapes;
    assert.equal(arrow.alignment, "left");
    assert.equal(end.alignment, "right");
    assert.equal(plain.alignment, "center");
    // The padding keeps the start-aligned text off the shape's edge: the text rectangle starts at the shape plus its left inset.
    assert.ok(arrow.shape.textBox.x >= arrow.shape.box.x + 24 - 0.5);
    assert.equal(arrow.text.alignments, undefined);
  });

  test("a run's align sets its paragraph's alignment (the first run in it that sets one); the others follow the block", () => {
    const text = [{ text: "A quote worth keeping\n", align: "center" }, { text: "Ada Lovelace", align: "end" }, "\nUnaligned line"];
    const slide = { title: "Plan", blocks: [{ shape: "roundRect", text, align: "start" }] };
    const entry = item(compose(slide), "slides.0.blocks.0.shape");
    assert.deepEqual(entry.text.alignments, ["center", "right", undefined]);
    assert.equal(entry.alignment, "left");
  });

  test("a paragraph takes the first aligned run that has text in it", () => {
    const slide = { title: "Plan", shapes: [{ shape: "rect", x: 0.1, y: 0.4, width: 0.8, height: 0.3, text: ["Plain ", { text: "bold start", bold: true, align: "end" }, { text: " and centered", align: "center" }] }] };
    const [entry] = compose(slide).overlayShapes;
    assert.deepEqual(entry.text.alignments, ["right"]);
  });

  test("a run's align in a text block aligns its paragraphs", () => {
    const slide = { title: "Plan", blocks: [{ text: [{ text: "First paragraph\n", align: "center" }, { text: "Second paragraph", align: "end" }] }] };
    const entry = item(compose(slide), "slides.0.blocks.0.text");
    assert.deepEqual(entry.text.alignments, ["center", "right"]);
  });

  test("a deck without align carries no alignments on its fits", () => {
    const slide = { title: "Plan", blocks: [{ shape: "roundRect", text: ["One\n", "Two"] }, { text: ["Three\n", "Four"] }] };
    const composed = compose(slide);
    assert.equal(item(composed, "slides.0.blocks.0.shape").text.alignments, undefined);
    assert.equal(item(composed, "slides.0.blocks.1.text").text.alignments, undefined);
  });

  test("in a right-to-left deck the alignment stays logical and the paragraphs report their direction", () => {
    const slide = { title: "الخطة", blocks: [{ shape: "roundRect", text: [{ text: "نص عربي قصير\n", align: "start" }, { text: "المؤلف", align: "end" }], align: "end" }] };
    const entry = item(compose(slide, "ar-SA"), "slides.0.blocks.0.shape");
    assert.equal(entry.alignment, "right");
    assert.deepEqual(entry.text.alignments, ["left", "right"]);
    assert.deepEqual(entry.text.directions, ["rtl", "rtl"]);
  });
});

describe("FR-17 text alignment: validation", () => {
  test("align is valid on text, metric and shape blocks, overlay shapes and runs", () => {
    const slide = {
      title: "Plan",
      blocks: [{ text: "Text", align: "end" }, { metric: { value: "1", label: "One" }, align: "start" }, { shape: "rect", text: [{ text: "Runs", align: "center" }], align: "start" }],
      shapes: [{ shape: "rect", x: 0.1, y: 0.1, width: 0.2, height: 0.1, align: "end", text: "Shape" }],
    };
    assert.deepEqual(formatErrors(deckOf(slide)), []);
  });

  test("align on a list, bullets, a picture or a group is one located error", () => {
    const image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    for (const block of [{ items: ["One", "Two"], align: "center" }, { bullets: ["One", "Two"], align: "center" }, { image: { src: image, alt: "A picture" }, align: "center" }, { blocks: [{ text: "One" }], align: "center" }]) {
      const errors = formatErrors(deckOf({ title: "Plan", blocks: [block] }));
      assert.equal(errors.length, 1, JSON.stringify(errors.map((error) => `${error.ruleId} ${error.path}`)));
      assert.equal(errors[0].ruleId, "opf/align-unsupported-payload");
      assert.equal(errors[0].path, "/slides/0/blocks/0/align");
    }
  });

  test("a text block that carries bullets beside its text may align its text", () => {
    assert.deepEqual(formatErrors(deckOf({ title: "Plan", blocks: [{ text: "Lead", bullets: ["One", "Two"], align: "center" }] })), []);
  });

  test("an unknown align value is a schema error at the key, in a block, an overlay shape and a run", () => {
    for (const [slide, path] of [
      [{ title: "Plan", blocks: [{ text: "Aligned", align: "justify" }] }, "/slides/0/blocks/0/align"],
      [{ title: "Plan", shapes: [{ shape: "rect", x: 0.1, y: 0.1, width: 0.2, height: 0.1, align: "left", text: "Shape" }] }, "/slides/0/shapes/0/align"],
      [{ title: "Plan", blocks: [{ text: [{ text: "Run", align: "right" }] }] }, "/slides/0/blocks/0/text/0/align"],
    ]) {
      const errors = formatErrors(deckOf(slide));
      assert.ok(errors.some((error) => error.path === path), `${path}: ${JSON.stringify(errors.map((error) => `${error.ruleId} ${error.path}`))}`);
    }
  });
});

describe("FR-17 text alignment: round trips", () => {
  const document = deckOf({
    title: "Plan",
    blocks: [{ text: "Aligned at the end", align: "end" }, { metric: { value: "42%", label: "Margin" }, align: "start" }, { shape: "roundRect", text: [{ text: "A quote\n", align: "center" }, { text: "Ada", align: "end" }], align: "start", padding: { left: 24 } }],
    shapes: [{ shape: "rightArrow", x: 0.04, y: 0.55, width: 0.47, height: 0.12, align: "start", padding: { left: 24 }, text: "Plan the rollout" }],
  });

  test("YAML keeps every align", () => {
    const read = fromYaml(toYaml(document).yaml);
    assert.equal(read.valid, true);
    assert.deepEqual(read.presentation, document);
  });

  test("Markdown keeps every align", () => {
    const written = toMarkdown(document);
    assert.equal(written.report.lossless, true);
    const read = fromMarkdown(written.markdown);
    assert.equal(read.valid, true);
    assert.deepEqual(read.presentation, document);
  });
});

describe("FR-17 text alignment: run warnings", () => {
  const warningsOf = (slide) => validate(deckOf(slide), { only: ["format"] }).findings.filter((finding) => finding.severity === "warning");
  const ruleAt = (findings, ruleId) => findings.filter((finding) => finding.ruleId === ruleId).map((finding) => finding.path);

  test("a run's align in a list entry, a title or a quote is ignored with a warning at the run", () => {
    const found = warningsOf({ title: [{ text: "Plan", align: "center" }], items: [[{ text: "Scope", align: "center" }]] });
    assert.deepEqual(ruleAt(found, "opf/run-align-ignored").sort(), ["/slides/0/items/0/0/align", "/slides/0/title/0/align"]);
  });

  test("in a table cell the fix points to style.align", () => {
    const found = validate(deckOf({ title: "Plan", table: { columns: ["A"], rows: [[[{ text: "x", align: "end" }]]] } }), { only: ["format"] }).findings.filter((finding) => finding.ruleId === "opf/run-align-ignored");
    assert.equal(found.length, 1, JSON.stringify(found));
    assert.match(JSON.stringify(found[0]), /style\.align/);
  });

  test("no warning where a run's align works", () => {
    const found = warningsOf({ title: "Plan", blocks: [{ text: [{ text: "A", align: "center" }] }, { shape: "rect", text: [{ text: "B", align: "end" }] }], shapes: [{ shape: "rect", x: 0.1, y: 0.1, width: 0.2, height: 0.1, text: [{ text: "C", align: "end" }] }, { shape: "rect", x: 0.4, y: 0.1, width: 0.2, height: 0.1, align: "end", text: "D" }] });
    assert.deepEqual(found.filter((finding) => finding.ruleId.startsWith("opf/run-align")), []);
  });

  test("two runs of one paragraph with different align are a conflict at the later run; other paragraphs and equal values are not", () => {
    const text = [{ text: "Fast ", align: "center" }, { text: "and calm", align: "end" }, { text: "\nNext ", align: "start" }, { text: "paragraph", align: "start" }];
    const found = warningsOf({ title: "Plan", blocks: [{ text }] });
    assert.deepEqual(ruleAt(found, "opf/run-align-conflict"), ["/slides/0/blocks/0/text/1/align"]);
  });
});
