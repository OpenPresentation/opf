// DD-47 (opf#1702): on a slide of one text and one picture with no layout, the picture takes LH-80's bled track at the slide edge. A
// picture with a size of its own (FR-21) or a surface of its own (FR-14) keeps out of the track and is drawn as written: the track would
// bleed the picture to the slide edges, where neither its size nor its surface can be drawn. `surface: "none"` draws nothing, so the
// track loses nothing of it and the picture still takes the track.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const near = (a, b, tolerance = 0.6) => Math.abs(a - b) <= tolerance;
const picture = (own = {}) => ({ image: { src: 'https://example.com/lighthouse.png', alt: 'A lighthouse on a rocky point' }, ...own });
const slide = (own) => ({ title: 'The lighthouse', blocks: [{ text: 'The lamp was first lit in the spring of its third year.' }, picture(own)] });
const pictureOf = (result) => result.items.find((item) => item.path === 'slides.0.blocks.1.image');
const inside = (box, outer) => box.x >= outer.x - 0.5 && box.y >= outer.y - 0.5 && box.x + box.width <= outer.x + outer.width + 0.5 && box.y + box.height <= outer.y + outer.height + 0.5;
const ignored = (own) => validate({ name: 'Lighthouse', language: 'en', slides: [slide(own)] }).findings.filter((finding) => finding.ruleId === 'opf/surface-ignored' || finding.ruleId === 'opf/block-size-clamped');

describe('a picture with a size or a surface of its own beside one text', () => {
  test('without either, the picture takes the bled track at the slide edge', () => {
    const result = composeSlide(slide());
    assert.equal(result.track?.kind, 'picture');
    const box = pictureOf(result).box;
    assert.ok(near(box.y, 0) && near(box.height, result.height) && near(box.x + box.width, result.width), JSON.stringify(box));
  });

  test('its own size keeps it out of the track, drawn at that size in the body (FR-21)', () => {
    const result = composeSlide(slide({ size: { width: 0.3 } }));
    assert.equal(result.track, undefined);
    const box = pictureOf(result).box;
    assert.ok(near(box.width, 0.3 * result.contentBox.width), `${box.width} is 0.3 of ${result.contentBox.width}`);
    assert.ok(inside(box, result.contentBox), JSON.stringify(box));
  });

  test('its own surface "card" keeps it out of the track, on its card (FR-14)', () => {
    const result = composeSlide(slide({ surface: 'card' }));
    assert.equal(result.track, undefined);
    const item = pictureOf(result);
    assert.ok(item.frameBox, 'the picture is on a card');
    assert.ok(inside(item.frameBox, result.contentBox), JSON.stringify(item.frameBox));
    assert.ok(inside(item.box, item.frameBox) && item.box.width < item.frameBox.width, 'the card inset is reserved');
  });

  test('its own surface object keeps it out of the track, drawn behind it (FR-14)', () => {
    const result = composeSlide(slide({ surface: { fill: 'light2', padding: 20 } }));
    assert.equal(result.track, undefined);
    assert.deepEqual(result.blockSurfaces?.map((entry) => entry.path), ['slides.0.blocks.1']);
    const item = pictureOf(result), [surface] = result.blockSurfaces;
    assert.equal(item.blockSurface, 0);
    assert.ok(inside(surface.box, result.contentBox), JSON.stringify(surface.box));
    assert.ok(near(item.box.x - surface.box.x, 20) && near(item.box.y - surface.box.y, 20), JSON.stringify([item.box, surface.box]));
  });

  test('a size and a card together: the picture keeps its size on its card', () => {
    const result = composeSlide(slide({ size: { width: 0.3 }, surface: 'card' }));
    assert.equal(result.track, undefined);
    const item = pictureOf(result);
    assert.ok(item.frameBox && inside(item.box, item.frameBox), JSON.stringify(item));
    assert.ok(item.box.width < 0.31 * result.contentBox.width, `${item.box.width} keeps the size of 0.3 of ${result.contentBox.width}`);
  });

  test('surface "none" draws nothing, so the picture still takes the track', () => {
    const result = composeSlide(slide({ surface: 'none' }));
    assert.equal(result.track?.kind, 'picture');
    assert.equal(result.blockSurfaces, undefined);
  });

  test('validate reports nothing dropped: each is drawn as written', () => {
    for (const own of [{ size: { width: 0.3 } }, { surface: 'card' }, { surface: { fill: 'light2', padding: 20 } }, { size: { width: 0.3 }, surface: 'card' }]) {
      assert.deepEqual(ignored(own), [], JSON.stringify(own));
    }
  });
});
