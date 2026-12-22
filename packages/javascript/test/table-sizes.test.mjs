// FR-25 (0.38): table.rowHeight and table.columnWidth in the shared table layout.
import assert from 'node:assert/strict';
import test from 'node:test';
import { composeSlide, layoutTable } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const box = { x: 100, y: 50, width: 1000, height: 600 };
const grid = (extra) => ({ ...extra, rows: Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => ({ value: '', style: { padding: { top: 0, right: 0, bottom: 0, left: 0 } } }))) });
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 0.01, `${label}: ${actual} is not ${expected}`);

test('one columnWidth and a rowHeight draw a grid of equal cells at the start edge', () => {
  const layout = layoutTable(grid({ rowHeight: 40, columnWidth: 40 }), box);
  assert.deepEqual(layout.columnWidths, [40, 40, 40, 40, 40]);
  for (const row of layout.rows) { near(row.box.height, 40, 'row height'); near(row.box.width, 200, 'row width'); near(row.box.x, 100, 'row start'); }
  near(layout.height, 160, 'table height');
  assert.equal(layout.overflow, false);
  near(layout.rows[1].cells[2].box.x, 180, 'third cell');
});

test('a right-to-left table of fixed columns sits at the right edge', () => {
  const layout = layoutTable(grid({ rowHeight: 40, columnWidth: 40 }), box, { direction: 'rtl' });
  near(layout.rows[0].box.x, 900, 'row start');
  near(layout.rows[0].cells.find((cell) => cell.column === 0).box.x, 1060, 'first column is rightmost');
});

test('a list fixes some columns and the others share the rest of the width', () => {
  const table = { columnWidth: [null, 160, 160], columns: ['Plan', 'Seats', 'Price'], rows: [['Starter', 5, '$19'], ['Enterprise', 500, '$1,500']] };
  const layout = layoutTable(table, box);
  near(layout.columnWidths[1], 160, 'second'); near(layout.columnWidths[2], 160, 'third'); near(layout.columnWidths[0], 680, 'first takes the rest');
  const short = layoutTable({ ...table, columnWidth: [200] }, box);
  near(short.columnWidths[0], 200, 'a short list leaves the later columns automatic');
  near(short.columnWidths.reduce((a, b) => a + b, 0), 1000, 'the table still fills its region');
});

test('fixed columns wider than the region are scaled down together', () => {
  const layout = layoutTable(grid({ columnWidth: 400 }), box);
  for (const width of layout.columnWidths) near(width, 200, 'column');
});

test('rowHeight replaces the default row but never cuts text off', () => {
  const plain = layoutTable({ rows: [['a', 'b']] }, box);
  near(plain.rows[0].box.height, 54, 'default row');
  near(layoutTable({ rowHeight: 90, rows: [['a', 'b']] }, box).rows[0].box.height, 90, 'taller row');
  const tight = layoutTable({ rowHeight: 10, rows: [['a', 'b']] }, box);
  assert.ok(tight.rows[0].box.height > 10 && tight.rows[0].box.height < 54, 'a row is at least as tall as its text and padding');
  assert.equal(tight.overflow, false);
});

test('a row height does not change the text size of a lone table', () => {
  const table = { columns: ['Plan', 'Seats', 'Price'], rows: [['Starter', 5, '$19'], ['Team', 25, '$99'], ['Enterprise', 500, '$1,500']] };
  const drawn = (extra) => {
    const item = composeSlide({ title: 'Plans', table: { ...table, ...extra } }).items.find((entry) => entry.field === 'table');
    const layout = layoutTable(item.value, item.box, { growth: item.tableGrowth, rowHeight: item.tableRowHeight });
    return { size: layout.rows[0].cells[0].fit.fontSize, heights: layout.rows.map((row) => row.box.height) };
  };
  const plain = drawn({});
  for (const extra of [{ rowHeight: 80 }, { rowHeight: 100 }, { rowHeight: 80, columnWidth: [null, 160, 160] }]) {
    const sized = drawn(extra);
    assert.equal(sized.size, plain.size, JSON.stringify(extra));
    for (const height of sized.heights) near(height, extra.rowHeight, 'row height');
  }
  // Text never grows past a short row: the authored height holds.
  const short = drawn({ rowHeight: 44 });
  assert.ok(short.size < plain.size, 'smaller text in a short row');
  for (const height of short.heights) near(height, 44, 'short row height');
});

test('the sizes scale with the canvas', () => {
  const layout = layoutTable(grid({ rowHeight: 40, columnWidth: 40 }), { ...box, width: 1500, height: 900 }, { scale: 1.5 });
  near(layout.columnWidths[0], 60, 'column'); near(layout.rows[0].box.height, 60, 'row');
});

test('the schema takes positive numbers only', () => {
  const deck = (table) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', name: 't', slides: [{ title: 't', table: { rows: [['a']], ...table } }] });
  for (const table of [{ rowHeight: 40 }, { columnWidth: 40 }, { columnWidth: [null, 40] }]) assert.equal(validate(deck(table)).schemaValid, true, JSON.stringify(table));
  for (const table of [{ rowHeight: 0 }, { columnWidth: -1 }, { columnWidth: [] }, { columnWidth: ['wide'] }]) assert.equal(validate(deck(table)).schemaValid, false, JSON.stringify(table));
});
