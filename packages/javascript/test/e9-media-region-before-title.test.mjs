// E9 (opf#1591): a custom layout record that lists a media region before its title region. In a column the lone picture of the
// media region reached the foot of the content box (LH-48's lone block), over the title area below it, so both engines drew the
// picture across the whole body with the title under it. The region keeps its own share now; a title above it, and both orders in a
// row, keep what they drew before.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';

const PICTURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const layout = (direction, mediaFirst, size) => {
  const media = { name: 'media', size, accepts: ['image'], anchor: { y: 'bottom' }, max: 1 };
  const title = { name: 'title', size: Math.round((1 - size) * 100) / 100, anchor: { y: 'top' } };
  return { direction, regions: mediaFirst ? [media, title] : [title, media], design: { title: { align: 'center' }, image: { fit: 'contain' } } };
};
const slide = { title: 'Harbor lights guide the late ferry home', blocks: [{ image: PICTURE }] };
const overlaps = (a, b) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
const parts = (result) => ({
  title: result.items.find((item) => item.field === 'title'),
  media: result.regions.find((region) => region.name === 'media'),
  area: result.headingAreas.find((area) => area.name === 'title'),
  image: result.items.find((item) => item.image),
});

test('a column record with its media region before the title keeps the region to its share, and the title below it (E9)', () => {
  for (const size of [0.42, 0.62]) {
    const result = composeSlide(slide, { layout: layout('column', true, size) });
    const { title, media, area, image } = parts(result);
    assert.ok(title, `${size}: the title is drawn`);
    assert.ok(!overlaps(media.box, area.box), `${size}: the media cell ${JSON.stringify(media.box)} stays out of the title area ${JSON.stringify(area.box)}`);
    assert.ok(!overlaps(image.box, title.box), `${size}: the picture stays off the title`);
    assert.ok(media.box.y + media.box.height <= title.box.y + 0.5, `${size}: the title is below the picture`);
    // The two rows share the content box by their sizes (one gap between them).
    const box = result.contentBox, share = media.box.height / (media.box.height + area.box.height);
    assert.ok(Math.abs(share - size) < 0.02, `${size}: the media row takes its share (${share.toFixed(3)})`);
    assert.ok(media.box.y + media.box.height < box.y + box.height - 1, `${size}: the media cell ends above the foot of the content box`);
  }
});

test('a column record with its title first still gives the lone picture the rest of the body down to the foot (LH-48, unchanged)', () => {
  for (const size of [0.42, 0.62]) {
    const result = composeSlide(slide, { layout: layout('column', false, size) });
    const { title, media, image } = parts(result);
    assert.ok(!overlaps(image.box, title.box));
    assert.ok(Math.abs(media.box.y + media.box.height - (result.contentBox.y + result.contentBox.height)) < 1, 'the media cell reaches the foot');
  }
});

test('a row record keeps the media region beside the title in source order, either way round and in a right-to-left deck (E9)', () => {
  for (const direction of ['ltr', 'rtl']) for (const mediaFirst of [true, false]) for (const size of [0.42, 0.62]) {
    const result = composeSlide(slide, { layout: layout('row', mediaFirst, size), direction });
    const { title, media, area, image } = parts(result), label = `${direction} ${mediaFirst ? 'media first' : 'title first'} ${size}`;
    assert.ok(title, `${label}: the title is drawn`);
    assert.ok(!overlaps(media.box, area.box) && !overlaps(image.box, title.box), label);
    const share = media.box.width / (media.box.width + area.box.width);
    assert.ok(Math.abs(share - size) < 0.02, `${label}: the media column takes its share (${share.toFixed(3)})`);
    // Source order is logical: the first region stands at the start side (the right in a right-to-left deck).
    const mediaLeft = media.box.x < area.box.x;
    assert.equal(mediaLeft, (direction === 'ltr') === mediaFirst, `${label}: the media region stands at the ${mediaFirst ? 'start' : 'end'}`);
  }
});
