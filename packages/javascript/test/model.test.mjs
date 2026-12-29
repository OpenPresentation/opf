// 3D models: the `model` content kind, the reader of `.glb` files and the camera every engine shares.
import assert from 'node:assert/strict';
import test from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { modelValue, placeModelLabels, validate } from '../dist/index.js';
import { modelCamera, modelPins, projectModel, readModelFile } from '../dist/model-file.js';
import { modelFile } from './support/model-file.mjs';

const deck = (model) => ({ name: 'Device', language: 'en-US', slides: [{ id: 'device', title: 'The battery lifts out', model }] });
const rules = (model) => validate(deck(model)).findings.map(({ ruleId }) => ruleId);
const near = (actual, expected, gap = 1e-3) => assert.ok(Math.abs(actual - expected) < gap, `${actual} is not ${expected}`);

test('a model is an address or an object, with defaults', () => {
  assert.deepEqual(modelValue('./device.glb'), { src: './device.glb', view: { turn: 30, tilt: 15, zoom: 1 }, spin: false, labels: [] });
  assert.deepEqual(modelValue({ src: 'asset:device', alt: 'The device', view: { turn: -20, at: 'Lid' }, spin: true, labels: { Lid: 'Steel lid' }, apart: 'click', preview: 'asset:still' }),
    { src: 'asset:device', alt: 'The device', view: { turn: -20, tilt: 15, zoom: 1, at: 'Lid' }, spin: true, labels: [{ part: 'Lid', text: 'Steel lid' }], apart: 'click', preview: 'asset:still' });
  assert.equal(modelValue({ alt: 'no file' }), undefined);
});

test('the schema takes a model on a slide and in a block, and refuses what it is not', () => {
  const model = { src: './device.glb', alt: 'The device', view: { turn: 40, tilt: 10, zoom: 2, at: 'Lid' }, labels: { Lid: 'Steel lid' }, apart: 'auto' };
  assert.equal(validate(deck(model)).valid, true);
  assert.equal(validate({ name: 'D', slides: [{ title: 'T', blocks: [{ model, caption: 'The device' }, { type: 'model', model: './device.glb' }] }] }).valid, true);
  for (const wrong of [{ ...model, apart: true }, { ...model, view: { tilt: 120 } }, { ...model, view: { zoom: 0 } }, { alt: 'x' }, { ...model, labels: { Lid: '' } }, { ...model, fit: 'cover' }]) assert.equal(validate(deck(wrong)).valid, false, JSON.stringify(wrong));
});

test('a file of another 3D program is reported, and a model without words for it', () => {
  assert.ok(rules({ src: './device.stl', alt: 'The device' }).includes('opf/model-file-type'));
  assert.ok(!rules({ src: './device.glb', alt: 'The device' }).includes('opf/model-file-type'));
  assert.ok(rules('./device.glb').some((id) => /alt/.test(id)));
});

test('a model fills its region', () => {
  const item = composeSlide(deck('./device.glb').slides[0], { presentation: deck('./device.glb') }).items.find(({ field }) => field === 'model');
  assert.ok(item.box.width > 1000 && item.box.height > 400);
});

test('the file is read whole and taken apart, with bones and without', () => {
  for (const bones of [true, false]) {
    const file = readModelFile(modelFile({ bones }));
    assert.equal(file.rigged, bones); assert.equal(file.comesApart, true); near(file.apartSeconds, 1.5); assert.equal(file.apartIndex, 0);
    assert.ok(file.hasPart('lid') && file.hasPart('Battery') && !file.hasPart('Wheel'));
    const whole = file.pose(0), apart = file.pose(1);
    near(whole.bounds.max[1], 0.7); near(apart.bounds.max[1], 1.7); near(whole.part('Lid').min[1], 0.5); near(apart.part('Battery').max[2], 2.2);
    near(file.pose(0.5).part('Lid').min[1], 1);
  }
  assert.equal(readModelFile(modelFile({ apart: false })).comesApart, false);
});

test('a file that cannot be read says why', () => {
  const file = modelFile();
  assert.throws(() => readModelFile(new Uint8Array(40)), /not a 3D model/);
  assert.throws(() => readModelFile(file.subarray(0, file.length - 200)), /cut short/);
  assert.throws(() => readModelFile(modelFile({ json: (gltf) => { gltf.extensionsRequired = ['KHR_draco_mesh_compression']; } })), /Draco compression/);
  assert.throws(() => readModelFile(modelFile({ json: (gltf) => { gltf.nodes[1].children = [0]; } })), /damaged/);
  assert.throws(() => readModelFile(modelFile({ json: (gltf) => { gltf.buffers[0].uri = 'device.bin'; } })), /another file/);
});

test('at zoom 1 the whole model is in the frame from every side, and it is centered', () => {
  const posed = readModelFile(modelFile()).pose(1), corners = [];
  for (let at = 0; at < 8; at++) corners.push([0, 1, 2].map((axis) => posed.bounds[at & (1 << axis) ? 'max' : 'min'][axis]));
  for (const frame of [{ width: 1165, height: 515 }, { width: 520, height: 520 }]) for (const turn of [0, 36, 90, 200]) for (const tilt of [-30, 0, 14, 60]) {
    const camera = modelCamera(posed, { turn, tilt, zoom: 1 }, frame, 720), places = posed.hull.map((point) => projectModel(point, camera, frame, 720));
    const xs = places.map(({ x }) => x), ys = places.map(({ y }) => y), [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    assert.ok(left > 0 && top > 0 && right < frame.width && bottom < frame.height, `the model leaves the frame at ${turn}, ${tilt}`);
    assert.ok(Math.max((right - left) / frame.width, (bottom - top) / frame.height) > 0.85, 'the model fills its frame');
    near((left + right) / 2, frame.width / 2, 8); near((top + bottom) / 2, frame.height / 2, 8);
  }
  const close = modelCamera(posed, { turn: 0, tilt: 0, zoom: 2, at: 'Lid' }, { width: 600, height: 400 }, 720);
  near(close.target[1], 1.6); near(close.distance * 2, modelCamera(posed, { turn: 0, tilt: 0, zoom: 1 }, { width: 600, height: 400 }, 720).distance);
});

test('labels stand in rows above and below, apart from each other and inside the frame', () => {
  const pins = modelPins(readModelFile(modelFile()).pose(1), [{ part: 'Lid', text: 'Lid' }, { part: 'Case', text: 'Case' }, { part: 'Wheel', text: 'none' }]);
  assert.equal(pins[0].above, true); assert.equal(pins[2], undefined);
  const frame = { x: 57, y: 147, width: 700, height: 500 }, labels = [380, 390, 400, 740].map((x) => ({ x, y: 300, above: true, textWidth: 90 })), places = placeModelLabels([...labels, { x: 60, y: 400, above: false, textWidth: 200 }], frame);
  const row = places.slice(0, 4).sort((a, b) => a.x - b.x);
  for (let at = 1; at < row.length; at++) assert.ok(row[at].x >= row[at - 1].x + row[at - 1].width, 'labels do not cover each other');
  for (const place of places) assert.ok(place.x >= frame.x && place.x + place.width <= frame.x + frame.width && place.y >= frame.y && place.y + place.height <= frame.y + frame.height);
  assert.deepEqual([places[0].line.x2, places[0].line.y2], [380, 300]);
});
