import {fontPolicyFor} from '@openpresentation/opf';
import {splitWeightFace} from './font-weights.js';
import {compareFontNames, inventoryTypefaces, packageFontsUsed} from './typeface-inventory.js';

// DD-30: the open font faces a deck uses, written into the PPTX so PowerPoint shows them where they are not installed
// (`embedFonts: "open"`). Only a face whose family's font-policy row is openly licensed (`licenseClass: "open"`, an allowed
// license, `embeddableByOpf`) and whose OS/2 fsType lets an editable document carry it is embedded; a licensed font, or a
// replacement drawn under a licensed font's name, never is.
//
// The package format is the one PowerPoint writes when it saves with "Embed fonts in the file" (FF-13 audited its output) and
// LibreOffice Impress writes and reads:
// - `ppt/fonts/fontN.fntdata` (content type application/x-fontdata), one part per face, each an Embedded OpenType (EOT,
//   W3C submission 2008) of version 0x00020002 whose font data is the face's own TrueType file, unchanged and uncompressed
//   (flags 0, as LibreOffice writes it; PowerPoint's own saves are MicroType Express-compressed subsets, flags 5);
// - one relationship of type .../relationships/font per part from the presentation;
// - `p:embeddedFontLst` in presentation.xml (after notesSz, before defaultTextStyle): one `p:embeddedFont` per typeface the
//   slides name, with up to four faces (`p:regular`, `p:bold`, `p:italic`, `p:boldItalic`), each the face whose own legacy
//   family name (name ID 1) and style-link bits are that typeface and that style, as Windows looks a typeface up;
// - `embedTrueTypeFonts="1"` on the presentation, and no `saveSubsetFonts`, so PowerPoint keeps whole faces when it saves.
//
// Whole faces, not subsets: a subset holds only the characters the deck has, so text typed in PowerPoint falls back to another
// font, and a subset is a modified font (its family would need renaming where the OFL reserves its name, as Lora, Lato,
// Raleway and Playfair Display do). The face is the same bytes the preview draws with, so the export stays deterministic.

const EOT_VERSION = 0x00020002, EOT_MAGIC = 0x504c;
// RootStringCheckSum of an empty RootString: the byte sum (0) XORed with 0x50475342 (EOT 2.2).
const EMPTY_ROOT_CHECKSUM = 0x50475342;
// The EUDC code page LibreOffice writes (1252); no EUDC font is embedded.
const EUDC_CODE_PAGE = 1252;
const FONT_CONTENT_TYPE = 'application/x-fontdata';
const FONT_RELATIONSHIP = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/font';
/** The licenses a face may be embedded under (the bundling rule of docs/programs/font-fidelity-everywhere/font-licensing.md). */
export const EMBED_FONT_LICENSES = Object.freeze(['OFL-1.1', 'Apache-2.0', 'MIT', 'UFL-1.0']);
/**
 * Faces larger than this are not embedded (`font-not-embedded`, reason `size`): a whole CJK or color emoji face is 5 to 25 MB.
 * The bundled Latin, Greek, Cyrillic, Arabic and Hebrew faces are all under it.
 */
export const EMBED_FONT_MAX_BYTES = 2 * 1024 * 1024;
const SLOTS = Object.freeze([['regular', false, false], ['bold', true, false], ['italic', false, true], ['boldItalic', true, true]]);

const decoder = new TextDecoder(), encoder = new TextEncoder();
const escapeXml = value => String(value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'}[char]));

// ---- sfnt reading (big-endian tables of a TrueType file) ----

function sfntTables(data) {
  if (!(data instanceof Uint8Array) || data.length < 12) return undefined;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const version = view.getUint32(0);
  // TrueType outlines only: 0x00010000 or 'true'. CFF ('OTTO'), collections and WOFF are not EOT font data PowerPoint reads.
  if (version !== 0x00010000 && version !== 0x74727565) return undefined;
  const count = view.getUint16(4), tables = new Map();
  for (let index = 0; index < count; index++) {
    const at = 12 + index * 16;
    if (at + 16 > data.length) return undefined;
    const tag = String.fromCharCode(data[at], data[at + 1], data[at + 2], data[at + 3]);
    const offset = view.getUint32(at + 8), length = view.getUint32(at + 12);
    if (offset + length > data.length) return undefined;
    tables.set(tag, {offset, length});
  }
  return tables.has('glyf') && tables.has('head') && tables.has('name') ? {view, tables} : undefined;
}

// A name record's string (name ID `id`): Windows Unicode English first, then any Windows Unicode, then Macintosh Roman English.
function nameString(data, {view, tables}, id) {
  const table = tables.get('name');
  const count = view.getUint16(table.offset + 2), storage = table.offset + view.getUint16(table.offset + 4);
  const records = [];
  for (let index = 0; index < count; index++) {
    const at = table.offset + 6 + index * 12;
    if (at + 12 > table.offset + table.length) break;
    const [platform, encoding, language, name, length, offset] = [0, 2, 4, 6, 8, 10].map(field => view.getUint16(at + field));
    if (name === id) records.push({platform, encoding, language, length, start: storage + offset});
  }
  const rank = record => record.platform === 3 && (record.encoding === 1 || record.encoding === 10) ? (record.language === 0x409 ? 0 : 1) : record.platform === 1 && record.encoding === 0 && record.language === 0 ? 2 : 3;
  const record = records.filter(item => rank(item) < 3 && item.start + item.length <= data.length).sort((a, b) => rank(a) - rank(b))[0];
  if (!record) return '';
  const bytes = data.subarray(record.start, record.start + record.length);
  if (record.platform === 1) return String.fromCharCode(...bytes);
  let value = '';
  for (let index = 0; index + 1 < bytes.length; index += 2) value += String.fromCharCode((bytes[index] << 8) | bytes[index + 1]);
  return value;
}

/** What the EOT header and the embedded-font list read from a TrueType face, or undefined when it is not one. */
export function trueTypeFaceInfo(data) {
  const sfnt = sfntTables(data);
  if (!sfnt) return undefined;
  const {view, tables} = sfnt, os2 = tables.get('OS/2'), head = tables.get('head'), post = tables.get('post');
  const u16 = (table, at) => table && at + 2 <= table.length ? view.getUint16(table.offset + at) : 0;
  const u32 = (table, at) => table && at + 4 <= table.length ? view.getUint32(table.offset + at) : 0;
  const panose = os2 && os2.length >= 42 ? [...data.subarray(os2.offset + 32, os2.offset + 42)] : new Array(10).fill(0);
  return {
    // A face with no OS/2 table carries no embedding restriction (OpenType: fsType is in OS/2).
    fsType: os2 ? u16(os2, 8) : 0,
    weight: os2 ? u16(os2, 4) : 400,
    italic: os2 ? (u16(os2, 62) & 1) === 1 : false,
    panose,
    unicodeRanges: [42, 46, 50, 54].map(at => u32(os2, at)),
    codePageRanges: os2 && u16(os2, 0) >= 1 ? [78, 82].map(at => u32(os2, at)) : [0, 0],
    checkSumAdjustment: u32(head, 8),
    fixedPitch: u32(post, 12) !== 0,
    names: {family: nameString(data, sfnt, 1), style: nameString(data, sfnt, 2), version: nameString(data, sfnt, 5), full: nameString(data, sfnt, 4)},
  };
}

/**
 * Whether an editable document may carry the face (OS/2 fsType): installable (no restriction bits) or editable (0x0008).
 * Restricted (0x0002), preview-and-print only (0x0004 without 0x0008) and bitmap-only (0x0200) faces are not embedded: a
 * preview-and-print face would make PowerPoint open the deck read-only. No-subsetting (0x0100) is fine, since the whole face is written.
 */
export function editableEmbeddingAllowed(fsType) {
  if (fsType & 0x0200) return false;
  const usage = fsType & 0x000f;
  return usage === 0 || (usage & 0x0008) !== 0;
}

// The Windows pitch and family byte for `p:font pitchFamily` (fixed 1 or variable 2, plus roman 0x10, swiss 0x20, modern 0x30,
// script 0x40, decorative 0x50), from the face's PANOSE and post table, as PowerPoint writes it (Carlito: 34).
// PANOSE Latin Text serif styles 2 to 10 are serifed (roman); 11 to 15 (normal, obtuse and perpendicular sans, flared, rounded) are sans (swiss).
export function pitchFamilyOf(info) {
  const [kind, serif, , proportion] = info.panose;
  const fixed = info.fixedPitch || (kind === 2 && proportion === 9);
  const family = fixed ? 0x30 : kind === 3 ? 0x40 : kind === 4 ? 0x50 : kind === 2 && serif >= 11 && serif <= 15 ? 0x20 : kind === 2 && serif >= 2 ? 0x10 : 0;
  return family | (fixed ? 1 : 2);
}

/** The EOT (version 0x00020002, uncompressed, unencrypted) that carries the TrueType face `data` unchanged. */
export function trueTypeToEot(data, info = trueTypeFaceInfo(data)) {
  if (!info) throw new TypeError('trueTypeToEot needs a TrueType font.');
  // Each name: Padding (u16 0), size in bytes (u16), UTF-16LE text with a terminating NUL, as Windows and LibreOffice write it.
  const name = value => {
    const bytes = new Uint8Array((value.length + 1) * 2);
    for (let index = 0; index < value.length; index++) { const code = value.charCodeAt(index); bytes[index * 2] = code & 0xff; bytes[index * 2 + 1] = code >> 8; }
    return bytes;
  };
  const names = [info.names.family, info.names.style, info.names.version, info.names.full].map(name);
  // 80 bytes of fixed fields, each name with its padding and size, then 24 bytes from Padding5 to EUDCFontSize.
  const headerSize = 80 + names.reduce((sum, bytes) => sum + 4 + bytes.length, 0) + 24;
  const out = new Uint8Array(headerSize + data.length), view = new DataView(out.buffer);
  let at = 0;
  const u8 = value => { out[at++] = value; }, u16 = value => { view.setUint16(at, value, true); at += 2; }, u32 = value => { view.setUint32(at, value >>> 0, true); at += 4; };
  u32(out.length); u32(data.length); u32(EOT_VERSION); u32(0);
  for (const value of info.panose) u8(value);
  u8(0); u8(info.italic ? 1 : 0); u32(info.weight); u16(info.fsType); u16(EOT_MAGIC);
  for (const value of info.unicodeRanges) u32(value);
  for (const value of info.codePageRanges) u32(value);
  u32(info.checkSumAdjustment);
  for (let index = 0; index < 4; index++) u32(0);
  for (const bytes of names) { u16(0); u16(bytes.length); out.set(bytes, at); at += bytes.length; }
  u16(0); u16(0); // Padding5, RootStringSize 0 (no RootString).
  u32(EMPTY_ROOT_CHECKSUM); u32(EUDC_CODE_PAGE);
  u16(0); u16(0); // Padding6, SignatureSize 0.
  u32(0); u32(0); // EUDCFlags, EUDCFontSize 0.
  if (at !== headerSize) throw new Error(`EOT header is ${at} bytes, expected ${headerSize}.`);
  out.set(data, at);
  return out;
}

function decodeDataUrl(url) {
  const comma = String(url ?? '').indexOf(',');
  if (comma < 0) return undefined;
  const binary = atob(url.slice(comma + 1)), bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

const sameName = (left, right) => typeof left === 'string' && typeof right === 'string' && left.toLowerCase() === right.toLowerCase();

// The policy row that licenses `typeface`: its own, else (a weight face the exporter writes, "Figtree SemiBold") its family's.
function policyRowOf(typeface) {
  return fontPolicyFor(typeface) ?? (splitWeightFace(typeface) ? fontPolicyFor(splitWeightFace(typeface).family) : undefined);
}
const embeddablePolicy = row => row?.licenseClass === 'open' && row.embeddableByOpf === true && EMBED_FONT_LICENSES.includes(row.license);

/**
 * The faces of `typeface` the fonts handle holds, by slot: for each style link (regular, bold, italic, bold italic) the face the
 * registry draws that family, weight and posture with, kept only when it is the family itself (never a substitute or a style
 * fallback) and its own legacy family name and style-link bits are this typeface and slot.
 */
function facesOf(typeface, fonts) {
  const resolveFont = fonts?.textMeasurement?.resolveFont, select = fonts?.registry?.selectEmbeddedFonts;
  if (typeof resolveFont !== 'function' || typeof select !== 'function') return [];
  const split = splitWeightFace(typeface), family = split?.family ?? typeface, base = split?.weight ?? 400;
  if (split?.italic) return [];
  const found = [];
  for (const [slot, bold, italic] of SLOTS) {
    const weight = bold ? 700 : base;
    let resolution;
    try { resolution = resolveFont({fontFamily: family, fontWeight: weight, italic}); } catch { continue; }
    const face = resolution?.fontFace;
    if (!resolution || resolution.substitute || resolution.styleFallback || !sameName(resolution.resolvedFamily, family) || resolution.resolvedWeight !== weight || !!resolution.italic !== italic) continue;
    if (!face || !sameName(face.family, typeface) || face.bold !== bold || face.italic !== italic) continue;
    const [entry] = select(candidate => sameName(candidate.family, resolution.resolvedFamily) && candidate.weight === weight && !!candidate.italic === italic);
    if (entry) found.push({slot, entry});
  }
  return found;
}

// The typefaces the finished package names (runs, bullets and the themes it resolves), in a stable order.
function packageTypefaces(output) {
  const parts = {};
  for (const [path, [bytes]] of Object.entries(output)) if (/^ppt\/.*\.xml$/.test(path)) parts[path] = bytes;
  return packageFontsUsed(inventoryTypefaces(parts, {nested: false})).filter(name => !name.startsWith('+')).sort(compareFontNames);
}

/**
 * The faces to prepare before embedding: each style link (regular, bold, italic, bold italic) of every openly licensed typeface
 * the package names, as measurement requests for the fonts handle's `ensure`. A handle that loads only the faces a deck draws
 * then holds the others too, so a title drawn only in bold also carries its regular face for editing in PowerPoint.
 */
export function openFaceRequests(output) {
  const requests = [];
  for (const typeface of packageTypefaces(output)) {
    if (!embeddablePolicy(policyRowOf(typeface))) continue;
    const split = splitWeightFace(typeface), family = split?.family ?? typeface, base = split?.weight ?? 400;
    if (split?.italic) continue;
    for (const [, bold, italic] of SLOTS) requests.push({text: 'Aa', size: 24, style: {fontFamily: family, fontWeight: bold ? 700 : base, italic}});
  }
  return requests;
}

/**
 * Writes the open faces the finished package names into `output` (path -> [bytes, zip options]) and returns what it did:
 * `{embedded: [{typeface, slots}], skipped: [{typeface, reason}]}`. Reports `font-not-embedded` (info) once for each openly licensed
 * typeface it could not embed, and for each typeface with no license record. Licensed typefaces are left to the reader's machine.
 */
export function embedOpenFonts(output, {fonts, report, zipOptions} = {}) {
  const typefaces = packageTypefaces(output);
  const embedded = [], skipped = [], files = [];
  const skip = (typeface, reason, message) => { skipped.push({typeface, reason}); report?.({code: 'font-not-embedded', path: '', family: typeface, reason, message}); };
  for (const typeface of typefaces) {
    const row = policyRowOf(typeface);
    if (row && row.licenseClass !== 'open') continue;
    if (!row) { skip(typeface, 'license', `${typeface} is not embedded: the OPF font policy has no license record for it, so OPF cannot tell whether its license allows embedding. A viewer without it substitutes another font.`); continue; }
    if (!embeddablePolicy(row)) { skip(typeface, 'license', `${typeface} is not embedded: its license (${row.license}) is not one OPF embeds (${EMBED_FONT_LICENSES.join(', ')}).`); continue; }
    const faces = facesOf(typeface, fonts);
    if (!faces.length) { skip(typeface, 'no-face', `${typeface} is not embedded: the fonts the export was given hold no face of it under its own name. A viewer without it substitutes another font.`); continue; }
    const kept = [];
    let reason;
    for (const {slot, entry} of faces) {
      const data = decodeDataUrl(entry.dataUrl), info = data && trueTypeFaceInfo(data);
      if (!info) { reason ??= 'format'; continue; }
      if (!editableEmbeddingAllowed(info.fsType)) { reason ??= 'restricted'; continue; }
      if (data.length > EMBED_FONT_MAX_BYTES) { reason ??= 'size'; continue; }
      kept.push({slot, data, info});
    }
    if (!kept.length) {
      const why = {format: 'its font file has no TrueType outlines (PowerPoint embeds TrueType faces only)', restricted: "its font file's embedding permissions (OS/2 fsType) do not allow an editable document to carry it", size: `its font file is larger than ${EMBED_FONT_MAX_BYTES / 1024 / 1024} MB`}[reason];
      skip(typeface, reason, `${typeface} is not embedded: ${why}. A viewer without it substitutes another font.`);
      continue;
    }
    embedded.push({typeface, slots: kept.map(face => face.slot)});
    files.push({typeface, faces: kept});
  }
  if (!files.length) return {embedded, skipped};

  const relsPath = 'ppt/_rels/presentation.xml.rels';
  let rels = decoder.decode(output[relsPath][0]);
  let nextId = Math.max(0, ...[...rels.matchAll(/\bId="rId(\d+)"/g)].map(match => Number(match[1]))) + 1, part = 0;
  const list = [], relationships = [];
  for (const {typeface, faces} of files) {
    const info = faces[0].info;
    let entry = `<p:embeddedFont><p:font typeface="${escapeXml(typeface)}" panose="${info.panose.map(value => value.toString(16).padStart(2, '0')).join('').toUpperCase()}" pitchFamily="${pitchFamilyOf(info)}" charset="0"/>`;
    for (const face of faces) {
      const id = `rId${nextId++}`, name = `font${++part}.fntdata`;
      output[`ppt/fonts/${name}`] = [trueTypeToEot(face.data, face.info), zipOptions];
      relationships.push(`<Relationship Id="${id}" Type="${FONT_RELATIONSHIP}" Target="fonts/${name}"/>`);
      entry += `<p:${face.slot} r:id="${id}"/>`;
    }
    list.push(`${entry}</p:embeddedFont>`);
  }
  rels = rels.replace(/<\/Relationships>\s*$/, `${relationships.join('')}</Relationships>`);
  output[relsPath] = [encoder.encode(rels), output[relsPath][1]];

  const typesPath = '[Content_Types].xml';
  let types = decoder.decode(output[typesPath][0]);
  if (!/<Default\b[^>]*\bExtension="fntdata"/i.test(types)) types = types.replace(/(<Types\b[^>]*>)/, `$1<Default Extension="fntdata" ContentType="${FONT_CONTENT_TYPE}"/>`);
  output[typesPath] = [encoder.encode(types), output[typesPath][1]];

  const presentationPath = 'ppt/presentation.xml';
  let presentation = decoder.decode(output[presentationPath][0]);
  presentation = presentation
    .replace(/<p:presentation\b[^>]*>/, open => open.replace(/\s+(?:saveSubsetFonts|embedTrueTypeFonts)="[^"]*"/g, '').replace(/^<p:presentation\b/, '<p:presentation embedTrueTypeFonts="1"'))
    .replace(/<p:embeddedFontLst>[\s\S]*?<\/p:embeddedFontLst>/, '');
  // CT_Presentation: embeddedFontLst follows notesSz (and smartTags) and precedes custShowLst, photoAlbum, kinsoku and defaultTextStyle.
  const anchor = /<p:notesSz\b[^>]*\/>(?:<p:smartTags\b[^>]*\/>)?/.exec(presentation);
  if (!anchor) throw new Error('presentation.xml has no notesSz to place the embedded font list after.');
  const at = anchor.index + anchor[0].length;
  presentation = `${presentation.slice(0, at)}<p:embeddedFontLst>${list.join('')}</p:embeddedFontLst>${presentation.slice(at)}`;
  output[presentationPath] = [encoder.encode(presentation), output[presentationPath][1]];
  return {embedded, skipped};
}

/** The typefaces a PPTX embeds (its `p:embeddedFontLst`), for the reports that name fonts a viewer may not have. */
export function embeddedTypefacesIn(entries) {
  const xml = entries['ppt/presentation.xml'];
  if (!xml) return new Set();
  const list = /<p:embeddedFontLst>([\s\S]*?)<\/p:embeddedFontLst>/.exec(decoder.decode(xml))?.[1] ?? '';
  return new Set([...list.matchAll(/<p:embeddedFont>\s*<p:font\b[^>]*\btypeface="([^"]*)"[^>]*\/>\s*<p:(?:regular|bold|italic|boldItalic)\b/g)]
    .map(match => match[1].replace(/&(amp|lt|gt|quot|apos);/g, (_, entity) => ({amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"}[entity]))));
}
