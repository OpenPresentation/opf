// FA-15: combo charts (clustered columns with line series, optionally on a secondary value axis).
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { resolveChartData } from "../dist/index.js";
import { resolveChartData as fromComposition, chartOptionSupport, chartOptionTarget, resolveChartOptions } from "../dist/composition.js";
import { chartTypes } from "./support/catalog.mjs";
import { check, errorsOf, warningsOf } from './support/validation.mjs';

const columns = ["Quarter", { name: "Revenue", format: "$#,##0.0" }, "Cost", { name: "Margin", format: "0%" }];
const rows = [["Q1", 12.4, 8.1, 0.31], ["Q2", 18.1, 11.9, 0.34]];
const combo = (extra = {}) => ({ type: "combo", data: { columns, rows }, ...extra });
const deck = (chart) => ({ slides: [{ title: "Revenue and margin", chart }] });
const codes = (diagnostics) => diagnostics.map((entry) => `${entry.code} ${entry.path}`);

describe("combo chart type", () => {
  test("the catalog record is a mixed bar and line composition", () => {
    const record = chartTypes.find((entry) => entry.id === "combo");
    assert.ok(record, "combo is a bundled chart type");
    assert.equal(record.mappings.openxml.composition, "mixed");
    assert.deepEqual(record.mappings.openxml.series.map((entry) => entry.element), ["barChart", "lineChart"]);
    assert.equal(record.series, 2);
    assert.equal(chartOptionTarget("combo")?.kind, "combo");
  });

  test("support: category, value and secondary axis titles, a legend, column and line label positions", () => {
    const support = chartOptionSupport({ kind: "combo" });
    assert.deepEqual(support.axisTitles, { category: true, value: true, secondary: true });
    assert.equal(support.legend, true);
    assert.deepEqual(support.dataLabels.content, ["category", "value"]);
    assert.deepEqual(support.dataLabels.positions, ["center", "inside-end", "inside-base", "outside-end", "above", "below", "left", "right"]);
  });
});

describe("combo plan (resolveChartData)", () => {
  test("default: the last series is the line, on the primary axis", () => {
    const resolved = resolveChartData(combo());
    assert.deepEqual(resolved.columns, ["Quarter", "Revenue", "Cost", "Margin"]);
    assert.deepEqual(resolved.combo, [{ role: "bar", axis: "primary" }, { role: "bar", axis: "primary" }, { role: "line", axis: "primary" }]);
    assert.deepEqual(resolved.diagnostics, []);
    assert.equal(fromComposition, resolveChartData);
  });

  test("draw and axis pick the series; column series come first, then lines, with their formats", () => {
    const resolved = resolveChartData(combo({ series: [{ name: "Revenue", draw: "line", axis: "secondary" }] }));
    assert.deepEqual(resolved.columns, ["Quarter", "Cost", "Margin", "Revenue"]);
    assert.deepEqual(resolved.formats, [undefined, undefined, "0%", "$#,##0.0"]);
    assert.deepEqual(resolved.rows[0], ["Q1", 8.1, 0.31, 12.4]);
    assert.deepEqual(resolved.combo, [{ role: "bar", axis: "primary" }, { role: "bar", axis: "primary" }, { role: "line", axis: "secondary" }]);
  });

  test("two lines, one on each axis", () => {
    const resolved = resolveChartData(combo({ series: [{ name: "Margin", draw: "line", axis: "secondary" }, { name: "Cost", draw: "line" }] }));
    assert.deepEqual(resolved.columns, ["Quarter", "Revenue", "Cost", "Margin"]);
    assert.deepEqual(resolved.combo.map((entry) => `${entry.role}/${entry.axis}`), ["bar/primary", "line/primary", "line/secondary"]);
  });

  test("a primary-axis line comes before a secondary-axis line, whatever the data order", () => {
    const resolved = resolveChartData(combo({ series: [{ name: "Cost", draw: "line", axis: "secondary" }, { name: "Margin", draw: "line" }] }));
    assert.deepEqual(resolved.columns, ["Quarter", "Revenue", "Margin", "Cost"]);
    assert.deepEqual(resolved.combo.map((entry) => `${entry.role}/${entry.axis}`), ["bar/primary", "line/primary", "line/secondary"]);
  });

  test("the mapping picks the plotted series first", () => {
    const resolved = resolveChartData(combo({ mapping: { series: ["Margin", "Revenue"] }, series: [{ name: "Margin", draw: "line" }] }));
    assert.deepEqual(resolved.columns, ["Quarter", "Revenue", "Margin"]);
    assert.deepEqual(resolved.combo.map((entry) => entry.role), ["bar", "line"]);
  });

  test("unknown names are errors; names that cannot apply are adapted with a warning", () => {
    const unknown = resolveChartData(combo({ series: [{ name: "Profit", draw: "line" }, { name: "Loss", axis: "secondary" }] }), undefined, { path: "/slides/0/chart" });
    assert.deepEqual(codes(unknown.diagnostics), ["chart-mapping-unknown-column /slides/0/chart/series/0/name", "chart-mapping-unknown-column /slides/0/chart/series/1/name"]);
    assert.equal(unknown.diagnostics[0].severity, "error");
    // An explicit line list that names nothing usable leaves every series a column.
    assert.deepEqual(unknown.combo.map((entry) => entry.role), ["bar", "bar", "bar"]);

    const notLine = resolveChartData(combo({ series: [{ name: "Margin", draw: "line" }, { name: "Revenue", axis: "secondary" }] }));
    assert.deepEqual(codes(notLine.diagnostics), ["chart-mapping-adapted /series/1/axis"]);
    assert.equal(notLine.combo[0].axis, "primary");

    const notPlotted = resolveChartData(combo({ mapping: { series: ["Revenue", "Cost"] }, series: [{ name: "Margin", draw: "line" }] }));
    assert.deepEqual(codes(notPlotted.diagnostics), ["chart-mapping-adapted /series/0/name"]);
    assert.match(notPlotted.diagnostics[0].message, /not a plotted series/);
  });

  test("at least one column series: a line list naming every series keeps the first as columns", () => {
    const resolved = resolveChartData(combo({ series: [{ name: "Revenue", draw: "line" }, { name: "Cost", draw: "line" }, { name: "Margin", draw: "line" }] }));
    assert.deepEqual(resolved.combo.map((entry) => entry.role), ["bar", "line", "line"]);
    assert.deepEqual(codes(resolved.diagnostics), ["chart-mapping-adapted /series"]);
  });

  test("one series is drawn as columns with a warning", () => {
    const resolved = resolveChartData({ type: "combo", data: { columns: ["Quarter", "Revenue"], rows: [["Q1", 1]] } });
    assert.deepEqual(resolved.combo, [{ role: "bar", axis: "primary" }]);
    assert.deepEqual(codes(resolved.diagnostics), ["chart-mapping-adapted /type"]);
  });

  test("a dataset-backed combo chart resolves the same plan", () => {
    const document = { datasets: { quarters: { columns, rows } }, slides: [] };
    const resolved = resolveChartData({ type: "combo", data: { dataset: "quarters" }, series: [{ name: "Margin", axis: "secondary" }] }, document);
    assert.deepEqual(resolved.combo.map((entry) => `${entry.role}/${entry.axis}`), ["bar/primary", "bar/primary", "line/secondary"]);
  });

  test("other chart types carry no plan", () => {
    assert.equal(resolveChartData({ ...combo({ series: [{ name: "Margin", draw: "line" }] }), type: "column" }).combo, undefined);
  });
});

describe("combo options (resolveChartOptions)", () => {
  test("the secondary axis title needs a secondary axis", () => {
    const titled = resolveChartOptions(combo({ series: [{ name: "Margin", axis: "secondary" }], axes: { value: { title: "Revenue ($M)" }, secondary: { title: "Margin" } } }), chartOptionTarget("combo"));
    assert.deepEqual(titled.axisTitles, { value: "Revenue ($M)", secondary: "Margin" });
    assert.equal(titled.active, true);
    const untitled = resolveChartOptions(combo({ axes: { secondary: { title: "Margin" } } }), chartOptionTarget("combo"));
    assert.deepEqual(untitled.axisTitles, {});
    assert.deepEqual(untitled.diagnostics.map((entry) => entry.option), ["axes.secondary.title"]);
  });

  test("labels: columns default to outside-end and lines to above; a one-part position applies to that part", () => {
    assert.deepEqual(resolveChartOptions(combo({ dataLabels: "all" }), chartOptionTarget("combo")).dataLabels, { content: ["value"], position: "outside-end", separator: ", ", linePosition: "above", placed: true });
    const center = resolveChartOptions(combo({ dataLabels: { position: "center" } }), chartOptionTarget("combo"));
    assert.equal(center.dataLabels.position, "center");
    assert.equal(center.dataLabels.linePosition, "center");
    assert.deepEqual(center.diagnostics, []);
    const below = resolveChartOptions(combo({ dataLabels: { position: "below" } }), chartOptionTarget("combo"));
    assert.equal(below.dataLabels.position, "outside-end");
    assert.equal(below.dataLabels.linePosition, "below");
    assert.deepEqual(below.diagnostics.map((entry) => entry.option), ["dataLabels.position"]);
    const insideEnd = resolveChartOptions(combo({ dataLabels: { position: "inside-end" } }), chartOptionTarget("combo"));
    assert.equal(insideEnd.dataLabels.position, "inside-end");
    assert.equal(insideEnd.dataLabels.linePosition, "above");
  });

  test("draw, axis and the secondary title are adapted on other chart types", () => {
    const resolved = resolveChartOptions({ ...combo({ series: [{ name: "Margin", draw: "line", axis: "secondary" }], axes: { secondary: { title: "Margin" } } }), type: "line" }, chartOptionTarget("line"));
    assert.deepEqual(resolved.diagnostics.map((entry) => entry.option), ["series.0.draw", "series.0.axis", "axes.secondary.title"]);
    assert.equal(resolved.active, false);
  });
});

describe("combo validation", () => {
  test("a valid combo chart validates without issues", () => {
    const result = check(deck(combo({ series: [{ name: "Margin", draw: "line", axis: "secondary" }], axes: { category: { title: "Quarter" }, value: { title: "Revenue ($M)" }, secondary: { title: "Margin" } }, legend: "bottom" })), { only: ["format", "references", "layout", "content"] });
    assert.equal(result.valid, true, JSON.stringify(errorsOf(result)));
    assert.deepEqual(warningsOf(result), []);
  });

  test("an unknown series name is an error; line on another type is a warning", () => {
    const unknown = check(deck(combo({ series: [{ name: "Profit", draw: "line" }] })));
    assert.equal(unknown.valid, false);
    assert.deepEqual(errorsOf(unknown).map((entry) => entry.path), ["/slides/0/chart/series/0/name"]);
    const other = check(deck({ ...combo({ series: [{ name: "Margin", draw: "line" }] }), type: "column" }), { only: ["format", "layout"] });
    assert.equal(other.valid, true);
    assert.deepEqual(warningsOf(other).map((entry) => `${entry.ruleId} ${entry.path}`), ["opf/chart-option-adapted /slides/0/chart/series/0/draw"]);
  });

  test("the schema rejects an empty list and an entry without a name", () => {
    assert.equal(check(deck(combo({ series: [] }))).valid, false);
    assert.equal(check(deck(combo({ series: [{ draw: "line" }] }))).valid, false);
  });
});

// FR-20 (P7): every combo has composed value axes (not only one with reference lines), which both engines draw and the export writes.
describe("combo value axes", () => {
  test("a combo without reference lines is composed with its primary and secondary scales", async () => {
    const { composeSlide } = await import("../dist/composition.js");
    const chartOf = (chart) => composeSlide({ title: "T", chart }, { width: 1280, height: 720 }).items.find((item) => item.chart).chart;
    const one = chartOf(combo({ series: [{ name: "Margin", draw: "line" }] }));
    assert.ok(one.valueAxis && one.valueAxis.max > one.valueAxis.min && one.valueAxis.majorUnit > 0, "the primary axis");
    assert.equal(one.secondaryValueAxis, undefined, "no secondary axis without a series on it");
    const two = chartOf(combo({ series: [{ name: "Margin", draw: "line", axis: "secondary" }] }));
    assert.ok(two.secondaryValueAxis && two.secondaryValueAxis.max <= 1, "the secondary axis takes the margin");
  });
});
