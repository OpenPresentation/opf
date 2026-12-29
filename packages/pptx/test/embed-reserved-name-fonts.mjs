// DD-30b: a family whose OFL reserves its own name (Lora, Carlito, Raleway, Playfair Display, Lato, ...) may be distributed under
// that name only as the file its copyright holder released: a subset, instance or conversion is a modified version and may not
// carry the name (font-licensing.md, "Reserved Font Names", owner decision 2026-09-29). `embedFonts: "open"` writes whole faces,
// so each such face goes into the PPTX byte for byte as the pinned upstream file (manifest `upstreamFile.sha256`), under its own
// name, never subset or renamed. The gazette theme (Lora headings over Figtree) is the default-catalog case.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {strFromU8, unzipSync} from 'fflate';
import {fontPolicyFor} from '@openpresentation/opf';
import {BUNDLED_FONT_MANIFEST, loadFonts} from '@openpresentation/opf-render/fonts-node';
import {toPptx} from './helpers/default-catalog.mjs';
import {EMBED_FONT_MAX_BYTES, trueTypeFaceInfo} from '../dist/embed-fonts.js';

let checks = 0;
const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const slides = [
  {layout: 'cover', title: 'Old wheat, new fields', subtitle: 'Harvest report'},
  {title: 'Words with weight', text: ['Crews cut ', {text: 'in July', bold: true}, ', the straw turns ', {text: 'gold', italic: true}, ' and the mill ', {text: 'buys it all', bold: true, italic: true}, '.']},
];

// What the package says about its embedded fonts: [{typeface, slots: [{slot, data}]}], data the TrueType file inside each EOT.
function embeddedFonts(pptx) {
  const parts = unzipSync(pptx);
  const presentation = strFromU8(parts['ppt/presentation.xml']);
  const rels = strFromU8(parts['ppt/_rels/presentation.xml.rels']);
  const target = new Map([...rels.matchAll(/<Relationship Id="(rId\d+)" Type="[^"]+" Target="([^"]+)"\/>/g)].map(([, id, path]) => [id, path]));
  const list = /<p:embeddedFontLst>([\s\S]*?)<\/p:embeddedFontLst>/.exec(presentation)?.[1] ?? '';
  return [...list.matchAll(/<p:embeddedFont><p:font typeface="([^"]+)"[^>]*\/>([\s\S]*?)<\/p:embeddedFont>/g)].map(([, typeface, slotXml]) => ({
    typeface,
    slots: [...slotXml.matchAll(/<p:(\w+) r:id="(rId\d+)"\/>/g)].map(([, slot, id]) => {
      const eot = parts[`ppt/${target.get(id)}`];
      const fontDataSize = new DataView(eot.buffer, eot.byteOffset, eot.byteLength).getUint32(4, true);
      return {slot, data: eot.subarray(eot.length - fontDataSize)};
    }),
  }));
}

// Every bundled family whose name contains one of its package's Reserved Font Names and that the export embeds (an open policy
// row, TrueType faces under the size limit): today Carlito, PT Serif, Lora, Merriweather Sans, Source Sans 3, Raleway, Playfair
// Display and Lato. The Noto Sans CJK families reserve "Source", not their own name, and are over the size limit.
const reserved = [];
for (const pkg of BUNDLED_FONT_MANIFEST.packages) {
  const names = (pkg.reservedFontNames ?? []).map(name => name.toLowerCase());
  for (const family of new Set(pkg.faces.map(face => face.family))) {
    if (!names.some(name => family.toLowerCase().includes(name))) continue;
    if (fontPolicyFor(family)?.embeddableByOpf !== true) continue;
    reserved.push({family, pkg});
  }
}
for (const family of ['Lora', 'Carlito', 'Raleway', 'Playfair Display']) assert.ok(reserved.some(item => item.family === family), `${family} reserves its own name and is checked`);

// Each embedded face of a reserved-name family is a whole upstream file of its package, byte for byte, named as upstream names it.
function assertUnmodified(embedded, {family, pkg}, label) {
  const upstream = new Map(pkg.faces.map(face => [face.upstreamFile?.sha256, face]));
  const entries = embedded.filter(entry => entry.typeface === family || entry.typeface.startsWith(`${family} `));
  assert.ok(entries.length, `${label}: ${family} is embedded`);
  for (const {typeface, slots} of entries) {
    assert.ok(slots.length, `${label}: ${typeface} has a face`);
    for (const {slot, data} of slots) {
      const face = upstream.get(sha256(data));
      assert.ok(face, `${label}: ${typeface} ${slot} is a pinned upstream file of ${pkg.name}, byte for byte (not subset, instanced or converted)`);
      assert.equal(face.sha256, face.upstreamFile.sha256, `${label}: the bundled ${face.file} is the upstream file`);
      assert.ok(data.length <= EMBED_FONT_MAX_BYTES);
      assert.equal(trueTypeFaceInfo(data).names.family, typeface, `${label}: ${typeface} ${slot} keeps the upstream family name (name ID 1), never a renamed one`);
    }
  }
  return entries;
}

// The gazette theme: Lora's four style links, each the pinned cyrealtype/Lora-Cyrillic TTF, beside Figtree.
{
  const diagnostics = [];
  const pptx = await toPptx({name: 'Fenwick Grain Trust', design: {theme: 'gazette'}, slides}, {fonts, embedFonts: 'open', onDiagnostic: item => diagnostics.push(item)});
  const embedded = embeddedFonts(pptx);
  const lora = reserved.find(item => item.family === 'Lora');
  const [entry] = assertUnmodified(embedded, lora, 'gazette');
  assert.equal(entry.typeface, 'Lora');
  assert.deepEqual(entry.slots.map(({slot}) => slot), ['regular', 'bold', 'italic', 'boldItalic']);
  const files = {regular: 'Lora-Regular.ttf', bold: 'Lora-Bold.ttf', italic: 'Lora-Italic.ttf', boldItalic: 'Lora-BoldItalic.ttf'};
  for (const {slot, data} of entry.slots) assert.equal(sha256(data), lora.pkg.faces.find(face => face.file === files[slot]).upstreamFile.sha256, `gazette: Lora ${slot} is ${files[slot]}`);
  assert.ok(embedded.some(item => item.typeface === 'Figtree'), 'gazette: Figtree is embedded too');
  assert.deepEqual(diagnostics.filter(item => item.code === 'font-not-embedded'), [], 'gazette: every open typeface was embedded');
  checks++;
}

// Every reserved-name family, as both heading and body: embedded whole, under its own name.
for (const item of reserved) {
  const diagnostics = [];
  const pptx = await toPptx({name: `${item.family} check`, design: {fontScheme: {heading: item.family, body: item.family}}, slides}, {fonts, embedFonts: 'open', onDiagnostic: note => diagnostics.push(note)});
  const entries = assertUnmodified(embeddedFonts(pptx), item, item.family);
  assert.ok(entries.some(entry => entry.typeface === item.family && entry.slots.some(({slot}) => slot === 'regular')), `${item.family}: its regular face is embedded`);
  assert.deepEqual(diagnostics.filter(note => note.code === 'font-not-embedded' && (note.family === item.family || note.family?.startsWith(`${item.family} `))), [], `${item.family}: nothing skipped`);
  checks++;
}

console.log(`embed-reserved-name-fonts: ${checks} checks passed (${reserved.map(item => item.family).join(', ')})`);
