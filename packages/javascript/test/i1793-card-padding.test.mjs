import assert from 'node:assert/strict';
import {test} from 'node:test';
import {composeSlide} from '../dist/composition.js';

// #1793: a card that hugs its text keeps the inset of the cell it was given (design.card.padding, else CARD_INSET * scale), not a
// sixteenth of the hugged box's shorter side (8 to 11 px on a 1280 px slide). A small cell keeps its smaller inset.
const size = {width: 1280, height: 720};
const gaps = item => ({left: item.box.x - item.frameBox.x, top: item.box.y - item.frameBox.y, right: item.frameBox.x + item.frameBox.width - item.box.x - item.box.width, bottom: item.frameBox.y + item.frameBox.height - item.box.y - item.box.height});
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 0.01, `${label}: ${actual} is not ${expected}`);

test('a lone block\'s card that hugs its text keeps the cell\'s inset on every side', () => {
  const composition = composeSlide({title: 'One', blocks: [{surface: 'card', text: 'Every shipment is checked twice before it leaves the warehouse.'}]}, size);
  const item = composition.items.find(entry => entry.frameBox);
  assert.ok(item.frameBox.height < composition.contentBox.height / 2, 'the card hugs its text');
  for (const [side, value] of Object.entries(gaps(item))) near(value, 24, side);
});

test('a carded note beside a paragraph keeps the inset of its share of the body, and its height grows by that room', () => {
  const composition = composeSlide({title: 'Two', blocks: [{text: 'The pilot ran for six weeks across two sites. Staff reported fewer handoffs, and the weekly review shrank from an hour to twenty minutes.'}, {surface: 'card', text: 'Note: figures are from the pilot only.'}]}, size);
  const item = composition.items.find(entry => entry.frameBox);
  assert.ok(item.frameBox.height < composition.contentBox.height / 2, 'the card hugs its text');
  // The note is one of a stack of two: its cell is its equal share of the body, a sixteenth of whose shorter side is the inset (not the
  // 7.5 to 12 px of the hugged box's own sixteenth and tenth).
  const share = (composition.contentBox.height - 24) / 2, expected = Math.min(24, Math.max(12, Math.min(item.frameBox.width, share) / 16));
  for (const [side, value] of Object.entries(gaps(item))) near(value, expected, side);
  assert.ok(expected > 14);
});

test('design.card.padding is the inset of a hugging card', () => {
  const composition = composeSlide({title: 'Three', design: {card: {padding: 32}}, blocks: [{surface: 'card', text: 'Every shipment is checked twice.'}]}, size);
  const item = composition.items.find(entry => entry.frameBox);
  for (const [side, value] of Object.entries(gaps(item))) near(value, 32, side);
});

test('a small cell (a KPI tile) keeps its smaller inset', () => {
  const tiles = Array.from({length: 4}, (_, index) => ({metric: {value: String(index + 1), label: 'Sites'}}));
  const composition = composeSlide({title: 'Tiles', design: {surface: 'card'}, composition: {mode: 'row'}, blocks: tiles}, size);
  for (const item of composition.items.filter(entry => entry.frameBox)) {
    const {left, top} = gaps(item);
    near(left, Math.max(12, item.frameBox.width / 16), 'left');
    assert.ok(left < 24 && top < 24, 'a tile of this width keeps less than the full inset');
  }
});

test('two row groups of surface none, each with two carded blocks, keep their text size and a gap between side-by-side cards', () => {
  const card = (head, body) => ({surface: 'card', blocks: [{text: head}, {text: body}]});
  const row = (a, b) => ({surface: 'none', composition: {mode: 'row'}, blocks: [a, b]});
  const composition = composeSlide({title: 'The way out', design: {surface: 'card'}, blocks: [
    row(card('Pickup', 'A driver collects the order within two hours.'), card('Sorting', 'Parcels are scanned and routed overnight.')),
    row(card('Transit', 'Trucks carry parcels between depots.'), card('Delivery', 'The parcel reaches the door by evening.')),
  ]}, size);
  const bodies = composition.items.filter(item => item.field === 'text' && item.text && !item.eyebrow && /\.blocks\.1\.text$/.test(item.path)).map(item => item.text.fontSize);
  assert.equal(bodies.length, 4);
  assert.ok(bodies.every(value => value === bodies[0] && value >= 28), `one size at 28 or more: ${bodies}`);
  const cards = composition.blockSurfaces.map(entry => entry.box);
  assert.ok(cards[1].x - (cards[0].x + cards[0].width) >= 10, 'side-by-side cards keep a gap of 10 px or more');
});
