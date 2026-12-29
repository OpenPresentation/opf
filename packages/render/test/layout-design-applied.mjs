// FA-17: a layout record's `design` is one level of one merge that core resolves once (SlideComposition.design); since OPF 0.38 the
// order is slide design, layout design, deck design, theme design, engine default, for every key. The preview draws that
// result: text alignment, content cards, image fill and picture bullets follow the layout over the deck, the deck where the layout
// sets nothing, and the slide over both. OPF 0.15: the layout record is embedded in the document's
// `custom` catalog group; the deck names the gallery's `roboto` font scheme, so the host catalog is registered.
import { bare } from './bare-theme.mjs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import * as composition from '@openpresentation/opf/composition';
import { resolvePresentation, toSvg } from './catalog-harness.mjs';

if (typeof composition.resolveDesignHints !== 'function') {
  console.log('Layout design applied skipped: the linked @openpresentation/opf has no resolveDesignHints (core before FA-17).');
  process.exit(0);
}

const attr = (element, name) => element.match(new RegExp(' ' + name + '="([^"]*)"'))?.[1];
const anchors = { left: 'start', center: 'middle', right: 'end' };
const layout = (design, placeholders = [{ type: 'title' }, { type: 'subtitle' }, { type: 'text' }]) => ({ name: 'Design layout', design, placeholders });
const deckOf = (record, slide = {}, deckDesign = {}) => ({ design: { fontScheme: 'roboto', ...deckDesign }, catalogs: { custom: { layouts: { 'design-layout': record } } }, slides: [{ layout: 'design-layout', title: 'Layout title', subtitle: 'Layout subtitle', text: 'Layout body text', ...slide }] });
const texts = (svg, path) => [...svg.matchAll(/<text\b[^>]*>/g)].map(match => match[0]).filter(tag => attr(tag, 'data-opf-path') === path);

// Alignment: layout only, then per key: OPF 0.38's style objects (design.title) resolve slide, layout record, deck, theme, so the
// record beats the deck for title.align and for align alike. WI-2: the subtitle sits in the title area and follows
// titleAlignment unless the slide's own design sets align (the third case).
const cases = [
  ['layout only', deckOf(layout({ title: { align: 'end' }, align: 'center' })), { title: 'right', subtitle: 'right', text: 'center' }],
  ['layout over deck for title.align', deckOf(layout({ title: { align: 'end' }, align: 'center' }), {}, { title: { align: 'start' } }), { title: 'right', subtitle: 'right', text: 'center' }],
  ['layout over deck (align)', deckOf(layout({ title: { align: 'end' }, align: 'center' }), {}, { align: 'start' }), { title: 'right', subtitle: 'right', text: 'center' }],
  ['deck where the layout sets nothing (align)', deckOf(layout({ title: { align: 'end' } }), {}, { align: 'start' }), { title: 'right', subtitle: 'right', text: 'left' }],
  ['slide over layout over deck', deckOf(layout({ title: { align: 'end' }, align: 'center' }), { design: { title: { align: 'start' }, align: 'end' } }, { title: { align: 'center' }, align: 'start' }), { title: 'left', subtitle: 'right', text: 'right' }],
  ['no value anywhere', deckOf(layout({})), { title: 'left', subtitle: 'left', text: 'left' }],
];
let checked = 0;
for (const [name, deck, expected] of cases) {
  const bound = resolvePresentation(deck).slides[0];
  const svg = toSvg(deck, 1, { trace: true });
  for (const field of ['title', 'subtitle', 'text']) {
    const item = bound.geometry.items.find(entry => entry.field === field);
    assert.equal(item.alignment, expected[field], `${name}: core ${field} alignment`);
    const lines = texts(svg, `slides.0.${field}`);
    assert.ok(lines.length, `${name}: ${field} preview text`);
    for (const line of lines) assert.equal(attr(line, 'text-anchor') ?? 'start', anchors[expected[field]], `${name}: ${field} anchor`);
    checked++;
  }
}

// The geometry the preview draws from is the same one every engine reads.
const bound = resolvePresentation(bare(deckOf(layout({ title: { align: 'center' }, align: 'center', surface: 'card', image: { fit: 'cover' }, list: { bullet: 'character' } })))).slides[0];
assert.deepEqual({ ...bound.geometry.design.sources }, { 'title.align': 'layout', align: 'layout', surface: 'layout', imageFit: 'layout', listBullet: 'layout' });

// surface: the layout asks for cards; since OPF 0.38 the deck's none does not remove them (the layout beats the deck); the slide's does.
const cards = (deck) => [...toSvg(bare(deck), 1, { trace: true }).matchAll(/<rect\b[^>]*data-opf-path="slides\.0\.text"/g)].length;
assert.equal(cards(deckOf(layout({ surface: 'card' }))), 1, 'layout surface card draws a card');
assert.equal(cards(deckOf(layout({ surface: 'card' }), {}, { surface: 'none' })), 1, 'layout surface card beats the deck none');
assert.equal(cards(deckOf(layout({ surface: 'card' }), { design: { surface: 'none' } }, { surface: 'none' })), 0, 'slide surface none removes it');
assert.equal(cards(deckOf(layout({}), {}, { surface: 'card' })), 1, 'deck surface card where the layout sets nothing');
assert.equal(cards(deckOf(layout({ surface: 'none' }), { design: { surface: 'card' } })), 1, 'slide surface card adds it');
assert.equal(cards(deckOf(layout({}))), 0, 'engine default draws no card');

// imageFit (FA-22): cover covers the frame, contain shows the whole image, stretch fills it.
const wide = `data:image/png;base64,${(await sharp({ create: { width: 160, height: 40, channels: 3, background: { r: 200, g: 30, b: 30 } } }).png().toBuffer()).toString('base64')}`;
const aspect = (deck) => {
  const image = [...toSvg(deck, 1, { trace: true }).matchAll(/<image\b[^>]*>/g)].map(match => match[0]).find(tag => attr(tag, 'data-opf-path') === 'slides.0.image');
  return attr(image, 'preserveAspectRatio');
};
const imageDeck = (design, slide = {}, deckDesign = {}) => deckOf(layout(design, [{ type: 'title' }, { type: 'image' }]), { image: { src: wide, alt: 'Wide' }, ...slide }, deckDesign);
assert.equal(aspect(imageDeck({ image: { fit: 'contain' } })), 'xMidYMid meet', 'layout contain');
assert.equal(aspect(imageDeck({ image: { fit: 'contain' } }, {}, { image: { fit: 'stretch' } })), 'xMidYMid meet', 'layout contain over deck stretch');
assert.equal(aspect(imageDeck({}, {}, { image: { fit: 'stretch' } })), 'none', 'deck stretch where the layout sets nothing');
assert.equal(aspect(imageDeck({ image: { fit: 'contain' } }, { design: { image: { fit: 'cover' } } })), 'xMidYMid slice', 'slide cover over layout contain');
assert.equal(aspect(imageDeck({})), 'xMidYMid slice', 'engine default cover');

// listBullet: the layout's picture bullets draw the organization's icon logo (RR-71); since OPF 0.38 they beat the deck's character.
const listDeck = (design, deckDesign = {}) => ({ ...deckOf(layout(design, [{ type: 'title' }, { type: 'list' }]), { text: undefined, list: ['One', 'Two'] }, deckDesign), organization: { id: 'acme', name: 'Acme', logo: { icon: wide } } });
const bullets = (deck) => [...toSvg(deck, 1, { trace: true }).matchAll(/<image\b[^>]*>/g)].length;
assert.equal(bullets(listDeck({ list: { bullet: 'image' } })), 2, 'layout picture bullets');
assert.equal(bullets(listDeck({ list: { bullet: 'image' } }, { list: { bullet: 'character' } })), 2, 'layout image over deck character');
assert.equal(bullets(listDeck({}, { list: { bullet: 'image' } })), 2, 'deck image where the layout sets nothing');
assert.equal(bullets(listDeck({})), 0, 'engine default draws glyph markers');

console.log(`Layout design applied: ${checked} text fields at the layout, deck or slide alignment; surface, image.fit and list.bullet follow the same merge.`);
