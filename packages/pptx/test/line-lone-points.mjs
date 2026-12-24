// opf#1306: a value between two blanks of a line chart is drawn: a circle in the preview, the point's own marker in PowerPoint.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {toSvg} from '@openpresentation/opf-render';
import {fromPptx, toPptx} from '../dist/index.js';

const data = {columns: ['Month', 'North', 'South'], rows: [['Jan', 2, 1], ['Feb', null, 2], ['Mar', 4, 3], ['Apr', null, 2], ['May', 3, 1], ['Jun', 5, 2]]};
const single = {columns: ['Month', 'North'], rows: [['Jan', 2]]};
const deck = {language: 'en-US', slides: [
  {title: 'Gaps', chart: {type: 'line', data}},
  {title: 'No gaps', chart: {type: 'line', data: {columns: data.columns, rows: data.rows.map(([name, , value]) => [name, value + 1, value])}}},
  {title: 'One month', chart: {type: 'line', data: single}},
  {title: 'Markers', chart: {type: 'line-with-markers', data}},
  {title: 'Highlight', chart: {type: 'line', data, highlight: {categories: ['Jan']}}},
]};
const circles = n => (toSvg(deck, n).match(/<circle\b/g) ?? []).length;
assert.deepEqual([1, 2, 3].map(circles), [2, 0, 1], 'January and March have no neighbor; a line of one month is one point');

const bytes = await toPptx(deck), parts = unzipSync(bytes);
const points = n => [...strFromU8(parts[`ppt/charts/chart${n}.xml`]).matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map(([ser]) => [...ser.matchAll(/<c:dPt>\s*<c:idx val="(\d+)"\/>/g)].map(([, row]) => Number(row)));
assert.deepEqual(points(1), [[0, 2], []]);
assert.deepEqual(points(2), [[], []]);
assert.deepEqual(points(3), [[0]]);
assert.deepEqual(points(4), [[], []]);
assert.equal(new Set(points(5)[0]).size, points(5)[0].length, 'one c:dPt per point');

// An import without OPF's tags reads the marked points as the plain line they belong to.
const back = await fromPptx(await toPptx({...deck, slides: deck.slides.slice(0, 1)}, {provenance: false}));
const chart = JSON.stringify(back);
assert.match(chart, /"type":"line"/);
assert.doesNotMatch(chart, /"highlight"/);
console.log('line-lone-points: lone values are marked in the preview and in PowerPoint');
