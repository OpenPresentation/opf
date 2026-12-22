// The registry keeps each successful face selection (font-registry.js `select`), because text fitting asks for the same few faces
// thousands of times. A kept selection must never differ from a fresh one: whatever was asked before, and after the faces change.
import assert from 'node:assert/strict';
import {createFontRegistry} from '../dist/font-registry.js';
import {loadFonts} from '../dist/fonts-node.js';

const office = (await loadFonts({pack: 'office'})).registry.embeddedFonts;
const keep = new Set(['Roboto', 'Roboto Medium', 'Arimo', 'Carlito', 'Tinos']);
const entries = office.filter(face => keep.has(face.family)).map(face => ({
  family: face.family, weight: face.weight, italic: face.italic, embed: face.embed, data: new Uint8Array(Buffer.from(face.dataUrl.split(',')[1], 'base64')),
}));
// Arial's named weight face, so a style that names Arial as its source selects differently at 900 (weight-faces.js).
entries.push({...entries.find(face => face.family === 'Roboto' && face.weight === 700 && !face.italic), family: 'Arial Black', weight: 900});
assert.ok(entries.length > 12, 'the office pack holds the families this test names');
const answer = (registry, style) => {
  try { return {style: registry.textMeasurement.resolveStyle(style), font: registry.resolveFont(style), width: registry.textMeasurement.measure('Agj 12', 20, style)}; }
  catch (error) { if (!error.code) throw error; return {code: error.code, message: error.message, details: error.details}; }
};

const styles = [];
for (const fontFamily of ['Roboto', 'roboto', 'Arial', 'Arial Black', 'Arimo', 'Calibri', 'Calibri Light', 'Impact', 'Anton', 'Wingdings', 'User Sans', 'Nowhere Sans'])
  for (const fontWeight of [undefined, 300, 400, 700, 900])
    for (const italic of [undefined, true])
      for (const extra of [{}, {requestedWeight: fontWeight}, {requestedWeight: String(fontWeight)}, {sourceFontFamily: 'Arial', requestedWeight: fontWeight}, {path: 'slides.0.title'}, {path: 'slides.1.title'}])
        styles.push({fontFamily, ...(fontWeight === undefined ? {} : {fontWeight}), ...(italic ? {italic} : {}), ...extra});

for (const options of [
  {substitutionPolicy: 'none', aliases: {'User Sans': 'Roboto'}},
  {substitutionPolicy: 'metric', aliases: {'User Sans': 'Roboto'}},
  {substitutionPolicy: 'visual', aliases: {'User Sans': 'Carlito'}, fallbackFamily: 'Tinos'},
]) {
  const warm = createFontRegistry(entries, options);
  // Asked in one order, and of a second registry in the opposite one, so no answer depends on which style was asked first.
  const first = styles.map(style => answer(warm, style));
  const drawn = first.filter(entry => entry.font).length;
  assert.ok(drawn > styles.length / 4, `${options.substitutionPolicy}: ${drawn} of ${styles.length} styles have a face`);
  assert.deepEqual(styles.map(style => answer(warm, style)), first, `${options.substitutionPolicy}: asking again gives the same answers`);
  const other = createFontRegistry(entries, options), again = [...styles].reverse().map(style => answer(other, style)).reverse();
  assert.deepEqual(again, first, `${options.substitutionPolicy}: the order of the questions changes no answer`);
  // One registry per sampled style: nothing was asked of it before.
  for (let index = 0; index < styles.length; index += 23)
    assert.deepEqual(first[index], answer(createFontRegistry(entries, options), styles[index]), `${options.substitutionPolicy}: ${JSON.stringify(styles[index])} equals a fresh registry's answer`);
}

// An error names the path that asked, not the one that asked first.
{
  const registry = createFontRegistry(entries, {});
  for (const path of ['slides.0.title', 'slides.3.text']) assert.equal(answer(registry, {fontFamily: 'Nowhere Sans', path}).details.path, path);
}

// A face added later wins over the replacement that stood in for it, and an error is not remembered.
{
  const without = entries.filter(face => face.family !== 'Carlito'), added = entries.filter(face => face.family === 'Carlito');
  const registry = createFontRegistry(without, {substitutionPolicy: 'metric'});
  const calibri = {fontFamily: 'Calibri', fontWeight: 400}, carlito = {fontFamily: 'Carlito', fontWeight: 400};
  assert.equal(answer(registry, calibri).code, 'font-unavailable');
  assert.equal(answer(registry, carlito).code, 'font-unavailable');
  registry.addFaces(added);
  assert.equal(answer(registry, calibri).style.fontFamily, 'Carlito');
  assert.equal(answer(registry, carlito).style.fontFamily, 'Carlito');
}
{
  const bold = entries.filter(face => face.family === 'Roboto' && face.weight === 700 && !face.italic), regular = entries.filter(face => face.family === 'Roboto' && face.weight === 400 && !face.italic);
  const registry = createFontRegistry(bold, {}), style = {fontFamily: 'Roboto', fontWeight: 400};
  assert.equal(answer(registry, style).style.fontWeight, 700, 'the nearest held weight');
  registry.addFaces(regular);
  assert.equal(answer(registry, style).style.fontWeight, 400, 'the added face replaces the kept selection');
}
console.log(`PASS ${styles.length} styles under three policies select the same face asked first, again or alone; added faces take effect.`);
