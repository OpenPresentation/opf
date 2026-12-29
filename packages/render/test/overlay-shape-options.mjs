// OPF 0.40 (opf#1954): the preview draws core's cut outlines, the letters of text along a curve and a picture's shadow.
import assert from 'node:assert/strict';
import {gallery} from '@openpresentation/gallery';
import {toSvg} from '../src/svg.js';

const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const draw = slide => toSvg({language: 'en-US', slides: [slide]}, 1, {catalogs: [gallery]});
const photo = shadow => ({id: 'photo', image: {src: pixel, alt: 'Sample', ...(shadow ? {shadow} : {})}});
const ribbon = clip => draw({title: 'Photo', blocks: [photo()], shapes: [{shape: {name: 'rectangle', rotate: 45, stroke: {color: '#B7261E', width: 6}}, text: 'New', at: {block: 'photo', edge: 'top-end', offset: -60, clip, widthPx: 400, heightPx: 40}}]});
assert.notEqual(ribbon(true), ribbon(false), 'the cut changes the outline');
assert.ok(ribbon(true).includes('>New<'), 'the text stays');

const curved = textCurve => draw({title: 'Seal', blocks: [{text: 'Body'}], shapes: [{shape: {name: 'ellipse', ...(textCurve ? {textCurve} : {})}, x: .3, y: .25, width: .3, height: .5333, text: 'QXZ'}]});
assert.ok(curved().includes('>QXZ<'));
for (const curve of ['circle', 'arch-up', 'arch-down', 'wave']) {
  const svg = curved(curve);
  for (const letter of 'QXZ') assert.ok(svg.includes(`>${letter}<`), `${curve}: ${letter} is a letter of its own`);
}

const plain = draw({title: 'Photo', blocks: [photo()]}), soft = draw({title: 'Photo', blocks: [photo('soft')]});
assert.ok(!/<filter\b/.test(plain) && /<filter\b/.test(soft), 'only a picture with a shadow has its filter');
assert.notEqual(soft, draw({title: 'Photo', blocks: [photo('hard')]}));
console.log('Overlay shape options passed: cut outlines, letters along a curve and picture shadows are drawn.');
