// PNG files draw emoji in color. resvg paints a dark box over a COLRv1 glyph that composes its layers with SRC_IN, which every flag, the
// package and the laptop do, so those glyphs are drawn from the font's SVG table (color-glyphs.js). Offline.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { repairColorFont } from '../dist/color-glyphs.js';
import { loadFonts } from '../dist/fonts-node.js';
import { toPng } from '../dist/index.js';

const fonts = await loadFonts({ pack: 'office', scripts: ['Zsye'] });
const file = fonts.fontFiles.find(path => path.endsWith('NotoColorEmoji_400Regular.ttf'));
const draw = async text => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150"><rect width="150" height="150" fill="#fff"/><text x="10" y="115" font-family="Noto Color Emoji" font-size="100">${text}</text></svg>`;
  const { data, info } = await sharp(await toPng(svg, { fonts })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return (x, y) => [...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)];
};
const near = (actual, expected, label) => assert.ok(actual.every((value, index) => Math.abs(value - expected[index]) <= 24), `${label}: ${actual} is not ${expected}`);
const WHITE = [255, 255, 255];

// Corners of the glyph's box that its drawing leaves empty, and one color inside. The colors are Chromium's.
for (const [name, text, empty, inside, color] of [
  ['flag of Germany', '\u{1F1E9}\u{1F1EA}', [128, 122], [70, 78], [221, 0, 0]],
  ['flag of France', '\u{1F1EB}\u{1F1F7}', [128, 122], [28, 75], [0, 48, 159]],
  ['package', '\u{1F4E6}', [24, 30], [45, 90], [179, 130, 81]],
  ['warning', '\u26A0\uFE0F', [22, 32], [60, 100], [255, 204, 50]],
  ['grinning face', '\u{1F600}', [16, 24], [72, 45], [250, 210, 46]],
]) {
  const at = await draw(text);
  near(at(...empty), WHITE, `${name}: nothing is painted beside the drawing`);
  near(at(...inside), color, `${name}: its own color`);
}

// resvg paints a color glyph whole whatever its text's fill says: see-through and hidden emoji are drawn as a browser draws them.
{
  const line = (attributes, span = '') => `<text x="10" y="115" font-size="100" font-family="Roboto" ${attributes}><tspan x="10">I</tspan><tspan x="50" font-family="Noto Color Emoji" ${span}>\u{1F1E9}\u{1F1EA}</tspan></text>`;
  const pixels = async text => {
    const { data, info } = await sharp(await toPng(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150"><rect width="200" height="150" fill="#fff"/>${text}</svg>`, { fonts })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    return (x, y) => [...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)];
  };
  const FLAG = [110, 78], LETTER = [24, 80], faded = [246, 178, 178];
  for (const [attributes, span, flag, letter] of [
    ['fill="#000000"', '', [221, 0, 0], [0, 0, 0]],
    ['fill="#0000004d"', '', faded, [178, 178, 178]],
    ['fill="rgba(0, 0, 0, 0.3)"', '', faded, [178, 178, 178]],
    ['fill="#000" fill-opacity="30%"', '', faded, [178, 178, 178]],
    ['fill="#000"', 'fill-opacity="0.3"', faded, [0, 0, 0]],
    ['fill="#000"', 'fill="none"', WHITE, [0, 0, 0]],
    ['fill="#000" visibility="hidden"', '', WHITE, WHITE],
  ]) {
    const at = await pixels(line(attributes, span));
    near(at(...FLAG), flag, `the emoji of ${attributes} ${span}`);
    near(at(...LETTER), letter, `the letter of ${attributes} ${span}`);
  }
}

// The repair takes glyphs from COLR only, gives each its own SVG document and leaves the caller's bytes alone.
const bytes = await readFile(file), before = Buffer.from(bytes);
const repaired = Buffer.from(repairColorFont(bytes));
assert.ok(bytes.equals(before), 'the font in memory is not changed');
const table = (font, tag) => {
  for (let index = 0; index < font.readUInt16BE(4); index++) if (font.toString('latin1', 12 + index * 16, 16 + index * 16) === tag) return font.readUInt32BE(20 + index * 16);
};
const colorGlyphs = font => { const colr = table(font, 'COLR'); return font.readUInt32BE(colr + font.readUInt32BE(colr + 14)); };
const documentSizes = font => {
  const list = table(font, 'SVG ') + font.readUInt32BE(table(font, 'SVG ') + 2);
  return Array.from({ length: font.readUInt16BE(list) }, (_, index) => font.readUInt32BE(list + 10 + index * 12));
};
const sizes = documentSizes(repaired);
assert.deepEqual([colorGlyphs(bytes), colorGlyphs(repaired), sizes.length], [4012, 3718, 294]);
// resvg parses the whole document for each glyph: the 14 MB one the flags share took 0.6 s a flag.
assert.ok(Math.max(...documentSizes(bytes)) > 14e6 && Math.max(...sizes) < 5e5, `the largest document has ${Math.max(...sizes)} bytes`);
assert.equal(repairColorFont(repaired), null, 'nothing is left to repair');
assert.equal(repairColorFont(await readFile(fonts.fontFiles.find(path => /Roboto_400Regular/.test(path)))), null, 'a font without color is left alone');

console.log('Color glyphs: flags and composed emoji draw as in a browser.');
