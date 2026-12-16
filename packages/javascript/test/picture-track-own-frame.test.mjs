// DD-47 (opf#1702): on a slide of one text and one picture with no layout, the picture takes LH-80's bled track at the slide edge. A
// picture on a surface of its own (FR-14: `card` or a SurfaceStyle) keeps the track's half, unbled: the surface hugs the picture and its
// caption (FR-14 Q7: a surface takes its block's box) in the middle of the half's content box, and the text keeps the size it has beside
// the bled half. A size of its own (FR-21) keeps the picture out of the track as before; `surface: "none"` draws nothing and still bleeds.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const near = (a, b, tolerance = 0.6) => Math.abs(a - b) <= tolerance;
// A PNG header of the given size: composition reads a picture's proportions from it.
const png = (width, height) => {
  const bytes = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write('IHDR', 12, 'ascii');
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  bytes[24] = 8;
  bytes[25] = 2;
  return `data:image/png;base64,${bytes.toString('base64')}`;
};
const TEXT = 'The lamp was first lit in the spring of its third year. Two keepers shared the watch, and the log they kept records every ship that passed the point.';
const picture = (own = {}) => ({ image: { src: png(1600, 1000), alt: 'A lighthouse on a rocky point' }, ...own });
const slide = (own) => ({ title: 'The lighthouse', blocks: [{ text: TEXT }, picture(own)] });
const pictureOf = (result) => result.items.find((item) => item.path === 'slides.0.blocks.1.image');
const textSize = (result) => result.items.find((item) => item.path === 'slides.0.blocks.0.text').text.fontSize;
const inside = (box, outer) => box.x >= outer.x - 0.5 && box.y >= outer.y - 0.5 && box.x + box.width <= outer.x + outer.width + 0.5 && box.y + box.height <= outer.y + outer.height + 0.5;
const bled = (box, result) => near(box.y, 0) && near(box.height, result.height) && near(box.x + box.width, result.width);
// The half's content box: the end half of the slide inside the slide padding.
const half = (result) => ({ x: result.width / 2 + result.contentBox.x, y: result.contentBox.y, width: result.width / 2 - 2 * result.contentBox.x, height: result.contentBox.height });
const ignored = (own) => validate({ name: 'Lighthouse', language: 'en', slides: [slide(own)] }).findings.filter((finding) => finding.ruleId === 'opf/surface-ignored' || finding.ruleId === 'opf/block-size-clamped');
const control = composeSlide(slide());

describe('a picture with a size or a surface of its own beside one text', () => {
  test('without either, the picture takes the bled track at the slide edge', () => {
    assert.equal(control.track?.kind, 'picture');
    assert.ok(bled(pictureOf(control).box, control), JSON.stringify(pictureOf(control).box));
  });

  test('its own surface "card" keeps the half, unbled, on a card that hugs the picture; the text keeps its size', () => {
    const result = composeSlide(slide({ surface: 'card' }));
    assert.equal(result.track?.kind, 'picture');
    const { frameBox, image } = pictureOf(result);
    assert.ok(frameBox && !bled(frameBox, result), JSON.stringify(frameBox));
    assert.ok(inside(frameBox, half(result)), `${JSON.stringify(frameBox)} in ${JSON.stringify(half(result))}`);
    assert.ok(inside(image.box, frameBox) && image.box.width < frameBox.width, 'the card inset is reserved');
    assert.ok(near(image.box.width / image.box.height, 1.6, 0.01), 'the picture is whole, at its own proportions');
    assert.ok(near(image.box.x - frameBox.x, frameBox.x + frameBox.width - image.box.x - image.box.width), 'the card hugs the picture across');
    assert.ok(near(image.box.y - frameBox.y, frameBox.y + frameBox.height - image.box.y - image.box.height), 'the card hugs the picture down');
    assert.equal(textSize(result), textSize(control), 'the text has the size it has beside the bled half');
  });

  test('its own surface object keeps the half, drawn behind the picture with its padding', () => {
    const result = composeSlide(slide({ surface: { fill: 'light2', padding: 20 } }));
    assert.equal(result.track?.kind, 'picture');
    assert.deepEqual(result.blockSurfaces?.map((entry) => entry.path), ['slides.0.blocks.1']);
    const item = pictureOf(result), [surface] = result.blockSurfaces, { box } = item;
    assert.equal(item.blockSurface, 0);
    assert.ok(inside(surface.box, half(result)), JSON.stringify(surface.box));
    const sides = [box.x - surface.box.x, box.y - surface.box.y, surface.box.x + surface.box.width - box.x - box.width, surface.box.y + surface.box.height - box.y - box.height];
    assert.ok(sides.every((side) => near(side, 20)), JSON.stringify([box, surface.box]));
    assert.equal(textSize(result), textSize(control));
  });

  test('a caption sits on the card under the picture, and the card ends one inset below it', () => {
    const result = composeSlide(slide({ surface: 'card', caption: 'The tower from the north path.' }));
    const { frameBox, image, caption } = pictureOf(result), bottom = caption.box.y + caption.box.height;
    assert.ok(caption.box.y >= image.box.y + image.box.height - 0.5, 'under the picture');
    assert.ok(inside(caption.box, frameBox), JSON.stringify([caption.box, frameBox]));
    assert.ok(near(frameBox.y + frameBox.height - bottom, image.box.y - frameBox.y), `the bottom gap is the top inset: ${JSON.stringify([frameBox, caption.box, image.box])}`);
  });

  test('its own size keeps it out of the track, drawn at that size in the body (FR-21)', () => {
    const result = composeSlide(slide({ size: { width: 0.3 } }));
    assert.equal(result.track, undefined);
    assert.ok(near(pictureOf(result).box.width, 0.3 * result.contentBox.width), JSON.stringify(pictureOf(result).box));
    const carded = composeSlide(slide({ size: { width: 0.3 }, surface: 'card' }));
    assert.equal(carded.track, undefined);
    assert.ok(pictureOf(carded).frameBox, 'on its card');
  });

  test('surface "none" draws nothing, so the picture still bleeds', () => {
    const result = composeSlide(slide({ surface: 'none' }));
    assert.ok(result.track && bled(pictureOf(result).box, result));
    assert.equal(result.blockSurfaces, undefined);
  });

  test('validate reports nothing dropped: each is drawn as written', () => {
    for (const own of [{ size: { width: 0.3 } }, { surface: 'card' }, { surface: { fill: 'light2', padding: 20 } }, { size: { width: 0.3 }, surface: 'card' }]) {
      assert.deepEqual(ignored(own), [], JSON.stringify(own));
    }
  });
});
