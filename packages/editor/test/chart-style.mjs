// OPF 0.40 (opf#1953): the editor sets the gridlines, labels and step of an axis and the look of one series, one undo each.
import assert from "node:assert/strict";
import { createEditorSession } from "../dist/index.js";
import { prepareChartOptions, readChartOptions, setChartOptions } from "../dist/chart-options.js";

const data = { columns: ["Quarter", "Plan", "Actual"], rows: [["Q1", 9, 8], ["Q2", 12, 14], ["Q3", 15, 13]] };
const charts = [{ type: "line", data }, { type: "combo", data }, { type: "pie", data: { columns: ["A", "B"], rows: [["x", 1], ["y", 2]] } }, { type: "scatter", data: { columns: ["X", "Y"], rows: [[1, 2], [3, 4]] } }];
const editor = createEditorSession({ name: "Looks", slides: charts.map((chart) => ({ title: "A", chart })) });
const path = (index) => `slides.${index}.chart`, at = (index) => editor.get(path(index)), set = (index, change) => setChartOptions(editor, path(index), change);
const refuses = (index, change, message) => assert.throws(() => prepareChartOptions(editor.presentation, path(index), change), message);

// Axes: each part on its own, an emptied axis and an emptied `axes` go.
set(0, { axes: { value: { gridlines: "dot", step: 5 } } });
set(0, { axes: { value: { labels: { fontSize: 18 } }, category: { labels: "none" } } });
assert.deepEqual(at(0).axes, { value: { gridlines: "dot", step: 5, labels: { fontSize: 18 } }, category: { labels: "none" } });
editor.undo();
assert.deepEqual(at(0).axes, { value: { gridlines: "dot", step: 5 } });
set(0, { axes: { value: { gridlines: null, step: null } } });
assert.equal(at(0).axes, undefined);
assert.equal(prepareChartOptions(editor.presentation, path(0), { axes: { category: { step: 2 }, secondary: { step: 2 } } }).changed, false, "a line chart's categories have no step, and it has no second axis");
set(1, { axes: { secondary: { step: 2 } } });
set(3, { axes: { category: { step: 2 } } });
assert.deepEqual([at(1).axes, at(3).axes], [{ secondary: { step: 2 } }, { category: { step: 2 } }]);
refuses(0, { axes: { value: { gridlines: "wavy" } } }, /./);

// Series: entries by name, merged part by part; an entry that says nothing goes.
set(0, { series: [{ name: "Actual", curve: "smooth", stroke: { width: 4 } }] });
set(0, { series: [{ name: "Actual", curve: null, forecastFrom: "Q3" }, { name: "Plan", marker: "diamond" }] });
assert.deepEqual(at(0).series, [{ name: "Actual", stroke: { width: 4 }, forecastFrom: "Q3" }, { name: "Plan", marker: "diamond" }]);
set(0, { series: [{ name: "Plan", marker: null }] });
assert.deepEqual(at(0).series, [{ name: "Actual", stroke: { width: 4 }, forecastFrom: "Q3" }]);
refuses(0, { series: [{ name: "Nobody", curve: "smooth" }] }, /not a series/);
refuses(0, { series: "Plan" }, /list/);
const read = readChartOptions(at(1), editor.presentation);
assert.deepEqual([read.fields.axes, read.fields.series, read.forms], [{ category: true, value: true, secondary: true, categoryStep: false, log: { value: false, category: false } }, true, { Plan: "bar", Actual: "line" }]);
const pie = readChartOptions(at(2), editor.presentation);
assert.deepEqual([pie.fields.axes.value, pie.fields.series, pie.forms, pie.state.axes, pie.state.series], [false, false, undefined, {}, []]);
assert.equal(prepareChartOptions(editor.presentation, path(2), { axes: { value: { step: 1 } }, series: [{ name: "B", opacity: 0.5 }] }).changed, false, "a pie has neither");
// OPF 0.41: an axis in powers of ten and a trendline, offered where the chart takes them.
set(0, { axes: { value: { scale: "log" } }, series: [{ name: "Actual", trendline: "linear" }] });
assert.deepEqual([at(0).axes.value.scale, at(0).series.find(entry => entry.name === "Actual").trendline], ["log", "linear"]);
const line = readChartOptions(at(0), editor.presentation);
assert.deepEqual([line.fields.axes.log, line.fields.trendline, pie.fields.axes.log, pie.fields.trendline], [{ value: true, category: false }, true, { value: false, category: false }, false]);
set(0, { axes: { value: { scale: null } }, series: [{ name: "Actual", trendline: null }] });
assert.equal(at(0).series.some(entry => "trendline" in entry), false);
set(0, { axes: null, series: null });
assert.deepEqual([at(0).axes, at(0).series], [undefined, undefined]);
console.log("Chart style options passed: axes, series, merging, removal, checks, undo, and only on the types that take them.");
