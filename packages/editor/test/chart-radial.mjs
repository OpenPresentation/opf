// OPF 0.40 (opf#1955): what the editor offers on a radial bar chart.
import assert from "node:assert/strict";
import { createEditorSession } from "../dist/index.js";
import { readChartOptions, setChartOptions } from "../dist/chart-options.js";

const editor = createEditorSession({ name: "Rings", slides: [{ title: "A", chart: { type: "radial-bar", data: { columns: ["Team", "Done"], rows: [["Design", 90], ["Support", 30]] } } }] });
const CHART = "slides.0.chart", { fields } = readChartOptions(editor.get(CHART), editor.presentation);
assert.deepEqual([fields.legend, fields.bars.width, fields.labelStyle, fields.pictogram], [false, false, false, false]);
setChartOptions(editor, CHART, { dataLabels: "none" });
assert.equal(editor.get(CHART).dataLabels, "none", "the values are drawn by default, so switching them off is written");
editor.undo();
assert.equal(editor.get(CHART).dataLabels, undefined);
console.log("Radial bar options passed: values off, undo.");
