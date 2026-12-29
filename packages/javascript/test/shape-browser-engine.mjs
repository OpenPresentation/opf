// Run under `node --conditions=browser` by sh-02-shape-engine.test.mjs: `#shape-engine` resolves to the lazy engine, as in a browser bundle.
import assert from 'node:assert/strict';
import { composeShape, composeSlide, ensureShapes, imageShape, shapesPending } from '../dist/composition.js';

const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9V3iWggAAAAASUVORK5CYII=';
// Pictures masked by the four built-in masks need nothing loaded.
const pictures = { slides: [{ title: 'Team', blocks: [{ image: { src: photo, shape: 'ellipse' } }, { image: { src: photo, shape: { name: 'roundedRectangle', adjust: { adj: 0.2 } } } }, { image: { src: photo, shape: 'hexagon' } }] }] };
assert.deepEqual(shapesPending(pictures), []);
assert.equal(imageShape('roundRect', { x: 0, y: 0, width: 100, height: 50 }).preset, 'roundRect');
// A shape block, a custom path or another mask needs the geometry.
assert.deepEqual(shapesPending({ slides: [{ blocks: [{ shape: 'chevron', text: 'Plan' }] }] }), ['shapes']);
assert.deepEqual(shapesPending({ slides: [{ blocks: [{ shape: { path: 'M0 0 L1 1 L0 1 Z' } }] }] }), ['shapes']);
assert.deepEqual(shapesPending({ slides: [{ blocks: [{ image: { src: photo, shape: 'star5' } }] }] }), ['shapes']);
// So does a sketched picture line: the sketch is computed by the same module, drawn as the plain line until it loads.
const sketchedPicture = { slides: [{ blocks: [{ image: { src: photo, stroke: { sketch: 'freehand' } } }] }] };
assert.deepEqual(shapesPending(sketchedPicture), ['shapes']);
assert.equal(composeSlide(sketchedPicture.slides[0], { presentation: sketchedPicture }).items.find((item) => item.field === 'image').image.stroke.sketched, undefined);
// opf#1960: so do a card's bar and a decoration, wherever they are set: the deck, a theme or a layout of the call's catalogs, a surface.
const bar = { card: { bar: { edge: 'start', width: 6 } } }, plain = { slides: [{ title: 'Plan', layout: 'gallery:text', text: 'Plan' }] };
assert.deepEqual(shapesPending(plain), []);
assert.deepEqual(shapesPending({ ...plain, design: bar }), ['shapes']);
assert.deepEqual(shapesPending({ ...plain, design: { card: { radius: 12, stroke: 'none', bar: 'none' } } }), []);
assert.deepEqual(shapesPending({ slides: [{ blocks: [{ text: 'Plan', surface: bar.card }] }] }), ['shapes']);
const themed = { ...plain, design: { theme: 'custom:own' }, catalogs: { custom: { themes: { own: { name: 'Own', design: bar } } } } };
assert.deepEqual(shapesPending(themed), ['shapes']);
// Before it loads, a shape composes with its frame and text and no outline; a star mask is drawn as a rectangle.
const deck = { slides: [{ title: 'Plan', blocks: [{ shape: { name: 'chevron', adjust: { adj: 0.9 } }, text: 'Plan' }, { image: { src: photo, shape: 'star5' } }] }] };
const before = composeSlide(deck.slides[0], { presentation: deck });
const shape = before.items.find((item) => item.field === 'shape');
assert.equal(shape.shape.loading, true);
assert.deepEqual(shape.shape.paths, []);
assert.ok(shape.text);
assert.equal(before.items.find((item) => item.field === 'image').image.shape.preset, 'rect');
// opf#1960: a card and a panel are a rectangle or a rounded rectangle, which a theme can ask for on slides without a shape block: drawn at
// once, exactly as the geometry evaluates them (the exported bytes too), so a browser's file is Node's.
const frames = [[300, 120], [333.333, 120.5], [50, 70], [1170.123456, 88.000001], [1, 640], [1129.6, 401.37]].flatMap(([width, height]) =>
  [['rect'], ...[undefined, 0, 0.0350634, 0.042981, 0.1, 0.16667, 1 / 6, 0.3333333, 0.5].map((adj) => ['roundRect', adj])].map(([name, adj]) =>
    [{ shape: name, ...(adj === undefined ? {} : { adjust: { adj } }), fill: 'light2', stroke: { color: 'border', width: 1 }, style: 'none' }, { x: 75.2, y: 131.4, width, height }]));
const early = frames.map(([host, box]) => composeShape(host, box, { scale: 1, aspect: 0 }));
assert.ok(early.every((frame) => frame.loading === undefined && frame.paths.length === 1));
// A gradient or a sketched line on one needs the module.
assert.equal(composeShape({ ...frames[1][0], stroke: { sketch: 'freehand' } }, frames[1][1], { scale: 1, aspect: 0 }).loading, true);
assert.deepEqual(await ensureShapes(deck), ['shapes']);
// (An arc's end can round its third decimal the other way: a thousandth of a pixel in the preview's path, nothing in a file.)
const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number), outline = (d) => d.replace(/-?\d+(\.\d+)?/g, '#');
frames.forEach(([host, box], index) => {
  const { paths: [mine], ...rest } = early[index], { paths: [theirs, ...more], ...other } = composeShape(host, box, { scale: 1, aspect: 0 });
  assert.deepEqual([rest, more, { ...mine, d: outline(mine.d) }], [other, [], { ...theirs, d: outline(theirs.d) }]);
  numbers(mine.d).forEach((value, at) => { assert.ok(Math.abs(value - numbers(theirs.d)[at]) < 0.0011); });
});
assert.deepEqual(shapesPending(deck), []);
assert.deepEqual(await ensureShapes(deck), []);
const after = composeSlide(deck.slides[0], { presentation: deck });
const drawn = after.items.find((item) => item.field === 'shape');
assert.equal(drawn.shape.loading, undefined);
assert.ok(drawn.shape.paths.length > 0);
assert.equal(after.items.find((item) => item.field === 'image').image.shape.preset, 'star5');
assert.ok(composeSlide(sketchedPicture.slides[0], { presentation: sketchedPicture }).items.find((item) => item.field === 'image').image.stroke.sketched.lines[0]);
console.log('lazy shape engine: ok');
