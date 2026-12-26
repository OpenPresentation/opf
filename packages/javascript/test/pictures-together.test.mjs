// #1777 (the owner's review of 2026-12-26): how pictures shown whole stand together in automatic composition.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';

const svg = (width, height) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}"/></svg>`).toString('base64')}`;
const wide = svg(1600, 900), tall = svg(900, 1375);
const picture = (src, extra) => ({ image: { src, alt: 'Picture' }, ...extra });
const group = (...blocks) => ({ type: 'group', blocks });
const compose = (blocks, extra) => composeSlide({ title: 'Pictures', blocks, ...extra });
const at = (result, path) => result.items.find((item) => item.path.endsWith(path));
const middle = (box) => box.y + box.height / 2;
const near = (a, b, message) => assert.ok(Math.abs(a - b) <= 1, `${message}: ${a} vs ${b}`);

test('in a row of pictures alone a shorter one sits in the middle, one with a caption or an anchor keeps its place', () => {
  const result = compose([picture(tall), picture(wide)]), [first, second] = result.items.filter((item) => item.field === 'image');
  near(middle(first.image.box), middle(second.image.box), 'the pictures are centered on each other');
  assert.ok(second.image.box.y > second.box.y + 20, 'the wide picture is shorter than its cell');
  const captioned = at(compose([picture(tall), picture(wide, { caption: 'The harbor' })]), 'blocks.1.image');
  near(captioned.image.box.y, captioned.box.y, 'a captioned picture starts at the top');
  const anchored = compose([picture(tall), picture(wide, { anchor: { y: 'top' } })]).items.filter((item) => item.field === 'image');
  near(anchored[1].image.box.y, anchored[0].image.box.y, 'an authored anchor wins');
});

test('stacked groups of a picture beside its text: the texts start at one edge and are centered on their pictures', () => {
  const result = compose([group(picture(wide), { text: 'The new pier opens in June.' }), group(picture(tall), { text: 'The oldest piece.' })]);
  const pictures = [0, 1].map((index) => at(result, `blocks.${index}.blocks.0.image`)), texts = [0, 1].map((index) => at(result, `blocks.${index}.blocks.1.text`));
  assert.ok(pictures[1].image.box.y > pictures[0].image.box.y + 100, 'the groups are stacked');
  near(texts[0].box.x, texts[1].box.x, 'one text edge');
  for (const index of [0, 1]) near(middle(texts[index].box), middle(pictures[index].image.box), `group ${index + 1}`);
});

test('pictures of one shape still leave their spare width to the texts', () => {
  const result = compose([group(picture(wide), { text: 'The new pier opens in June.' }), group(picture(wide), { text: 'The old pier closes in May.' })]);
  const image = at(result, 'blocks.0.blocks.0.image'), text = at(result, 'blocks.0.blocks.1.text');
  near(image.box.width, image.image.box.width, 'the cell is as wide as the picture');
  near(middle(text.box), middle(image.image.box), 'centered');
});

test('a sized picture alone on its slide sits in the middle of the body, beside text at its top', () => {
  const alone = at(compose([picture(wide, { size: { width: 0.4 }, surface: { preset: 'card' } })]), 'blocks.0.image');
  assert.ok(alone.image.box.y > 200, `middle of the body: ${alone.image.box.y}`);
  const top = at(compose([picture(wide, { size: { width: 0.4 }, anchor: { y: 'top' } })]), 'blocks.0.image');
  assert.ok(top.image.box.y < alone.image.box.y - 40, 'an authored anchor wins');
});
