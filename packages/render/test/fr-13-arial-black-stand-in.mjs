// FR-13, the owner's choice C for black Arial (fr13-typography Q8, 2026-12-18): PowerPoint has Arial at weight 900 only as the face "Arial
// Black", which the PPTX writes. The preview draws that face where it is loaded (a system font), else the font policy's stand-in for it,
// Montserrat Black (OFL-1.1, bundled: about as wide, so lines break as in PowerPoint), and reports the stand-in by name. A weight Arial has
// (700), an engine weight without an author's request, and a strict registry keep Arial's own resolution.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {BUNDLED_FONT_MANIFEST, loadFonts} from '@openpresentation/opf-render/fonts-node';
import {toSvg} from './catalog-harness.mjs';

const fontsDir = new URL('../fonts/montserrat/', import.meta.url);
const black = 'Montserrat_900Black.ttf';
const fonts = await loadFonts({pack: 'office'});
const resolve = (registry, style) => registry.registry.resolveFont(style);

// 1. Resolution order. Not loaded: the stand-in, Montserrat at 900, reported visual and named.
{
  const resolution = resolve(fonts, {fontFamily: 'Arial', fontWeight: 900, requestedWeight: 900});
  assert.deepEqual([resolution.resolvedFamily, resolution.resolvedWeight, resolution.compatibility, resolution.weightFace, resolution.standIn],
    ['Montserrat', 900, 'visual', 'Arial Black', 'Montserrat']);
  assert.equal(resolution.substitute, true, 'the PPTX keeps writing the chosen family (Arial, as Arial Black)');
  // The resolved style draws Montserrat Black and remembers Arial, so a later run at an author's weight finds Arial Black again.
  const style = fonts.textMeasurement.resolveStyle({fontFamily: 'Arial', fontWeight: 900, requestedWeight: 900});
  assert.deepEqual([style.fontFamily, style.fontWeight, style.sourceFontFamily], ['Montserrat', 900, 'Arial']);
  const again = fonts.textMeasurement.resolveStyle({...fonts.textMeasurement.resolveStyle({fontFamily: 'Arial', fontWeight: 400}), fontWeight: 900, requestedWeight: 900});
  assert.equal(again.fontFamily, 'Montserrat', 'a block resolved to Arimo first still finds the stand-in');
  // A weight Arial has, and an engine weight with no author's request, keep Arial's own replacement.
  assert.equal(resolve(fonts, {fontFamily: 'Arial', fontWeight: 700, requestedWeight: 700}).resolvedFamily, 'Arimo');
  assert.equal(resolve(fonts, {fontFamily: 'Arial', fontWeight: 400, requestedWeight: 400}).resolvedFamily, 'Arimo');
  // An engine weight of 900 with no author's request still fails in metric mode, as before (no face of Arial's row has it).
  assert.throws(() => resolve(fonts, {fontFamily: 'Arial', fontWeight: 900}), {code: 'font-unavailable'});
}
// Loaded (a system Arial Black, here the bundled black face registered under that name): the face itself, exact, no stand-in.
{
  const installed = await loadFonts({pack: 'office', faces: [{data: new Uint8Array(readFileSync(new URL(black, fontsDir))), family: 'Arial Black', weight: 900}]});
  const resolution = resolve(installed, {fontFamily: 'Arial', fontWeight: 900, requestedWeight: 900});
  assert.deepEqual([resolution.resolvedFamily, resolution.compatibility, resolution.weightFace, resolution.standIn], ['Arial Black', 'exact', 'Arial Black', undefined]);
  const diagnostics = [];
  toSvg({design: {fontScheme: {heading: 'Arial', body: 'Arial'}}, slides: [{title: [{text: 'Black title', fontWeight: 900}]}]}, 1, {fonts: installed, onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
  assert.deepEqual(diagnostics.filter(diagnostic => diagnostic.code === 'font-weight-substituted'), [], 'what PowerPoint draws is not reported');
}

// 2. The warning: once per deck, family and weight, naming the face and the stand-in, for a title, a block and a run.
{
  const diagnostics = [];
  const svg = toSvg({design: {fontScheme: {heading: 'Arial', body: 'Arial'}, title: {fontWeight: 900}}, slides: [
    {title: 'Revenue grew in every region', blocks: [{text: 'A black paragraph.', fontWeight: 900}]},
    {title: 'Runs', text: ['Plain words and ', {text: 'black words', fontWeight: 900}, ' after them.']},
  ]}, {fonts, onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
  const reported = diagnostics.filter(diagnostic => diagnostic.code === 'font-weight-substituted');
  assert.equal(reported.length, 1);
  assert.deepEqual([reported[0].fontFamily, reported[0].weight, reported[0].drawnWeight, reported[0].weightFace, reported[0].standIn], ['Arial', 900, 900, 'Arial Black', 'Montserrat']);
  assert.match(reported[0].message, /Arial Black/);
  assert.match(reported[0].message, /Montserrat/);
  const slides = Array.isArray(svg) ? svg : [svg];
  for (const [index, path] of [[0, 'slides.0.title'], [0, 'slides.0.blocks.0.text'], [1, 'slides.1.text']]) {
    assert.match(slides[index], /font-family="Montserrat, sans-serif"/, `${path}: drawn with the stand-in`);
  }
  assert.match(slides[1], /font-family="Arimo, sans-serif"/, 'the run\'s regular words keep Arimo');
}

// 3. The bundled face: pinned in the manifest with its hash, OFL-1.1, and no Reserved Font Name (so the face may keep its name).
{
  const pack = BUNDLED_FONT_MANIFEST.packages.find(entry => entry.vendored === 'fonts/montserrat');
  assert.ok(pack, 'Montserrat is a bundled package');
  assert.equal(pack.license, 'OFL-1.1');
  assert.deepEqual(pack.reservedFontNames, []);
  const face = pack.faces.find(entry => entry.file === black);
  assert.deepEqual([face.family, face.weight, face.italic], ['Montserrat', 900, false]);
  const sha256 = data => createHash('sha256').update(data).digest('hex');
  assert.equal(sha256(readFileSync(new URL(black, fontsDir))), face.sha256);
  const license = readFileSync(new URL(pack.licenseFile, fontsDir));
  assert.equal(sha256(license), pack.licenseSha256);
  assert.doesNotMatch(license.toString('utf8').split('\n')[0], /Reserved Font Name/i, 'the copyright line reserves no name');
}
console.log('fr-13-arial-black-stand-in: ok');
