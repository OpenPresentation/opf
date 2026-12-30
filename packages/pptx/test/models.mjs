// 3D models in PowerPoint: the native model with its picture, Morph between two views, the animation that takes it apart, and the way back.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {XMLValidator} from 'fast-xml-parser';
import {prepareModels} from '@openpresentation/opf-render';
import {fromPptx, toPptx} from '../dist/index.js';
import {nativeRotation, viewOfRotation} from '../src/model-parts.js';
import {modelFile, modelUri} from '../../javascript/test/support/model-file.mjs';

const read = () => modelFile(), views = {
  name: 'Device', assets: {device: {src: './media/device.glb', alt: 'The device'}},
  slides: [
    {title: 'The device', model: {src: 'asset:device', view: {turn: 30, tilt: 15}}},
    {title: 'Its lid', layout: 'two-column', blocks: [{text: 'Steel.'}, {model: {src: 'asset:device', view: {turn: -70, tilt: 8, zoom: 2, at: 'Lid'}, labels: {Lid: 'Steel lid'}}}], design: {transition: {type: 'push', duration: 0.8}}},
    {title: 'What is inside', model: {src: 'asset:device', view: {turn: 36, tilt: 14}, apart: 'click', labels: {Lid: 'Steel lid', Battery: '20-hour battery', Wheel: 'none'}}},
    {title: 'Words only', text: 'A slide without a model.'},
    {title: 'By itself', model: {src: 'asset:device', apart: 'auto'}},
  ],
};
const write = async (deck, options = {}) => { const codes = [], bytes = await toPptx(deck, {models: await prepareModels(deck, {read}), onDiagnostic: item => codes.push(item.code), ...options}); return {bytes, codes, entries: unzipSync(bytes)}; };
const back = async bytes => { const codes = [], deck = await fromPptx(bytes, {onDiagnostic: item => codes.push(item.code)}); return {deck: deck.presentation ?? deck, codes}; };
const slideOf = (entries, number) => strFromU8(entries[`ppt/slides/slide${number}.xml`]);
const modelsIn = deck => deck.slides.flatMap(slide => [slide.model, ...(slide.blocks ?? []).map(block => block.model)]).filter(Boolean);

const {bytes, codes, entries} = await write(views);
assert.deepEqual(codes.filter(code => code.startsWith('model')), ['model-part-missing']);
assert.deepEqual(Object.keys(entries).filter(path => path.endsWith('.glb')), ['ppt/media/opfModel1.glb'], 'the file is in the package once, which Morph needs');
assert.match(strFromU8(entries['[Content_Types].xml']), /Extension="glb" ContentType="model\/gltf.binary"/);
for (let number = 1; number <= 5; number++) {
  const xml = slideOf(entries, number), relationships = strFromU8(entries[`ppt/slides/_rels/slide${number}.xml.rels`]), ids = [...relationships.matchAll(/\bId="([^"]+)"/g)].map(([, id]) => id);
  assert.equal(XMLValidator.validate(xml), true);
  assert.equal(new Set(ids).size, ids.length, 'every relationship has its own id');
  for (const [, id] of xml.matchAll(/r:(?:embed|id|link)="([^"]+)"/g)) assert.ok(ids.includes(id), `${id} is a relationship of slide ${number}`);
}
const [first, second, third, plain, last] = [1, 2, 3, 4, 5].map(number => slideOf(entries, number));
assert.match(first, /<mc:Choice[^>]*Requires="am3d"><p:graphicFrame>.*?name="!!3D model 1" descr="The device".*?<am3d:winViewport\/>.*?<mc:Fallback><p:pic>/s);
assert.doesNotMatch(plain, /am3d|<p:timing/);
// The camera: 26 degrees over the height of the slide, so the window of the model sees its part of them.
const height = Number(/<p:xfrm><a:off[^>]*\/><a:ext cx="\d+" cy="(\d+)"/.exec(first)[1]), fov = 2 * Math.atan(Math.tan(13 * Math.PI / 180) * height / 6858000) * 180 / Math.PI;
assert.ok(Math.abs(Number(/perspective fov="(\d+)"/.exec(first)[1]) / 60000 - fov) < 0.01);
// PowerPoint turns a model about x, then y, then z; the preview tilts what it has turned. The three angles give the same picture.
const times = (a, b) => a.map(row => b[0].map((_, column) => row.reduce((sum, value, at) => sum + value * b[at][column], 0)));
const about = (axis, angle) => { const c = Math.cos(angle * Math.PI / 180), s = Math.sin(angle * Math.PI / 180); return axis === 'x' ? [[1, 0, 0], [0, c, -s], [0, s, c]] : axis === 'y' ? [[c, 0, s], [0, 1, 0], [-s, 0, c]] : [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
for (const turn of [0, 30, -70, 90, 130, 180, -160]) for (const tilt of [-80, -14, 0, 15, 60]) {
  const {ax, ay, az} = nativeRotation({turn, tilt}), native = times(about('z', az), times(about('y', ay), about('x', ax))), preview = times(about('x', tilt), about('y', -turn));
  native.flat().forEach((value, at) => assert.ok(Math.abs(value - preview.flat()[at]) < 1e-9, `turn ${turn}, tilt ${tilt}`));
  const seen = viewOfRotation({ax: ax * 60000, ay: ay * 60000, az: az * 60000});
  assert.ok(Math.abs(seen.tilt - tilt) < 1e-6 && Math.abs(Math.sin((seen.turn - turn) * Math.PI / 360)) < 1e-6, `back from turn ${turn}, tilt ${tilt}`);
}
const rotation = xml => { const [, ax, ay, az] = /<am3d:rot ax="(\d+)" ay="(\d+)" az="(\d+)"\/>/.exec(xml); return viewOfRotation({ax, ay, az}); };
assert.ok(Math.abs(rotation(first).turn - 30) < 0.001 && Math.abs(rotation(first).tilt - 15) < 0.001); assert.ok(Math.abs(rotation(second).turn + 70) < 0.001 && Math.abs(rotation(second).tilt - 8) < 0.001);
assert.equal(new Set([first, second, third].map(xml => /meterPerModelUnit n="(\d+)"/.exec(xml)[1])).size, 1, 'the model has one size on every slide');
// Morph moves the camera; a slide that does not follow one with the model keeps its own way in.
assert.doesNotMatch(first, /p159:morph/); assert.match(second, /p14:dur="800"><p159:morph option="byObject"\/>.*?<mc:Fallback><p:transition[^>]*><p:push/s); assert.match(third, /p14:dur="1400"><p159:morph/); assert.doesNotMatch(last, /p159:morph/);
assert.match(second, /name="!!3D model 1"/);
// The animation, then the labels.
const shapeId = name => new RegExp(`<p:cNvPr id="(\\d+)" name="${name}`).exec(third)[1];
assert.match(third, new RegExp(`nodeType="clickEffect".*?dur="1500" fill="hold"/><p:tgtEl><p:spTgt spid="${shapeId('!!3D model 1')}"/>.*?embedded1.*?<p:cond delay="1500"/>.*?nodeType="afterEffect"`, 's'));
assert.equal([...third.matchAll(/transition="in" filter="fade"/g)].length, 6, 'the line, the dot and the text of two labels appear');
assert.match(last, /evt="onBegin".*?nodeType="afterEffect".*?embedded1/s); assert.doesNotMatch(first, /<p:timing/);

const whole = await back(bytes);
assert.deepEqual(whole.codes.filter(code => code.startsWith('model')), []);
assert.deepEqual(modelsIn(whole.deck), modelsIn(views)); assert.deepEqual(whole.deck.assets, views.assets);
assert.deepEqual(whole.deck.slides[1].design.transition, {type: 'push', duration: 0.8}, "the deck's own transition comes back from under the Morph");
assert.equal(whole.deck.slides[2].design?.transition, undefined);
assert.equal(whole.deck.slides[2].blocks, undefined, 'the labels are not content');

// What was changed in PowerPoint wins.
const edit = (number, change) => { const parts = {...entries}; parts[`ppt/slides/slide${number}.xml`] = strToU8(change(slideOf(entries, number))); return zipSync(parts); };
const turned = await back(edit(1, xml => xml.replace(/<am3d:rot [^>]*>/, '<am3d:rot ax="900000" ay="0" az="0"/>')));
assert.deepEqual(modelsIn(turned.deck)[0].view, {turn: 0, tilt: 15});
const renamed = await back(edit(3, xml => xml.replace('>20-hour battery<', '>30-hour battery<')));
assert.deepEqual(modelsIn(renamed.deck)[2].labels, {Lid: 'Steel lid', Battery: '30-hour battery', Wheel: 'none'});
// A program without 3D models leaves the picture.
const pictures = await back(edit(1, xml => xml.replace(/<mc:AlternateContent\b[^>]*><mc:Choice[^>]*Requires="am3d">.*?<mc:Fallback>(<p:pic>.*?<\/p:pic>)<\/mc:Fallback><\/mc:AlternateContent>/s, '$1')));
assert.deepEqual(modelsIn(pictures.deck)[0], views.slides[0].model);

// A model of another author has no record: it comes in with its file.
const own = await back((await write({name: 'D', slides: [views.slides[0]], assets: views.assets}, {provenance: false})).bytes), [foreign] = modelsIn(own.deck), source = typeof foreign === 'string' ? foreign : foreign.src;
const file = source.startsWith('asset:') ? own.deck.assets[source.slice(6)] : source;
assert.equal(typeof file === 'string' ? file : file.src, modelUri()); assert.equal(foreign.view.turn, 30); assert.ok(own.codes.includes('model-adapted'));

// A deck that holds the file gets it back from the package; one without bones, or without a file, says what it shows instead.
const inside = {name: 'D', slides: [{title: 'T', model: {src: modelUri(), alt: 'The device'}}]}, held = modelsIn((await back((await write(inside)).bytes)).deck)[0];
assert.equal(held.alt, 'The device');
const stiff = {name: 'D', slides: [{title: 'T', model: {src: modelUri({bones: false}), alt: 'The device', apart: 'click'}}]}, picture = await write(stiff);
assert.deepEqual(picture.codes.filter(code => code.startsWith('model')), ['model-adapted']); assert.doesNotMatch(slideOf(picture.entries, 1), /am3d/);
const without = await write(views, {models: undefined});
assert.equal(without.codes.filter(code => code === 'model-not-drawn').length, 4); assert.doesNotMatch(slideOf(without.entries, 1), /am3d/);
assert.deepEqual(modelsIn((await back(without.bytes)).deck), modelsIn(views), 'the sign is the model again');

// A deck that asks for a Morph itself gets that one, and its own fade under the camera's move stays a fade, also after PowerPoint has saved the file.
{
  const view = turn => ({model: {src: './media/device.glb', view: {turn}}}), design = transition => ({design: {transition}});
  const own = await write({name: 'M', slides: [view(0), {...view(30), ...design('morph')}, {...view(60), ...design('fade')}, {...view(90), ...design({type: 'push', duration: 0.8})}]});
  const read = async files => (await back(zipSync(files))).deck.slides.map(slide => slide.design?.transition);
  const saved = Object.fromEntries(Object.entries(own.entries).map(([path, bytes]) => [path, /slides\/slide\d+\.xml$/.test(path) ? strToU8(strFromU8(bytes).replace('<mc:Fallback><p:transition', '<mc:Fallback xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" xmlns=""><p:transition')) : bytes]));
  for (const files of [own.entries, saved]) assert.deepEqual(await read(files), [undefined, {type: 'morph', duration: 1}, {type: 'fade', duration: 0.5}, {type: 'push', duration: 0.8}]);
}
// PowerPoint cannot put a model together while the camera moves, so the slide after one in parts has no Morph.
const together = {...views, slides: [views.slides[2], views.slides[0], views.slides[1]]}, after = await write(together);
assert.doesNotMatch(slideOf(after.entries, 2), /p159:morph/); assert.match(slideOf(after.entries, 3), /p159:morph/);
assert.match(slideOf(after.entries, 1), /name="!!3D model 1"/); for (const number of [2, 3]) assert.match(slideOf(after.entries, number), /name="!!3D model 1 2"/, 'the whole model has a new name, so that a Morph of the deck fades it in');
// Playing the model's own animation is no other animation that import would leave out.
assert.ok(!whole.codes.includes('animation-adapted'));
console.log('models: the native model, its moves and the way back are right.');
