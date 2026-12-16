// DD-23: a table that is the slide's main block stretches its rows (ComposedItem.tableRowHeight) so it covers TABLE_FILL_TARGET of the
// body, each row at most TABLE_ROW_MAX reference pixels; its type grows first (LH-48). The header row is the ground mixed toward the text
// (tableHeaderColor), and a cell with no anchor of its own sets its text in the middle of its row, between even insets.
import { gallery } from '@openpresentation/gallery';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colorContrast, composeSlide, layoutTable, TABLE_CELL_PADDING, TABLE_FILL_TARGET, TABLE_HEADER_MIX, TABLE_ROW_MAX, tableHeaderColor } from '../dist/composition.js';

const { layouts } = gallery;
const rows = (count) => Array.from({ length: count }, (_, index) => [`Bell ${index + 1}`, `${600 - 100 * index} kg`, ['March', 'May', 'June', 'September', 'November'][index]]);
const slide = (count) => ({ title: 'Bells left for the tower', table: { columns: ['Bell', 'Weight', 'Cast'], rows: rows(count) } });
const tableOf = (result) => result.items.find((item) => item.field === 'table');
const laidOut = (item) => layoutTable(item.value, item.box, { growth: item.tableGrowth, rowHeight: item.tableRowHeight });
const bodyOf = (result) => result.regions.find((entry) => entry.name === 'body').box;
const middle = (box) => box.y + box.height / 2;
const findings = (result) => result.diagnostics.filter((entry) => entry.code === 'text-overflow' || entry.code === 'small-cell');

test('a main-block table of two or four body rows stretches its rows to cover TABLE_FILL_TARGET of the body, in its middle', () => {
  for (const count of [2, 4]) {
    const result = composeSlide(slide(count), { layout: layouts.table }), item = tableOf(result), body = bodyOf(result), laid = laidOut(item);
    assert.deepEqual(findings(result), []);
    assert.ok(item.tableRowHeight > 54, `${count} rows: ${item.tableRowHeight}`);
    assert.ok(item.tableRowHeight <= TABLE_ROW_MAX, `${count} rows: at most the cap`);
    assert.ok(Math.abs(laid.height / body.height - TABLE_FILL_TARGET) < 0.01, `${count} rows: ${(laid.height / body.height).toFixed(3)} of the body`);
    // Every row has the one stretched height, the header too.
    assert.ok(laid.rows.every((row) => Math.abs(row.box.height - item.tableRowHeight) < 1e-6), `${count} rows: ${laid.rows.map((row) => row.box.height)}`);
    assert.ok(Math.abs(middle(item.box) - middle(body)) < 2, `${count} rows: in the middle of the body`);
    // With `fill: false` the table keeps its role sizes and rows.
    assert.equal(tableOf(composeSlide(slide(count), { layout: layouts.table, fill: false })).tableRowHeight, undefined);
  }
  // Two rows grow their type first (LH-48), then stretch.
  assert.ok(tableOf(composeSlide(slide(2), { layout: layouts.table })).tableGrowth > 1);
  assert.equal(tableOf(composeSlide(slide(4), { layout: layouts.table })).tableGrowth, undefined);
});

test('a table that already covers TABLE_FILL_TARGET of the body keeps its rows and sits in the middle', () => {
  const result = composeSlide(slide(5), { layout: layouts.table }), item = tableOf(result), body = bodyOf(result), laid = laidOut(item);
  const kept = laidOut(tableOf(composeSlide(slide(5), { layout: layouts.table, fill: false })));
  assert.equal(item.tableRowHeight, undefined);
  assert.ok(laid.height / body.height >= TABLE_FILL_TARGET, `${laid.height / body.height}`);
  assert.deepEqual(laid.rows.map((row) => row.box.height), kept.rows.map((row) => row.box.height), 'the same rows as before');
  assert.ok(Math.abs(middle(item.box) - middle(body)) < 2, 'in the middle of the body');
});

test('a short table stops at TABLE_ROW_MAX, which scales with the slide', () => {
  for (const [width, height, scale] of [[1280, 720, 1], [1920, 1080, 1.5]]) {
    const result = composeSlide(slide(1), { layout: layouts.table, width, height }), item = tableOf(result);
    assert.equal(item.tableRowHeight, TABLE_ROW_MAX * scale, `${width}x${height}: capped at ${TABLE_ROW_MAX * scale}`);
    assert.ok(layoutTable(item.value, item.box, { scale, growth: item.tableGrowth, rowHeight: item.tableRowHeight }).height < TABLE_FILL_TARGET * bodyOf(result).height, 'the cap holds under the target');
  }
});

test('a table beside a chart or with a note in the aside is not the main block and keeps its rows', () => {
  const table = { columns: ['Bell', 'Weight'], rows: [['Tenor', '612 kg'], ['Treble', '187 kg']] };
  const note = 'The tenor is the heaviest bell the foundry has cast since the furnace was rebuilt, and the treble the lightest; both were tuned in the spring and hung before the summer ringing season began at the tower.';
  const noted = composeSlide({ title: 'Bells', blocks: [{ table }, { text: note }] }, { layout: layouts.table });
  assert.equal(noted.items.find((item) => item.field === 'text').region, 'aside', 'the note is in the aside');
  assert.equal(tableOf(noted).tableRowHeight, undefined);
  const charted = composeSlide({ title: 'Bells', blocks: [{ table }, { chart: { type: 'column', data: { columns: ['Bell', 'Weight'], rows: [['Tenor', 612], ['Treble', 187]] } } }] });
  assert.equal(tableOf(charted).tableRowHeight, undefined);
});

test('layoutTable: rowHeight is every row\'s least height, and text with no anchor sits in the middle of its row', () => {
  const value = { columns: ['A', 'B'], rows: [['one', 'two'], [{ value: 'top', style: { anchor: { y: 'top' } } }, { value: 'bottom', style: { anchor: { y: 'bottom' } } }]] };
  const box = { x: 0, y: 0, width: 600, height: 600 };
  const plain = layoutTable(value, box), tall = layoutTable(value, box, { rowHeight: 100 });
  assert.ok(plain.rows.every((row) => row.box.height < 100));
  assert.ok(tall.rows.every((row) => row.box.height === 100));
  assert.deepEqual(TABLE_CELL_PADDING, { top: 6, right: 10, bottom: 6, left: 10 });
  const textHeight = (cell) => ('height' in cell.fit ? cell.fit.height : cell.fit.lines.length * cell.fit.lineHeight);
  for (const cell of tall.rows[0].cells) {
    const above = cell.textBox.y - cell.box.y, below = cell.box.y + cell.box.height - (cell.textBox.y + textHeight(cell));
    assert.ok(Math.abs(above - below) < 1e-6, `centered: ${above} above, ${below} below`);
  }
  const [top, bottom] = tall.rows[2].cells;
  assert.equal(top.textBox.y, top.box.y + TABLE_CELL_PADDING.top, 'an authored top anchor keeps the text at the top');
  assert.ok(Math.abs(bottom.textBox.y + textHeight(bottom) - (bottom.box.y + bottom.box.height - TABLE_CELL_PADDING.bottom)) < 1e-6, 'and a bottom anchor at the bottom');
});

test('tableHeaderColor mixes TABLE_HEADER_MIX of the text into the ground, on light and dark grounds', () => {
  assert.equal(TABLE_HEADER_MIX, 0.08);
  assert.equal(tableHeaderColor('#FFFFFF', '#000000'), '#EBEBEB');
  assert.equal(tableHeaderColor('#F7F5EF', '#232B2F'), '#E6E5E0');
  const dark = tableHeaderColor('#001842', '#FFFFFF');
  assert.equal(dark, '#142A51');
  // The header text keeps the text color and stays readable on the band.
  assert.ok(colorContrast('#232B2F', tableHeaderColor('#F7F5EF', '#232B2F')) >= 7);
  assert.ok(colorContrast('#FFFFFF', dark) >= 7);
});
