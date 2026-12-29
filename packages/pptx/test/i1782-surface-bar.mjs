import {bare} from './helpers/bare-theme.mjs';
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {toPptx, fromPptx} from './helpers/default-catalog.mjs';

// #1782: a surface's or card's bar is one native shape with a custom outline (`OPF shape <path>.surface.bar`), tagged as the surface's
// drawing, so an import gives the deck back without an extra shape. opf#1931: a reference name moved past a value label is an offset data
// label, and imports as the same reference line; one moved by hand does not.
const bar = {edge: 'start', width: 10, color: 'accent2'};
const deck = {name: 'Bars', slides: [
  {title: 'A callout', blocks: [{text: 'Coast deliveries take one day longer.', surface: {preset: 'card', bar}}, {text: 'Order by Tuesday.'}]},
  {title: 'Cards', design: {surface: 'card', card: {bar: {edge: 'top'}, radius: 20}}, blocks: [{text: 'One card of two.'}, {text: 'The other card.', surface: {preset: 'card', bar: 'none'}}]},
  {title: 'Target', blocks: [{chart: {type: 'column', data: {columns: ['Quarter', 'Sales'], rows: [['Q1', 49], ['Q2', 47], ['Q3', 80], ['Q4', 48]]}, dataLabels: 'all', referenceLines: [{value: 50, label: 'Target'}]}}]},
]};
const bytes = new Uint8Array(await toPptx(bare(deck))), entries = unzipSync(bytes), slide = number => strFromU8(entries[`ppt/slides/slide${number}.xml`]);
const named = (xml, name) => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape).filter(shape => shape.includes(`name="${name}"`));
const [callout] = named(slide(1), 'OPF shape slides.0.blocks.0.surface.bar');
assert.ok(callout, 'the bar is a shape of its own');
assert.match(callout, /<a:custGeom>/);
assert.match(callout, /<a:schemeClr val="accent2"/);
assert.equal(Math.round(Number(/<a:ext cx="(\d+)"/.exec(callout)[1]) / 9525 * 2) / 2, 10.5);
assert.equal((slide(2).match(/\.surface\.bar"/g) ?? []).length, 1);

const chartPart = Object.keys(entries).find(path => /^ppt\/charts\/chart\d+\.xml$/.test(path)), chart = strFromU8(entries[chartPart]);
const offset = /<c:idx val="3"\/><c:layout><c:manualLayout><c:x val="0"\/><c:y val="(-0\.\d+)"\/>/.exec(chart);
assert.ok(offset && Number(offset[1]) < -.01 && Number(offset[1]) > -.2, 'the name is moved up');

const back = await fromPptx(bytes);
assert.deepEqual(back.slides[0].blocks[0].surface, {preset: 'card', bar});
assert.deepEqual(back.slides[1].design.card, {bar: {edge: 'top'}, radius: 20});
assert.equal(back.slides[1].blocks[1].surface.bar, 'none');
for (const entry of back.slides) assert.equal(entry.shapes, undefined);
assert.deepEqual(back.slides[2].blocks[0].chart.referenceLines, [{value: 50, axis: 'value', label: 'Target'}]);

// Keynote writes the shapes and their names back without OPF's tags: a bar along the top or bottom (many times as wide as high) comes back
// as a drawing at its place, one per card, and the deck is valid. A shape block stretched past the widest `aspectRatio` keeps its size.
const untagged = (file, edit = xml => xml) => zipSync(Object.fromEntries(Object.entries(unzipSync(file)).filter(([path]) => !path.startsWith('ppt/tags/')).map(([path, data]) => [path,
  /\.(?:xml|rels)$/.test(path) ? strToU8(edit(strFromU8(data).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship [^>]*\/tags"[^>]*\/>/g, '').replace(/<Override [^>]*\/ppt\/tags\/[^>]*\/>/g, ''), path)) : data])));
const edges = ['start', 'end', 'top', 'bottom'];
const cards = {name: 'Edges', slides: [{title: 'Edges', blocks: edges.map(edge => ({text: `A bar at the ${edge}.`, surface: {preset: 'card', bar: {edge, width: 10, color: 'accent2'}}}))}]};
const copy = await fromPptx(untagged(new Uint8Array(await toPptx(cards))));
const bars = copy.slides[0].shapes.filter(shape => shape.shape.fill === 'accent2');
assert.equal(bars.length, 4);
assert.equal(bars.filter(shape => shape.width * 16 / (shape.height * 9) > 10).length, 2, 'the two flat bars keep their proportions');
assert.equal(JSON.stringify(copy.slides[0].blocks ?? []).includes('"path"'), false, 'no bar takes a place among the blocks');

const flat = await fromPptx(untagged(new Uint8Array(await toPptx({name: 'Flat', slides: [{title: 'Flat', blocks: [{shape: 'rectangle'}]}]})),
  (xml, path) => path === 'ppt/slides/slide1.xml' ? xml.replace(/(name="OPF shape slides\.0[\s\S]*?<a:ext )cx="\d+" cy="\d+"/, '$1cx="7620000" cy="190500"') : xml));
const [line] = flat.slides[0].blocks;
assert.equal(line.shape, 'rectangle');
assert.deepEqual(line.size, {widthPx: 800, heightPx: 20});

console.log('ok i1782 surface bar');
