// OPF 0.40 (opf#1954): overlay shapes on corners and table cells, cut at a block's edges, in groups and with text along a curve, and pictures
// with a shadow, are written as native, editable objects and read back as they were; without the stored records the drawn result returns.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {fromPptx, toPptx} from '../dist/index.js';
import {packageIntegrity} from './helpers/package-integrity.mjs';

const options = {catalogs: [gallery], seed: 1954, timestamp: '2026-12-28T00:00:00Z', zipDate: '2026-12-28T00:00:00Z'};
const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const image = extra => ({src: pixel, alt: 'Sample', ...extra});
const deck = {$schema: 'https://openpresentation.org/schema/opf/v1', name: 'Overlay shape options', language: 'en-US', slides: [
  {title: 'Plans', blocks: [{id: 'plans', table: {columns: ['', 'Free', 'Pro'], rows: [['Decks', '3', '9'], ['Price', '$0', '$19']]}}], shapes: [
    {shape: {name: 'rectangle', opacity: .1}, at: {block: 'plans', column: 'Pro', edge: 'center', width: 1, height: 1}},
    {shape: {name: 'ellipse', fill: 'none'}, at: {block: 'plans', row: 'Price', column: 1, edge: 'center', width: .5, height: .5}}]},
  {title: 'Ribbon', blocks: [{id: 'photo', image: image()}], shapes: [
    {shape: {name: 'rectangle', rotate: 45}, text: 'New', at: {block: 'photo', edge: 'top-end', offset: -60, clip: true, widthPx: 400, heightPx: 40}},
    {image: image({shape: 'ellipse', stroke: {color: 'accent2', width: 4}}), at: {block: 'photo', edge: 'end', offset: -60, clip: true, widthPx: 120, heightPx: 120}}]},
  {title: 'Groups', blocks: [{text: 'Body'}], shapes: [
    {id: 'a', shape: 'ellipse', x: .5, y: .3, width: .1, height: .1, group: 'target'},
    {id: 'b', shape: 'ellipse', x: .7, y: .3, width: .1, height: .1, group: 'target'},
    {connector: {from: 'a', to: 'b'}, group: 'target'},
    {shape: 'star5', x: .5, y: .6, width: .1, height: .1, group: 'alone'}]},
  {title: 'Curves', blocks: [{text: 'Body'}], shapes: ['circle', 'arch-up', 'arch-down', 'wave'].map((textCurve, index) => ({shape: {name: 'ellipse', textCurve}, x: (1 + index * 2) / 10, y: .4, width: .18, height: .32, text: 'Round it goes'}))},
  {title: 'Shadows', blocks: [{image: image({shadow: 'soft'})}, {image: image({shadow: {blur: 32, distance: 13, opacity: .45}})}]},
]};
const findings = [];
const bytes = new Uint8Array(await toPptx(deck, {...options, onDiagnostic: finding => findings.push(finding.code)}));
assert.deepEqual(findings, []);
await packageIntegrity(bytes);
const parts = unzipSync(bytes), slide = number => strFromU8(parts[`ppt/slides/slide${number}.xml`]);
const named = (xml, name, tag = 'p:sp') => [...xml.matchAll(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`, 'g'))].map(match => match[0]).find(shape => shape.includes(`name="${name}"`));

// The cut: custom geometry with the shape's text; a cut picture's frame is what is left of it, since PowerPoint stretches a picture over its outline.
// With a line it is a shape filled with the picture: PowerPoint draws the open line of a p:pic twice as wide.
const ribbon = named(slide(2), 'OPF shape slides.1.shapes.0');
assert.match(ribbon, /<a:custGeom>/); assert.match(ribbon, /<a:t>New<\/a:t>/);
const cut = named(slide(2), 'OPF shape slides.1.shapes.1'), [, cx, cy] = /<a:ext cx="(\d+)" cy="(\d+)"/.exec(cut).map(Number), [, left, right] = /<a:srcRect l="(-?\d+)" t="-?\d+" r="(-?\d+)"/.exec(cut).map(Number);
assert.ok(Math.abs(cx * 2 - cy) < 20, `half of the round picture is left: ${cx} by ${cy}`);
assert.match(cut, /<\/a:custGeom><a:blipFill\b[\s\S]*<\/a:blipFill><a:ln\b/);
assert.ok(left === 0 && Math.abs(right - 50000) < 5, `and half of its pixels: ${left}, ${right}`);

// Groups: one p:grpSp by the author's name; a lone member stays ungrouped.
assert.match(slide(3), /<p:grpSp>\s*<p:nvGrpSpPr>\s*<p:cNvPr id="\d+" name="target"/); assert.ok(!slide(3).includes('name="alone"'));

// Text along a curve: PowerPoint's own effect on a second shape, the words editable.
for (const [index, preset] of ['textCircle', 'textArchUp', 'textArchDown', 'textWave1'].entries()) {
  const text = named(slide(4), `OPF curved text slides.3.shapes.${index}`);
  assert.ok(text.includes(`<a:prstTxWarp prst="${preset}">`), preset); assert.match(text, /<a:t>Round it goes<\/a:t>/);
}
assert.match(named(slide(4), 'OPF curved text slides.3.shapes.0'), /<a:xfrm rot="16200000">/);
assert.equal((slide(5).match(/<a:outerShdw\b/g) ?? []).length, 2);

const comparable = value => JSON.stringify(value, (key, entry) => key === 'src' ? undefined : entry && typeof entry === 'object' && !Array.isArray(entry) ? Object.fromEntries(Object.entries(entry).sort(([a], [b]) => a < b ? -1 : 1)) : entry);
const imported = await fromPptx(bytes, options);
for (const [index, source] of deck.slides.entries()) for (const key of ['shapes', 'blocks']) {
  if (source.blocks[0].text !== undefined && key === 'blocks') continue;
  assert.equal(comparable(imported.slides[index][key]), comparable(source[key]), `slide ${index + 1}: ${key}`);
}
// A file without OPF's records: the groups, the curves and the shadows are what PowerPoint shows; a cut shape is its outline.
const bare = await fromPptx(new Uint8Array(await toPptx(deck, {...options, provenance: false})), options);
assert.deepEqual(bare.slides[2].shapes.map(entry => entry.group), ['target', 'target', 'target', undefined]);
assert.deepEqual(bare.slides[3].shapes.map(entry => entry.shape.textCurve), ['circle', 'arch-up', 'arch-down', 'wave']);
assert.deepEqual(bare.slides[3].shapes.map(entry => entry.text), Array(4).fill('Round it goes'));
assert.ok(bare.slides[1].shapes[0].shape.path !== undefined && bare.slides[1].shapes[0].at === undefined);
assert.ok(JSON.stringify(bare.slides[4]).split('"shadow"').length === 3, 'both shadows');
console.log('Overlay shape options passed: anchors, cuts, groups, curved text and picture shadows are native and read back.');
