// A number changed in PowerPoint's Edit Data comes back alone: what the chart part cannot hold (the highlight, the point names of a scatter
// chart, the columns that are not plotted, the mapping) stays while the series, the categories and the number formats are the same.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '@openpresentation/opf-pptx';

const CHART = /^ppt\/charts\/chart[^/]*\.xml$/;
const read = async (chart, edit = xml => xml, extra = {}) => {
  const parts = unzipSync(await toPptx({slides: [{title: 'Loans', chart}], ...extra})), diagnostics = [];
  for (const name of Object.keys(parts)) if (CHART.test(name)) parts[name] = strToU8(edit(strFromU8(parts[name])));
  const result = await fromPptx(zipSync(parts), {onDiagnostic: entry => diagnostics.push(entry)});
  return {chart: (result.presentation ?? result).slides[0].chart, codes: diagnostics.map(entry => entry.code)};
};
const number = (from, to) => xml => xml.replaceAll(`<c:v>${from}</c:v>`, `<c:v>${to}</c:v>`);
const changed = (chart, row, column, value) => { const data = structuredClone(chart.data); data.rows[row][column] = value; return data; };

const shelves = {type: 'column', data: {columns: ['Shelf', 'Loans'], rows: [['Atlases', 14], ['Poetry', 22], ['Cookbooks', 37]]}, highlight: {categories: ['Cookbooks'], color: 'accent2'}};
for (const type of ['column', 'bar', 'line', 'pie']) {
  const {chart, codes} = await read({...shelves, type}, number(37, 20));
  assert.deepEqual([chart.data, chart.highlight], [changed(shelves, 2, 1, 20), shelves.highlight], type);
  assert.ok(codes.includes('chart-data-provenance-changed'), type);
}

// Columns that are not plotted, and the mapping.
const mapped = {type: 'line', data: {columns: ['Region', 'Month', 'Visits', 'Notes'], rows: [['North', 'Jul', 120, 'launch'], ['North', 'Aug', 140, ''], ['North', 'Sep', 155, '']]}, mapping: {category: 'Month', series: ['Visits']}, highlight: {categories: ['Aug']}};
const month = (await read(mapped, number(140, 190))).chart;
assert.deepEqual([month.data, month.mapping, month.highlight], [changed(mapped, 1, 2, 190), mapped.mapping, mapped.highlight]);

// Point names. An unedited highlighted scatter chart reports nothing.
const ideas = {type: 'scatter', data: {columns: ['Idea', 'Effort', 'Impact'], rows: [['Search', 2, 8], ['Export', 5, 6], ['Alerts', 1, 4], ['Sharing', 7, 9]]}, highlight: {categories: ['Sharing']}, dataLabels: 'highlighted'};
const same = await read(ideas);
assert.deepEqual(same.chart, ideas); assert.deepEqual(same.codes, []);
const point = (await read(ideas, number(6, 3))).chart;
assert.deepEqual([point.data, point.highlight], [changed(ideas, 1, 2, 3), ideas.highlight]);
// Most points moved: their old names may be wrong, so none is claimed.
const moved = (await read(ideas, xml => number(4, 5.5)(number(8, 7.5)(number(6, 3)(xml))))).chart;
assert.deepEqual([moved.data.rows.map(row => row[0]), moved.highlight], [['1', '2', '3', '4'], undefined]);

// A chart on a dataset imports its values inline; the dataset is not edited, and the highlight stays.
const loans = {datasets: {loans: shelves.data}};
const linked = (await read({...shelves, data: {dataset: 'loans'}}, number(37, 20), loans)).chart;
assert.deepEqual([linked.data.rows[2][1], linked.highlight], [20, shelves.highlight]);

// After another edit the chart imports as the part shows it, and keeps its highlight while the marks it names are where they were.
const verse = (await read(shelves, number('Poetry', 'Verse'))).chart;
assert.deepEqual([verse.data.rows[1], verse.highlight], [['Verse', 22], shelves.highlight]);
assert.equal((await read(shelves, number('Cookbooks', 'Recipes'))).chart.highlight, undefined, 'the highlighted category is another one');
const swapped = xml => number('Swap', 'Poetry')(number('Poetry', 'Cookbooks')(number('Cookbooks', 'Swap')(xml)));
assert.equal((await read(shelves, swapped)).chart.highlight, undefined, 'the highlighted category moved');
assert.equal((await read(shelves, xml => xml.replace(/<c:pt idx="2"[^>]*><c:v>37<\/c:v><\/c:pt>/, ''))).chart.highlight, undefined, 'the highlighted point is gone');
console.log('chart-number-edits: a changed number keeps the highlight, names, columns and mapping.');
