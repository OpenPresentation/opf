// OPF 0.40 (opf#1953): table looks (table.style, design.table), icons and paragraphs in cells, highlighted columns and the gap.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { composeSlide, layoutTable, resolveTableLook, tableCellFill, tableGap, tableGrid } from "../dist/composition.js";
import { gallery } from "@openpresentation/gallery";
import { validate } from "../dist/index.js";

const paint = { ground: "#FFFFFF", text: "#000000", highlight: "#CC3300" };
const columns = ["Plan", "Seats"], rows = [["Free", 1], ["Pro", 10], ["Team", 50]];
const box = { x: 0, y: 0, width: 1000, height: 500 };
const cellsOf = (table, options) => layoutTable(table, box, options).rows.map((row) => row.cells);
const tableOf = (slide, options = {}) => composeSlide(slide, { width: 1280, height: 720, ...options }).items.find((item) => item.field === "table");
const errors = (table, deck = {}) => validate({ name: "T", language: "en", slides: [{ title: "A table", table }], ...deck }, { catalogs: [gallery] }).findings.filter((finding) => finding.severity === "error").map((finding) => finding.message);
const yes = { icon: "lucide:check", alt: "Yes" };

describe("the schema of a table's look and cells", () => {
  test("every look, own colors, a gap, highlighted columns, icons and paragraphs are valid", () => {
    for (const style of ["lines", "banded", "grid", "plain", { header: { fill: "none" } }, { preset: "banded", header: { fill: "accent2", color: "light1" }, body: { fill: "light2" } }])
      assert.deepEqual(errors({ style, columns, rows }, { design: { table: style } }), [], JSON.stringify(style));
    assert.deepEqual(errors({ gap: 8, highlight: { columns: ["Seats"] }, columns, rows: [["Free", yes], [{ icon: { name: "lucide:truck", color: "accent2", size: 32 }, value: "Pro" }, { paragraphs: ["A", { text: "b", fontSize: 12 }] }]] }), []);
  });
  test("an icon alone needs its alt, paragraphs stand alone, and unknown looks are errors", () => {
    assert.equal(errors({ rows: [[{ icon: "lucide:check" }]] }).length > 0, true);
    assert.equal(errors({ rows: [[{ paragraphs: ["A"], value: "B" }]] }).length > 0, true);
    assert.equal(errors({ rows: [[{ value: "B", alt: "Yes" }]] }).length > 0, true);
    assert.equal(errors({ style: "striped", columns, rows }).length > 0, true);
    assert.equal(errors({ style: {}, columns, rows }).length > 0, true);
  });
  test("a highlighted column that is not a header is named", () => {
    assert.match(errors({ highlight: { columns: ["Price"] }, columns, rows }).join(), /highlight names column "Price", which no column has as its header; the columns are "Plan", "Seats"/);
  });
});

describe("resolving a look", () => {
  test("each field comes from the nearest level that writes it", () => {
    assert.deepEqual(resolveTableLook([undefined, "banded", { header: { fill: "accent2" } }, { preset: "grid", header: { fill: "dark1", color: "light1" } }]),
      { preset: "banded", header: { fill: "accent2", color: "light1" }, body: {} });
    assert.equal(resolveTableLook([]).preset, "lines");
  });
  test("a table takes design.table of the slide, then the deck; the default look adds nothing to the composed item", () => {
    const presentation = { design: { table: "banded" }, slides: [] };
    assert.equal(tableOf({ table: { columns, rows } }, { presentation }).tableLook.preset, "banded");
    assert.equal(tableOf({ design: { table: "grid" }, table: { columns, rows } }, { presentation }).tableLook.preset, "grid");
    assert.equal(tableOf({ design: { table: "grid" }, table: { style: "plain", columns, rows } }, { presentation }).tableLook.preset, "plain");
    assert.equal("tableLook" in tableOf({ table: { columns, rows } }), false);
    assert.equal("tableLook" in tableOf({ table: { style: "lines", columns, rows } }, { presentation }), false);
  });
});

describe("the cells of a look", () => {
  test("the default look leaves every cell as it was", () => {
    for (const cell of cellsOf({ columns, rows }).flat()) for (const key of ["look", "tile", "inset", "icon"]) assert.equal(key in cell, false, key);
  });
  test("banded fills the header with the primary and every other row from the first; no lines", () => {
    const cells = cellsOf({ style: "banded", columns, rows });
    assert.deepEqual(tableCellFill(cells[0][0], paint), { ref: "primary", source: "look" });
    assert.deepEqual(cells.slice(1).map((row) => tableCellFill(row[0], paint).hex !== undefined), [true, false, true]);
    assert.deepEqual(cells.flat().map((cell) => cell.look.borders), cells.flat().map(() => ({})));
    const own = cellsOf({ style: { preset: "banded", body: { fill: "light2" } }, columns, rows });
    assert.deepEqual(own.slice(1).map((row) => tableCellFill(row[0], paint).ref), ["light2", undefined, "light2"]);
  });
  test("grid draws every edge once; plain draws one line under the header", () => {
    const grid = cellsOf({ style: "grid", columns, rows });
    assert.deepEqual(Object.keys(grid[0][0].look.borders).sort(), ["bottom", "left", "right", "top"]);
    assert.deepEqual(Object.keys(grid[1][1].look.borders).sort(), ["bottom", "right"]);
    const plain = cellsOf({ style: "plain", columns, rows });
    assert.deepEqual(plain.map((row) => Object.keys(row[0].look.borders)), [["bottom"], [], [], []]);
    assert.deepEqual(tableCellFill(plain[0][0], paint), {});
  });
  test("a cell's own fill wins over a highlight, and a highlight over the look", () => {
    const [head, first] = cellsOf({ style: "banded", columns, rows: [["Free", { value: 1, style: { fill: "accent3" } }], ["Pro", 2]] }, { highlightColumns: [1] });
    assert.deepEqual(tableCellFill(head[1], paint), { hex: "#CC3300", source: "highlight" });
    assert.equal(tableCellFill(first[1], paint).ref, "accent3");
  });
});

describe("a gap", () => {
  const cells = cellsOf({ gap: 10, columns: ["", "Free"], rows: [["Seats", "One"], ["Decks", "Ten"]] });
  test("cells become tiles half a gap in from each side they share", () => {
    const [corner, head] = cells[0], last = cells[2][1];
    assert.equal(tableGap({ gap: 10 }), 10);
    assert.deepEqual([head.tile.x - head.box.x, head.tile.y - head.box.y], [5, 0]);
    assert.equal(last.box.y + last.box.height - (last.tile.y + last.tile.height), 0);
    assert.deepEqual(tableCellFill(corner, paint), {}, "an empty first header cell stays blank");
    assert.equal(tableCellFill(head, paint).source, "header");
    assert.notEqual(tableCellFill(last, paint).hex, undefined);
  });
  test("the columns after the first are centered", () => assert.deepEqual(cells[1].map((cell) => cell.alignment), ["left", "center"]));
});

describe("icons and paragraphs in cells", () => {
  test("a column of icons is centered and each icon sits in the middle of its cell", () => {
    const cells = cellsOf({ columns, rows: [["Free", yes], ["Pro", { icon: "lucide:minus", alt: "No" }]] }), cell = cells[1][1];
    assert.equal(cells[0][1].alignment, "center");
    assert.ok(Math.abs(cell.icon.box.x + cell.icon.box.width / 2 - (cell.box.x + cell.box.width / 2)) < 0.01);
    assert.ok(Math.abs(cell.icon.box.y + cell.icon.box.height / 2 - (cell.box.y + cell.box.height / 2)) < 0.01);
    assert.deepEqual([cell.icon.alt, cell.icon.path.endsWith("rows.0.1.icon")], ["Yes", true]);
  });
  test("an icon before text stands clear of it, on the right in a right-to-left table", () => {
    for (const direction of [undefined, "rtl"]) {
      const cell = cellsOf({ rows: [[{ icon: "lucide:truck", value: "Shipped" }, "x"]] }, direction ? { direction } : {})[0][0], { box: icon } = cell.icon;
      if (direction) assert.ok(icon.x >= cell.textBox.x + cell.textBox.width - 0.01);
      else assert.ok(icon.x + icon.width <= cell.textBox.x + 0.01);
    }
  });
  test("paragraphs are lines of their own height; under a header's first they are regular", () => {
    const grid = tableGrid({ columns: [{ paragraphs: [{ text: "Pro" }, { text: "$99", fontSize: 12 }] }], rows: [["x"]] });
    assert.deepEqual(grid.rows[0][0].value.map((run) => [run.text, run.bold]), [["Pro\n", undefined], ["$99", false]]);
    const [first, second] = cellsOf({ columns: [{ paragraphs: [{ text: "Pro" }, { text: "$99", fontSize: 12 }] }], rows: [["x"]] })[0][0].fit.richLines;
    assert.ok(second.height < first.height);
  });
});

describe("contrast of a look", () => {
  test("a header color that does not read on its fill is reported, and the default one is not", () => {
    const contrast = (style) => validate({ name: "T", slides: [{ title: "A table", table: { style, columns, rows } }] }).findings.filter((finding) => /contrast/.test(finding.ruleId));
    assert.equal(contrast("banded").length, 0);
    assert.equal(contrast({ header: { fill: "#FFFFFF", color: "#EEEEEE" } }).length > 0, true);
  });
});
