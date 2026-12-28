import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeSlide } from "../dist/composition.js";
import { fix } from "../dist/index.js";
import { fromMarkdown, toMarkdown } from "../dist/markdown.js";
import { validate } from "../dist/validator.js";
import { fromYaml, toYaml } from "../dist/yaml.js";

// FR-17: one word, `align` (start, center, end), on design, a group, a text, quote, metric or shape block, an overlay shape and a run.
// The nearest wins: the run's (its paragraph), the block's, its group's (the innermost), then design.align, then the engine default:
// 'start' for text and quotes; a metric is centered, or start-aligned beside other blocks.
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

  test("the block wins over a slide's align", () => {
    const slide = { title: "Plan", design: { align: "center" }, blocks: [{ text: "Centered by the slide" }, { text: "Started by the block", align: "start" }] };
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
      blocks: [{ shape: "roundedRectangle", text: "Start", align: "start" }, { shape: "roundedRectangle", text: "Default" }],
      shapes: [{ shape: { name: "rightArrow", padding: { start: 24 } }, x: 0.04, y: 0.55, width: 0.47, height: 0.12, align: "start", text: "Plan the rollout" }, { shape: "rectangle", x: 0.6, y: 0.55, width: 0.3, height: 0.12, align: "end", text: "At the end" }, { shape: "rectangle", x: 0.6, y: 0.75, width: 0.3, height: 0.1, text: "Default" }],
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
    assert.deepEqual(formatErrors(deckOf(slide)), []);
  });

  test("a run's align sets its paragraph's alignment (the first run in it that sets one); the others follow the block", () => {
    const text = [{ text: "A quote worth keeping\n", align: "center" }, { text: "Ada Lovelace", align: "end" }, "\nUnaligned line"];
    const slide = { title: "Plan", blocks: [{ shape: "roundedRectangle", text, align: "start" }] };
    const entry = item(compose(slide), "slides.0.blocks.0.shape");
    assert.deepEqual(entry.text.alignments, ["center", "right", undefined]);
    assert.equal(entry.alignment, "left");
  });

  test("a paragraph takes the first aligned run that has text in it", () => {
    const slide = { title: "Plan", shapes: [{ shape: "rectangle", x: 0.1, y: 0.4, width: 0.8, height: 0.3, text: ["Plain ", { text: "bold start", bold: true, align: "end" }, { text: " and centered", align: "center" }] }] };
    const [entry] = compose(slide).overlayShapes;
    assert.deepEqual(entry.text.alignments, ["right"]);
  });

  test("a run's align in a text block aligns its paragraphs", () => {
    const slide = { title: "Plan", blocks: [{ text: [{ text: "First paragraph\n", align: "center" }, { text: "Second paragraph", align: "end" }] }] };
    const entry = item(compose(slide), "slides.0.blocks.0.text");
    assert.deepEqual(entry.text.alignments, ["center", "right"]);
  });

  test("a deck without align carries no alignments on its fits", () => {
    const slide = { title: "Plan", blocks: [{ shape: "roundedRectangle", text: ["One\n", "Two"] }, { text: ["Three\n", "Four"] }] };
    const composed = compose(slide);
    assert.equal(item(composed, "slides.0.blocks.0.shape").text.alignments, undefined);
    assert.equal(item(composed, "slides.0.blocks.1.text").text.alignments, undefined);
  });

  test("in a right-to-left deck the alignment stays logical and the paragraphs report their direction", () => {
    const slide = { title: "الخطة", blocks: [{ shape: "roundedRectangle", text: [{ text: "نص عربي قصير\n", align: "start" }, { text: "المؤلف", align: "end" }], align: "end" }] };
    const entry = item(compose(slide, "ar-SA"), "slides.0.blocks.0.shape");
    assert.equal(entry.alignment, "right");
    assert.deepEqual(entry.text.alignments, ["left", "right"]);
    assert.deepEqual(entry.text.directions, ["rtl", "rtl"]);
  });
});

describe("FR-17 text alignment: the nearest align wins", () => {
  const groupSlide = (design) => ({
    title: "Plan",
    ...(design ? { design } : {}),
    blocks: [
      { align: "start", blocks: [{ text: "From the group" }, { metric: { value: "12", label: "Sites" } }, { list: ["Bullet one", "Bullet two"] }, { text: "Own", align: "end" }] },
      { quote: { text: "One page for the whole plan.", attribution: "Pilot team" }, align: "end" },
      { text: "From the design" },
    ],
  });
  const alignments = (composed) => Object.fromEntries(composed.items.filter((entry) => /blocks\./.test(entry.path)).map((entry) => [entry.path.replace(/^slides\.0\./, ""), entry.alignment]));

  test("a group's align is the default for its text and metric blocks; a block's own align wins", () => {
    const found = alignments(compose(groupSlide({ align: "center" })));
    assert.equal(found["blocks.0.blocks.0.text"], "left");
    assert.equal(found["blocks.0.blocks.1.metric"], "left");
    assert.equal(found["blocks.0.blocks.3.text"], "right");
    assert.equal(found["blocks.2.text"], "center", "a block outside the group follows design.align");
  });

  test("a quote takes its own align", () => {
    const found = alignments(compose(groupSlide({ align: "center" })));
    assert.equal(found["blocks.1.quote"], "right");
  });

  test("a list is placed the same under a centered or end-aligned group or design: its bullets stay at the start edge", () => {
    const listOf = (design, groupAlign) => {
      const slide = groupSlide(design);
      if (groupAlign) slide.blocks[0].align = groupAlign;
      else delete slide.blocks[0].align;
      const listed = compose(slide).items.find((entry) => entry.path === "slides.0.blocks.0.blocks.2.list");
      assert.ok(listed, "the list is composed");
      return { box: listed.box, lines: listed.text?.lines, placement: listed.text?.placement?.lines?.map((line) => line.alignment) };
    };
    const plain = listOf(undefined, undefined);
    for (const [design, groupAlign] of [[{ align: "center" }, undefined], [{ align: "end" }, undefined], [undefined, "center"], [{ align: "center" }, "end"]]) assert.deepEqual(listOf(design, groupAlign), plain, JSON.stringify([design, groupAlign]));
  });

  test("the innermost group wins", () => {
    const slide = { title: "Plan", design: { align: "end" }, blocks: [{ align: "center", blocks: [{ align: "start", blocks: [{ text: "Inner" }] }, { text: "Outer" }] }] };
    const found = alignments(compose(slide));
    assert.equal(found["blocks.0.blocks.0.blocks.0.text"], "left");
    assert.equal(found["blocks.0.blocks.1.text"], "center");
  });

  test("a shape block takes no group's or design's align: its text stays centered unless the shape sets one", () => {
    const slide = { title: "Plan", design: { align: "end" }, blocks: [{ align: "start", blocks: [{ shape: "roundedRectangle", text: "Shape" }, { text: "Text" }] }] };
    const found = alignments(compose(slide));
    assert.equal(found["blocks.0.blocks.0.shape"], "center");
    assert.equal(found["blocks.0.blocks.1.text"], "left");
  });

  test("in a right-to-left deck a group's start is the right edge", () => {
    const slide = { title: "الخطة", design: { align: "center" }, blocks: [{ align: "start", blocks: [{ text: "نص عربي" }, { text: "نص آخر" }] }] };
    const found = alignments(compose(slide, "ar-SA"));
    assert.equal(found["blocks.0.blocks.0.text"], "left", "the engine's left is the logical start edge");
  });

  test("with no align, text and a metric beside other blocks compose as under design.align start", () => {
    const plain = { title: "Plan", blocks: [{ text: "One" }, { metric: { value: "3", label: "Two" } }, { list: ["Three"] }] };
    const started = { ...plain, design: { align: "start" } };
    assert.deepEqual(compose(started).items.map((entry) => [entry.path, entry.alignment]), compose(plain).items.map((entry) => [entry.path, entry.alignment]));
  });

  test("with no align, a lone metric and a row of metrics are centered (the engine default); design.align start moves them", () => {
    const metricAlignments = (slide) => compose(slide).items.filter((entry) => entry.field === "metric").map((entry) => entry.alignment);
    const lone = { title: "Plan", metric: { value: "94%", label: "On time" } };
    const row = { title: "Plan", blocks: [1, 2, 3].map((n) => ({ metric: { value: String(n), label: `Site ${n}` } })) };
    assert.deepEqual(metricAlignments(lone), ["center"]);
    assert.deepEqual(metricAlignments(row), ["center", "center", "center"]);
    assert.deepEqual(metricAlignments({ ...lone, design: { align: "start" } }), ["left"]);
    assert.deepEqual(metricAlignments({ ...row, design: { align: "start" } }), ["left", "left", "left"]);
  });
});

describe("FR-17 text alignment: the rename of design.contentAlignment", () => {
  test("design.contentAlignment is an error that names align, and opf fix renames it in a deck, a slide, a theme and a layout record", () => {
    const deck = {
      ...deckOf({ title: "Plan", design: { contentAlignment: "end" }, text: "Body" }),
      design: { contentAlignment: "center" },
    };
    const errors = formatErrors(deck);
    assert.deepEqual(errors.map((error) => error.path).sort(), ["/design/contentAlignment", "/slides/0/design/contentAlignment"]);
    assert.match(errors[0].message, /align/);
    const fixed = fix(deck);
    assert.equal(fixed.document.design.align, "center");
    assert.equal(fixed.document.design.contentAlignment, undefined);
    assert.equal(fixed.document.slides[0].design.align, "end");
    assert.equal(fixed.document.slides[0].design.contentAlignment, undefined);
    assert.ok(fixed.applied.every((applied) => applied.changesDrawing === false), JSON.stringify(fixed.applied));
    assert.deepEqual(formatErrors(fixed.document), []);
    assert.deepEqual(compose(fixed.document.slides[0]).items.map((entry) => entry.alignment), compose({ title: "Plan", design: { align: "end" }, text: "Body" }).items.map((entry) => entry.alignment));
  });

  test("a key named contentAlignment outside design is not renamed", () => {
    const deck = { ...deckOf({ title: "Plan", text: "Body" }), extensions: { "x-acme": { contentAlignment: "center" } } };
    assert.deepEqual(fix(deck).document.extensions, deck.extensions);
  });
});

describe("FR-17 text alignment: validation", () => {
  test("align is valid on design, groups, text, quote, metric and shape blocks, overlay shapes and runs", () => {
    const slide = {
      title: "Plan",
      design: { align: "center" },
      blocks: [{ text: "Text", align: "end" }, { metric: { value: "1", label: "One" }, align: "start" }, { shape: "rectangle", text: [{ text: "Runs", align: "center" }], align: "start" }, { quote: { text: "Quoted" }, align: "end" }, { align: "start", blocks: [{ text: "Grouped" }, { list: ["A list in an aligned group is fine"] }] }],
      shapes: [{ shape: "rectangle", x: 0.1, y: 0.1, width: 0.2, height: 0.1, align: "end", text: "Shape" }],
    };
    assert.deepEqual(formatErrors(deckOf(slide)), []);
  });

  test("align on a list, bullets, a picture or a table is one located error", () => {
    const image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    for (const block of [{ list: ["One", "Two"], align: "center" }, { bullets: ["One", "Two"], align: "center" }, { image: { src: image, alt: "A picture" }, align: "center" }, { code: "let a = 1", align: "center" }]) {
      const errors = formatErrors(deckOf({ title: "Plan", blocks: [block] }));
      assert.equal(errors.length, 1, JSON.stringify(errors.map((error) => `${error.ruleId} ${error.path}`)));
      assert.equal(errors[0].ruleId, "opf/align-unsupported-payload");
      assert.equal(errors[0].path, "/slides/0/blocks/0/align");
    }
  });

  test("the error on a list says why and what to do, and never names a design key the list would follow", () => {
    const [error] = formatErrors(deckOf({ title: "Plan", blocks: [{ list: ["One"], align: "center" }] }));
    const words = JSON.stringify(error);
    assert.match(words, /bullets at the start edge/);
    assert.doesNotMatch(words, /contentAlignment|follow design/);
  });

  test("a text block that carries bullets beside its text may align its text", () => {
    assert.deepEqual(formatErrors(deckOf({ title: "Plan", blocks: [{ text: "Lead", bullets: ["One", "Two"], align: "center" }] })), []);
  });

  test("an unknown align value is a schema error at the key, in a block, an overlay shape and a run", () => {
    for (const [slide, path] of [
      [{ title: "Plan", blocks: [{ text: "Aligned", align: "justify" }] }, "/slides/0/blocks/0/align"],
      [{ title: "Plan", shapes: [{ shape: "rectangle", x: 0.1, y: 0.1, width: 0.2, height: 0.1, align: "left", text: "Shape" }] }, "/slides/0/shapes/0/align"],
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
    design: { align: "center" },
    blocks: [{ align: "start", blocks: [{ text: "Grouped" }, { quote: { text: "Quoted", attribution: "Ada" }, align: "end" }] }, { text: "Aligned at the end", align: "end" }, { metric: { value: "42%", label: "Margin" }, align: "start" }, { shape: { name: "roundedRectangle", padding: { start: 24 } }, text: [{ text: "A quote\n", align: "center" }, { text: "Ada", align: "end" }], align: "start" }],
    shapes: [{ shape: { name: "rightArrow", padding: { start: 24 } }, x: 0.04, y: 0.55, width: 0.47, height: 0.12, align: "start", text: "Plan the rollout" }],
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

  test("a run's align in a quote is ignored, and the warning points to the quote block's align", () => {
    const found = warningsOf({ title: "Plan", blocks: [{ quote: { text: [{ text: "Quoted", align: "center" }] } }] });
    const ignored = found.filter((finding) => finding.ruleId === "opf/run-align-ignored");
    assert.equal(ignored.length, 1, JSON.stringify(found));
    assert.match(JSON.stringify(ignored[0]), /quote block/);
  });

  test("a run's align in a list entry, a title or a quote is ignored with a warning at the run", () => {
    const found = warningsOf({ title: [{ text: "Plan", align: "center" }], list: [[{ text: "Scope", align: "center" }]] });
    assert.deepEqual(ruleAt(found, "opf/run-align-ignored").sort(), ["/slides/0/list/0/0/align", "/slides/0/title/0/align"]);
  });

  test("in a table cell the fix points to style.align", () => {
    const found = validate(deckOf({ title: "Plan", table: { columns: ["A"], rows: [[[{ text: "x", align: "end" }]]] } }), { only: ["format"] }).findings.filter((finding) => finding.ruleId === "opf/run-align-ignored");
    assert.equal(found.length, 1, JSON.stringify(found));
    assert.match(JSON.stringify(found[0]), /style\.align/);
  });

  test("no warning where a run's align works", () => {
    const found = warningsOf({ title: "Plan", blocks: [{ text: [{ text: "A", align: "center" }] }, { shape: "rectangle", text: [{ text: "B", align: "end" }] }], shapes: [{ shape: "rectangle", x: 0.1, y: 0.1, width: 0.2, height: 0.1, text: [{ text: "C", align: "end" }] }, { shape: "rectangle", x: 0.4, y: 0.1, width: 0.2, height: 0.1, align: "end", text: "D" }] });
    assert.deepEqual(found.filter((finding) => finding.ruleId.startsWith("opf/run-align")), []);
  });

  test("two runs of one paragraph with different align are a conflict at the later run; other paragraphs and equal values are not", () => {
    const text = [{ text: "Fast ", align: "center" }, { text: "and calm", align: "end" }, { text: "\nNext ", align: "start" }, { text: "paragraph", align: "start" }];
    const found = warningsOf({ title: "Plan", blocks: [{ text }] });
    assert.deepEqual(ruleAt(found, "opf/run-align-conflict"), ["/slides/0/blocks/0/text/1/align"]);
  });
});

describe("FR-17 text alignment: findings that say where and what", () => {
  const findingsOf = (deck) => validate(deck, { only: ["format"] }).findings;

  test("run-align-ignored names the place from the path, else says it has no effect here", () => {
    const slide = { title: "Plan", subtitle: [{ text: "Sub", align: "center" }], blocks: [{ metric: { value: "3", label: [{ text: "Sites", align: "end" }] } }] };
    const ignored = findingsOf(deckOf(slide)).filter((finding) => finding.ruleId === "opf/run-align-ignored");
    const byPath = Object.fromEntries(ignored.map((finding) => [finding.path, finding.message]));
    assert.match(byPath["/slides/0/subtitle/0/align"] ?? "", /it is ignored in a subtitle$/);
    for (const message of ignored.map((finding) => finding.message)) assert.doesNotMatch(message, /ignored in a text$/);
  });

  test("align at a slide's root points to the slide's design, with no move into extensions", () => {
    const [finding] = formatErrors(deckOf({ title: "A", text: "Body", align: "center" }));
    assert.equal(finding.path, "/slides/0/align");
    assert.equal(finding.help, 'A slide takes align in its design: "design": { "align": "center" }.');
    assert.equal((finding.fixes ?? []).some((entry) => entry.id === "move-to-extensions"), false);
  });

  test("left and right are answered with start and end; in left-to-right text opf fix writes them safely", () => {
    const deck = deckOf({ title: "Plan", blocks: [{ text: "One", align: "left" }, { text: "Two", align: "right" }] });
    const errors = formatErrors(deck);
    assert.deepEqual(errors.map((error) => error.message), [
      '"left" is not an align value: use "start" (left in left-to-right text).',
      '"right" is not an align value: use "end" (right in left-to-right text).',
    ]);
    assert.deepEqual(errors.map((error) => [error.fixes?.[0]?.id, error.fixes?.[0]?.safe]), [["logical-align", true], ["logical-align", true]]);
    const fixed = fix(deck);
    assert.deepEqual(fixed.document.slides[0].blocks.map((block) => block.align), ["start", "end"]);
  });

  test("an overlay shape's align gets the same answers as a block's: left and right map, another value names start, center and end", () => {
    const shape = (align) => ({ shape: "rectangle", x: 0.1, y: 0.1, width: 0.2, height: 0.1, align, text: "Shape" });
    const deck = deckOf({ title: "Plan", shapes: [shape("left"), shape("right"), shape("middle")] });
    assert.deepEqual(formatErrors(deck).map((error) => [error.path, error.message]), [
      ["/slides/0/shapes/0/align", '"left" is not an align value: use "start" (left in left-to-right text).'],
      ["/slides/0/shapes/1/align", '"right" is not an align value: use "end" (right in left-to-right text).'],
      ["/slides/0/shapes/2/align", '"middle" is not an align value: use "start", "center" or "end".'],
    ]);
    assert.deepEqual(fix(deck).document.slides[0].shapes.slice(0, 2).map((entry) => entry.align), ["start", "end"]);
  });

  test("in a right-to-left slide the fix writes the other edge and is not safe", () => {
    const deck = deckOf({ title: "الخطة", blocks: [{ text: "نص", align: "left" }] }, "ar-SA");
    const [error] = formatErrors(deck);
    assert.equal(error.fixes?.[0]?.safe, false);
    assert.deepEqual(error.fixes?.[0]?.patch, [{ op: "replace", path: "/slides/0/blocks/0/align", value: "end" }]);
  });
});
