// OPF 0.40 (opf#1953): the editor sets the icon of a pictogram chart, what one stands for and the icons of a full row, one undo each.
import assert from "node:assert/strict";
import { createEditorSession } from "../dist/index.js";
import { prepareChartOptions, readChartOptions, setChartOptions } from "../dist/chart-options.js";

const data = { columns: ["Team", "People"], rows: [["Design", 9], ["Support", 3]] };
const editor = createEditorSession({ name: "Icons", slides: [{ title: "A", blocks: [{ chart: { type: "pictogram", data } }, { chart: { type: "bar", data } }] }] });
const [ICONS, BAR] = [0, 1].map((index) => `slides.0.blocks.${index}.chart`), at = (path) => editor.get(path);

setChartOptions(editor, ICONS, { pictogram: { icon: "lucide:user" } });
setChartOptions(editor, ICONS, { pictogram: { total: 10 } });
assert.deepEqual(at(ICONS).pictogram, { icon: "lucide:user", total: 10 });
setChartOptions(editor, ICONS, { pictogram: { icon: null, per: 0.5 } });
assert.deepEqual(at(ICONS).pictogram, { per: 0.5, total: 10 });
editor.undo();
assert.deepEqual(at(ICONS).pictogram, { icon: "lucide:user", total: 10 });
for (const wrong of [{ total: 101 }, { total: 2.5 }, { per: 0 }]) assert.throws(() => prepareChartOptions(editor.presentation, ICONS, { pictogram: wrong }), /pictogram\./);
assert.equal(prepareChartOptions(editor.presentation, BAR, { pictogram: { total: 10 } }).changed, false, "a bar chart has no icons");
const { fields, state } = readChartOptions(at(ICONS), editor.presentation);
assert.deepEqual([fields.pictogram, fields.legend, fields.bars.width, fields.labelStyle, state.pictogram.total], [true, false, false, true, 10]);
assert.equal(readChartOptions(at(BAR), editor.presentation).fields.pictogram, false);
setChartOptions(editor, ICONS, { dataLabels: "none" });
assert.equal(at(ICONS).dataLabels, "none", "the values are drawn by default, so switching them off is written");
setChartOptions(editor, ICONS, { pictogram: null });
assert.equal(at(ICONS).pictogram, undefined);
console.log("Pictogram options passed: icon, value and full row, checks, undo, and only on a pictogram chart.");
