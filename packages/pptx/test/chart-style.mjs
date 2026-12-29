// OPF 0.40 (opf#1953): the look of a chart's axes and of its single series as a native, editable chart, read back unchanged with the deck's own
// records, read from the chart itself without them, and after an edit in PowerPoint.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const two = {columns: ['Quarter', 'Plan', 'Actual'], rows: [['Q1', 40, 44], ['Q2', 52, 49], ['Q3', 60, 66], ['Q4', 72, 70]]};
// Too many columns for a small chart, which has no value axis of its own accord.
const many = {columns: ['Month', 'Plan', 'Actual'], rows: Array.from({length: 12}, (_, index) => [`M${index + 1}`, 40 + index, 38 + index * 1.3])};
const points = {columns: ['Price', 'Score', 'Other'], rows: [[10, 4, 3], [20, 6, 5], [35, 5, 8]]};
const charts = {
  quiet: {type: 'column', data: many, axes: {value: {gridlines: 'none', labels: 'none'}}},
  dotted: {type: 'column', data: two, axes: {value: {gridlines: {color: '#3366CC', width: 2, dash: 'dot'}, step: 25}, category: {gridlines: 'dash', labels: {fontSize: 18, color: '#7B241C'}}}},
  forecast: {type: 'line', data: two, series: [{name: 'Actual', stroke: {width: 6}, forecastFrom: 'Q3', marker: {shape: 'diamond', size: 12, fill: '#FFFFFF'}}, {name: 'Plan', stroke: {color: '#888888', dash: 'dash'}, marker: 'none'}]},
  smooth: {type: 'line', data: two, series: [{name: 'Actual', curve: 'smooth', dataLabels: {fontSize: 16, color: '#7B241C'}}], dataLabels: 'none'},
  outline: {type: 'column', data: two, series: [{name: 'Plan', fill: 'none', stroke: {color: '#888888', width: 3}}, {name: 'Actual', forecastFrom: 'Q4', fill: '#2D535A'}]},
  area: {type: 'area', data: two, series: [{name: 'Actual', opacity: 0.4, stroke: {color: '#2D535A', width: 4}}]},
  combo: {type: 'combo', data: two, series: [{name: 'Actual', stroke: {dash: 'dot'}, marker: 'square'}, {name: 'Plan', opacity: 0.5}], axes: {value: {step: 20}}},
  scatter: {type: 'scatter', data: points, series: [{name: 'Other', marker: {shape: 'square', size: 14}}], axes: {category: {step: 10, gridlines: 'solid'}}},
};
const names = Object.keys(charts);
const deck = {name: 'Style', language: 'en', slides: names.map(name => ({title: `The ${name} chart`, chart: charts[name]}))};
const bytes = await toPptx(deck), files = unzipSync(bytes);
const partOf = (entries, name) => `ppt/charts/${/Target="\.\.\/charts\/(chart\d+\.xml)"/.exec(strFromU8(entries[`ppt/slides/_rels/slide${names.indexOf(name) + 1}.xml.rels`]))[1]}`;
const xml = name => strFromU8(files[partOf(files, name)]);
const part = (text, tag) => new RegExp(`<c:${tag}\\b[^>]*>[\\s\\S]*?</c:${tag}>`).exec(text)?.[0];
const series = (name, label) => [...xml(name).matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map(match => match[0]).find(text => text.includes(`<c:v>${label}</c:v>`));
const chartOf = slide => slide.chart ?? slide.blocks.find(block => block.chart).chart;

// The axes.
assert.doesNotMatch(part(xml('quiet'), 'valAx'), /majorGridlines/);
assert.match(part(xml('quiet'), 'valAx'), /<c:tickLblPos val="none"\/>/);
assert.match(part(xml('dotted'), 'valAx'), /<c:majorGridlines>[\s\S]*?<a:ln w="19050"[^>]*>[\s\S]*?3366CC[\s\S]*?<a:prstDash val="dot"\/>[\s\S]*<c:majorUnit val="25"\/>/);
assert.match(part(xml('dotted'), 'catAx'), /<c:majorGridlines>[\s\S]*?<a:prstDash val="dash"\/>/);
assert.match(part(xml('dotted'), 'catAx'), /sz="1800"[\s\S]*?7B241C/);
// The series: lines, a forecast as points of their own, markers, smooth curves, outlines and see-through fills.
assert.match(series('forecast', 'Actual'), /<c:marker><c:symbol val="diamond"\/><c:size val="12"\/>/);
assert.equal(series('forecast', 'Actual').match(/<c:dPt>/g).length, 2, 'the line to Q3 and the line to Q4');
assert.match(series('forecast', 'Plan'), /888888[\s\S]*?<a:prstDash val="dash"\/>[\s\S]*?<c:symbol val="none"\/>/);
assert.match(series('smooth', 'Actual'), /<c:smooth val="1"\/>/);
assert.doesNotMatch(series('smooth', 'Plan'), /<c:smooth val="1"\/>/);
assert.equal(series('smooth', 'Plan').match(/<c:delete val="1"\/>/g).length, 4, 'only the other series has labels');
assert.match(series('smooth', 'Actual'), /sz="1600"[\s\S]*<c:showVal val="1"\/>/);
assert.match(series('outline', 'Plan'), /<c:spPr><a:noFill\/><a:ln w="28575"[^>]*>[\s\S]*?888888/);
assert.equal(series('outline', 'Actual').match(/<c:dPt>/g).length, 1);
assert.match(series('area', 'Actual'), /<a:alpha val="40000"\/>/);
assert.match(series('combo', 'Actual'), /<a:prstDash val="dot"\/>[\s\S]*<c:symbol val="square"\/>/);
// Schema order inside a series: PowerPoint repairs a file that breaks it.
const order = ['c:idx', 'c:order', 'c:tx', 'c:spPr', 'c:invertIfNegative', 'c:marker', 'c:dPt', 'c:dLbls', 'c:cat', 'c:xVal', 'c:val', 'c:yVal', 'c:smooth'];
for (const name of names) for (const [text] of xml(name).matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)) {
  let rest = text.replace(/^<c:ser>|<\/c:ser>$/g, ''), last = -1;
  for (let found; (found = /^\s*<(c:\w+)\b[^>]*?(?:\/>|>)/.exec(rest));) {
    const place = order.indexOf(found[1]);
    if (place >= 0) { assert.ok(place >= last, `${name}: ${found[1]} is in its place`); last = place; }
    rest = found[0].endsWith('/>') ? rest.slice(found[0].length) : rest.slice(rest.indexOf(`</${found[1]}>`) + found[1].length + 3);
  }
}
assert.deepEqual(await toPptx(deck), bytes, 'the same deck writes the same file');

// Import: everything as written with the deck's records.
const back = await fromPptx(bytes);
names.forEach((name, index) => { for (const key of ['type', 'axes', 'series', 'dataLabels', 'colors']) assert.deepEqual(chartOf(back.slides[index])[key], charts[name][key], `${name}: ${key}`); });
// Without them: what the chart says beyond doubt.
const bare = await fromPptx(await toPptx(deck, {provenance: false})), plain = name => chartOf(bare.slides[names.indexOf(name)]), entry = (name, label) => plain(name).series?.find(one => one.name === label);
assert.equal(plain('quiet').axes.value.gridlines, 'none');
assert.equal(plain('quiet').axes.value.labels, 'none');
assert.equal(entry('smooth', 'Actual').curve, 'smooth');
assert.equal(entry('forecast', 'Actual').forecastFrom, 'Q3');
assert.equal(entry('outline', 'Plan').fill, 'none');
assert.equal(entry('outline', 'Actual').forecastFrom, 'Q4');

// Edits in PowerPoint: the smooth line made straight, and other gridlines; the untouched charts keep all of theirs.
const edited = {...files}, change = (name, edit) => { const path = partOf(files, name), before = strFromU8(files[path]), after = edit(before); assert.notEqual(after, before); edited[path] = strToU8(after); };
change('smooth', text => text.replaceAll('<c:smooth val="1"/>', '<c:smooth val="0"/>'));
change('dotted', text => text.replace('<a:prstDash val="dot"/>', '<a:prstDash val="lgDash"/>'));
const after = await fromPptx(zipSync(edited)), read = name => chartOf(after.slides[names.indexOf(name)]);
assert.ok(!read('smooth').series?.some(one => one.curve === 'smooth'));
const lines = read('dotted').axes.value.gridlines;
assert.equal(lines?.dash ?? lines, 'longDash');
assert.deepEqual(read('forecast').series, charts.forecast.series);

console.log('Chart style passed: native axes, gridlines, lines, forecasts, markers and fills, the way back with and without records, and edits in PowerPoint.');
