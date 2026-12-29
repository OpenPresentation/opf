// OPF 0.40 (opf#1955): `quadrants` and `comparisons` as shapes in one group with the native chart, read back unchanged with the deck's own records,
// read from the shapes without them, and after edits in PowerPoint.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const ideas = {columns: ['Idea', 'Effort', 'Value', 'Size'], rows: [['Search', 24, 78, 60], ['Export', 38, 62, 45], ['Sign-on', 72, 88, 45], ['Dark mode', 18, 34, 25]]};
const mapping = {category: 'Idea', x: 'Effort', series: ['Value'], size: 'Size'}, names = ['Quick wins', 'Big bets', 'Fill-ins', 'Time sinks'];
const years = {columns: ['Year', 'Revenue'], rows: [['2022', 32], ['2023', 38], ['2024', 44], ['2025', 52]]};
const two = {columns: ['Quarter', 'Plan', 'Actual'], rows: [['Q1', 40, 44], ['Q2', 52, 49], ['Q3', 60, 66], ['Q4', 72, 70]]};
const charts = {
  four: {type: 'bubble', data: ideas, mapping, quadrants: {x: 30, y: 70, names}},
  middle: {type: 'scatter', data: {columns: ['X', 'Y'], rows: [[10, -4], [22, 6], [48, 3]]}, quadrants: {}},
  grown: {type: 'column', data: years, comparisons: [{from: '2022', to: '2025'}]},
  many: {type: 'column', data: two, comparisons: [{from: 'Q1', to: 'Q4', series: 'Actual', as: 'difference'}, {from: 'Q2', to: 'Q1', label: 'Down & out'}]},
  stack: {type: 'stacked-column', data: two, comparisons: [{from: 'Q1', to: 'Q3'}]},
  zero: {type: 'scatter', data: {columns: ['X', 'Y'], rows: [[10, -4], [22, 6], [48, 3]]}, quadrants: {x: 33, y: 0}},
};
const keys = Object.keys(charts), slide = key => `ppt/slides/slide${keys.indexOf(key) + 1}.xml`;
const deck = {name: 'Overlays', language: 'en', slides: keys.map(key => ({title: `The ${key} chart`, chart: charts[key]}))};
const bytes = await toPptx(deck), files = unzipSync(bytes), xml = key => strFromU8(files[slide(key)]);
const chartOf = part => part.chart ?? part.blocks.find(block => block.chart).chart;

// One group: the quadrants behind the chart, the brackets before it, and a frame that may be in a group.
const members = key => { const group = /<p:grpSp>[\s\S]*<\/p:grpSp>/.exec(xml(key))[0]; return [...group.matchAll(/<p:cNvPr\b[^>]*\bname="([^"]*)"/g)].map(match => match[1].replace(/^OPF chart \d+ ?/, '')); };
assert.deepEqual(members('four'), ['group', 'quadrant x', 'quadrant y', 'quadrant name 1', 'quadrant name 2', 'quadrant name 3', 'quadrant name 4', '']);
// A line on a gridline or an axis line stands before the chart, which would draw its paler line over it.
assert.deepEqual(members('zero'), ['group', 'quadrant x', '', 'quadrant y']);
assert.deepEqual(members('grown'), ['group', '', 'comparison 1 bracket', 'comparison 1 label']);
for (const key of keys) assert.doesNotMatch(xml(key), /graphicFrameLocks noGrp="1"/);
assert.match(xml('grown'), /descr="Change from 2022 to 2025: \+63%"/);
assert.match(xml('grown'), /<a:tailEnd type="triangle"\/>/);
assert.match(xml('grown'), /prst="roundRect"[\s\S]*<a:t>\+63%<\/a:t>/);

// The deck's own records return what was written.
for (const [index, part] of (await fromPptx(bytes)).slides.entries()) assert.deepEqual(chartOf(part), charts[keys[index]], keys[index]);

// Without them, the shapes say it.
const bare = async (options = {}) => (await fromPptx(await toPptx(deck, {provenance: false}), options)).slides.map(chartOf);
const read = await bare();
for (const [index, key] of keys.entries()) assert.deepEqual([read[index].quadrants, read[index].comparisons], [charts[key].quadrants, charts[key].comparisons], key);

// Edits in PowerPoint: a line moved, a name typed over, a label typed over, a bracket deleted, a group moved and made smaller.
const edited = async (change, options) => {
  const entries = unzipSync(options ? await toPptx(deck, options) : bytes);
  for (const [key, edit] of Object.entries(change)) { const before = strFromU8(entries[slide(key)]), after = edit(before); assert.notEqual(after, before, key); entries[slide(key)] = strToU8(after); }
  return (await fromPptx(zipSync(entries))).slides.map(chartOf);
};
const shape = (text, name, edit) => text.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, part => part.includes(`${name}"`) ? edit(part) : part);
for (const options of [undefined, {provenance: false}]) {
  const [four, middle, grown, many, stack] = await edited({
    four: text => shape(shape(text, 'quadrant x', part => part.replace(/<a:off x="(\d+)"/, (_, x) => `<a:off x="${Number(x) + 1286900}"`)), 'quadrant name 2', part => part.replace('Big bets', 'Big &amp; bold')),
    middle: text => text.replace(/<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/><a:chOff/, (_, x, y, cx, cy) => `<a:off x="${Number(x) + 90000}" y="${y}"/><a:ext cx="${Math.round(cx / 2)}" cy="${Math.round(cy / 2)}"/><a:chOff`),
    grown: text => shape(text, 'comparison 1 label', part => part.replace('+63%', 'Up by half')),
    many: text => shape(shape(text, 'comparison 1 bracket', () => ''), 'comparison 1 label', () => ''),
    stack: text => shape(text, 'comparison 1 bracket', part => part.replace(/ descr="[^"]*"/, '')),
  }, options);
  assert.deepEqual(four.quadrants, {y: 70, names: ['Quick wins', 'Big & bold', 'Fill-ins', 'Time sinks']}, 'the middle needs no number');
  assert.deepEqual(middle.quadrants, {});
  assert.deepEqual(grown.comparisons, [{from: '2022', to: '2025', label: 'Up by half'}]);
  assert.deepEqual(many.comparisons, [{from: 'Q2', to: 'Q1', label: 'Down & out'}]);
  assert.deepEqual(stack.comparisons, [{from: 'Q1', to: 'Q3'}], 'a bracket that says nothing is read from where it stands');
}
// A chart taken out of its group has none, and no other shape goes missing.
const alone = await edited({grown: text => shape(shape(text, 'comparison 1 bracket', () => ''), 'comparison 1 label', () => '')});
assert.equal(alone[2].comparisons, undefined);
console.log('Chart overlays passed: one group with the native chart, and quadrants and comparisons read back, with and without records and after edits.');
