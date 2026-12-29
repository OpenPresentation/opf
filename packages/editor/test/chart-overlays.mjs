// OPF 0.40 (opf#1955): the editor divides a scatter or bubble chart into four fields and states changes between categories, one undo each.
import assert from "node:assert/strict";
import { createEditorSession } from "../dist/index.js";
import { prepareChartOptions, readChartOptions, setChartOptions } from "../dist/chart-options.js";

const data = { columns: ["Quarter", "Plan", "Actual"], rows: [["Q1", 9, 8], ["Q2", 12, 14], ["Q3", 15, 13]] };
const charts = [{ type: "column", data }, { type: "scatter", data: { columns: ["X", "Y"], rows: [[1, 2], [3, 4]] } }];
const editor = createEditorSession({ name: "Overlays", slides: charts.map((chart) => ({ title: "A", chart })) });
const path = (index) => `slides.${index}.chart`, at = (index) => editor.get(path(index)), set = (index, change) => setChartOptions(editor, path(index), change);

set(1, { quadrants: {} });
assert.deepEqual(at(1).quadrants, {}, "two lines in the middle");
set(1, { quadrants: { x: 2, names: ["A", "", "", ""] } });
set(1, { quadrants: { x: null, y: 3 } });
assert.deepEqual(at(1).quadrants, { names: ["A", "", "", ""], y: 3 });
editor.undo();
assert.deepEqual(at(1).quadrants, { x: 2, names: ["A", "", "", ""] });
set(1, { quadrants: { names: ["", "", "", ""] } });
assert.deepEqual(at(1).quadrants, { x: 2 });
set(1, { quadrants: null });
assert.equal(at(1).quadrants, undefined);

set(0, { comparisons: [{ from: "Q1", to: "Q3", series: null, as: null }] });
assert.deepEqual(at(0).comparisons, [{ from: "Q1", to: "Q3" }]);
for (const entry of [{ from: "Q1", to: "Q9" }, { from: "Q1", to: "Q1" }, { from: "Q1", to: "Q2", series: "Nobody" }]) assert.throws(() => prepareChartOptions(editor.presentation, path(0), { comparisons: [entry] }), /not in this chart|two different/);
set(0, { comparisons: [] });
assert.equal(at(0).comparisons, undefined);
const fields = [0, 1].map((index) => readChartOptions(at(index), editor.presentation).fields);
assert.deepEqual(fields.map((entry) => [entry.quadrants, entry.comparisons]), [[false, true], [true, false]]);
assert.equal(prepareChartOptions(editor.presentation, path(0), { quadrants: { x: 1 } }).changed, false, "a column chart has no four fields");
console.log("Chart overlay options passed: four fields and changes, merged, removed, checked and undone, only on the types that take them.");
