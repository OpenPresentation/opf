import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gallery } from "@openpresentation/gallery";
import { validate } from "@openpresentation/opf";
import { createEditorSession } from "../dist/index.js";
import { chartStudio, inspectObject } from "../dist/object-studio.js";

const catalogs = [gallery];
for (const name of ["relationship-charts", "stock-and-sunburst", "error-bars-and-offset", "chart-colors-as-written"]) {
  const deck = JSON.parse(readFileSync(new URL("../../../examples/technical/" + name + ".opf.json", import.meta.url)));
  for (const index of deck.slides.keys()) {
    const [target] = chartStudio.objects(deck, index);
    const inspector = inspectObject(deck, index, target, catalogs);
    assert.ok(inspector["Resolved design"].colorScheme);
    assert.equal(inspector.Object.type, target.value.type);
    assert.ok(validate(inspector["Complete deck"], { catalogs }).valid);
  }
}
const chart = { type: "column", data: { columns: ["Region", "Sales"], rows: [["East", 5]] } };
const deck = { name: "Sales", design: { theme: "night" }, slides: [{ blocks: [{ blocks: [{ chart }] }, { chart }] }] };
const session = createEditorSession(deck, { catalogs, rejectInvalid: true });
const [first, second] = chartStudio.objects(deck, 0);
assert.equal(first.path, "slides.0.blocks.0.blocks.0.chart");
assert.equal(second.path, "slides.0.blocks.1.chart");
assert.ok(inspectObject(deck, 0, second, catalogs)["Catalog records"].default.themes);
chartStudio.controls(second, {session, getDocument: () => session.presentation}, (label, choices, initial, update) => {
  assert.equal(label, "Legend");
  assert.ok(choices.includes("bottom"));
  assert.equal(initial, "default");
  update("bottom");
});
assert.equal(session.presentation.slides[0].blocks[1].chart.legend, "bottom");
assert.equal(session.presentation.slides[0].blocks[0].blocks[0].chart.legend, undefined);
session.undo();
assert.deepEqual(session.presentation, deck);
