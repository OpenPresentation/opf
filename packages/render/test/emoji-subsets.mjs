// The faces an SVG embeds are cut to the slide's characters. hb-subset drops the color tables of an emoji face, so the slide
// showed gaps; the cut face keeps COLRv1 and OT-SVG for its own glyphs, renumbered. The Thai and Lao vowel am keeps the two
// letters shapers split it into. The vector PDF, which cannot draw color glyphs, draws the monochrome stand-in like the PNG.
import assert from 'node:assert/strict';
import { create } from 'fontkit';
import sharp from 'sharp';
import { readTables, writeTables } from '../dist/color-subset.js';
import { loadFonts } from '../dist/fonts-node.js';
import { toPdf, toSvg } from './catalog-harness.mjs';

const emoji = ['\u{1F680}', '\u{1F469}\u200D\u{1F680}', '✅', '⚠️', '\u{1F1EB}\u{1F1F7}', '\u{1F44D}\u{1F3FD}', '1️⃣'];
const deck = { name: 'Emoji', slides: [{ title: `Launch ${emoji.join(' ')}`, text: 'ภาษาไทย กำลัง' }] };
const fonts = await loadFonts({ pack: 'office', substitutionPolicy: 'visual', scripts: 'auto', presentation: deck, embedScriptFonts: true });
const [svg] = toSvg(deck, { fonts });
const embedded = (family) => Buffer.from(new RegExp(`font-family:"${family}"[^}]*?base64,([^"]+)"`, 'u').exec(svg)[1], 'base64');
const whole = (family) => fonts.registry.exportFaces()[fonts.registry.describeFaces().findIndex((face) => face.family === family && face.weight === 400)].data;

const before = Buffer.from(whole('Noto Color Emoji')).toString('base64');
fonts.subsets.subsetDataUrl(fonts.embeddedFonts.find((face) => face.family === 'Noto Color Emoji'), [0x1F600]);
assert.ok(Buffer.from(whole('Noto Color Emoji')).toString('base64') === before, 'cutting never writes to the loaded face');
const cut = embedded('Noto Color Emoji'), tables = readTables(cut), font = create(cut), original = create(Buffer.from(whole('Noto Color Emoji')));
assert.ok(cut.length < 1_000_000, `${cut.length} bytes`);
assert.equal(svg, toSvg(deck, { fonts })[0], 'byte-stable');
assert.deepEqual(Buffer.from(writeTables(tables)), cut, 'the tables and checksums read back as written');

// Every emoji is one glyph with its own advance and bearing, a COLRv1 paint and an SVG document whose references resolve.
const colr = new DataView(tables.get('COLR').slice().buffer), bases = new Set();
for (let index = 0; index < colr.getUint32(colr.getUint32(14)); index++) bases.add(colr.getUint16(colr.getUint32(14) + 4 + index * 6));
const table = tables.get('SVG ').slice(), view = new DataView(table.buffer), documents = new Map();
for (let index = 0; index < view.getUint16(10); index++) { const at = 12 + index * 12, start = 10 + view.getUint32(at + 4); documents.set(view.getUint16(at), Buffer.from(table.subarray(start, start + view.getUint32(at + 8))).toString()); }
for (const text of emoji) {
  const [run, source] = [font.layout(text), original.layout(text)], [glyph] = run.glyphs;
  assert.equal(run.glyphs.length, source.glyphs.length, text);
  assert.equal(run.advanceWidth, source.advanceWidth, `${text}: advance`);
  assert.equal(font.hmtx.metrics.get(glyph.id).bearing, original.hmtx.metrics.get(source.glyphs[0].id).bearing, `${text}: bearing`);
  assert.ok(bases.has(glyph.id), `${text}: COLRv1 paint`);
  const drawing = documents.get(glyph.id);
  assert.ok(drawing?.includes(`id="glyph${glyph.id}"`), `${text}: SVG glyph`);
  for (const [, id] of drawing.matchAll(/(?:href="|url\()#([^")]+)/gu)) assert.ok(drawing.includes(` id="${id}"`), `${text}: ${id} is defined`);
  const picture = await sharp(Buffer.from(drawing.replace('<svg ', '<svg width="128" height="128" viewBox="0 -950 1275 1275" '))).flatten({ background: '#fff' }).stats();
  assert.ok(Math.max(...picture.channels.map(({ stdev }) => stdev)) > 20, `${text}: the SVG glyph draws`);
}

const thai = create(embedded(/font-family:"(Noto [^"]*Thai[^"]*)"/u.exec(svg)[1]));
for (const codePoint of [0x0e33, 0x0e4d, 0x0e32]) assert.ok(thai.hasGlyphForCodePoint(codePoint), `U+${codePoint.toString(16)}`);

// The PDF embeds the monochrome face, from a deck and from its SVG.
for (const source of [deck, [svg]]) {
  const families = [], missing = [];
  await toPdf(source, { fonts: Array.isArray(source) ? { fontFiles: fonts.fontFiles, useBundledFonts: false } : fonts, onDiagnostic: (diagnostic) => { if (diagnostic.code === 'pdf-font-embedded') families.push(diagnostic.family); if (/missing|substituted/u.test(diagnostic.code)) missing.push(diagnostic.message); } });
  assert.ok(families.some((family) => /^noto emoji/iu.test(family)), `the PDF embeds Noto Emoji: ${families}`);
  assert.ok(!families.some((family) => /color emoji/iu.test(family)), 'and no face that would draw nothing');
  assert.deepEqual(missing, []);
}
// Without a monochrome face the PDF says so instead of leaving a gap.
const missing = [];
await toPdf([svg], { fonts: { fontFiles: [], useBundledFonts: false }, onDiagnostic: ({ code }) => { missing.push(code); } });
assert.ok(missing.includes('pdf-glyph-missing'), missing.join(' '));
console.log(`Emoji subsets: ${emoji.length} sequences keep their color glyphs in ${cut.length} bytes; the PDF draws them in one color.`);
