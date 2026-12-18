// FR-25 (0.38): table.rowHeight and table.columnWidth are the native table's own rows (a:tr h) and columns (a:gridCol w), and survive a round trip.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';

const EMU = 9525; // one reference pixel of a 1280 px wide slide
const cell = {value: '', style: {fill: 'accent1', padding: {top: 0, right: 0, bottom: 0, left: 0}}};
const table = {rowHeight: 44, columnWidth: 44, rows: Array.from({length: 10}, () => Array.from({length: 10}, () => cell))};
const deck = {name: 'Table sizes', slides: [{title: 'Grid', blocks: [{table}]}, {title: 'Plans', blocks: [{table: {columnWidth: [null, 160, 160], rowHeight: 80, columns: ['Plan', 'Seats', 'Price'], rows: [['Starter', 5, '$19'], ['Team', 25, '$99']]}}]}]};
const bytes = await toPptx(deck), parts = unzipSync(bytes), text = name => new TextDecoder().decode(parts[name]);
const numbers = (xml, pattern) => [...xml.matchAll(pattern)].map(match => Number(match[1]));

const grid = text('ppt/slides/slide1.xml');
const columns = numbers(grid, /<a:gridCol w="(\d+)"/g), rows = numbers(grid, /<a:tr h="(\d+)"/g);
assert.equal(columns.length, 10); assert.equal(rows.length, 10);
for (const width of columns) assert.ok(Math.abs(width - 44 * EMU) <= 2, `grid column is 44 px wide (${width})`);
for (const height of rows) assert.ok(Math.abs(height - 44 * EMU) <= 2, `grid row is 44 px tall (${height})`);
const frame = /<p:graphicFrame>.*?<a:ext cx="(\d+)" cy="(\d+)"/s.exec(grid);
assert.ok(Math.abs(Number(frame[1]) - 440 * EMU) <= 20 && Math.abs(Number(frame[2]) - 440 * EMU) <= 20, 'the table frame is the square of its cells');

const plans = text('ppt/slides/slide2.xml'), planColumns = numbers(plans, /<a:gridCol w="(\d+)"/g);
assert.ok(Math.abs(planColumns[1] - 160 * EMU) <= 2 && Math.abs(planColumns[2] - 160 * EMU) <= 2, 'fixed columns keep their width');
assert.ok(planColumns[0] > 4 * planColumns[1], 'the automatic column takes the rest of the region');
for (const height of numbers(plans, /<a:tr h="(\d+)"/g)) assert.ok(Math.abs(height - 80 * EMU) <= 2, `plan row is 80 px tall (${height})`);

const back = await fromPptx(bytes), tables = back.slides.map(slide => (slide.blocks ?? [slide]).map(block => block.table).find(Boolean));
assert.equal(tables[0].rowHeight, 44); assert.equal(tables[0].columnWidth, 44);
assert.equal(tables[1].rowHeight, 80); assert.deepEqual(tables[1].columnWidth, [null, 160, 160]);
console.log('FR-25 table sizes passed: native grid columns and rows, frame size, round trip.');
