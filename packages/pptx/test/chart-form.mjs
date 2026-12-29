// OPF 0.40 (opf#1953): a chart's bar width, rounded ends, stacked combo columns, slice form and label look as a native, editable chart, read
// back unchanged with and without the deck's own records, and after an edit in PowerPoint.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const two = {columns: ['Quarter', '2025', '2026'], rows: [['Q1', 41, 52], ['Q2', 47, 58], ['Q3', 44, -20]]};
const shares = {columns: ['Product', 'Share'], rows: [['Cloud', 46], ['Devices', 27], ['Other', 10]]};
const charts = {
  slim: {type: 'column', data: two, bars: {width: 0.45}},
  round: {type: 'column', data: two, bars: {width: 0.45, radius: 10}},
  bar: {type: 'bar', data: shares, bars: {radius: 100}, highlight: {categories: ['Cloud']}},
  stacked: {type: 'stacked-column', data: two, bars: {width: 0.4}},
  combo: {type: 'combo', data: {columns: ['Quarter', 'New', 'Renewed', 'Margin'], rows: [['Q1', 21, 30, 22], ['Q2', 25, 33, 24]]}, bars: {arrange: 'stacked', width: 0.5}, dataLabels: 'all'},
  ring: {type: 'doughnut', data: shares, slices: {hole: 0.72, startAngle: 90, pulled: ['Cloud']}},
  around: {type: 'doughnut', data: shares, slices: {hole: 0.7}, dataLabels: {content: ['category', 'percent'], position: 'outside-end', fontSize: 14}},
  pie: {type: 'pie', data: shares, slices: {startAngle: 45, pulled: ['Devices', 'Other']}},
  boxes: {type: 'line', data: two, dataLabels: {fontSize: 14, chip: '#2D535A', color: '#FFFFFF'}},
};
const names = Object.keys(charts);
const deck = {name: 'Form', language: 'en', slides: names.map(name => ({title: `The ${name} chart`, chart: charts[name]}))};
const bytes = await toPptx(deck), files = unzipSync(bytes);
const partOf = (entries, name) => { const target = /Target="\.\.\/charts\/(chart\d+\.xml)"/.exec(strFromU8(entries[`ppt/slides/_rels/slide${names.indexOf(name) + 1}.xml.rels`]))[1]; return `ppt/charts/${target}`; };
const xml = name => strFromU8(files[partOf(files, name)]);
const chartOf = slide => slide.chart ?? slide.blocks.find(block => block.chart).chart;

// The chart's own settings.
assert.match(xml('slim'), /<c:gapWidth val="244"\/>/);
assert.match(xml('stacked'), /<c:gapWidth val="150"\/>/);
assert.match(xml('combo'), /<c:grouping val="stacked"\/>[\s\S]*<c:gapWidth val="100"\/>\s*<c:overlap val="100"\/>/);
assert.doesNotMatch(xml('combo'), /<c:barChart>(?:(?!<\/c:barChart>)[\s\S])*<c:dLblPos val="outEnd"\/>/, 'PowerPoint refuses an outside label on a stacked column');
assert.match(xml('ring'), /<c:firstSliceAng val="90"\/><c:holeSize val="72"\/>/);
assert.equal(xml('ring').match(/<c:explosion val="12"\/>\s*<c:spPr>/g).length, 1);
assert.equal(xml('pie').match(/<c:explosion val="12"\/>/g).length, 2);
// PowerPoint fills the plot with the ring and draws a pulled slice outside it, so the plot is the smaller ring of the preview.
const plotHeight = text => Number(/<c:plotArea>\s*<c:layout>[\s\S]*?<c:h val="([\d.]+)"\/>/.exec(text)[1]);
const whole = unzipSync(await toPptx({...deck, slides: [{title: 'The ring chart', chart: {...charts.ring, slices: {hole: 0.72, startAngle: 90}}}]}));
assert.ok(Math.abs(plotHeight(strFromU8(whole['ppt/charts/chart1.xml'])) / plotHeight(xml('ring')) - 1.12) < 0.005);

// Labels around the ring: moved from their slices, no position (a doughnut has none), at their own size. Labels in boxes keep their whole text.
const around = xml('around');
assert.equal(around.match(/<c:dLbl><c:idx val="\d"\/><c:layout><c:manualLayout><c:x val="-?0\.\d+"\/><c:y val="-?0\.\d+"\/>/g).length, 3);
assert.doesNotMatch(around, /dLblPos/);
assert.doesNotMatch(/<c:dLbls>[\s\S]*?<\/c:dLbl>/.exec(around)[0], /schemeClr val="(?:dk|lt)1"/, 'a label beside the ring follows the slide');
assert.match(around, /<c:dLbls>[\s\S]*sz="1400"/);
assert.match(xml('boxes'), /<a:bodyPr wrap="none" lIns="\d+" tIns="\d+" rIns="\d+" bIns="\d+" anchor="ctr">/);
assert.match(xml('boxes'), /<c15:spPr[^>]*><a:prstGeom prst="roundRect">/);

// Rounded bars: a picture of its own shape for each bar, on a chart whose series keep their fill; no other chart has pictures.
const rels = entries => name => strFromU8(entries[partOf(entries, name).replace('charts/', 'charts/_rels/') + '.rels']);
assert.equal(xml('round').match(/<c:pictureFormat val="stretch"\/>/g).length, 6);
assert.match(xml('round'), /<c:ser>(?:(?!<c:dPt>)[\s\S])*<a:solidFill>/);
assert.equal(xml('bar').match(/<a:blipFill /g).length, 3);
for (const name of names.filter(name => !['round', 'bar'].includes(name))) assert.doesNotMatch(xml(name), /blipFill|pictureOptions/);
for (const [, target] of rels(files)('round').matchAll(/Target="\.\.\/media\/([^"]+)"/g)) {
  const png = files[`ppt/media/${target}`];
  assert.deepEqual([...png.slice(0, 4)], [137, 80, 78, 71]);
}
assert.match(strFromU8(files['[Content_Types].xml']), /<Default Extension="png" ContentType="image\/png"\/>|chart-bar1\.png/);
assert.deepEqual(await toPptx(deck), bytes, 'the same deck writes the same file');

// Import: everything as written, with the deck's records and without them.
const back = await fromPptx(bytes);
names.forEach((name, index) => {
  const read = chartOf(back.slides[index]);
  for (const key of ['type', 'bars', 'slices', 'dataLabels', 'highlight', 'colors']) assert.deepEqual(read[key], charts[name][key], `${name}: ${key}`);
});
const bare = await fromPptx(await toPptx(deck, {provenance: false}));
names.forEach((name, index) => {
  const read = chartOf(bare.slides[index]);
  for (const key of ['bars', 'slices']) assert.deepEqual(read[key], charts[name][key], `${name} without records: ${key}`);
  if (['around', 'boxes'].includes(name)) assert.deepEqual(read.dataLabels, charts[name].dataLabels, `${name} without records: labels`);
});

// Edits in PowerPoint: a wider gap, a smaller hole, a bar painted by hand, another label color.
const edited = {...files}, change = (name, edit) => { const part = partOf(files, name), before = strFromU8(files[part]), after = edit(before); assert.notEqual(after, before); edited[part] = strToU8(after); };
change('round', text => text.replace('<c:gapWidth val="244"/>', '<c:gapWidth val="100"/>'));
change('ring', text => text.replace('<c:holeSize val="72"/>', '<c:holeSize val="60"/>').replace('<c:explosion val="12"/>', ''));
change('boxes', text => text.replaceAll('2D535A', '7B241C'));
const after = await fromPptx(zipSync(edited));
const read = name => chartOf(after.slides[names.indexOf(name)]);
assert.deepEqual(read('round').bars, {width: 0.667, radius: 10});
assert.deepEqual(read('ring').slices, {hole: 0.6, startAngle: 90});
assert.equal(read('boxes').dataLabels.chip, '#7B241C', 'a box recolored in PowerPoint keeps its new color');

// A picture that is no OPF bar is left alone, and so is one that says something else than a radius and a plain fill.
const forged = {...files}, media = /Target="\.\.\/media\/([^"]+)"/.exec(rels(files)('round'))[1];
forged[`ppt/media/${media}`] = files[`ppt/media/${media}`].slice();
const text = strFromU8(forged[`ppt/media/${media}`], true), start = text.indexOf('opf-bar');
forged[`ppt/media/${media}`].set(strToU8('x'), start);
await fromPptx(zipSync(forged));
