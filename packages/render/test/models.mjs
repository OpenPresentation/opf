// 3D models as still pictures: `prepareModels` reads the files, `toSvg` draws each model with its labels, and what is left out is reported.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { prepareModels, toSvg } from '../dist/index.js';
import { modelsOf } from '../dist/models.js';
import { modelFile, modelUri } from '../../javascript/test/support/model-file.mjs';

const deck = (model, extra = {}) => ({ name: 'Device', slides: [{ title: 'The battery lifts out', model, ...extra }] });
const draw = async (source, options = {}) => { const found = [], svg = toSvg(source, 1, { ...options, onDiagnostic: (entry) => found.push(entry) }); return { svg, codes: found.map(({ code }) => code) }; };

assert.equal(await prepareModels({ name: 'D', slides: [{ title: 'No model' }] }), undefined, 'nothing is loaded for a deck without a model');
const asset = { ...deck('asset:device'), assets: { device: { src: './device.glb', alt: 'The device' } } };
assert.deepEqual(modelsOf(asset).map(({ source, path }) => [source, path]), [['./device.glb', 'slides.0.model']]);

let reads = 0;
const read = (source) => { reads += 1; return source === './device.glb' ? modelFile() : null; };
const same = { ...asset, slides: [...asset.slides, { title: 'Again', blocks: [{ model: { src: 'asset:device', view: { turn: 90 } } }, { text: 'Words' }] }] }, prepared = await prepareModels(same, { read });
assert.equal(reads, 1, 'a file on two slides is read once');
const plain = await draw(same, { models: prepared });
assert.deepEqual(plain.codes, []);
assert.match(plain.svg, /<image[^>]*aria-label="The device"/);

// The picture: the model is in the middle of a clear ground, red where its case is.
const [, href] = /href="data:image\/png;base64,([^"]+)"/.exec(plain.svg), { data, info } = await sharp(Buffer.from(href, 'base64')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const at = (x, y) => [...data.subarray((Math.round(y * (info.height - 1)) * info.width + Math.round(x * (info.width - 1))) * 4).subarray(0, 4)];
assert.deepEqual(at(0.01, 0.01), [0, 0, 0, 0], 'the corner is clear');
const [red, green, blue, alpha] = at(0.45, 0.6);
assert.ok(alpha === 255 && red > 120 && red > green * 2 && red > blue * 2, `the case is red: ${[red, green, blue, alpha]}`);
assert.equal((await draw(same, { models: await prepareModels(same, { read }) })).svg, plain.svg, 'the picture is the same every time');

const model = { src: modelUri(), alt: 'The device', view: { turn: 30, tilt: 15 }, apart: 'click', labels: { Lid: 'Steel lid', Battery: '20-hour battery', Wheel: 'none' } }, apart = await draw(deck(model), { models: await prepareModels(deck(model)) });
assert.match(apart.svg, />Steel lid</); assert.match(apart.svg, />20-hour battery</); assert.doesNotMatch(apart.svg, />none</);
assert.deepEqual(apart.codes, ['model-part-missing']);
const closed = { ...model, apart: undefined, labels: { Battery: 'Battery' } }, whole = await draw(deck(closed), { models: await prepareModels(deck(closed)) });
assert.deepEqual(whole.codes, ['model-label-hidden'], 'a part inside the closed box has no label');

const fixed = { ...model, src: modelUri({ apart: false }), labels: undefined };
assert.deepEqual((await draw(deck(fixed), { models: await prepareModels(deck(fixed)) })).codes, ['model-adapted'], 'a file without the animation stays whole');

// Without the file a sign with the model's name stands there, or the preview.
const missing = await draw(deck({ src: './gone.glb', alt: 'The device' }), { models: await prepareModels(deck('./gone.glb'), { read }) });
assert.deepEqual(missing.codes, ['model-not-drawn']); assert.match(missing.svg, />The device</);
const broken = await prepareModels(deck('./device.glb'), { read: () => new Uint8Array(64) });
assert.equal(broken.problem('./device.glb').code, 'model-unreadable');
assert.throws(() => toSvg(deck('./device.glb'), 1, { models: broken, strictAssets: true }), /not drawn/);
const dot = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
assert.deepEqual((await draw(deck({ src: './gone.glb', alt: 'x', preview: dot }))).codes, [], 'the preview needs no file');

// A web page gets what the live model needs: its value, and every label.
const live = toSvg(deck(model), 1, { live: true, models: await prepareModels(deck(model)) });
assert.match(live, /data-opf-model="slides\.0\.model"/); assert.match(live, /data-opf-model-label="Wheel"[^>]*visibility="hidden"/);
console.log('models: still pictures, labels and reports are right.');
