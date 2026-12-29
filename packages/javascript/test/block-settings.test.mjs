// The one place that reads where a shape's, a picture's, a connector's and a background's settings are written (src/block-settings.ts): the
// engines work from one flat record with PowerPoint's preset names, whichever form the deck uses.
import assert from 'node:assert/strict';
import test from 'node:test';

import { backgroundSettings, blockSettings, isPlacedPicture, isShapeName, presetOfShape, SHAPE_NAMES, shapeNameOf, surfaceSettings } from '../dist/composition.js';
import { PRESET_SHAPES } from '../dist/shape-geometry.js';

const plain = (value) => JSON.parse(JSON.stringify(value));

test('every preset has one name of its own, and 28 differ from PowerPoint\'s', () => {
  assert.equal(SHAPE_NAMES.length, 187);
  assert.equal(new Set(SHAPE_NAMES).size, 187);
  assert.deepEqual(SHAPE_NAMES.map(presetOfShape).sort(), [...PRESET_SHAPES].sort());
  for (const name of SHAPE_NAMES) assert.equal(shapeNameOf(presetOfShape(name)), name);
  assert.equal(PRESET_SHAPES.filter((preset) => shapeNameOf(preset) !== preset).length, 28);
  assert.equal(isShapeName('roundRect'), false);
  assert.equal(presetOfShape('roundRect'), undefined);
});

test('a shape: its name alone, with settings, or an outline of its own', () => {
  assert.deepEqual(plain(blockSettings({ shape: 'roundedRectangle', text: 'T' })), { shape: 'roundRect', text: 'T' });
  assert.deepEqual(plain(blockSettings({ shape: { name: 'cylinder', fill: 'accent1', rotate: 5 }, text: 'T', size: { width: 0.5 } })), { shape: 'can', fill: 'accent1', rotate: 5, text: 'T', size: { width: 0.5 } });
  assert.deepEqual(plain(blockSettings({ shape: { path: 'M0 0L1 0L1 1Z', fill: 'none' } })), { path: 'M0 0L1 0L1 1Z', fill: 'none' });
});

test('a picture: its settings beside it, its outline as the frame\'s, its source as written', () => {
  const image = { src: 'a.png', alt: 'A', fit: 'cover', shape: { name: 'roundedRectangle', adjust: { adj: 0.1 } } };
  assert.deepEqual(plain(blockSettings({ image, hidden: true })), { image, fit: 'cover', shape: 'roundRect', adjust: { adj: 0.1 }, hidden: true });
  assert.deepEqual(plain(blockSettings({ image: 'a.png' })), { image: 'a.png' });
  assert.equal(isPlacedPicture({ image: { src: 'a.png', placement: { edge: 'end' } } }), true);
  assert.equal(isPlacedPicture({ image: 'a.png' }), false);
});

test('reading twice gives the same record, and the deck is not changed', () => {
  const block = { shape: { name: 'ellipse', fill: 'accent1' } }, before = structuredClone(block), once = blockSettings(block);
  assert.equal(blockSettings(once), once);
  assert.deepEqual(block, before);
});

test('a surface and a background', () => {
  assert.deepEqual(plain(surfaceSettings({ shape: { name: 'roundedRectangle', adjust: { adj: 0.1 } }, image: { src: 'a.png', fit: 'contain' } })), { shape: 'roundRect', adjust: { adj: 0.1 }, image: { src: 'a.png', fit: 'contain' }, fit: 'contain' });
  assert.equal(backgroundSettings('dark1').type, 'theme');
  assert.equal(backgroundSettings({ color: 'dark1' }).type, 'solid');
  assert.equal(backgroundSettings('#1E40AF').type, 'solid');
  assert.equal(backgroundSettings('photos/a.jpg').type, 'image');
  assert.equal(backgroundSettings({ gradient: { type: 'radial', stops: [] } }).type, 'gradient');
  assert.equal(backgroundSettings(undefined), undefined);
});
