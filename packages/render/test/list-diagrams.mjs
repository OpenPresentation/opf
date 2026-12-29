// OPF 0.40 (opf#1957): the preview draws core's list diagrams (geometry.arrangements[].drawing): one shape per entry under the entries' text,
// the look of design.list.nodeStyle, an entry's own color, its icon or picture on the node, and a named bar per phase.
import assert from 'node:assert/strict';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets} from '@openpresentation/gallery/icon-sets';
import {resolvePresentation, toSvg} from '../src/svg.js';

const catalogs = [gallery, galleryIconSets()];
const words = ['Order', 'Pick', 'Pack', 'Ship'];
const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const kinds = ['stairs', 'hub', 'nested-circles', 'linked-rings', 'converging', 'honeycomb', 'path', 'funnel'];
const deck = {language: 'en-US', slides: [
  ...kinds.map(layout => ({layout, title: 'How an order moves', list: words})),
  {layout: 'chevrons', title: 'How an order moves', design: {list: {nodeStyle: 'pale'}}, list: ['Order', 'Pick', {text: 'Pack', color: '#B45309'}, {text: 'Ship', highlight: true}]},
  {layout: 'process', title: 'How an order moves', list: words.map((text, index) => ({text, phase: index < 3 ? 'Warehouse' : 'Delivery'}))},
  {layout: 'cycle', title: 'How an order moves', list: words.map(text => ({text, icon: 'lucide:package'}))},
  {layout: 'matrix', title: 'Four offices', list: words.map(text => ({text, image: {src: pixel, alt: text}}))},
  {layout: 'chevrons', title: 'How an order moves', list: words},
]};
const resolved = resolvePresentation(deck, {catalogs});
const svg = slide => toSvg(deck, slide, {catalogs, trace: true});
const primary = slide => resolved.slides[slide - 1].design.colors.primary;

for (const [index, kind] of kinds.entries()) {
  const drawn = svg(index + 1), arrangement = resolved.slides[index].geometry.arrangements?.[0];
  assert.equal(arrangement?.kind, kind);
  assert.ok(drawn.includes(`data-opf-arrangement="${kind}"`), kind);
  assert.equal(new Set(arrangement.drawing.shapes.filter(shape => shape.role === 'node').map(shape => shape.index)).size, words.length, `${kind}: a node per entry`);
  for (const word of words) assert.ok(drawn.includes(`>${word}<`), `${kind}: ${word}`);
  assert.ok(drawn.indexOf(`data-opf-arrangement="${kind}"`) < drawn.indexOf('>Order<'), `${kind}: the shapes are under the text`);
}
const upper = text => text.toUpperCase();
{
  const drawn = upper(svg(9)), plain = resolved.slides[12].geometry.arrangements[0];
  assert.ok(!drawn.includes('FILL="#B45309"'), "pale takes a tint of an entry's own color");
  assert.ok(upper(toSvg({...deck, slides: [{...deck.slides[8], design: undefined}]}, 1, {catalogs})).includes('FILL="#B45309"'), "an entry's own color fills its node");
  assert.ok(drawn.includes(`FILL="${upper(primary(9))}"`), 'the highlighted node has the full color');
  assert.equal(plain.drawing, undefined, 'a list without the new keys keeps the drawing it had');
}
{
  const drawn = svg(10);
  assert.ok(drawn.includes('>Warehouse<') && drawn.includes('>Delivery<'), 'the phases are named');
  assert.equal(drawn.split('>Warehouse<').length, 2, 'one bar for neighbors of one phase');
}
assert.equal(resolved.slides[10].geometry.arrangements[0].kind, 'cycle');
assert.equal((svg(12).match(/<image /g) ?? []).length, 4, 'a picture on each node');
console.log('List diagrams passed: eight layouts, node looks, entry colors, phases, icons and pictures.');
