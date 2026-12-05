import assert from 'node:assert/strict';
import {unzipSync, zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {BUNDLED_FONT_MANIFEST, loadFonts} from '@openpresentation/opf-render/fonts-node';
import {KNOWN_WEIGHT_FACE_FAMILIES, splitWeightFace} from '../src/font-weights.js';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';

// DD-03: the exporter names a bundled family's weight face by its native style-link name (Montserrat SemiBold, Figtree Medium),
// so the importer must know every bundled family that has one, or a round trip would turn the face name into an OPF family.
const weightFamilies = new Set();
for (const pkg of BUNDLED_FONT_MANIFEST.packages) {
  if (pkg.pack === 'scripts') continue;
  const base = pkg.faces.find(face => face.weight === 400 && !face.italic)?.family ?? pkg.faces[0].family;
  if (pkg.faces.some(face => face.weight !== 400 && face.weight !== 700)) weightFamilies.add(base);
}
assert.deepEqual([...KNOWN_WEIGHT_FACE_FAMILIES].sort(), [...weightFamilies].sort(), 'KNOWN_WEIGHT_FACE_FAMILIES lists exactly the bundled families with a face at a weight other than 400 and 700');
for (const [name, expected] of [
  ['Montserrat SemiBold', {family: 'Montserrat', weight: 600, italic: false}],
  ['Source Sans 3 Semibold', {family: 'Source Sans 3', weight: 600, italic: false}],
  ['Playfair Display Black', {family: 'Playfair Display', weight: 900, italic: false}],
  ['Raleway Light', {family: 'Raleway', weight: 300, italic: false}],
  ['Red Hat Display Black', {family: 'Red Hat Display', weight: 900, italic: false}],
]) assert.deepEqual(splitWeightFace(name), expected, name);
assert.equal(splitWeightFace('Red Hat Text Bold'), undefined, 'a bundled family without weight faces is not split');

// Export a Montserrat deck whose quote and metric draw engine-chosen weights (600 quote body, 500 attribution and label), then
// import it as PowerPoint-authored text: the weight faces come back as Montserrat with bold from 600, never as a face name.
const fonts = await loadFonts({pack: 'office'});
const source = {design: {fontScheme: 'montserrat'}, slides: [
  {title: 'Weights', quote: {text: 'Retain the selected source.', attribution: 'Reviewer', source: 'Recorded interview'}},
  {title: 'Metric', metric: {value: '42%', label: 'Adoption', description: 'Share of teams'}},
]};
const files = unzipSync(await toPptx(structuredClone(source), {fonts, strictAssets: true}));
const decoder = new TextDecoder(), encoder = new TextEncoder();
const typefaces = new Set();
for (const name of Object.keys(files).filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name))) {
  const xml = decoder.decode(files[name]);
  for (const match of xml.matchAll(/<a:latin typeface="([^"]+)"/g)) typefaces.add(match[1]);
  files[name] = encoder.encode(xml.replace(/<p:custDataLst>[^]*?<\/p:custDataLst>/g, ''));
}
assert.ok(typefaces.has('Montserrat SemiBold') && typefaces.has('Montserrat Medium'), `the export names the bundled weight faces (${[...typefaces].join(', ')})`);
const round = await fromPptx(zipSync(files));
assert.equal(validate(round, {only: ['format']}).valid, true);
const text = JSON.stringify(round);
assert.ok(!text.includes('Montserrat SemiBold') && !text.includes('Montserrat Medium'), 'native weight-face names must not reach OPF');
