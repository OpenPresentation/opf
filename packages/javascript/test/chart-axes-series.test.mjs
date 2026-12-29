// OPF 0.40: `chart.axes` (titles and fixed ends) and `chart.series` (how one series is drawn).
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { resolveChartData, validate } from "../dist/index.js";
import { composeSlide, withAxisTitles, withComboSeries } from "../dist/composition.js";

const data = { columns: ["Quarter", "Revenue", "Cost", { name: "Margin", format: "0%" }], rows: [["Q1", 10, 6, 0.4], ["Q2", 12, 7, 0.5]] };
const chartOf = (chart) => composeSlide({ title: "T", chart: { data, ...chart } }, { width: 1280, height: 720 }).items.find((item) => item.chart).chart;
const issues = (chart) => validate({ slides: [{ title: "T", chart: { data, ...chart } }] }, { only: ["format", "references", "opf/chart-option-adapted", "opf/chart-mapping-adapted", "opf/chart-mapping-unknown-column"] }).findings.map((entry) => `${entry.ruleId} ${entry.path}`);
const ends = (axis) => [axis.min, axis.max];
const adapted = (path) => `opf/chart-option-adapted /slides/0/chart/axes/${path}`;

describe("chart.axes: fixed ends", () => {
  test("the axis starts and ends where the chart says, with round steps between", () => {
    const axis = chartOf({ type: "column", axes: { value: { min: 0, max: 20 } } }).valueAxis;
    assert.deepEqual(ends(axis), [0, 20]);
    assert.equal((axis.max - axis.min) % axis.majorUnit, 0);
    assert.deepEqual(issues({ type: "column", axes: { value: { min: 0, max: 20 } } }), []);
  });
  test("one fixed end leaves the other to the data", () => {
    const free = chartOf({ type: "line" }).valueAxis, axis = chartOf({ type: "line", axes: { value: { min: -5 } } }).valueAxis;
    assert.equal(axis.min, -5);
    assert.ok(axis.max >= 12 && axis.max <= free.max * 2);
  });
  test("an end that would cut off a value is not used, and a warning names it", () => {
    const chart = { type: "line", axes: { value: { min: 1, max: 9 } } }, axis = chartOf(chart).valueAxis;
    assert.ok(axis.min <= 0.4 && axis.max >= 12);
    assert.deepEqual(issues(chart), [adapted("value/min"), adapted("value/max")]);
  });
  test("columns, bars and areas keep zero", () => {
    const own = { columns: ["Q", "A"], rows: [["x", 50], ["y", 60]] };
    for (const type of ["column", "bar", "area"]) {
      const chart = { type, data: own, axes: { value: { min: 40, max: 70 } } };
      assert.deepEqual(ends(chartOf(chart).valueAxis), [0, 70], type);
      assert.deepEqual(issues(chart), [adapted("value/min")], type);
    }
    assert.deepEqual(ends(chartOf({ type: "line", data: own, axes: { value: { min: 40, max: 70 } } }).valueAxis), [40, 70]);
  });
  test("stacked columns count the whole stack", () => {
    const chart = { type: "stacked-column", axes: { value: { max: 13 } } };
    assert.ok(chartOf(chart).valueAxis.max >= 19.5);
    assert.deepEqual(issues(chart), [adapted("value/max")]);
  });
  test("a combo chart fixes each value axis on its own", () => {
    const chart = chartOf({ type: "combo", axes: { value: { min: 0, max: 24 }, secondary: { min: 0, max: 1 } }, series: [{ name: "Margin", draw: "line", axis: "secondary" }] });
    assert.deepEqual([ends(chart.valueAxis), ends(chart.secondaryValueAxis)], [[0, 24], [0, 1]]);
  });
  test("an XY chart fixes both axes", () => {
    const layer = chartOf({ type: "scatter", mapping: { x: "Revenue", series: ["Cost"] }, axes: { category: { min: 0, max: 20 }, value: { min: 0, max: 10 } } }).layer;
    assert.deepEqual([ends(layer.numericAxes.category), ends(layer.numericAxes.value)], [[0, 20], [0, 10]]);
  });
  test("ends the type has no use for are ignored with a warning", () => {
    assert.deepEqual(issues({ type: "pie", axes: { value: { max: 1 } } }), [adapted("value/max")]);
    assert.deepEqual(issues({ type: "100pct-stacked-column", axes: { value: { max: 1 } } }), [adapted("value/max")]);
    assert.deepEqual(issues({ type: "column", axes: { category: { min: 1 } } }), [adapted("category/min")]);
    assert.deepEqual(issues({ type: "line", axes: { value: { min: 30, max: 20 } } }), [adapted("value/min"), adapted("value/max")]);
  });
  test("charts of a row keep a shared axis unless one fixes its ends", () => {
    const slide = (axes) => composeSlide({ title: "T", blocks: [{ chart: { type: "column", data: { columns: ["Q", "A"], rows: [["x", 5], ["y", 9]] }, ...(axes ? { axes } : {}) } }, { chart: { type: "column", data: { columns: ["Q", "A"], rows: [["x", 50], ["y", 90]] } } }] }, { width: 1280, height: 720 }).items.filter((item) => item.chart).map((item) => item.chart.valueAxis.max);
    assert.equal(slide({ value: { min: 0, max: 10 } })[0], 10);
  });
});

describe("chart.series", () => {
  test("a name the data does not have is an error on every type; draw and axis belong to combo charts", () => {
    assert.deepEqual(issues({ type: "column", series: [{ name: "Profit" }] }), ["opf/chart-mapping-unknown-column /slides/0/chart/series/0/name"]);
    assert.deepEqual(issues({ type: "line", series: [{ name: "Cost", draw: "line", axis: "secondary" }] }), ["opf/chart-option-adapted /slides/0/chart/series/0/draw", "opf/chart-option-adapted /slides/0/chart/series/0/axis"]);
  });
  test("a column series is never the default line, and the first of two entries counts", () => {
    const roles = (series) => resolveChartData({ type: "combo", data, series }).combo.map((entry) => entry.role);
    assert.deepEqual(resolveChartData({ type: "combo", data, series: [{ name: "Margin", draw: "column" }] }).columns.at(-1), "Cost");
    assert.deepEqual(roles([{ name: "Margin", draw: "column" }]), ["bar", "bar", "line"]);
    assert.deepEqual(issues({ type: "combo", series: [{ name: "Cost", draw: "line" }, { name: "Cost", draw: "column" }] }), ["opf/chart-mapping-adapted /slides/0/chart/series/1/name"]);
  });
  test("the helpers keep every other setting", () => {
    assert.deepEqual(withComboSeries([{ name: "A", draw: "line", note: 1 }, { name: "B", draw: "line" }], { lines: ["C"], secondary: ["C"] }), [{ name: "A", note: 1 }, { name: "C", draw: "line", axis: "secondary" }]);
    assert.equal(withComboSeries([{ name: "B", draw: "line" }], {}), undefined);
    assert.deepEqual(withAxisTitles({ value: { title: "Old", min: 0 }, category: { title: "Gone" } }, { value: "New" }), { value: { title: "New", min: 0 } });
  });
});
