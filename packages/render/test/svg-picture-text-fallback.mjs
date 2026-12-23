// Live text in an SVG picture whose own families are not loaded draws in PNG with a face of the deck, also when the deck's fonts leave out
// the default fallback family (Roboto): the rasterizer drops a text none of whose families is loaded, so the picture went blank.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {gallery} from '@openpresentation/gallery';
import {toSvg, toPng} from '../dist/index.js';
import {loadFonts} from '../dist/fonts-node.js';

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const picture = text => `data:image/svg+xml;base64,${Buffer.from(`<svg ${NS} width="480" height="270" viewBox="0 0 480 270"><rect width="480" height="270" fill="#1F4E79"/>${text}</svg>`).toString('base64')}`;
const label = (family, style = '') => `<text x="240" y="150"${family ? ` font-family="${family}"` : ''}${style} font-size="40" fill="#FFFFFF" text-anchor="middle">Product day</text>`;
const deck = (text, title) => ({name: 'Logo', slides: [{...(title ? {title} : {}), image: {src: picture(text), alt: 'Product day'}}]});
const catalogs = [gallery];
/** The white pixels of the drawn slide, whose picture is blue. */
async function ink(document, fonts) {
  const {data, info} = await sharp(await toPng(toSvg(document, 1, {fonts, catalogs}), {fonts, scale: 0.5})).removeAlpha().raw().toBuffer({resolveWithObject: true});
  let white = 0, blue = 0;
  for (let i = 0; i < data.length; i += info.channels) { if (data[i] > 250 && data[i + 1] > 250 && data[i + 2] > 250) white++; else if (data[i] === 0x1f && data[i + 1] === 0x4e && data[i + 2] === 0x79) blue++; }
  return {white, blue};
}
let checks = 0;
// With a title the handle holds the title's faces only; a slide that is one picture gives it none.
for (const title of ['Our product', undefined]) {
  const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual', presentation: deck(label('Arial'), title), renderOptions: {catalogs}});
  assert.ok(!fonts.fontFiles.some(file => /roboto/i.test(file)), 'the deck does not load the fallback family');
  const blank = await ink(deck('', title), fonts);
  assert.ok(blank.blue > 10000, 'the picture draws');
  for (const family of ['Arial, sans-serif', 'Arial', 'Inter', 'Roboto', 'No Such Family', 'Georgia, serif', 'monospace', undefined]) for (const style of ['', ' font-weight="700"', ' font-style="italic"', ' font-weight="700" font-style="italic"']) {
    const {white} = await ink(deck(label(family, style), title), fonts);
    assert.ok(white > blank.white + 200, `${title ? 'beside a title' : 'alone'}, text in ${family ?? 'no family'}${style} draws (${white - blank.white} white pixels)`);
    checks++;
  }
}
console.log(`svg-picture-text-fallback: ${checks} checks passed`);
