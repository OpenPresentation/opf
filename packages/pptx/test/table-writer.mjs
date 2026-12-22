// OPF's own table writer (src/table-writer.js, src/text-writer.js) against the vendored fork: every deck below is exported with both
// and the two files are byte-identical. scripts/compare-writers.mjs does the same over the example decks.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {toPptx} from '../dist/index.js';
import {TABLE_WRITER, attachOwnTables, standInRows, tableWriterPlan, tableXml} from '../dist/table-writer.js';
import {compareWriters} from '../scripts/compare-writers.mjs';

const deck = (table, extra = {}) => ({name: 'Table writer', ...extra, slides: [{title: 'Table', table}]});
const columns = ['Region', 'Q1 & "Q2"', 'Notes <late>'];
const rows = [['North', 5, 'On plan'], ['South', -2.5, ''], ['East', 0, "It's late"], ['West', null, 'a\nb\n\nc']];
const rich = [
  {text: 'Bold', bold: true}, ' then ', {text: 'red', color: '#cc0000', italic: true}, {text: ' accent', color: 'accent2', underline: true}, {text: ' gone', strikethrough: true},
  {text: ' see', link: 'https://example.com/a?b=1&c="2"'}, {text: ' mail', link: 'mailto:a@example.com', color: '#112233'}, {text: '\nnext line\n', language: 'fr'}, {text: 'half', color: '#11223380'},
];

const covered = {
  'text, numbers and blanks': deck({columns, rows}),
  'no header': deck({rows}),
  'one cell': deck({rows: [['x']]}),
  'rich text and links': deck({columns: ['A', 'B'], rows: [[rich, 'x'], [[{text: 'two links ', link: 'https://example.com/1'}, {text: 'same', link: 'https://example.com/1'}], [{text: '\n'}, 'after a blank line']]]}),
  'links to slides': {name: 'Links', slides: [{id: 'one', title: 'One', table: {rows: [[[{text: 'Go', link: 'slide:two'}], 'x']]}}, {id: 'two', title: 'Two', text: [{text: 'back', link: 'slide:one'}]}]},
  'two tables on a slide': {name: 'Two', slides: [{title: 'Two', blocks: [{table: {columns, rows}}, {table: {rows: [[[{text: 'b', link: 'https://example.com/2'}]]]}}]}]},
  'merged cells': deck({columns: ['A', 'B', 'C', 'D'], rows: [[{value: 'wide', colSpan: 2}, null, 'c', 'd'], [{value: 'tall', rowSpan: 3}, 'b', {value: 'block', colSpan: 2, rowSpan: 2}, null], [null, 'b', null, null], [null, 'b', 'c', 'd']]}),
  'cell styles': deck({columns: [{name: 'A'}, 'B'], rows: [[{value: 'x', style: {fill: '#ffeecc', color: 'accent1', bold: true, align: 'end', verticalAlign: 'top', padding: {start: 20, top: 2}, borders: {top: {color: '#ff0000', width: 3, dash: 'dash'}}}}, {value: 1, style: {fill: 'accent1', verticalAlign: 'bottom', align: 'center'}}], [{value: 'half', style: {fill: '#00ff0080', color: '#00000080'}}, {value: 2, style: {bold: false}}]]}),
  'color scale': deck({columns: ['A', 'B', 'C'], rows: [['x', 1, 5], ['y', 3, 9]], colorScale: {columns: ['B', 'C']}}),
  'highlighted row': deck({columns: ['A', 'B'], rows: [['x', 1], ['y', 3]], highlight: {rows: ['y']}}),
  'number formats': deck({columns: ['K', {name: 'Share', format: '0.0%'}], rows: [['a', 0.25], ['b', 0]]}),
  'right to left': deck({columns, rows}, {language: 'ar'}),
  'dark variant': deck({columns, rows}, {design: {variant: 'dark1'}}),
};

for (const [name, presentation] of Object.entries(covered)) {
  const {objects, differences} = await compareWriters(presentation, {}, 'table');
  const tables = objects.filter(({kind}) => kind === 'table');
  assert.ok(tables.length, `${name}: there is a table`);
  assert.deepEqual(tables.filter(table => !table.covered), [], `${name}: OPF writes every table`);
  assert.deepEqual(differences, [], `${name}: the file is the fork's, byte for byte`);
}

// What is not covered stays with the fork, whole, and says why.
const line = {type: 'solid', color: '112233', pt: 0.75}, none = {type: 'none'};
const options = {objectName: 'T', x: 0, y: 0, w: 2, h: 1, rowH: [0.5, 0.5], colW: [1, 1], autoPage: false, fontFace: 'Arial', fontSize: 12, color: 'tx1', border: [line, none, line, none], margin: [4, 6, 4, 6], valign: 'middle'};
const cell = (text, own = {}) => ({text, options: own});
const grid = [[cell('a'), cell('b')], [cell('c'), cell('d')]];
const reason = (given, changed = {}) => tableWriterPlan(given, {...options, ...changed}).reason;
assert.equal(reason(grid), undefined);
assert.equal(reason(grid, {tableStyleId: undefined}), undefined, 'an option that is not set does not count');
assert.equal(reason(grid, {bandRow: true}), 'option bandRow');
assert.equal(reason(grid, {autoPage: true}), 'value of option autoPage');
assert.equal(reason(grid, {margin: [0.9, 6, 0.9, 6]}), 'value of option margin', 'the fork reads margins under a point as inches');
assert.equal(reason(grid, {rowH: undefined}), 'no option rowH');
assert.equal(reason(grid, {rowH: [1]}), 'row heights of another table');
assert.equal(reason([[cell('a', {glow: {}}), cell('b')], grid[1]]), 'cell option glow');
assert.equal(reason([[cell('a', {color: 'red'}), cell('b')], grid[1]]), 'value of cell option color');
assert.equal(reason([[cell([{text: 'a', options: {highlight: 'FFFF00'}}]), cell('b')], grid[1]]), 'run option highlight');
assert.equal(reason([[cell([{text: 'a\nb', options: {}}]), cell('b')], grid[1]]), 'cell text of another form');
for (const [name, given] of Object.entries({
  'a short row': [grid[0], [cell('c')]], 'a long row': [grid[0], [...grid[1], cell('e')]],
  'a span past the edge': [grid[0], [cell('c'), cell('d', {colspan: 2})]], 'a span over another': [[cell('a'), cell('b', {rowspan: 2})], [cell('c', {colspan: 2})]],
})) assert.equal(reason(given), 'cells that do not fill the grid', name);

// Characters XML forbids are dropped, and a table replaces the stand-in of its own name only.
const xml = tableXml(tableWriterPlan([[cell('a\u0001<b>$&'), cell('b')], grid[1]], options).plan);
assert.match(xml, /<a:t>a&lt;b&gt;\$&amp;<\/a:t>/);
const frame = name => `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="2" name="${name}"/></p:nvGraphicFramePr><a:tbl>stand-in</a:tbl></p:graphicFrame>`;
const waiting = new Map([['T', xml], ['U', '']]);
assert.equal(attachOwnTables(frame('S') + frame('T'), waiting), frame('S') + frame('T').replace('<a:tbl>stand-in</a:tbl>', () => xml));
assert.deepEqual([...waiting.keys()], ['U'], 'a table without its frame is left over, which fails the export');

// The stand-in carries each link once, in reading order.
const [one, two] = [{url: 'https://example.com/1'}, {slide: 2}];
assert.deepEqual(standInRows([[cell([{text: 'a', options: {hyperlink: one}}, {text: 'b', options: {hyperlink: one}}]), cell([{text: 'c', options: {hyperlink: two}}])]])[0][0].text.map(run => run.options.hyperlink), [one, two]);
assert.doesNotMatch(strFromU8(unzipSync(await toPptx(covered['one cell'], {[TABLE_WRITER]: {mode: 'own'}}))['ppt/slides/slide1.xml']), /<a:t> <\/a:t>/, 'no stand-in is left');
console.log(`PASS ${Object.keys(covered).length} decks with tables are byte-identical to the fork's; the others are reported.`);
