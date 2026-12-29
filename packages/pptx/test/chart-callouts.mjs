// OPF 0.40 (opf#1955): a shape at a point of a chart is in one group with it in PowerPoint, so it moves with the chart, and comes back as it was written.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';

const data = {columns: ['Quarter', 'Sales'], rows: [['Q1', 20], ['Q2', 28], ['Q3', 24], ['Q4', 41]]};
const callout = {shape: {name: 'rectangle', fill: 'accent2'}, text: 'New store', at: {block: 'sales', point: 'Q4', series: 'Sales', edge: 'end', offset: 30, widthPx: 160, heightPx: 40}};
const ring = {shape: {name: 'ellipse', fill: 'none', stroke: {color: 'accent2', width: 3}}, at: {block: 'sales', point: 'Q2', series: 'Sales', edge: 'end', widthPx: 40, heightPx: 40}};
const loose = {shape: {name: 'rectangle', fill: 'accent3'}, text: 'Draft', x: 0.02, y: 0.02, width: 0.1, height: 0.05};
const chart = {type: 'column', data}, block = own => ({id: 'sales', chart: {...chart, ...own}});
const deck = {name: 'Callouts', language: 'en', slides: [
  {title: 'Two callouts', blocks: [block()], shapes: [callout, ring, loose]},
  {title: 'Beside a change', blocks: [block({comparisons: [{from: 'Q1', to: 'Q3'}]})], shapes: [callout]},
  {title: 'Something between', blocks: [block()], shapes: [{...loose, x: 0.7, y: 0, width: 0.3, height: 1, shape: {name: 'rectangle', fill: 'none', stroke: {color: 'accent1', width: 1}}}, callout]},
  {title: 'Behind the chart', blocks: [block()], shapes: [{...callout, layer: 'back'}]},
]};
deck.slides.forEach((slide, index) => {
  slide.blocks[0].id = `sales${index}`;
  slide.shapes = slide.shapes.map(shape => shape.at ? {...shape, at: {...shape.at, block: `sales${index}`}} : shape);
});
const bytes = await toPptx(deck), files = unzipSync(bytes), slide = number => strFromU8(files[`ppt/slides/slide${number}.xml`]);
const members = xml => { const inner = /<p:grpSp>([\s\S]*)<\/p:grpSp>/.exec(xml)?.[1] ?? ''; return [...inner.matchAll(/<p:cNvPr\b[^>]*\bname="([^"]*)"/g)].map(match => match[1].replace(/^OPF chart \d+/, 'chart')); };

assert.deepEqual(members(slide(1)), ['chart group', 'chart', 'OPF shape slides.0.shapes.0', 'OPF shape slides.0.shapes.1']);
assert.match(slide(1), /<\/p:grpSp>[\s\S]*name="OPF shape slides\.0\.shapes\.2"/, 'a shape of its own stays on the slide');
assert.deepEqual(members(slide(2)), ['chart group', 'chart', 'chart comparison 1 bracket', 'chart comparison 1 label', 'OPF shape slides.1.shapes.0'], 'one group, not two');
assert.equal(slide(2).match(/<p:grpSp>/g).length, 1);
assert.doesNotMatch(slide(3), /<p:grpSp>/, 'the order of the objects stays');
assert.deepEqual(members(slide(4)), ['chart group', 'OPF shape slides.3.shapes.0', 'chart']);
for (const number of [1, 2, 3, 4]) {
  const ids = [...slide(number).matchAll(/<p:cNvPr\b[^>]*\bid="(\d+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, `slide ${number}: ids are unique`);
}

const back = await fromPptx(bytes), chartOf = entry => entry.chart ?? entry.blocks.find(item => item.chart).chart;
deck.slides.forEach((source, index) => {
  assert.deepEqual(back.slides[index].shapes, source.shapes, source.title);
  assert.deepEqual(chartOf(back.slides[index]), source.blocks[0].chart, source.title);
});

// The group moved in PowerPoint: the callouts are still at their points.
const moved = slide(1).replace(/(<p:grpSpPr><a:xfrm><a:off x=")(\d+)/, (_match, start, x) => `${start}${Number(x) + 200000}`);
assert.notEqual(moved, slide(1));
const after = await fromPptx(zipSync({...files, 'ppt/slides/slide1.xml': strToU8(moved)}));
assert.deepEqual(after.slides[0].shapes, deck.slides[0].shapes);
console.log('Chart callouts passed: one group with the chart, order kept, unique ids, read back as written, moved as one.');
