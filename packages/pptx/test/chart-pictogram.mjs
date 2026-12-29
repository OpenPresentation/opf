// OPF 0.40 (opf#1953): a pictogram chart as a native, editable bar chart whose bars are filled with stacked pictures of the icon, read back unchanged
// with and without the deck's own records, and after an edit in PowerPoint.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets} from '@openpresentation/gallery/icon-sets';
import {fromPptx, toPptx} from '../dist/index.js';

const data = {columns: ['Team', 'People'], rows: [['Design', 9], ['Engineering', 7], ['Sales', 5.5], ['Support', 3]]};
const charts = {
  full: {type: 'pictogram', data, pictogram: {icon: 'lucide:user', total: 10}},
  large: {type: 'pictogram', data: {columns: ['Line', 'Riders'], rows: [['Red', 4500000], ['Blue', 3250000]]}, pictogram: {icon: 'lucide:train-front', per: 1000000}},
  circles: {type: 'pictogram', data},
  rows: {type: 'pictogram', data, colorBy: 'category', pictogram: {total: 10}, dataLabels: 'none'},
  one: {type: 'pictogram', data, pictogram: {total: 10}, highlight: {categories: ['Support']}},
  boxes: {type: 'pictogram', data, pictogram: {icon: 'lucide:star', total: 10}, dataLabels: {fontSize: 24, color: '#FFFFFF', chip: '#2D535A'}},
};
const names = Object.keys(charts), catalogs = [gallery, galleryIconSets()];
const deck = {name: 'Icons', language: 'en', slides: names.map(name => ({title: `The ${name} chart`, chart: charts[name]}))};
const bytes = await toPptx(deck, {catalogs}), files = unzipSync(bytes);
const partOf = (entries, name) => { const target = /Target="\.\.\/charts\/(chart\d+\.xml)"/.exec(strFromU8(entries[`ppt/slides/_rels/slide${names.indexOf(name) + 1}.xml.rels`]))[1]; return `ppt/charts/${target}`; };
const xml = name => strFromU8(files[partOf(files, name)]);
const chartOf = slide => slide.chart ?? slide.blocks.find(block => block.chart).chart;
const count = (text, pattern) => (text.match(pattern) ?? []).length;

// One horizontal bar chart, its bars as thick as an icon is long, one stacked picture per unit; the full row is a second series behind the first.
for (const name of names) {
  const text = xml(name), total = charts[name].pictogram?.total !== undefined;
  assert.match(text, /<c:barDir val="bar"\/><c:grouping val="clustered"\/>/, name);
  assert.equal(count(text, /<c:ser>/g), total ? 2 : 1, `${name}: series`);
  assert.equal(count(text, /<c:pictureFormat val="stackScale"\/>/g), count(text, /<a:blipFill /g), `${name}: every picture is stacked`);
  assert.match(text, new RegExp(`<c:pictureStackUnit val="${charts[name].pictogram?.per ?? 1}"/>`), `${name}: unit`);
  assert.match(text, /<c:overlap val="100"\/>/);
  assert.doesNotMatch(text, /<c:legend>|<c:majorGridlines/, `${name}: no legend or gridlines`);
}
assert.match(xml('full'), /<c:ser>(?:(?!<\/c:ser>)[\s\S])*<c:order val="0"\/>(?:(?!<\/c:ser>)[\s\S])*Sheet1!\$C\$2:\$C\$5/, 'the full row is drawn first, behind the values');
assert.equal(count(xml('rows'), /<c:dPt>/g), 4);
assert.match(xml('rows'), /<c:varyColors val="1"\/>/);
assert.doesNotMatch(xml('rows'), /<c:showVal val="1"\/>/);
// The values stand after the full row: each is moved from the end of its own bar, the shortest the most.
const shifts = [...xml('full').matchAll(/<c:dLbl><c:idx val="\d"\/><c:layout><c:manualLayout><c:x val="(-?[\d.]+)"\/>/g)].map(match => Number(match[1]));
assert.equal(shifts.length, 4);
assert.ok(shifts[0] < shifts[1] && shifts[1] < shifts[2] && shifts[2] < shifts[3], String(shifts));
assert.equal(count(xml('circles'), /<c:manualLayout><c:x val="-?[\d.]+"\/><c:y val="0"\/>/g), 0);
assert.deepEqual(await toPptx(deck, {catalogs}), bytes, 'the same deck writes the same file');

// Right to left the rows start at the right.
const mirrored = unzipSync(await toPptx({...deck, language: 'ar', slides: [deck.slides[0]]}, {catalogs}));
assert.match(strFromU8(mirrored['ppt/charts/chart1.xml']), /<c:valAx>[\s\S]*?<c:orientation val="maxMin"\/>/);

// Import: the chart as written, with the deck's records and without them (a highlight is then colors of single bars, which a chart of rows has no key for).
const read = async (file, index) => chartOf((await fromPptx(file)).slides[index]);
const back = await fromPptx(bytes), bare = await fromPptx(await toPptx(deck, {catalogs, provenance: false}));
names.forEach((name, index) => {
  assert.deepEqual(chartOf(back.slides[index]), charts[name], name);
  const {highlight: _highlight, ...own} = charts[name], {highlight: _read, colors: _colors, ...found} = chartOf(bare.slides[index]);
  assert.deepEqual(found, own, `${name} without records`);
});

// Edits in PowerPoint: a value typed in the data, and the values switched off. The rows keep their icon.
const edited = {...files}, change = (name, edit) => { const part = partOf(files, name), before = strFromU8(files[part]), after = edit(before); assert.notEqual(after, before); edited[part] = strToU8(after); };
change('circles', text => text.replace('<c:v>5.5</c:v>', '<c:v>8</c:v>'));
change('full', text => text.replaceAll('<c:showVal val="1"/>', '<c:showVal val="0"/>'));
const file = zipSync(edited);
assert.equal((await read(file, names.indexOf('circles'))).data.rows[2][1], 8);
const hidden = await read(file, names.indexOf('full'));
assert.equal(hidden.dataLabels, 'none');
assert.deepEqual(hidden.pictogram, charts.full.pictogram);

// A picture that is no icon of ours is left alone.
const media = /Target="\.\.\/media\/([^"]+)"/.exec(strFromU8(files[partOf(files, 'full').replace('charts/', 'charts/_rels/') + '.rels']))[1];
const forged = files[`ppt/media/${media}`].slice(); forged.set(strToU8('x'), strFromU8(forged, true).indexOf('opf-bar'));
await fromPptx(zipSync({...files, [`ppt/media/${media}`]: forged}));
console.log('Pictogram chart passed: native bars of stacked icons, the full row behind them, moved values, right to left, import with and without records, edits.');
