import assert from 'node:assert/strict';
import {test} from 'node:test';
import {composeSlide} from '../dist/composition.js';

// FR-14 q5 (owner, 2026-12-19): the blocks of a row that sit side by side are a card each, with the row's gap between them; q6: a short
// first line in any card is its eyebrow (as a tile before the surfaces), a long one is not.
const size = {width: 1280, height: 720};
const card = (head, body) => ({blocks: [{text: head}, {text: body}]});
const slide = blocks => ({title: 'Steps', design: {surface: 'card'}, blocks});
const row = (a, b) => ({composition: {mode: 'row'}, blocks: [a, b]});

const frames = composed => { const seen = new Map(); for (const item of composed.items) if (item.frameBox) seen.set(JSON.stringify(item.frameBox), item.frameBox); return [...seen.values()]; };

test('q5: a 2 by 2 written as two row groups is four cards with the row gap between side-by-side cards', () => {
  const composed = composeSlide(slide([row(card('Pickup', 'A driver collects the order within two hours.'), card('Sorting', 'Parcels are scanned and routed overnight.')), row(card('Transit', 'Trucks carry parcels between depots.'), card('Delivery', 'The parcel reaches the door by evening.'))]), size);
  const boxes = frames(composed);
  assert.equal(boxes.length, 4, 'one card per block of the rows, no strip');
  const [a, b, c] = boxes;
  assert.ok(Math.abs(a.y - b.y) < 1, 'two cards a row');
  const side = b.x - (a.x + a.width), down = c.y - (a.y + a.height);
  assert.ok(side >= 10, `a gap of ${side}`);
  assert.ok(Math.abs(side - down) < 20, 'the gaps across and down are alike');
});

test('q5: a row holding one block, and a group that stacks, stay one card', () => {
  const composed = composeSlide(slide([{composition: {mode: 'row'}, blocks: [card('Pickup', 'A driver collects the order within two hours.')]}, card('Sorting', 'Parcels are scanned and routed overnight.')]), size);
  assert.equal(frames(composed).length, 2);
});

test('q6: a short first line of a card is its eyebrow, a long one is not', () => {
  const eyebrows = head => composeSlide(slide([card(head, 'A driver collects the order within two hours of the call.')]), size).items.filter(item => item.eyebrow).map(item => item.path);
  assert.deepEqual(eyebrows('Pickup'), ['slides.0.blocks.0.blocks.0.text']);
  assert.deepEqual(eyebrows('A driver collects the order within two hours today'), []);
});

test('q6 scope: runs and weights draw no eyebrow; the cards of a row and of layout regions each have one', () => {
  const body = 'A driver collects the order within two hours of the call.';
  const count = (blocks, extra = {}) => composeSlide({title: 'Steps', design: {surface: 'card'}, blocks, ...extra}, size).items.filter(item => item.eyebrow).length;
  assert.equal(count([{blocks: [{text: [{text: 'Pickup', bold: true}]}, {text: body}]}]), 0, 'a first line written as runs stays a heading');
  assert.equal(count([{composition: {weights: [1, 2]}, blocks: [{text: 'Pickup'}, {text: body}]}]), 0, 'weights place the blocks as written');
  assert.equal(count([row(card('Pickup', body), card('Sorting', body))]), 2, 'a row of cards: one eyebrow each');
  const region = (name, head) => ({region: name, ...card(head, body)});
  assert.equal(count([region('first', 'Plan'), region('second', 'Run'), region('third', 'Review')], {layout: 'three-column'}), 3, 'blocks placed in layout regions have theirs, as the same cards without a region do');
});

// FR-14 q6 (lead, 2026-12-19): the eyebrow is added above the body, at its own small size; the body keeps the size it has as the card's plain
// text (here: the same first line written as a bold run, which stays a heading) and shrinks only when it no longer fits with the label.
const bodyOf = composed => composed.items.filter(item => item.text && !item.eyebrow && /\.blocks\.\d+\.blocks\.1\.text$/.test(item.path)).map(item => item.text.fontSize);
const tall = heading => ({title: 'Three ways to start a pilot', design: {surface: 'card'}, composition: {mode: 'row'}, blocks: [
  ['Shadow', 'One team runs the new process beside the old one for two weeks.'],
  ['Slice', 'One region moves first; the others follow once its numbers hold.'],
  ['Switch', 'Everyone moves on one date, with a rollback plan written first.'],
].map(([head, body]) => ({blocks: [{text: heading(head)}, {text: body}]}))});

test('q6: a tall card with an eyebrow keeps the body size it has without the eyebrow line', () => {
  const withEyebrow = composeSlide(tall(head => head), size), plain = composeSlide(tall(head => [{text: head, bold: true}]), size);
  assert.equal(withEyebrow.items.filter(item => item.eyebrow).length, 3, 'each card draws its eyebrow');
  assert.equal(plain.items.filter(item => item.eyebrow).length, 0, 'a first line written as runs stays a heading');
  const eyebrowed = bodyOf(withEyebrow), unlabeled = bodyOf(plain);
  assert.equal(eyebrowed.length, 3);
  assert.deepEqual(eyebrowed, unlabeled, 'the body keeps its plain size under the eyebrow');
  for (const item of withEyebrow.items.filter(entry => entry.eyebrow)) assert.ok(item.text.fontSize < eyebrowed[0], 'the eyebrow is smaller than its body');
});

test('q6: three eyebrow cards in a row share one body size', () => {
  const composed = composeSlide({title: 'A row of tiles with a short first line', design: {surface: 'card'}, composition: {mode: 'row'}, blocks: [
    card('Pickup', 'A driver collects the order within two hours.'), card('Sorting', 'Parcels are scanned and routed overnight.'), card('Delivery', 'The parcel reaches the door by evening.'),
  ]}, size);
  assert.equal(composed.items.filter(item => item.eyebrow).length, 3);
  const sizes = bodyOf(composed);
  assert.equal(sizes.length, 3);
  assert.equal(new Set(sizes).size, 1, `one body size across the row, not ${sizes.join(' / ')}`);
});
