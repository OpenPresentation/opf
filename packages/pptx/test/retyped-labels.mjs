// Words someone typed into a shape the export draws from the content: a numbered badge, a label beside a chart. With the tags (PowerPoint)
// and without them (LibreOffice, Keynote) the words in a badge stay on the slide; a chart's label is drawn from its data, so the import says that they go.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {fromPptx, toPptx} from '../dist/index.js';
import {isListNumber, wasRetyped} from '../src/generated-text.js';

const edit = (bytes, change, {tags = true} = {}) => zipSync(Object.fromEntries(Object.entries(unzipSync(bytes)).filter(([path]) => tags || !path.startsWith('ppt/tags/')).map(([path, data]) => {
  if (!/\.(?:xml|rels)$/.test(path)) return [path, data];
  let xml = strFromU8(data);
  if (!tags) xml = xml.replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship [^>]*relationships\/tags"[^>]*\/>/g, '').replace(/<Override [^>]*\/ppt\/tags\/[^>]*\/>/g, '');
  return [path, strToU8(/^ppt\/slides\/slide\d+\.xml$/.test(path) ? change(xml) : xml)];
})));
const read = async bytes => { const notes = [], deck = await fromPptx(bytes, {onDiagnostic: note => notes.push(note)}); return {slide: deck.slides[0], notes}; };
const words = shape => [shape.text].flat().map(run => typeof run === 'string' ? run : run.text).join('');
const same = xml => xml;

// An agenda draws a numbered badge beside each entry.
const list = ['Welcome', 'The problem', 'Pilot design', 'Evidence', 'Decision'];
const agenda = await toPptx({name: 'Agenda', slides: [{title: 'Agenda', layout: 'agenda', blocks: [{list}]}]}, {catalogs: [gallery]});
const type = (badge, text) => xml => {
  const shape = new RegExp(`name="OPF steps [^"]* ${badge}"(?:(?!</p:sp>)[\\s\\S])*?<a:t>`);
  assert.match(xml, shape);
  return xml.replace(new RegExp(`(${shape.source})[^<]*`), (_, before) => before + text);
};
for (const tags of [true, false]) {
  const kept = await read(edit(agenda, same, {tags}));
  assert.equal(kept.slide.shapes, undefined, 'the badges are the drawing of the list');
  const {slide} = await read(edit(agenda, type('badge 1', '2 Moved to May'), {tags}));
  assert.equal(slide.shapes.length, 1, tags ? 'with tags' : 'without tags');
  assert.equal(words(slide.shapes[0]), '2 Moved to May');
  assert.equal(slide.shapes[0].shape.name, 'ellipse');
  const block = (slide.blocks ?? [slide])[0];
  assert.deepEqual(block.list, list, 'the list is whole');
  // Without the tags the layout is gone, so the list itself takes the numbers, also when one badge says something else.
  if (!tags) for (const own of [block, (kept.slide.blocks ?? [kept.slide])[0]]) assert.deepEqual(own.numbering, {chip: {shape: 'ellipse', fill: 'accent1'}});
}
// Badges that do not count up number nothing.
const mixed = await read(edit(agenda, type('badge 1', '7'), {tags: false}));
assert.equal((mixed.slide.blocks ?? [mixed.slide])[0].numbering, undefined);

// The names beside a stacked chart are drawn from its data.
const chart = await toPptx({name: 'Sales', slides: [{title: 'Sales', chart: {type: 'stacked-column', data: {columns: ['Quarter', 'Cloud', 'Devices'], rows: [['Q1', 4, 5], ['Q2', 5, 6], ['Q3', 6, 7]]}}}]});
const retyped = finding => finding.code === 'chart-label-retyped';
assert.equal((await read(chart)).notes.filter(retyped).length, 0);
const renamed = await read(edit(chart, xml => xml.replace(/(stack-name"(?:(?!<\/p:sp>)[\s\S])*?<a:t>)[^<]*/, '$1Cloud and more')));
assert.deepEqual(renamed.notes.filter(retyped).map(note => note.path), ['slides.0']);
assert.match(renamed.notes.find(retyped).message, /"Cloud" .* "Cloud and more"/);
assert.deepEqual(renamed.slide.chart.data.columns, ['Quarter', 'Cloud', 'Devices']);

for (const number of ['1', '01.', '(iv)', 'b)', '٣', '三', '', ' 12 ']) assert.ok(isListNumber(number), number);
for (const text of ['Added', '1 Added', '1\nMoved to May', 'Q1 plan']) assert.ok(!isListNumber(text), text);
assert.ok(!wasRetyped(' 3\n', '3') && !wasRetyped('', '3') && !wasRetyped('\u200e3', '3') && wasRetyped('4', '3'));
console.log('retyped labels: ok');
