import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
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
const bytes = new Uint8Array(await toPptx(deck)), entries = unzipSync(bytes), slide = number => strFromU8(entries[`ppt/slides/slide${number}.xml`]);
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
console.log('ok i1782 surface bar');
