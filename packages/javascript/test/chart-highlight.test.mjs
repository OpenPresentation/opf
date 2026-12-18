// FA-14: chart.highlight. Schema, validation, the per-type support table, the resolution both engines share and the two colours.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { resolveChartData } from "../dist/index.js";
import { chartHighlightColors, chartHighlightMarks, chartOptionSupport, chartOptionTarget, colorContrast, resolveChartOptions, textColorForFill } from '../dist/composition.js';
import * as composition from "../dist/composition.js";
import { check, errorsOf, warningsOf } from './support/validation.mjs';

const data = { columns: ["Quarter", "Revenue", "Costs"], rows: [["Q1", 12, 8], ["Q2", 18, 11], ["Q3", 24, 15], ["Q3", 25, 16]] };
const chart = (type, extra = {}) => ({ type, data, ...extra });
const deck = (extra, type = "column") => ({ slides: [{ title: "Chart", chart: chart(type, extra) }] });
const options = (type, extra) => resolveChartOptions(chart(type, extra), chartOptionTarget(type));

describe("support table", () => {
  test("series and category highlights per chart construct", () => {
    const support = (kind, stacked) => chartOptionSupport({ kind, stacked }).highlight;
    assert.deepEqual(support("bar"), { series: true, categories: true });
    assert.deepEqual(support("bar", true), { series: true, categories: true });
    assert.deepEqual(support("line"), { series: true, categories: true });
    assert.deepEqual(support("area"), { series: true, categories: false });
    assert.deepEqual(support("scatter"), { series: true, categories: true });
    assert.deepEqual(support("radar"), { series: true, categories: false });
    assert.deepEqual(support("pie"), { series: false, categories: true });
    assert.deepEqual(support("doughnut"), { series: false, categories: true });
    // 0.38: a stock chart takes no highlight (PowerPoint's up and down bars have one color each); a sunburst highlights named segments, at any level.
    assert.deepEqual(support("stock"), { series: false, categories: false });
    assert.deepEqual(support("sunburst"), { series: false, categories: true });
    for (const kind of ["histogram", "pareto", "waterfall", "funnel", "treemap", "box"]) assert.deepEqual(support(kind), { series: false, categories: false }, kind);
    // 0.38: a map highlights its regions by category.
    assert.deepEqual(support("map"), { series: false, categories: true });
  });
});

describe("resolveChartOptions highlight", () => {
  test("no highlight is no result and leaves active alone", () => {
    const resolved = options("column", {});
    assert.equal(resolved.highlight, undefined);
    assert.equal(resolved.active, false);
    assert.deepEqual(resolved.diagnostics, []);
  });

  test("a supported highlight keeps its names, deduplicated, and never makes the options active", () => {
    const resolved = options("column", { highlight: { series: ["Revenue", "Revenue"], categories: ["Q3"] } });
    assert.deepEqual(resolved.highlight, { series: ["Revenue"], categories: ["Q3"] });
    assert.equal(resolved.active, false, "a highlight changes colours, never geometry");
    assert.deepEqual(resolved.diagnostics, []);
  });

  test("a part the type cannot highlight is dropped with a chart-option-adapted diagnostic", () => {
    const area = options("area", { highlight: { series: ["Revenue"], categories: ["Q3"] } });
    assert.deepEqual(area.highlight, { series: ["Revenue"], categories: [] });
    assert.deepEqual(area.diagnostics.map((d) => [d.code, d.option, d.reason]), [["chart-option-adapted", "highlight.categories", "unsupported-type"]]);
    const pie = options("pie", { highlight: { series: ["Revenue"], categories: ["Q3"] } });
    assert.deepEqual(pie.highlight, { series: [], categories: ["Q3"] });
    assert.equal(pie.diagnostics[0].option, "highlight.series");
    for (const type of ["waterfall", "funnel", "treemap", "histogram", "pareto", "box-and-whisker", "world"]) {
      const resolved = options(type, { highlight: { series: ["Revenue"] } });
      assert.equal(resolved.highlight, undefined, type);
      assert.deepEqual(resolved.diagnostics.map((d) => d.option), ["highlight.series"], type);
    }
  });

  test("a chart type outside the catalog is never adapted", () => {
    const resolved = resolveChartOptions(chart("not-a-chart", { highlight: { series: ["Revenue"] } }), undefined);
    assert.deepEqual(resolved.highlight, { series: ["Revenue"], categories: [] });
    assert.deepEqual(resolved.diagnostics, []);
  });

  test("is on the composition entry too", () => {
    assert.equal(composition.chartHighlightMarks, chartHighlightMarks);
    assert.equal(composition.chartHighlightColors, chartHighlightColors);
  });
});

describe("chartHighlightMarks", () => {
  const resolved = resolveChartData(chart("column"));

  test("a mark is highlighted when its series OR its category is named, and a label shared by rows marks each", () => {
    assert.equal(resolved.ok, true);
    const marks = chartHighlightMarks({ series: ["Costs"], categories: ["Q3"] }, resolved);
    assert.deepEqual(marks.series, [false, true]);
    assert.deepEqual(marks.categories, [false, false, true, true]);
  });

  test("series only and categories only", () => {
    assert.deepEqual(chartHighlightMarks({ series: ["Revenue"], categories: [] }, resolved), { series: [true, false], categories: [false, false, false, false] });
    assert.deepEqual(chartHighlightMarks({ series: [], categories: ["Q1"] }, resolved), { series: [false, false], categories: [true, false, false, false] });
  });

  test("a highlight that names nothing the chart plots is no highlight", () => {
    assert.equal(chartHighlightMarks(undefined, resolved), undefined);
    assert.equal(chartHighlightMarks({ series: ["Quarter"], categories: [] }, resolved), undefined);
    assert.equal(chartHighlightMarks({ series: ["Nope"], categories: ["Q9"] }, resolved), undefined);
  });

  test("series follow the scatter X column and a mapping", () => {
    const scatter = resolveChartData({ type: "scatter", data: { columns: ["Label", "Spend", "Revenue"], rows: [["A", 1, 2], ["B", 2, 3]] } });
    assert.deepEqual(chartHighlightMarks({ series: ["Revenue"], categories: [] }, scatter).series, [true]);
    assert.equal(chartHighlightMarks({ series: ["Spend"], categories: [] }, scatter), undefined, "the X column is not a series");
    const mapped = resolveChartData(chart("column", { mapping: { series: ["Costs", "Revenue"] } }));
    assert.deepEqual(chartHighlightMarks({ series: ["Revenue"], categories: [] }, mapped).series, [false, true]);
  });

  test("number labels match as text and an empty label matches the empty string", () => {
    const years = resolveChartData(chart("column", { data: { columns: ["Year", "V"], rows: [[2023, 1], [2024, 2], [null, 3]] } }));
    assert.deepEqual(chartHighlightMarks({ series: [], categories: ["2024", ""] }, years).categories, [false, true, true]);
  });
});

describe("validation", () => {
  test("a highlight is valid and silent on a type that supports it", () => {
    const result = check(deck({ highlight: { series: ["Revenue"], categories: ["Q3"] } }));
    assert.equal(result.valid, true, JSON.stringify(errorsOf(result)));
    assert.deepEqual(warningsOf(result), []);
    assert.equal(check(deck({ highlight: { categories: ["Q1"] } }, "pie")).valid, true);
  });

  test("an empty list highlights nothing and switches derived emphasis off; a highlight with no key or a malformed one is rejected", () => {
    assert.equal(check(deck({ highlight: {} })).valid, false);
    // As table.highlight { rows: [] }: the author's explicit "no emphasis".
    for (const highlight of [{ series: [] }, { categories: [] }, { series: [], categories: [] }]) {
      assert.equal(check(deck({ highlight })).valid, true, JSON.stringify(highlight));
      assert.equal(resolveChartOptions({ type: "column", highlight }, chartOptionTarget("column")).highlight, undefined);
    }
    assert.equal(check(deck({ highlight: { series: ["Revenue", "Revenue"] } })).valid, false);
    assert.equal(check(deck({ highlight: { series: "Revenue" } })).valid, false);
    // FR-20: a highlight has colors of its own, but it names a series or a category to color.
    assert.equal(check(deck({ highlight: { color: "#FF0000" } })).valid, false, "colors alone name nothing");
    // One finding names both forms, with the help that says how to repair it, and the same schema definition in every runtime (union-errors).
    const [colorsOnly, ...more] = errorsOf(check(deck({ highlight: { color: "#FF0000", mutedColor: "#D6D3D1" } })));
    assert.deepEqual(more, []);
    assert.equal(colorsOnly.path, "/slides/0/chart/highlight");
    assert.equal(colorsOnly.message, "must have required property 'series' or 'categories'");
    assert.equal(colorsOnly.help, 'Add one of the required fields "series" or "categories" in this object, using the intended schema form.');
    assert.equal(colorsOnly.definition, "https://openpresentation.org/schema/opf/v1#/$defs/ChartHighlight/anyOf/0/required");
    assert.equal(check(deck({ highlight: { categories: ["Q1"], color: "#FF0000" } })).valid, true);
    assert.equal(check(deck({ highlight: { series: [3] } })).valid, false);
  });

  test("an unknown series or category is a chart-highlight-unknown-name error naming the path", () => {
    const result = check(deck({ highlight: { series: ["Revenue", "Profit"], categories: ["Q1", "Q9"] } }));
    assert.equal(result.valid, false);
    const found = errorsOf(result).filter((error) => error.ruleId === "opf/chart-highlight-unknown-name");
    assert.deepEqual(found.map((error) => error.path), ["/slides/0/chart/highlight/series/1", "/slides/0/chart/highlight/categories/1"]);
    assert.match(found[0].message, /"Profit"/);
    assert.match(found[1].message, /"Q9"/);
  });

  test("also inside a block and for a dataset-backed chart", () => {
    const blocks = check({ slides: [{ title: "B", blocks: [{ chart: chart("column", { highlight: { series: ["Profit"] } }) }, { text: "x" }] }] });
    assert.deepEqual(errorsOf(blocks).map((error) => error.path), ["/slides/0/blocks/0/chart/highlight/series/0"]);
    const dataset = check({ datasets: { rev: data }, slides: [{ title: "D", chart: { type: "column", data: { dataset: "rev" }, highlight: { categories: ["Q2", "Q7"] } } }] });
    assert.deepEqual(errorsOf(dataset).map((error) => error.path), ["/slides/0/chart/highlight/categories/1"]);
  });

  test("a column that is not plotted as a series is a chart-highlight-adapted warning", () => {
    const result = check(deck({ highlight: { series: ["Quarter", "Costs"] }, mapping: { series: ["Revenue"] } }), { only: ["format", "content"] });
    assert.equal(result.valid, true, JSON.stringify(errorsOf(result)));
    assert.deepEqual(warningsOf(result).map((warning) => [warning.ruleId, warning.path]), [
      ["opf/chart-highlight-adapted", "/slides/0/chart/highlight/series/0"],
      ["opf/chart-highlight-adapted", "/slides/0/chart/highlight/series/1"],
    ]);
  });

  test("a part the chart type cannot highlight is a chart-option-adapted warning naming the option path", () => {
    const result = check(deck({ highlight: { series: ["Revenue"] } }, "pie"), { only: ["format", "layout"] });
    assert.equal(result.valid, true, JSON.stringify(errorsOf(result)));
    assert.deepEqual(warningsOf(result).map((warning) => [warning.ruleId, warning.path]), [["opf/chart-option-adapted", "/slides/0/chart/highlight/series"]]);
  });

  test("a deck without a highlight validates exactly as before", () => {
    const result = check(deck({}), { only: ["format", "references", "layout", "content"] });
    assert.deepEqual(warningsOf(result), []);
    assert.equal(result.valid, true);
  });
});

describe("chartHighlightColors", () => {
  const cases = [
    ["light panel", "#F8FAFC", "#2874A6", "#1E293B"],
    ["white panel", "#FFFFFF", "#C0392B", "#111111"],
    ["dark panel", "#1E293B", "#7BDBB2", "#F8FAFC"],
    ["black panel", "#000000", "#2874A6", "#FFFFFF"],
    ["mid-tone panel", "#808080", "#2874A6", "#FFFFFF"],
  ];
  for (const [name, surface, primary, text] of cases) {
    test(`${name}: accent keeps 3:1, muted is a visible neutral between surface and text`, () => {
      const { accent, muted } = chartHighlightColors(surface, primary, text);
      assert.match(accent, /^#[0-9A-F]{6}$/);
      assert.match(muted, /^#[0-9A-F]{6}$/);
      assert.ok(colorContrast(accent, surface) >= 3, `accent ${accent}`);
      assert.ok(colorContrast(muted, surface) >= 1.6 - 1e-9, `muted ${muted} on ${surface}`);
      assert.ok(colorContrast(muted, surface) < colorContrast(text, surface), "muted is quieter than the text colour");
      assert.notEqual(accent, muted);
    });
  }

  test("a primary that already has 3:1 is the accent unchanged; the muted colour is the surface mixed 30% towards the text", () => {
    assert.deepEqual(chartHighlightColors("#FFFFFF", "#2874A6", "#000000"), { accent: "#2874A6", muted: "#B3B3B3", related: "#94BAD3" });
  });

  test("close surface and text still give a visible muted colour; unresolved colours fall back deterministically", () => {
    const { muted } = chartHighlightColors("#FFFFFF", "#2874A6", "#F0F0F0");
    assert.ok(muted === "#F0F0F0" || colorContrast(muted, "#FFFFFF") >= 1.6 - 1e-9);
    assert.deepEqual(chartHighlightColors("nope", "nope", "nope"), chartHighlightColors("#FFFFFF", "#000000", textColorForFill("#FFFFFF", "#000000")));
    assert.deepEqual(chartHighlightColors("#FFFFFF", "#2874A6", "#000000"), chartHighlightColors("#ffffff", "#2874a6", "#000"));
  });
});

// 0.38: the related tier (highlight.related, highlight.relatedColor, the scheme's `related` named color).
describe("related tier", () => {
  const wide = { columns: ["Country", "A", "B", "C"], rows: [["DE", 1, 2, 3], ["FR", 2, 3, 4], ["IT", 3, 4, 5], ["ES", 4, 5, 6]] };
  const resolved = (type, highlight) => resolveChartOptions({ type, data: wide, highlight }, chartOptionTarget(type));

  test("related names series and categories alike; a highlighted name is never related", () => {
    const { highlight } = resolved("column", { categories: ["DE"], related: ["FR", "IT", "DE", "B"] });
    assert.deepEqual(highlight.related, ["FR", "IT", "DE", "B"]);
    assert.deepEqual(chartHighlightMarks(highlight, wide), { series: [false, false, false], categories: [true, false, false, false], relatedSeries: [false, true, false], relatedCategories: [false, true, true, false] });
  });

  test("a highlight without related keeps the two-list marks", () => {
    assert.deepEqual(chartHighlightMarks(resolved("column", { categories: ["DE"] }).highlight, wide), { series: [false, false, false], categories: [true, false, false, false] });
  });

  test("related needs a highlight; a stock chart and a sunburst drop it with a diagnostic", () => {
    const alone = resolved("column", { categories: [], related: ["FR"] });
    assert.equal(alone.highlight, undefined);
    assert.ok(alone.diagnostics.some(entry => entry.option === "highlight.related" && entry.reason === "unsupported-content"));
    const sunburst = resolved("sunburst", { categories: ["DE"], related: ["FR"] });
    assert.equal(sunburst.highlight.related, undefined);
    assert.ok(sunburst.diagnostics.some(entry => entry.option === "highlight.related" && entry.reason === "unsupported-type"));
  });

  test("the default related color is the accent mixed halfway to the surface; a pale accent takes a stronger neutral", () => {
    assert.equal(chartHighlightColors("#FFFFFF", "#2874A6", "#000000").related, "#94BAD3");
    const dark = chartHighlightColors("#14161A", "#FF8A3D", "#F2F2F2").related;
    assert.ok(colorContrast(dark, "#14161A") >= 1.6 && colorContrast(dark, "#14161A") < colorContrast("#FF8A3D", "#14161A"));
    const pale = chartHighlightColors("#FFFFFF", "#000000", "#000000", { color: "#F2B705" });
    assert.equal(pale.related, composition.chartRelatedColor("#FFFFFF", "#F2B705", "#000000"));
    assert.ok(colorContrast(pale.related, "#FFFFFF") > colorContrast(pale.muted, "#FFFFFF"));
    assert.equal(chartHighlightColors("#FFFFFF", "#2874A6", "#000000", { relatedColor: "#6e6e73" }).related, "#6E6E73");
  });

  test("relatedColor, then the scheme's related color, then the derived default", () => {
    const scheme = { accent1: "#0073E0", dark2: "#6E6E73", light1: "#FFFFFF", dark1: "#111111" };
    const c = { type: "column", highlight: { categories: ["DE"], related: ["FR"] } };
    assert.equal(composition.chartHighlightAuthored(c, scheme).relatedColor, undefined);
    assert.equal(composition.chartHighlightAuthored(c, { ...scheme, related: "dark2" }).relatedColor, "#6E6E73");
    assert.equal(composition.chartHighlightAuthored({ ...c, highlight: { ...c.highlight, relatedColor: "#123456" } }, { ...scheme, related: "dark2" }).relatedColor, "#123456");
  });

  test("validation: related is schema-valid, and an unknown related name is an error", () => {
    assert.deepEqual(errorsOf(check(deck({ highlight: { categories: ["Q1"], related: ["Q2", "Costs"], relatedColor: "related" } }))), []);
    const errors = errorsOf(check(deck({ highlight: { categories: ["Q1"], related: ["Nope"] } })));
    assert.ok(errors.some(entry => JSON.stringify(entry).includes("chart-highlight-unknown-name")), JSON.stringify(errors));
  });
});
