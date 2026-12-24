// DD-15: tests of the design-defaults metric check (scripts/defaults-metrics.mjs) and its targets (scripts/defaults-targets.json).
// The fixture scripts/fixtures/defaults-metrics/deck.opf.json is invented content with one generated solid-color picture.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { TARGETS_FILE, chartTextRuns, clusterColors, contrast, decodePng, evaluate, expandPattern, isNumeric, deckMetrics, main, measureDeck, measureOf, parsePaint, pathBox, pureBlackChartMisses, readSvg, relLum, rnd, roundHalfEven } from "./defaults-metrics.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixture = path.join(root, "scripts", "fixtures", "defaults-metrics", "deck.opf.json");
const targets = JSON.parse(readFileSync(TARGETS_FILE, "utf8"));
const rgb = (h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));

test("the study's rounding, numerals and colors", () => {
  assert.equal(roundHalfEven(34.5), 34, "an exact half rounds to even, as Python's round does (17.25 pt bins as 17)");
  assert.equal(roundHalfEven(35.5), 36);
  assert.equal(rnd(0.125, 2), 0.12);
  assert.equal(rnd(12.3456, 1), 12.3);
  assert.equal(isNumeric("+22%"), true);
  assert.equal(isNumeric("41 tonnes"), false);
  assert.equal(isNumeric("2026"), true);
  assert.equal(rnd(contrast([0, 0, 0], [255, 255, 255]), 2), 21);
  assert.ok(relLum(rgb("#22303A")) < 0.179, "a deep ground is dark");
  assert.deepEqual(parsePaint("#ABC"), [170, 187, 204]);
  assert.equal(parsePaint("url(#g)"), null);
  assert.equal(parsePaint("none"), null);
  // CIE76 below 10 merges: two creams 9.996 apart are one color, a gray and a teal are two.
  assert.equal(clusterColors([[rgb("#F6F3EE"), 1], [rgb("#F3E6D1"), 1]]).length, 1);
  assert.equal(clusterColors([[rgb("#808080"), 1], [rgb("#0E6B6B"), 1]]).length, 2);
});

test("reading the drawn SVG: runs, shapes, pictures and their boxes", () => {
  const svg = `<svg width="1280" height="720" viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg">
<defs><clipPath id="c"><rect x="0" y="0" width="640" height="720"/></clipPath><text>not drawn</text></defs>
<rect fill="#F4F1EA" width="1280" height="720" x="0" y="0"/>
<g transform="translate(10 20)"><rect x="100" y="100" width="200" height="80" rx="8" fill="#E6E0D3" stroke="#8A4B2A"/></g>
<line x1="0" y1="600" x2="1280" y2="600" stroke="#7A6F66" stroke-width="2"/>
<path d="M 10 10 L 50 10 L 50 40 Z" fill="#8A4B2A"/>
<image x="-100" y="0" width="900" height="720" href="data:image/png;base64,AAAA" preserveAspectRatio="xMidYMid slice" clip-path="url(#c)"/>
<text fill="#2F2A26" font-family="'Source Sans 3', sans-serif" font-size="32" font-weight="700" x="640" y="300" text-anchor="middle" letter-spacing="1.6">TRACKED LABEL</text>
<text fill="#2F2A26" font-family="Figtree" font-size="24" x="58" y="400"><tspan x="58">First </tspan><tspan font-weight="700">bold</tspan></text>
<text fill="none" font-size="24" x="0" y="0">invisible</text>
</svg>`;
  const drawn = readSvg(svg);
  assert.equal(drawn.width, 1280);
  assert.equal(drawn.height, 720);
  assert.deepEqual(drawn.runs.map((run) => run.text), ["TRACKED LABEL", "First ", "bold", "invisible"], "defs text is not drawn; each tspan is a run");
  assert.equal(drawn.runs[0].family, "Source Sans 3");
  assert.equal(drawn.runs[0].anchor, "middle");
  assert.equal(drawn.runs[0].letterSpacing, 1.6);
  assert.equal(drawn.runs[2].weight, 700);
  assert.equal(drawn.runs[3].color, null, "fill none draws nothing");
  const card = drawn.shapes.find((shape) => shape.kind === "roundrect");
  assert.deepEqual(card.box, { x0: 110, y0: 120, x1: 310, y1: 200 }, "the group's transform moves the card");
  assert.equal(card.radius, 8);
  assert.deepEqual(card.stroke, rgb("#8A4B2A"));
  assert.equal(drawn.shapes.find((shape) => shape.kind === "line").fill, null);
  assert.deepEqual(drawn.images[0].box, { x0: 0, y0: 0, x1: 640, y1: 720 }, "a picture is cut to its clip path");
  assert.deepEqual(pathBox("M 10 10 L 50 10 L 50 40 Z"), { x0: 10, y0: 10, x1: 50, y1: 40 });
  assert.deepEqual(pathBox("m 0 0 h 10 v 5 h -10 z"), { x0: 0, y0: 0, x1: 10, y1: 5 });
});

test("pure-black-chart-text reads the text inside a traced chart's group only", () => {
  const svg = '<svg><text fill="#000000">Title</text><g data-opf-chart="column" data-opf-path="slides.0.chart"><g><text fill="#29343c">Q1</text></g><text fill="#000000">12</text></g><text fill="#000000">Footer</text></svg>';
  assert.deepEqual(chartTextRuns(svg).map((run) => run.fill), ["#29343C", "#000000"]);
  assert.deepEqual(chartTextRuns('<svg><g><text fill="#000000">x</text></g></svg>'), []);
  // A black axis label on a light ground where the scheme's text reads is a miss; a black label inside a mark that no scheme color reads on
  // is not (b); nothing is a miss when the slide's own text color is pure black (a, the engine-default scheme).
  const chart = '<svg><g data-opf-chart="column"><rect data-opf-path="c.rows.0.1" fill="#599B72"/><text data-opf-path="c.rows.0.1" fill="#000000">9</text><text data-opf-path="c.rows.0.0" fill="#000000">Q1</text></g></svg>';
  const runs = chartTextRuns(chart);
  assert.deepEqual(runs.map((run) => run.mark), ["#599B72", null]);
  assert.deepEqual(pureBlackChartMisses(runs, { text: "#29343C", background: "#F8F5EF", ground: "#F8F5EF" }).map((run) => run.path), ["c.rows.0.0"]);
  assert.deepEqual(pureBlackChartMisses(runs, { text: "#000000", background: "#FFFFFF", ground: "#FFFFFF" }), []);
});

test("decoding a PNG", () => {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (bytes) => {
    let c = 0xffffffff;
    for (const x of bytes) c = crcTable[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  // 2 x 2 RGBA: opaque red, transparent, opaque blue, half-transparent black; rows filtered with Sub and Up.
  const header = Buffer.alloc(13);
  header.writeUInt32BE(2, 0);
  header.writeUInt32BE(2, 4);
  header[8] = 8;
  header[9] = 6;
  const raw = Buffer.from([1, 255, 0, 0, 255, 1, 0, 0, 1, 2, 1, 0, 255, 0, 0, 0, 0, 128]);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  const { width, height, rgb: pixels } = decodePng(png);
  assert.equal(width, 2);
  assert.equal(height, 2);
  assert.deepEqual([...pixels.slice(0, 3)], [255, 0, 0]);
  assert.deepEqual([...pixels.slice(3, 6)], [255, 255, 255], "a transparent pixel reads as white");
  assert.deepEqual([...pixels.slice(6, 9)], [0, 0, 255], "Up filter");
  assert.deepEqual([...pixels.slice(9, 12)], [127, 127, 127], "half black over white");
});

test("gates: a theme's family range, exemptions, the ground's contrast range and report-only measures", () => {
  const metrics = {
    color: { dark_share: 0.9, contrast_body_median: 12.4, dark_light_switches: 2, below_wcag_char_share: 0, text_colors_deck: 4, text_colors_per_slide_median: 1, shape_colors_deck: 6 },
    rhythm: { bg_lum_sd: 0.2, distinct_bg_colors: 3, page_number_recurrence: 0, eyebrow_fixed_recurrence: 0 },
    margins: { left: 43.2 },
    type: { body_size: 28 },
  };
  const row = (rows, key) => rows.find((r) => r.measure.key === key);
  const night = evaluate(metrics, targets, "night");
  assert.equal(row(night, "bg_lum_sd").status, "outside", "night is a one-tone theme: T1 is exempt");
  assert.equal(row(night, "bg_lum_sd").gate, "exempt");
  assert.equal(row(night, "dark_light_switches").status, "pass", "night's switches use family C's range");
  assert.deepEqual(row(night, "contrast_body_median").range, [11.9, 15.3]);
  assert.equal(row(night, "dark_share").status, "pass");
  assert.equal(row(night, "dark_share").gate, "enforce", "dark share is gated where the theme gives a range");
  assert.equal(row(night, "margin_left").status, "outside", "a report-only measure never fails");
  assert.equal(row(night, "body_size").gate, "report");
  const plain = evaluate(metrics, targets, null);
  assert.equal(row(plain, "bg_lum_sd").status, "fail");
  assert.equal(row(plain, "dark_share").gate, "report", "without a theme range dark share is only reported");
  assert.deepEqual(row(plain, "contrast_body_median").range, [11, 15], "a dark deck is held to the dark range of T4");
  assert.equal(row(evaluate(metrics, targets, null, "report"), "bg_lum_sd").status, "outside", "a deck that only reports never fails");
  const studio = evaluate({ ...metrics, color: { ...metrics.color, dark_share: 0.3 } }, targets, "studio");
  assert.equal(row(studio, "dark_share").status, "pass", "studio's range is 0.10-0.35, not the plan's 0.10-0.25");
});

test("the targets file: owner-gated, one entry per measure, the blocking item named on every report-only gate", () => {
  assert.match(targets.approval, /owner's approval/u);
  const keys = targets.measures.map((m) => m.key);
  assert.equal(new Set(keys).size, keys.length, "measure keys are unique");
  const ids = new Set(targets.measures.map((m) => m.id));
  for (let t = 1; t <= 13; t += 1) assert.ok(ids.has(`T${t}`), `T${t} is measured`);
  for (const m of targets.measures) {
    assert.ok(["enforce", "report", "theme"].includes(m.gate), `${m.key}: gate`);
    assert.ok(m.path && m.label && m.dataset, `${m.key}: path, label and dataset`);
    if (m.gate === "report") assert.match(m.blockedBy ?? "", /^(P0\.4|F\d+|L\d+)/u, `${m.key} names what it waits for`);
  }
  for (const [theme, entry] of Object.entries(targets.themes)) {
    for (const key of [...Object.keys(entry.ranges ?? {}), ...(entry.exempt ?? [])]) assert.ok(keys.includes(key), `${theme}: ${key} is a measure`);
  }
  assert.deepEqual(targets.themes.studio.ranges.dark_share, [0.1, 0.35]);
  assert.deepEqual(targets.themes.night.ranges.dark_share, [0.81, 0.97]);
  assert.deepEqual(targets.themes.night.ranges.contrast_body_median, [11.9, 15.3]);
  assert.deepEqual(targets.themes.gazette.ranges.dark_share, [0.02, 0.32]);
  const showcase = targets.decks.find((d) => d.kind === "showcase");
  assert.equal(showcase.gate, "enforce");
  assert.ok(Array.isArray(expandPattern(showcase.pattern)), "the showcase pattern expands");
  assert.deepEqual(expandPattern(showcase.pattern), ["gazette", "night", "studio"].map((theme) => `examples/showcase/${theme}/${theme}.opf.json`), "DD-11: one showcase deck per wave 1 theme; a file beside the theme folders (README.md) is not a folder to read");
  assert.deepEqual(expandPattern("examples/no-such-folder/*/*.opf.json"), []);
});

test("nothing to gate passes", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "opf-defaults-metrics-"));
  try {
    const file = path.join(dir, "targets.json");
    writeFileSync(file, JSON.stringify({ ...targets, decks: [{ pattern: "examples/no-such-folder/*/*.opf.json", kind: "showcase", gate: "enforce" }] }));
    assert.equal(await main(["--targets", file]), 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the fixture deck measures what its design says", async () => {
  const measured = await measureDeck(fixture);
  const dm = measured.deck_metrics;
  for (const m of targets.measures) assert.notEqual(measureOf(dm, m.path.split(".")[0]), null, `${m.path} is a section of the deck metrics`);
  assert.equal(measured.slides.length, 4);
  assert.deepEqual(measured.slides.map((s) => s.dark), [true, false, false, true], "cover and closing on dark2, the rest on light1");
  assert.equal(dm.color.dark_share, 0.5);
  assert.equal(dm.color.dark_light_switches, 2);
  assert.equal(dm.rhythm.distinct_bg_colors, 3, "dark2, light1 and the picture's color (it covers half of slide 3)");
  assert.equal(measured.slides[0].bg, "#22303a");
  assert.ok(Math.abs(measured.slides[0].bg_lum - relLum(rgb("#22303A"))) < 0.002);
  // Body text is dark1 on light1: the measured contrast is the scheme's.
  assert.ok(Math.abs(dm.color.contrast_body_median - contrast(rgb("#2F2A26"), rgb("#F4F1EA"))) < 0.05, `body contrast ${dm.color.contrast_body_median}`);
  assert.ok(Math.abs(measured.slides[0].runs[0].contrast - contrast(rgb("#F4F1EA"), rgb("#22303A"))) < 0.05, "the cover title against dark2");
  assert.equal(dm.color.below_wcag_char_share, 0);
  assert.equal(dm.color.text_colors_deck, 2, "light1 and dark1");
  assert.deepEqual(measured.slides.map((s) => s.words), [5, 38, 3, 5], "every word of the deck, once");
  assert.equal(dm.density.words_per_slide_median, 5);
  assert.equal(dm.pictures.slides_with_picture_share, 0.25);
  assert.ok(measured.slides[2].pictures[0].share > 0.3, "the picture fills much of its slide");
  assert.equal(dm.type.cover_title_words, 2);
  assert.equal(dm.rhythm.page_number_recurrence, 0, "no furniture");
  // A page number counts up with the slides; the same corner holding any other numbers (a chart's value, a list's number) has none.
  const corner = (numbers) => measured.slides.map((sl, i) => ({ ...sl, runs: [...sl.runs, { ...sl.runs[0], text: String(numbers[i]), size: 8, box: [900, 500, 910, 510] }] }));
  assert.equal(deckMetrics(corner([1, 2, 3, 4])).rhythm.page_number_recurrence, 1, "a page number on every slide");
  assert.ok(deckMetrics(corner([100, 7, 31, 2])).rhythm.page_number_recurrence <= 0.25, "numbers that only share a place");
  assert.equal(measured.theme, null);
});

test("a deck that names a theme without embedding its records is measured in that theme's faces", async () => {
  // DD-11: night (Red Hat Display) and gazette (Lora) select faces the default scheme does not; the font loader needs the catalogs to
  // prepare them, or drawing fails with "the selected face is not prepared".
  for (const theme of ["night", "gazette"]) {
    const measured = await measureDeck({ $schema: "https://openpresentation.org/schema/opf/v1", name: "Theme faces", design: { theme }, slides: [{ layout: "title-content", title: "A title in the theme's heading face", text: "A sentence in the theme's body face." }, { layout: "title-content", title: "A second slide", text: "With a second sentence." }] });
    assert.equal(measured.theme, theme);
    assert.equal(measured.slides.length, 2);
    assert.equal(measured.findings, 0);
  }
});
