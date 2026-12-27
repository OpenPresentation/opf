// OPF 0.39: an imported deck reads from the top. The embedded pictures of a PowerPoint or ODP file are in `assets`, the last key, once each.
import assert from 'node:assert/strict';
import { validate } from '@openpresentation/opf';
import { toSvg } from '@openpresentation/opf-render';
import sharp from 'sharp';
import { fromPptx, toPptx } from '../dist/index.js';
import { withInlinePictures } from './helpers/inline-pictures.mjs';

// Pixels that do not compress, so the files are longer than the limit.
const picture = async (width, height, seed) => {
  let state = seed;
  const pixels = Buffer.from(Array.from({ length: width * height * 3 }, () => (state = (state * 1103515245 + 12345) % 2147483648) >> 16 & 255));
  return `data:image/png;base64,${(await sharp(pixels, { raw: { width, height, channels: 3 } }).png().toBuffer()).toString('base64')}`;
};
const photo = await picture(48, 32, 7), other = await picture(40, 40, 11);
assert.ok(photo.length > 1000 && other.length > 1000);
const deck = {
  name: 'Pictures',
  language: 'en-US',
  slides: [
    { title: 'One', image: { src: photo, alt: 'Boats in the harbor at dawn' } },
    { title: 'Two', blocks: [{ image: { src: photo, alt: 'Boats in the harbor at dawn' } }, { text: 'The same picture again.' }] },
    { title: 'Three', image: { src: other, alt: 'A map' } },
  ],
};
const imported = await fromPptx(await toPptx(deck));
assert.equal(Object.keys(imported).at(-1), 'assets');
assert.equal(Object.keys(imported.assets).length, 2, 'one entry per picture, however often it is used');
assert.ok(!JSON.stringify(imported.slides).includes('data:'), 'no slide holds embedded data');
assert.equal(imported.slides[0].image.src, 'asset:boats-harbor-dawn');
assert.equal(imported.slides[1].blocks[0].image.src, 'asset:boats-harbor-dawn');
assert.deepEqual(validate(imported, { only: ['format', 'references'] }).findings.filter(({ severity, ruleId }) => severity === 'error' || /asset|embedded/.test(ruleId)), []);

// The drawing is the one of the same deck with the data in place, and a second round trip adds nothing.
const inline = withInlinePictures(imported);
for (const index of [1, 2, 3]) assert.equal(toSvg(imported, index), toSvg(inline, index));
const again = await fromPptx(await toPptx(imported));
assert.deepEqual(again.assets, imported.assets);
assert.deepEqual(again.slides.map((slide) => slide.image ?? slide.blocks), imported.slides.map((slide) => slide.image ?? slide.blocks));
console.log('PPTX import keeps pictures in assets, once each, at the end of the document.');
