// DD-40c: p:embeddedFont/p:font@pitchFamily follows GDI's tmPitchAndFamily: PANOSE serif styles 2 to 10 are roman (0x10),
// 11 to 15 (normal, obtuse, perpendicular sans, flared, rounded) are swiss (0x20), and a variable pitch face adds 2.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {pitchFamilyOf, trueTypeFaceInfo} from '../dist/embed-fonts.js';

const renderRoot = path.dirname(createRequire(import.meta.url).resolve('@openpresentation/opf-render/package.json'));
const first = dir => {
  const base = path.join(renderRoot, 'fonts', dir);
  const file = readdirSync(base).find(name => /(^|_400|-)Regular.ttf$/.test(name));
  return trueTypeFaceInfo(new Uint8Array(readFileSync(path.join(base, file))));
};
// Carlito's PANOSE serif style is 15 (rounded, a sans style): swiss (34), as GDI and PowerPoint report it; it was 18. The faces whose
// PANOSE carries no usable family (all zero, or serif style 0 and 1) stay variable pitch with no family (2), as before.
const expected = {carlito: 34, figtree: 2, inter: 2, 'red-hat-text': 2, lora: 2, 'libre-caslon-text': 2};
for (const [dir, value] of Object.entries(expected)) assert.equal(pitchFamilyOf(first(dir)), value, dir);

// The rule itself.
const face = (panose, fixedPitch = false) => ({panose, fixedPitch});
for (let serif = 2; serif <= 10; serif++) assert.equal(pitchFamilyOf(face([2, serif, 0, 0, 0, 0, 0, 0, 0, 0])), 18, `serif style ${serif}`);
for (let serif = 11; serif <= 15; serif++) assert.equal(pitchFamilyOf(face([2, serif, 0, 0, 0, 0, 0, 0, 0, 0])), 34, `sans style ${serif}`);
assert.equal(pitchFamilyOf(face(new Array(10).fill(0))), 2, 'PANOSE all zero stays unclassified');
assert.equal(pitchFamilyOf(face([2, 11, 0, 9, 0, 0, 0, 0, 0, 0])), 0x31, 'monospaced');
assert.equal(pitchFamilyOf(face([3, 0, 0, 0, 0, 0, 0, 0, 0, 0])), 0x42, 'script');
assert.equal(pitchFamilyOf(face([4, 0, 0, 0, 0, 0, 0, 0, 0, 0])), 0x52, 'decorative');
console.log('DD-40c pitchFamily passed.');
