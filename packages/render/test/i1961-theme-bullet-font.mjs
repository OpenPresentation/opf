// opf#1961: the bullet character of a theme or of a layout record is no text of the deck, yet it is drawn: the fonts a host loads for the
// deck (`fonts.ensure`) hold a face for it, so a character the text font lacks draws instead of throwing `missing-glyph`.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';
import { toSvg } from '../dist/index.js';

const deck = { name: 'Bullets', design: { theme: 'studio' }, slides: [{ layout: 'text', title: 'Route', list: ['Load', 'Drive'] }] };
const markers = svg => [...svg.matchAll(/<text\b[^>]*\baria-hidden="true"[^>]*>([^<]*)<\/text>/g)].map(match => match[1]);
for (const [kind, id] of [['themes', 'studio'], ['layouts', 'text']]) for (const character of ['▸', '➤']) {
  const catalog = structuredClone(gallery), record = catalog[kind][id];
  record.design = { ...record.design, list: { ...record.design?.list, bullet: { character } } };
  const options = { catalogs: [catalog] }, fonts = await loadFonts({ substitutionPolicy: 'visual' });
  await fonts.ensure(deck, options);
  assert.deepEqual(markers(toSvg(deck, { ...options, fonts })[0]), [character, character], `${kind}: ${character}`);
}
