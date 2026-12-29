// OPF 0.40 (opf#1955): a radial bar chart as a native doughnut chart of one ring per category with its labels beside it in one group, read back unchanged
// with and without the deck's own records, and after an edit in PowerPoint.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const trained = {columns: ['Team', {name: 'Trained', format: '0%'}], rows: [['Support', 0.92], ['Sales & more', 0.76], ['Product', 0.58], ['Finance', 0.41]]};
const charts = {
  plain: {type: 'radial-bar', data: trained},
  lit: {type: 'radial-bar', data: trained, highlight: {categories: ['Support']}},
  colors: {type: 'radial-bar', data: trained, colorBy: 'category'},
  gaps: {type: 'radial-bar', data: {columns: ['Site', 'Change'], rows: [['North', 12], ['South', -3], ['West', null], ['East', 0]]}},
  names: {type: 'radial-bar', data: {columns: ['Goal', 'Done'], rows: [['Raised', 64]]}, dataLabels: 'none'},
};
const names = Object.keys(charts), deck = {name: 'Rings', language: 'en', slides: names.map(name => ({title: `The ${name} chart`, chart: charts[name]}))};
const bytes = await toPptx(deck), files = unzipSync(bytes);
const partOf = name => `ppt/charts/${/Target="\.\.\/charts\/(chart\d+\.xml)"/.exec(strFromU8(files[`ppt/slides/_rels/slide${names.indexOf(name) + 1}.xml.rels`]))[1]}`;
const xml = name => strFromU8(files[partOf(name)]), slide = name => strFromU8(files[`ppt/slides/slide${names.indexOf(name) + 1}.xml`]);
const chartOf = entry => entry.chart ?? entry.blocks.find(block => block.chart).chart;
const count = (text, pattern) => (text.match(pattern) ?? []).length;
const rings = name => xml(name).match(/<c:ser>[\s\S]*?<\/c:ser>/g);
const numbers = ring => [...ring.match(/<c:val>[\s\S]*<\/c:val>/)[0].matchAll(/<c:pt idx="(\d)"><c:v>([^<]*)/g)].map(match => [Number(match[1]), Number(match[2])]);

// One ring per category, the last one innermost: the value, the rest, and an unfilled third of the full value.
for (const name of names) {
  assert.equal(count(xml(name), /<c:doughnutChart>/g), 1, name);
  assert.doesNotMatch(xml(name), /<c:barChart>|<c:catAx>|<c:valAx>|<c:legend>/, name);
  assert.equal(rings(name).length, charts[name].data.rows.length, name);
  for (const ring of rings(name)) assert.match(ring, /<c:dPt><c:idx val="[12]"\/><c:bubble3D val="0"\/><c:spPr><a:noFill\/>/);
}
assert.match(rings('plain')[0], /<c:v>Finance<\/c:v>/);
assert.match(rings('plain')[0], /<c:f>Sheet1!\$B\$5:\$D\$5<\/c:f>/);
const [value, rest, quarter] = numbers(rings('plain')[0]).map(([, number]) => number);
assert.equal(value, 0.41); assert.ok(Math.abs(value + rest - 1) < 1e-9 && Math.abs(quarter - 1 / 3) < 1e-9);
assert.match(xml('colors'), /<c:varyColors val="1"\/>/);
// A value below zero draws no bar (a doughnut would draw its size); a gap is an empty first point.
assert.match(rings('gaps')[2], /<c:f>Sheet1!\$C\$3:\$D\$3<\/c:f>/);
assert.deepEqual(numbers(rings('gaps')[1]).map(([index]) => index), [1, 2]);

// The workbook fills a ring anew when its value is edited.
const relations = strFromU8(files[partOf('plain').replace('charts/', 'charts/_rels/') + '.rels']), book = unzipSync(files[`ppt/embeddings/${/embeddings\/([^"]+)"/.exec(relations)[1]}`]), sheet = strFromU8(book['xl/worksheets/sheet1.xml']);
assert.match(sheet, /<c r="C2"[^>]*><f>1-MIN\(1,MAX\(0,B2\)\)<\/f><v>/);
assert.match(sheet, /<c r="D5"[^>]*><f>1\/3<\/f><v>/);
assert.doesNotMatch(sheet, /<c r="B\d"[^>]*><f>/);

// The labels stand with the chart in one group, the highlighted one bold.
assert.match(slide('lit'), /<p:grpSp><p:nvGrpSpPr><p:cNvPr id="\d+" name="OPF chart \d+ group"\/>/);
const labels = name => (slide(name).match(/<p:sp>[\s\S]*?<\/p:sp>/g) ?? []).filter(shape => /name="OPF chart \d+ ring \d+ label"/.test(shape));
assert.deepEqual(labels('lit').map(shape => [/<a:t>([^<]*)/.exec(shape)[1], /\bb="1"/.test(shape)]), [['Support  92%', true], ['Sales &amp; more  76%', false], ['Product  58%', false], ['Finance  41%', false]]);
assert.deepEqual(await toPptx(deck), bytes, 'the same deck writes the same file');

// Import, with the deck's records and without them (a highlight is then colors of single rings).
const back = await fromPptx(bytes), bare = await fromPptx(await toPptx(deck, {provenance: false}));
names.forEach((name, index) => {
  assert.deepEqual(chartOf(back.slides[index]), charts[name], name);
  assert.equal(back.slides[index].blocks?.length ?? 1, 1, 'the labels are no text of their own');
  const {highlight: _highlight, ...own} = charts[name], {highlight: _read, colors: _colors, ...found} = chartOf(bare.slides[index]);
  assert.deepEqual(found, own, `${name} without records`);
});

// Edits in PowerPoint: a value typed in the data, which the formula follows, and a renamed category.
const edited = xml('plain').replace('<c:v>0.41</c:v>', '<c:v>0.6</c:v>').replace(/<c:v>0\.59<\/c:v>/, '<c:v>0.4</c:v>').replace('<c:v>Finance</c:v>', '<c:v>Money</c:v>');
const read = chartOf((await fromPptx(zipSync({...files, [partOf('plain')]: strToU8(edited)}))).slides[0]);
assert.equal(read.type, 'radial-bar');
assert.deepEqual(read.data.rows, [...trained.rows.slice(0, 3), ['Money', 0.6]]);
assert.equal(read.dataLabels, undefined);

// An ordinary doughnut chart with several rings stays one.
const plainRings = {type: 'doughnut', data: {columns: ['Part', 'A', 'B'], rows: [['x', 3], ['y', 1], ['z', 2]].map(([name, n]) => [name, n, n + 1])}};
assert.equal(chartOf((await fromPptx(await toPptx({name: 'D', slides: [{title: 'T', chart: plainRings}]}, {provenance: false}))).slides[0]).type, 'doughnut');
console.log('Radial bar chart passed: native rings, workbook formulas, labels in one group, import with and without records, edits.');
