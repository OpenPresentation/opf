// FR-15 (placement fixes, the owner's decision of 2026-12-19): `stretch` means "fill this direction" wherever an anchor is written: on a
// block and a group, in a composition, on a layout record, a split and a body region. It is never "the top" or "the automatic place".
// Where a block cannot fill (a size or fixed proportions keep it smaller), its own stretch is reported as opf/anchor-ignored and the
// drawing does not change. A stretch never changes the type size.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const presentation = { assets: { portrait: png } };
const item = (result, path) => result.items.find((entry) => entry.path === path);
const near = (a, b, tolerance = 1.5) => Math.abs(a - b) <= tolerance;
const compose = (slide, options = {}) => composeSlide(slide, { presentation, ...options });
const sizes = (result) => result.items.filter((entry) => entry.text?.fontSize).map((entry) => `${entry.path}:${Math.round(entry.text.fontSize)}`).join(' ');
const ignored = (result) => result.diagnostics.filter((entry) => entry.code === 'anchor-ignored').map((entry) => entry.path);
const notes = ['Mix the dough', 'Let it rest overnight', 'Bake at dawn'];

test('composition.anchor y stretch: the blocks of a column share its whole height, at the type size they have without it', () => {
  const slide = (anchor) => ({ title: 'Bakery morning', composition: { mode: 'column', ...(anchor ? { anchor } : {}) }, blocks: notes.map((text) => ({ text, surface: 'card' })) });
  const plain = compose(slide()), filled = compose(slide({ y: 'stretch' })), body = filled.contentBox;
  const frames = notes.map((_, index) => item(filled, `slides.0.blocks.${index}.text`).frameBox ?? item(filled, `slides.0.blocks.${index}.text`).box);
  assert.ok(near(frames[0].y, body.y, 3), 'the first block starts at the top');
  assert.ok(near(frames[2].y + frames[2].height, body.y + body.height, 3), 'the last block ends at the foot');
  const plainFrames = notes.map((_, index) => item(plain, `slides.0.blocks.${index}.text`).frameBox ?? item(plain, `slides.0.blocks.${index}.text`).box);
  assert.ok(frames.every((frame, index) => frame.height >= plainFrames[index].height - 0.5), 'no block is shorter than without the key');
  assert.equal(sizes(filled), sizes(plain), 'the same type size');
  assert.deepEqual(ignored(filled), []);
});

test("a block's own stretch fills its space in a row; a picture whose size or proportions keep it smaller is reported", () => {
  const row = (block) => compose({ title: 'Ovens', composition: { mode: 'row' }, blocks: [block, { text: 'Two ovens, one baker.' }] });
  // A text block fills its space: nothing is reported, and the type size is the one it has without the anchor.
  const text = row({ text: 'Stone oven', surface: 'card', anchor: { x: 'stretch', y: 'stretch' } });
  assert.deepEqual(ignored(text), []);
  assert.ok(near(item(text, 'slides.0.blocks.0.text').frameBox.height, text.contentBox.height, 3), 'the card is as tall as the row');
  assert.equal(sizes(text), sizes(row({ text: 'Stone oven', surface: 'card' })));
  // A sized picture keeps its size: stretch cannot fill, so it is reported in both directions, and the drawing does not change.
  const sized = { image: { src: 'asset:portrait', alt: 'The oven' }, size: { widthPx: 200, heightPx: 150 } };
  const plain = row(sized), stretched = row({ ...sized, anchor: { x: 'stretch', y: 'stretch' } });
  assert.deepEqual(ignored(stretched), ['slides.0.blocks.0.anchor.x', 'slides.0.blocks.0.anchor.y']);
  assert.deepEqual(item(stretched, 'slides.0.blocks.0.image').box, item(plain, 'slides.0.blocks.0.image').box, 'drawn as without the anchor');
  assert.match(stretched.diagnostics.find((entry) => entry.code === 'anchor-ignored').message, /^anchor\.x stretch has no effect on a picture: its size makes it narrower than its space/);
  // A portrait of fixed proportions in a wide space fills its height and not its width: only x is reported.
  const portrait = row({ image: { src: 'asset:portrait', alt: 'The oven', aspectRatio: 0.75 }, anchor: { x: 'stretch', y: 'stretch' } });
  assert.deepEqual(ignored(portrait), ['slides.0.blocks.0.anchor.x']);
});

const regionLayout = (anchor) => ({ id: 'one', name: 'One', direction: 'column', ...(anchor ? { anchor } : {}), regions: [{ name: 'title' }, { name: 'body', accepts: ['text', 'list'], role: 'primary', flow: 'column', surface: 'card' }] });
const regionBox = (result) => result.regions.find((region) => region.name === 'body').box;

test("a lone block's own y stretch fills its layout region from the top, at the type size it has without it", () => {
  const at = (anchor, layoutAnchor) => compose({ title: 'Region', blocks: [{ text: 'One short note.', ...(anchor ? { anchor } : {}) }] }, { layout: regionLayout(layoutAnchor) });
  const plain = at(undefined, { y: 'top' }), filled = at({ y: 'stretch' }, { y: 'top' }), region = regionBox(filled);
  // The region is a card: its text sits inside the card's inset, the same at the top and the foot.
  const box = item(filled, 'slides.0.blocks.0.text').box, inset = box.y - region.y;
  assert.ok(inset >= 0 && inset < 40 && near(box.y + box.height, region.y + region.height - inset, 3), 'the block takes the whole region');
  assert.equal(sizes(filled), sizes(plain), 'the same type size');
  // The record's anchor y stretch does the same for the region's lone block, and it is not the top it used to read as.
  const record = at(undefined, { y: 'stretch' });
  assert.deepEqual(item(record, 'slides.0.blocks.0.text').box, box, "the record's stretch fills the region too");
  assert.ok(item(plain, 'slides.0.blocks.0.text').box.height < box.height / 2, 'top: the block takes the height it needs');
});

test("a layout region's y stretch shares the region's height among the blocks it stacks", () => {
  const at = (layoutAnchor) => compose({ title: 'Region', blocks: notes.map((text) => ({ text })) }, { layout: regionLayout(layoutAnchor), fill: false });
  const top = at({ y: 'top' }), filled = at({ y: 'stretch' }), region = regionBox(filled);
  const boxes = (result) => notes.map((_, index) => item(result, `slides.0.blocks.${index}.text`).box);
  const last = boxes(filled)[2];
  assert.deepEqual(boxes(filled)[0].y, boxes(top)[0].y, 'the first block at the top');
  assert.ok(last.y + last.height > boxes(top)[2].y + boxes(top)[2].height + 10, 'the blocks reach further down than at the top');
  assert.equal(sizes(filled), sizes(top), 'the same type size');
});

test('validate reports a stretch that cannot fill and stays quiet where it fills', () => {
  const findings = (slide) => validate({ assets: presentation.assets, slides: [{ title: 'Stretch', ...slide }] }).findings.filter((finding) => finding.ruleId === 'opf/anchor-ignored').map((finding) => finding.path);
  assert.deepEqual(findings({ composition: { mode: 'row' }, blocks: [{ image: { src: 'asset:portrait', alt: 'Oven' }, size: { width: 0.5 }, anchor: { x: 'stretch' } }, { text: 'Bread' }] }), ['/slides/0/blocks/0/anchor/x']);
  assert.deepEqual(findings({ composition: { mode: 'row', anchor: { y: 'stretch' } }, blocks: [{ text: 'Bread' }, { text: 'Rolls' }] }), []);
  // A shape is asked to fill, not to move: a square in a row cell wider than it is tall fills the height but not the width.
  const sign = (anchor) => findings({ composition: { mode: 'row' }, blocks: [{ shape: { name: 'rectangle', aspectRatio: 1 }, text: 'Sign', anchor }, { text: 'Rolls' }] });
  assert.deepEqual(sign({ y: 'stretch' }), []);
  assert.deepEqual(sign({ x: 'stretch' }), ['/slides/0/blocks/0/anchor/x']);
});

// FR-15 (placement fixes): distribute and an anchor that claim the same direction. distribute wins, as before (the drawing does not
// change), and the anchor is reported as opf/anchor-ignored: distribute is honored, so it is the anchor that has no effect.
test('an anchor in the direction distribute places is reported (anchor-ignored); distribute still wins', () => {
  const findings = (slide) => validate({ slides: [{ title: 'Spread', ...slide }] }).findings.filter((finding) => /-ignored$/.test(finding.ruleId)).map((finding) => `${finding.ruleId} ${finding.path}`);
  const three = notes.map((text) => ({ text }));
  // A column: anchor y on the composition and on a block; anchor x goes across and still places.
  assert.deepEqual(findings({ composition: { mode: 'column', distribute: 'between', anchor: { y: 'middle' } }, blocks: three }), ['opf/anchor-ignored /slides/0/composition/anchor/y']);
  assert.deepEqual(findings({ composition: { mode: 'column', distribute: 'between' }, blocks: [{ text: 'Mix', anchor: { y: 'bottom' } }, { text: 'Rest' }] }), ['opf/anchor-ignored /slides/0/blocks/0/anchor/y']);
  assert.deepEqual(findings({ composition: { mode: 'column', distribute: 'between', anchor: { x: 'end' } }, blocks: [{ shape: { name: 'ellipse', aspectRatio: 1 }, size: { widthPx: 120 } }, { text: 'Rest' }] }).filter((entry) => entry.startsWith('opf/anchor-ignored')), []);
  // A single row: anchor x; a grid of one column is a column.
  assert.deepEqual(findings({ composition: { mode: 'row', distribute: 'between', anchor: { x: 'center' } }, blocks: [{ shape: { name: 'ellipse', aspectRatio: 1 } }, { shape: { name: 'ellipse', aspectRatio: 1 } }] }), ['opf/anchor-ignored /slides/0/composition/anchor/x']);
  assert.deepEqual(findings({ composition: { mode: 'grid', columns: 1, distribute: 'between', anchor: { y: 'top' } }, blocks: three }), ['opf/anchor-ignored /slides/0/composition/anchor/y']);
  // An automatic arrangement is found by composition, once: three short notes compose as one row, so x is the direction distribute takes
  // and y goes across, where it still places.
  assert.deepEqual(findings({ composition: { distribute: 'between', anchor: { x: 'end' } }, blocks: three }), ['opf/anchor-ignored /slides/0/composition/anchor/x']);
  assert.deepEqual(findings({ composition: { distribute: 'between', anchor: { y: 'bottom' } }, blocks: three }), []);
  // The message says distribute wins and names both ways out.
  const [message] = validate({ slides: [{ title: 'Spread', composition: { mode: 'column', distribute: 'between', anchor: { y: 'middle' } }, blocks: three }] }).findings.filter((finding) => finding.ruleId === 'opf/anchor-ignored').map((finding) => `${finding.message} ${finding.help ?? ''}`);
  assert.match(message, /distribute/);
  // distribute still wins: the anchor changes nothing.
  const boxes = (composition) => notes.map((_, index) => item(compose({ title: 'Spread', composition, blocks: three }), `slides.0.blocks.${index}.text`).box);
  assert.deepEqual(boxes({ mode: 'column', distribute: 'between', anchor: { y: 'middle' } }), boxes({ mode: 'column', distribute: 'between' }));
});
