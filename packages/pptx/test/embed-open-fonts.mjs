// DD-30: `embedFonts: "open"` writes the open faces a deck names into the PPTX (ppt/fonts/*.fntdata, EOT 0x00020002 around the
// unchanged TrueType face, p:embeddedFontLst), so PowerPoint shows them where they are not installed. The default embeds nothing
// and leaves the bytes as they were; a licensed font is never embedded.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {strFromU8, unzipSync} from 'fflate';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';
import {typefacesNotOfficeSafe} from '../dist/index.js';
import {EMBED_FONT_LICENSES, editableEmbeddingAllowed, trueTypeFaceInfo, trueTypeToEot} from '../dist/embed-fonts.js';

let checks = 0;
const renderRoot = path.dirname(createRequire(import.meta.url).resolve('@openpresentation/opf-render/package.json'));
const figtree = name => new Uint8Array(readFileSync(path.join(renderRoot, 'fonts/figtree', name)));
const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const deck = (extra = {}) => ({
  name: 'Harbor Lantern Cooperative',
  design: {theme: 'studio'},
  slides: [
    {layout: 'cover', title: 'Lighting the harbor walk', subtitle: 'Annual members meeting'},
    {title: 'Words with weight', text: ['Crews work ', {text: 'every night', bold: true}, ' and the walk stays ', {text: 'lit', italic: true}, ' for ', {text: 'everyone', bold: true, italic: true}, '.']},
  ],
  ...extra,
});

// A spec-offset EOT reader, independent of the writer: the fixed header, the four names, the trailer and the font data.
function readEot(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const header = {eotSize: view.getUint32(0, true), fontDataSize: view.getUint32(4, true), version: view.getUint32(8, true), flags: view.getUint32(12, true),
    charset: bytes[26], italic: bytes[27], weight: view.getUint32(28, true), fsType: view.getUint16(32, true), magic: view.getUint16(34, true)};
  let at = 80;
  const names = [];
  for (let index = 0; index < 4; index++) {
    assert.equal(view.getUint16(at, true), 0, 'name padding');
    const size = view.getUint16(at + 2, true);
    let value = '';
    for (let offset = 0; offset < size; offset += 2) value += String.fromCharCode(view.getUint16(at + 4 + offset, true));
    names.push(value);
    at += 4 + size;
  }
  assert.equal(view.getUint16(at, true), 0, 'Padding5');
  assert.equal(view.getUint16(at + 2, true), 0, 'no RootString');
  const trailer = {rootChecksum: view.getUint32(at + 4, true), eudcCodePage: view.getUint32(at + 8, true), signatureSize: view.getUint16(at + 14, true), eudcFlags: view.getUint32(at + 16, true), eudcSize: view.getUint32(at + 20, true)};
  return {header, names, trailer, data: bytes.subarray(at + 24)};
}

// The default and "none" leave the package as it was: no font part, no list, no flag.
{
  const plain = await toPptx(deck(), {fonts});
  assert.deepEqual(await toPptx(deck(), {fonts, embedFonts: 'none'}), plain, 'embedFonts none is the default export byte for byte');
  const parts = unzipSync(plain);
  assert.equal(Object.keys(parts).some(name => name.startsWith('ppt/fonts/')), false);
  assert.doesNotMatch(strFromU8(parts['ppt/presentation.xml']), /embeddedFontLst|embedTrueTypeFonts/);
  await assert.rejects(toPptx(deck(), {fonts, embedFonts: 'all'}), error => error.code === 'invalid-embed-fonts-option');
  checks++;
}

// "open": Figtree (studio's family) in its four style links, each the bundled TrueType file unchanged inside an EOT.
const diagnostics = [];
const embedded = await toPptx(deck(), {fonts, embedFonts: 'open', onDiagnostic: item => diagnostics.push(item)});
const parts = unzipSync(embedded);
{
  const presentation = strFromU8(parts['ppt/presentation.xml']);
  const open = /<p:presentation\b[^>]*>/.exec(presentation)[0];
  assert.match(open, /\bembedTrueTypeFonts="1"/);
  assert.doesNotMatch(open, /saveSubsetFonts/, 'whole faces: PowerPoint keeps them whole when it saves');
  assert.match(presentation, /<p:notesSz\b[^>]*\/><p:embeddedFontLst>[\s\S]*<\/p:embeddedFontLst>[\s\S]*<p:defaultTextStyle>/, 'schema order: after notesSz, before defaultTextStyle');
  const list = /<p:embeddedFontLst>([\s\S]*?)<\/p:embeddedFontLst>/.exec(presentation)[1];
  const entries = [...list.matchAll(/<p:embeddedFont><p:font typeface="([^"]+)"[^>]*\/>((?:<p:\w+ r:id="rId\d+"\/>)+)<\/p:embeddedFont>/g)].map(([, typeface, slots]) => [typeface, [...slots.matchAll(/<p:(\w+) r:id="(rId\d+)"/g)].map(match => [match[1], match[2]])]);
  const figtreeEntry = entries.find(([typeface]) => typeface === 'Figtree');
  assert.ok(figtreeEntry, 'Figtree is embedded');
  assert.deepEqual(figtreeEntry[1].map(([slot]) => slot), ['regular', 'bold', 'italic', 'boldItalic']);
  for (const [typeface] of entries) assert.match(typeface, /^Figtree( Medium| SemiBold)?$/, 'only the deck\'s open typefaces are embedded');
  assert.match(strFromU8(parts['[Content_Types].xml']), /<Default Extension="fntdata" ContentType="application\/x-fontdata"\/>/);
  const rels = strFromU8(parts['ppt/_rels/presentation.xml.rels']);
  const relationships = new Map([...rels.matchAll(/<Relationship Id="(rId\d+)" Type="([^"]+)" Target="([^"]+)"\/>/g)].map(([, id, type, target]) => [id, {type, target}]));
  const ids = [...rels.matchAll(/<Relationship\b[^>]*\bId="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'relationship ids are unique');
  const files = {regular: 'Figtree_400Regular.ttf', bold: 'Figtree_700Bold.ttf', italic: 'Figtree_400Regular_Italic.ttf', boldItalic: 'Figtree_700Bold_Italic.ttf'};
  for (const [slot, id] of figtreeEntry[1]) {
    const relationship = relationships.get(id);
    assert.equal(relationship.type, 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/font');
    assert.match(relationship.target, /^fonts\/font\d+\.fntdata$/);
    const eot = readEot(parts[`ppt/${relationship.target}`]);
    const source = figtree(files[slot]);
    assert.deepEqual([eot.header.version, eot.header.flags, eot.header.magic], [0x00020002, 0, 0x504c], `${slot}: version, flags (uncompressed), magic`);
    assert.equal(eot.header.eotSize, parts[`ppt/${relationship.target}`].length);
    assert.equal(eot.header.fontDataSize, source.length);
    assert.deepEqual(eot.data, source, `${slot}: the font data is the bundled face, byte for byte`);
    assert.equal(eot.header.weight, slot.startsWith('bold') ? 700 : 400);
    assert.equal(eot.header.italic, slot.toLowerCase().includes('italic') ? 1 : 0);
    assert.equal(eot.names[0], 'Figtree\0', 'FamilyName is name ID 1 with its terminating NUL, as Windows writes it');
    assert.deepEqual([eot.trailer.rootChecksum, eot.trailer.eudcCodePage, eot.trailer.signatureSize, eot.trailer.eudcFlags, eot.trailer.eudcSize], [0x50475342, 1252, 0, 0, 0]);
  }
  assert.deepEqual(diagnostics.filter(item => item.code === 'font-not-embedded'), [], 'every open typeface of the deck was embedded');
  assert.deepEqual(typefacesNotOfficeSafe(embedded), [], 'an embedded typeface is drawn from its own face wherever the file opens');
  assert.ok(typefacesNotOfficeSafe(await toPptx(deck(), {fonts})).includes('Figtree'), 'without embedding Figtree is still named');
  checks++;
}

// Deterministic: the same deck and handle give the same bytes.
{
  assert.deepEqual(await toPptx(deck(), {fonts, embedFonts: 'open'}), embedded);
  checks++;
}

// Licensed fonts are never embedded or reported; a family with no license record is reported, not embedded.
{
  const notes = [];
  // Brand Sans has no face here: the preview draws it with the fallback family, which is never embedded under its name either.
  const withFallback = await loadFonts({pack: 'office', substitutionPolicy: 'visual', fallbackFamily: 'Figtree'});
  const bytes = await toPptx(deck({design: {theme: 'studio', fontScheme: {heading: 'Aptos', body: 'Brand Sans'}}}), {fonts: withFallback, embedFonts: 'open', onDiagnostic: item => notes.push(item)});
  const presentation = strFromU8(unzipSync(bytes)['ppt/presentation.xml']);
  assert.doesNotMatch(presentation, /typeface="(?:Aptos|Intos)"/, 'Aptos is licensed, and its preview replacement is never written under its name');
  const skipped = notes.filter(item => item.code === 'font-not-embedded');
  assert.deepEqual(skipped.map(item => [item.family, item.reason]), [['Brand Sans', 'license']]);
  checks++;
}

// Import reads an embedded export as it reads the same export without fonts: the same deck, and no font finding.
{
  const plainNotes = [], embeddedNotes = [];
  const plain = await fromPptx(await toPptx(deck(), {fonts}), {onDiagnostic: item => plainNotes.push(item)});
  const round = await fromPptx(embedded, {onDiagnostic: item => embeddedNotes.push(item)});
  assert.deepEqual(round, plain);
  assert.deepEqual(embeddedNotes.map(item => item.code), plainNotes.map(item => item.code));
  checks++;
}

// The parts: the permission rule, TrueType only, and the EOT around a face.
{
  assert.deepEqual(EMBED_FONT_LICENSES, ['OFL-1.1', 'Apache-2.0', 'MIT', 'UFL-1.0']);
  for (const [fsType, allowed] of [[0, true], [0x0008, true], [0x0108, true], [0x0100, true], [0x0002, false], [0x0004, false], [0x0208, false], [0x000c, true]]) assert.equal(editableEmbeddingAllowed(fsType), allowed, `fsType ${fsType}`);
  const regular = figtree('Figtree_400Regular.ttf'), info = trueTypeFaceInfo(regular);
  assert.equal(info.names.family, 'Figtree');
  assert.equal(info.weight, 400);
  const cff = new Uint8Array(regular);
  cff.set([0x4f, 0x54, 0x54, 0x4f], 0);
  assert.equal(trueTypeFaceInfo(cff), undefined, 'CFF (OTTO) data is not a TrueType face');
  assert.equal(trueTypeFaceInfo(new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0, 0, 0, 0, 0])), undefined, 'WOFF2 is not a TrueType face');
  const eot = readEot(trueTypeToEot(regular, info));
  assert.deepEqual(eot.data, regular);
  assert.deepEqual(eot.names, ['Figtree\0', 'Regular\0', `${info.names.version}\0`, `${info.names.full}\0`]);
  checks++;
}

console.log(`embed open fonts: ${checks} checks passed`);
