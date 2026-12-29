// OPF 0.40 (opf#1957): a list diagram is written as native, editable shapes in the theme's colors, with the entries' icons and pictures, and
// the import gives the slide's list back with its colors, highlights, phases, icons, descriptions and pictures.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets} from '@openpresentation/gallery/icon-sets';
import {fromPptx, toPptx} from '../dist/index.js';

const options = {catalogs: [gallery, galleryIconSets()], seed: 1957, timestamp: '2026-12-28T00:00:00Z', zipDate: '2026-12-28T00:00:00Z'};
const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const words = ['Order', 'Pick', 'Pack', 'Ship'];
const kinds = ['stairs', 'hub', 'nested-circles', 'linked-rings', 'converging', 'honeycomb', 'path', 'funnel'];
const deck = {$schema: 'https://openpresentation.org/schema/opf/v1', name: 'List diagrams', language: 'en-US', slides: [
  ...kinds.map(layout => ({layout, title: 'How an order moves', list: words})),
  {layout: 'chevrons', title: 'Looks', design: {list: {nodeStyle: 'pale'}}, list: ['Order', {text: 'Pick', color: 'accent2'}, {text: 'Pack', color: '#B45309'}, {text: 'Ship', highlight: true}]},
  {layout: 'process', title: 'Phases', list: words.map((text, index) => ({text, phase: index < 3 ? 'Warehouse' : 'Delivery'}))},
  {layout: 'cycle', title: 'Icons', list: words.map(text => ({text, icon: 'lucide:package'}))},
  {layout: 'hub', title: 'Descriptions', list: words.map(text => ({text, description: 'By noon'}))},
  {layout: 'matrix', title: 'Pictures', list: words.map(text => ({text, image: {src: pixel, alt: `${text} photo`}}))},
]};
const findings = [];
const bytes = new Uint8Array(await toPptx(deck, {...options, onDiagnostic: finding => findings.push(finding)}));
const parts = unzipSync(bytes), slide = number => strFromU8(parts[`ppt/slides/slide${number}.xml`]);

for (const [index, kind] of kinds.entries()) {
  const xml = slide(index + 1), nodes = new Set([...xml.matchAll(/name="OPF arrangement slides\.\d+\.list node (\d+)/g)].map(match => match[1]));
  assert.equal(nodes.size, words.length, `${kind}: a native shape per entry`);
  assert.ok(!xml.includes('<p:graphicFrame'), `${kind}: shapes, no SmartArt`);
  assert.match(xml, /<a:schemeClr val="accent1"/, `${kind}: the theme's color`);
  for (const word of words) assert.ok(xml.includes(`<a:t>${word}</a:t>`), `${kind}: ${word} is editable text`);
}
assert.ok(!findings.some(finding => finding.code === 'smartart-unavailable' && kinds.some((_, index) => finding.path?.startsWith(`slides.${index}.`))), 'the eight layouts promise no SmartArt');
assert.match(slide(9), /<a:schemeClr val="accent2"/);
assert.ok(!slide(9).includes('B45309'), "pale takes a tint of an entry's own color");
assert.ok(slide(10).includes('<a:t>Warehouse</a:t>') && slide(10).includes('<a:t>Delivery</a:t>'));
// A name on a shape keeps its color when a background style turns the slide dark, because the shape keeps its own.
for (const [number, kind] of [[5, 'converging'], [6, 'honeycomb']]) {
  const name = /<p:sp>(?:(?!<\/p:sp>)[\s\S])*<a:t>Pick<\/a:t>/.exec(slide(number))[0];
  assert.match(name.slice(name.lastIndexOf('<p:sp>')), /<a:schemeClr val="(?:dk|lt)1"/, `${kind}: the name names a fixed slot`);
}
assert.equal((slide(13).match(/<p:pic>/g) ?? []).length, 4, 'four pictures');

const imported = await fromPptx(bytes, options);
const comparable = value => JSON.stringify(value, (key, entry) => key === 'src' ? undefined : entry && typeof entry === 'object' && !Array.isArray(entry) ? Object.fromEntries(Object.entries(entry).sort(([a], [b]) => a < b ? -1 : 1)) : entry);
for (const [index, source] of deck.slides.entries()) {
  assert.equal(imported.slides[index].layout, source.layout, `slide ${index + 1}: layout`);
  assert.equal(comparable(imported.slides[index].list), comparable(source.list), `slide ${index + 1}: list`);
}
assert.equal(imported.slides[8].design?.list?.nodeStyle, 'pale');
console.log('List diagrams passed: eight native drawings, looks, phases, icons, descriptions and pictures, written and read back.');
