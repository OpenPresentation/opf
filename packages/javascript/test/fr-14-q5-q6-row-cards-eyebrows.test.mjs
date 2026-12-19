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

test('q6 scope: runs, weights and layout regions draw no eyebrow; a row of cards each has one (as before the surfaces)', () => {
  const body = 'A driver collects the order within two hours of the call.';
  const count = (blocks, extra = {}) => composeSlide({title: 'Steps', design: {surface: 'card'}, blocks, ...extra}, size).items.filter(item => item.eyebrow).length;
  assert.equal(count([{blocks: [{text: [{text: 'Pickup', bold: true}]}, {text: body}]}]), 0, 'a first line written as runs stays a heading');
  assert.equal(count([{composition: {weights: [1, 2]}, blocks: [{text: 'Pickup'}, {text: body}]}]), 0, 'weights place the blocks as written');
  assert.equal(count([row(card('Pickup', body), card('Sorting', body))]), 2, 'a row of cards: one eyebrow each');
  const region = (name, head) => ({region: name, ...card(head, body)});
  assert.equal(count([region('first', 'Plan'), region('second', 'Run'), region('third', 'Review')], {layout: 'three-column'}), 0, 'blocks placed in layout regions draw none');
});
