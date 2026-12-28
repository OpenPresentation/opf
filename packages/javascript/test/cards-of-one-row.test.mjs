// A short row of cards places its texts alike, whether a card comes from the design (`design.surface: "card"`) or from the block (`surface`):
// each text in the middle of its card, on one inset and at one size. Before, a card with a surface object kept its text at the top, and the
// word `card` beside the design's cards took its inset twice.
import assert from 'node:assert/strict';
import test from 'node:test';
import { composeSlide } from '../dist/composition.js';

const texts = ['We keep the plan of last year.', 'We move the date.', 'Ana leads it.'];
const compose = (surfaces, design, extra = {}) => composeSlide({ title: 'What changes', blocks: texts.map((text, index) => ({ text, ...(surfaces[index] ? { surface: surfaces[index] } : {}) })), ...(design ? { design: { surface: 'card' } } : {}), ...extra }, { surface: design ? 'card' : undefined });
const body = (composed) => composed.items.filter((item) => item.path.includes('blocks'));
const frameOf = (composed, item) => item.blockSurface !== undefined ? composed.blockSurfaces[item.blockSurface].box : item.frameBox;
const bar = { preset: 'card', bar: { color: 'accent4' } }, plain = { preset: 'card' };

for (const [name, surfaces, design] of [
  ['cards of the design', [], true],
  ['the word card beside cards of the design', [undefined, 'card', plain], true],
  ['a card without its bar beside cards of the design', [undefined, { preset: 'card', bar: 'none' }, undefined], true],
  ['cards of their own', ['card', 'card', plain], false],
  ['cards with a bar', [bar, bar, bar], false],
]) test(`${name}: every text sits in the middle of its card`, () => {
  const composed = compose(surfaces, design), items = body(composed), frames = items.map((item) => frameOf(composed, item));
  assert.equal(new Set(items.map((item) => item.text.fontSize)).size, 1, 'one size');
  assert.equal(new Set(frames.map((frame) => `${frame.y}:${frame.height}`)).size, 1, 'cards of one height');
  assert.equal(new Set(items.map((item, index) => Math.round(item.box.x - frames[index].x))).size, 1, 'one inset');
  items.forEach((item, index) => {
    const first = item.text.lines[0], used = item.text.lines.length * item.text.lineHeight, middle = frames[index].y + frames[index].height / 2;
    assert.ok(first !== undefined && Math.abs(item.box.y + used / 2 - middle) < item.text.lineHeight / 2 + 1, `${item.path}: ${item.box.y + used / 2} against ${middle}`);
  });
});

test('a card of its own keeps the size its text had at the top of the card', () => {
  const [item] = body(compose(['card', 'card', 'card'], false));
  assert.ok(item.text.fontSize >= 40, `${item.text.fontSize}`);
});

test('a card with a picture keeps its text at the top, clear of the picture', () => {
  const picture = { image: { src: 'asset:field', fit: 'contain' }, fill: 'light2', padding: 24 };
  const composed = compose([picture, picture, picture], false, {}), items = body(composed);
  for (const item of items) assert.ok(item.box.y - frameOf(composed, item).y < 40, `${item.path}: ${item.box.y} in ${JSON.stringify(frameOf(composed, item))}`);
});
