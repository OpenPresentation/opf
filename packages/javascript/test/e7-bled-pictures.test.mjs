// E7: bled pictures. A rounded picture (shape roundRect) that reaches the slide's edge draws no rounded corner on that edge: the corners
// on every side of the frame that touches the slide are square, the others keep the corner (edgeSquaredMask). And the automatic scrim of
// a picture background (LH-02) leaves out text that sits on an opaque rectangle of the slide's own shapes behind the content.
import assert from 'node:assert/strict';
import test from 'node:test';
import {composeSlide, edgeSquaredMask, imageShape} from '../dist/composition.js';
import {resolveSlideContext} from '../dist/index.js';

const picture = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPQiOrRiOphgFAAHAYEOXYctK0AAAAASUVORK5CYII=';
const rounded = (placement) => ({image: { src: picture, alt: 'A blue square', shape: { name: 'roundedRectangle', adjust: {adj: 0.08} }, placement }});
const imageOf = (slide) => composeSlide(slide).items.find((item) => item.field === 'image').image;
const arcs = (path) => (path.match(/A/g) ?? []).length;

test('a picture bled to the slide edges is square on them and rounded inside', () => {
  // A start band reaches the top, left and bottom of the slide: each of its corners lies on one of them, so it is a rectangle.
  const band = imageOf({title: 'A bled picture', blocks: [rounded({edge: 'start', size: 0.45}), {text: 'Text beside the picture.'}]});
  assert.deepEqual([band.box.x, band.box.y, band.box.height], [0, 0, 720]);
  assert.deepEqual([band.shape.preset, band.shape.adjust, arcs(band.shape.path)], ['rect', {}, 0]);
  // A picture in a bled layout region under the title reaches the left and bottom edges: only its top right corner stays round,
  // which no preset draws.
  const layout = {name: 'Picture corner', direction: 'row', regions: [{name: 'picture', size: 1, bleed: true, accepts: ['image']}, {name: 'body', size: 1}]};
  const deck = {name: 'Corner', catalogs: {custom: {layouts: {corner: layout}}}, slides: [{layout: 'corner', title: 'A picture in a bled region', blocks: [{region: 'picture', image: { src: picture, alt: 'A blue square', shape: { name: 'roundedRectangle', adjust: {adj: 0.08} }, fit: 'cover' }}, {region: 'body', text: 'Text beside the picture.'}]}]};
  const context = resolveSlideContext(deck, 0, {});
  const corner = composeSlide(context.slide, context.options).items.find((item) => item.field === 'image').image;
  assert.equal(corner.box.x, 0);
  assert.equal(corner.box.y + corner.box.height, 720);
  assert.ok(corner.box.y > 0 && corner.box.x + corner.box.width < 1280);
  assert.equal(corner.shape.preset, 'custom');
  assert.equal(arcs(corner.shape.path), 1, corner.shape.path);
  const radius = Math.min(corner.box.width, corner.box.height) * 0.08, right = corner.box.x + corner.box.width;
  assert.ok(corner.shape.path.startsWith(`M0 ${corner.box.y}L`), corner.shape.path);
  assert.ok(Math.abs(Number(corner.shape.path.match(/^M0 [\d.]+L([\d.]+) /)[1]) - (right - radius)) < 0.01, 'the top right corner is round');
  assert.ok(corner.shape.path.endsWith(`L${right} 720L0 720Z`), 'the bottom corners are square');
});

test('a rounded picture inside the slide keeps all four corners', () => {
  const inset = imageOf({title: 'An inset picture', blocks: [rounded({edge: 'start', size: 0.45, inset: 57.6}), {text: 'Text beside the picture.'}]});
  assert.ok(inset.box.x > 0);
  assert.deepEqual([inset.shape.preset, inset.shape.adjust], ['roundRect', {adj: 8000}]);
});

test('edgeSquaredMask squares exactly the corners on the edges the frame touches', () => {
  const canvas = {width: 1280, height: 720};
  const mask = (box) => edgeSquaredMask(imageShape('roundRect', box, {adj: 0.1}), box, canvas);
  assert.equal(mask({x: 100, y: 100, width: 400, height: 300}).preset, 'roundRect');
  assert.equal(mask({x: 0, y: 0, width: 1280, height: 720}).preset, 'rect');
  const corner = mask({x: 880, y: 0, width: 400, height: 300});
  // Top right corner of the slide: only the bottom left corner stays round.
  assert.equal(corner.preset, 'custom');
  assert.equal(arcs(corner.path), 1);
  assert.match(corner.path, /^M880 0L1280 0L1280 300L910 300A30 30 0 0 1 880 270Z$/);
  // One edge: the two corners off it stay round, as round2SameRect where the pair is the top or the bottom one.
  assert.deepEqual(['preset', 'adjust'].map((key) => mask({x: 100, y: 0, width: 400, height: 300})[key]), ['round2SameRect', {adj1: 0, adj2: 10000}]);
  assert.deepEqual(['preset', 'adjust'].map((key) => mask({x: 100, y: 420, width: 400, height: 300})[key]), ['round2SameRect', {adj1: 10000, adj2: 0}]);
  const side = mask({x: 0, y: 100, width: 400, height: 300});
  assert.deepEqual([side.preset, arcs(side.path)], ['custom', 2]);
  assert.match(side.path, /^M0 100L370 100A30 30 0 0 1 400 130L400 370A30 30 0 0 1 370 400L0 400Z$/);
  // Any other mask is left alone.
  const ellipse = imageShape('ellipse', {x: 0, y: 0, width: 300, height: 300});
  assert.equal(edgeSquaredMask(ellipse, {x: 0, y: 0, width: 300, height: 300}, canvas), ellipse);
});

const background = (overlay) => ({image: {src: picture, alt: 'A blue field', ...(overlay === undefined ? {} : {overlay})}});
const band = (fill, extra = {}) => ({x: 0, y: 0.25, width: 1, height: 0.5, shape: { name: 'rectangle', fill, decorative: true }, layer: 'back', ...extra});
const cover = (shapes) => composeSlide({title: 'A cover on a picture', subtitle: 'Text over a picture background', design: {background: background()}, ...(shapes ? {shapes} : {})});

test('text on an opaque shape behind the content gets no scrim', () => {
  const plain = cover();
  assert.ok(plain.backgroundImage.scrims?.length, 'a cover on a picture has its automatic scrim');
  const onBand = cover([band('#F8F5EF')]);
  const title = onBand.items.find((item) => item.field === 'title');
  const shape = onBand.overlayShapes[0].shape.box;
  assert.ok(title.box.y >= shape.y && title.box.y + title.box.height <= shape.y + shape.height, 'the title sits on the band');
  assert.equal(onBand.backgroundImage.scrims, undefined, 'no scrim washes the picture around the band');
  // A band the picture shows through keeps the scrim.
  for (const shapes of [[band('#F8F5EF80')], [band('#F8F5EF', {opacity: 0.5})], [band('#F8F5EF', {layer: 'front'})], [band('#F8F5EF', {shape: 'ellipse'})]]) {
    const composed = cover(shapes);
    assert.ok(composed.backgroundImage.scrims?.length, `the scrim stays under ${JSON.stringify(shapes[0]).slice(0, 120)}`);
  }
});
