// OPF 0.40 (opf#1953): the editor sets a metric's order, color and gauge style and a quote's marks and order, one undo each.
import assert from "node:assert/strict";
import { createEditorSession } from "../dist/index.js";
import { prepareMetricData, prepareQuoteLook, readMetricData, setMetricData, setQuoteLook } from "../dist/content-actions.js";

const editor = createEditorSession({ name: "Looks", slides: [{ title: "A", blocks: [{ metric: 42 }, { quote: "Good." }, { quote: { text: "Good.", attribution: "Ann", marks: "none" } }] }] });
const METRIC = "slides.0.blocks.0", BARE = "slides.0.blocks.1", QUOTE = "slides.0.blocks.2";
setMetricData(editor, METRIC, { order: "label-first" });
setMetricData(editor, METRIC, { color: "negative", gauge: { max: 50, style: "icons", icon: "lucide:user" } });
assert.deepEqual(editor.get(`${METRIC}.metric`), { value: 42, order: "label-first", gauge: { max: 50, style: "icons", icon: "lucide:user" }, color: "negative" });
assert.deepEqual([readMetricData(editor.presentation, METRIC).order, readMetricData(editor.presentation, METRIC).color], ["label-first", "negative"]);
editor.undo();
assert.deepEqual(editor.get(`${METRIC}.metric`), { value: 42, order: "label-first" });
setQuoteLook(editor, BARE, { marks: "large" });
assert.deepEqual(editor.get(`${BARE}.quote`), { text: "Good.", marks: "large" });
setQuoteLook(editor, QUOTE, { marks: null, order: "credit-first" });
assert.deepEqual(editor.get(`${QUOTE}.quote`), { text: "Good.", attribution: "Ann", order: "credit-first" });
assert.equal(prepareQuoteLook(editor.presentation, QUOTE, { order: "credit-first" }).changed, false);
assert.throws(() => prepareQuoteLook(editor.presentation, QUOTE, { marks: "big" }), (error) => error?.code === "invalid-quote-look");
assert.throws(() => prepareQuoteLook(editor.presentation, METRIC, { marks: "none" }));
assert.throws(() => prepareMetricData(editor.presentation, METRIC, { order: "up" }), (error) => error?.code === "invalid-metric-order");
console.log("metric and quote looks (editor): ok");
