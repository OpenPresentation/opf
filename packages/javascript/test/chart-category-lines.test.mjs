// FR-20 (E5): a line break the author wrote in a category label starts a new line in both engines; core lays out the plot for those lines.
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { categoryLabelLines, categoryLabelWidth, chartPlotInset, composeSlide, resolveChartData } from "../dist/composition.js";

describe("category labels with line breaks", () => {
  test("the lines of a label", () => {
    assert.deepEqual(categoryLabelLines("Atlases\nand maps"), ["Atlases", "and maps"]);
    assert.deepEqual(categoryLabelLines("Cook\r\nbooks\rand more"), ["Cook", "books", "and more"]);
    assert.deepEqual(categoryLabelLines("One\n\n two "), ["One", "two"]);
    assert.deepEqual(categoryLabelLines(" As written "), [" As written "], "a label without a break is kept as written");
    assert.deepEqual(categoryLabelLines(null), [""]);
    assert.deepEqual(categoryLabelLines(2026), ["2026"]);
  });
  test("its width is its widest line", () => {
    const width = (text) => text.length * 10;
    assert.equal(categoryLabelWidth("Atlases\nand maps", width), 80);
    assert.equal(categoryLabelWidth("Poetry", width), 60);
  });
  test("a column chart keeps room under its plot for a three-line label", () => {
    const chartOf = (rows) => ({ type: "column", data: { columns: ["Region", "Share"], rows } });
    const insetOf = (rows) => {
      const chart = chartOf(rows), composed = composeSlide({ title: "T", chart }, { width: 1280, height: 720 }).items.find((item) => item.chart);
      return chartPlotInset(chart, resolveChartData(chart), composed.chart, { box: composed.box, scale: 1, measure: (text, size) => text.length * size * 0.5 });
    };
    const flat = insetOf([["North hills", 42], ["South", 28]]);
    const broken = insetOf([["North\nhills\nand vales", 42], ["South", 28]]);
    assert.ok(broken.bottom > flat.bottom + 20, `three lines need more room (${flat.bottom} -> ${broken.bottom})`);
  });
});
