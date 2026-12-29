// OPF 0.40 (opf#1953): the editor sets the form of a chart's bars, slices and data labels, one undo each, and keeps what it does not set.
import assert from "node:assert/strict";
import { createEditorSession } from "../dist/index.js";
import { prepareChartOptions, readChartOptions, setChartOptions } from "../dist/chart-options.js";

const data = { columns: ["Product", "Share"], rows: [["Cloud", 46], ["Devices", 27]] };
const editor = createEditorSession({ name: "Form", slides: [{ title: "A", blocks: [{ chart: { type: "column", data } }, { chart: { type: "doughnut", data } }, { chart: { type: "combo", data: { columns: ["Q", "A", "B", "C"], rows: [["Q1", 1, 2, 3]] } } }] }] });
const [COLUMN, RING, COMBO] = [0, 1, 2].map((index) => `slides.0.blocks.${index}.chart`), at = (path) => editor.get(path);

setChartOptions(editor, COLUMN, { bars: { width: 0.4 } });
setChartOptions(editor, COLUMN, { bars: { radius: 8 } });
assert.deepEqual(at(COLUMN).bars, { width: 0.4, radius: 8 });
setChartOptions(editor, COLUMN, { bars: { width: null } });
assert.deepEqual(at(COLUMN).bars, { radius: 8 });
setChartOptions(editor, COLUMN, { bars: { radius: 0 } });
assert.equal(at(COLUMN).bars, undefined, "square bars of the default width are no option");
editor.undo();
assert.deepEqual(at(COLUMN).bars, { radius: 8 });
assert.throws(() => prepareChartOptions(editor.presentation, COLUMN, { bars: { width: 2 } }), /bars\.width/);

setChartOptions(editor, RING, { slices: { hole: 0.7, pulled: ["Cloud"] } });
setChartOptions(editor, RING, { slices: { startAngle: 90, pulled: [] } });
assert.deepEqual(at(RING).slices, { hole: 0.7, startAngle: 90 });
assert.throws(() => prepareChartOptions(editor.presentation, RING, { slices: { pulled: ["Clouds"] } }), /Clouds/);
assert.equal(prepareChartOptions(editor.presentation, COLUMN, { slices: { hole: 0.7 } }).changed, false, "a column chart has no slices");

setChartOptions(editor, COMBO, { bars: { arrange: "stacked" } });
assert.deepEqual(at(COMBO).bars, { arrange: "stacked" });
setChartOptions(editor, COMBO, { bars: { arrange: "side-by-side" } });
assert.equal(at(COMBO).bars, undefined);

// The labels' look stays while the other label settings change.
setChartOptions(editor, COLUMN, { dataLabels: { fontSize: 14, chip: "accent3", color: "#FFFFFF" } });
setChartOptions(editor, COLUMN, { dataLabels: { position: "center" } });
assert.deepEqual(at(COLUMN).dataLabels, { position: "center", fontSize: 14, color: "#FFFFFF", chip: "accent3" });
setChartOptions(editor, COLUMN, { dataLabels: { chip: null, color: "" } });
assert.deepEqual(at(COLUMN).dataLabels, { position: "center", fontSize: 14 });
assert.throws(() => prepareChartOptions(editor.presentation, COLUMN, { dataLabels: { chip: "blueish" } }), /box color/);

const read = (path) => readChartOptions(at(path), editor.presentation).fields;
assert.deepEqual([read(COLUMN).bars, read(COLUMN).slices.supported, read(RING).slices, read(COMBO).bars.arrange], [{ width: true, radius: true, arrange: false }, false, { supported: true, hole: true }, true]);
