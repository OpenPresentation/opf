// DD-29 (opf#1636): a list bullet character the marker's face lacks is written as a:buFont of the face the preview draws it in (opf-render's
// bulletFace: Arial, drawn with Arimo, then the glyph fallback chain), so PowerPoint and the preview draw the same glyph. A text run's
// symbols keep the run's font name (PowerPoint links its own fallback); only their measurement follows the face the preview draws.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {toSvg} from '@openpresentation/opf-render';
import {toPptx} from '../src/index.js';

const office = {pack: 'office', substitutionPolicy: 'visual', scripts: 'auto'};
const slideXml = async (deck, fonts) => strFromU8(unzipSync(new Uint8Array(await toPptx(deck, {fonts})))['ppt/slides/slide1.xml']);
const bullets = xml => [...xml.matchAll(/<a:buFont typeface="([^"]*)"\/><a:buChar char="([^"]*)"\/>/g)].map(match => [match[2], match[1]]);

// Noto Sans Math has no en dash, the second level's marker: the bullet is Arial in the PPTX and Arimo in the preview.
{
  const deck = {name: 'Bullets', design: {fontScheme: {heading: 'Noto Sans Math', body: 'Noto Sans Math'}}, slides: [{title: 'List', list: ['One', {text: 'Nested', level: 1}, 'Three']}]};
  const fonts = await loadFonts({...office, presentation: deck});
  assert.deepEqual(bullets(await slideXml(deck, fonts)), [['&#x2022;', 'Noto Sans Math'], ['&#x2013;', 'Arial'], ['&#x2022;', 'Noto Sans Math']]);
  const markers = [...toSvg(deck, 1, {fonts}).matchAll(/<text([^>]*)>([^<]*)</g)].filter(match => match[1].includes('aria-hidden="true"')).map(match => [match[2], /font-family="([^",]*)/.exec(match[1])[1]]);
  assert.deepEqual(markers, [['•', 'Noto Sans Math'], ['–', 'Arimo'], ['•', 'Noto Sans Math']]);
}

// A bullet every face has keeps the marker's family.
{
  const deck = {name: 'Plain bullets', design: {fontScheme: {heading: 'Figtree', body: 'Figtree'}}, slides: [{title: 'List', list: ['One', {text: 'Nested', level: 1}]}]};
  const fonts = await loadFonts({...office, presentation: deck});
  assert.deepEqual(bullets(await slideXml(deck, fonts)).map(([, family]) => family), ['Figtree', 'Figtree']);
}

// Symbols a run's face lacks export in every family the probe measured: the runs keep their font name.
for (const family of ['Figtree', 'Roboto', 'Lato', 'Aptos']) {
  const deck = {name: 'Symbols', design: {fontScheme: {heading: family, body: family}}, slides: [{title: 'Status ✓', text: ['✓ Done ≈ 40% → ★ ■ ✔ ♦']}]};
  const fonts = await loadFonts({...office, presentation: deck});
  const xml = await slideXml(deck, fonts);
  const typefaces = new Set([...xml.matchAll(/<a:latin typeface="([^"]*)"/g)].map(match => match[1]));
  for (const face of ['Noto Sans Symbols 2', 'Noto Sans Symbols', 'Noto Sans Math']) assert.ok(!typefaces.has(face), `${family}: no run is renamed to ${face}`);
  assert.ok(xml.includes('✓ Done'), `${family}: the text is written as authored`);
}
