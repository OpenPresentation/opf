import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {toPptx, fromPptx} from './helpers/default-catalog.mjs';

// FR-14 (OPF 0.38): with design.card every card is exported as a native surface shape of the card style: a roundRect whose adj is the
// card's radius in pixels over that card's own shorter side (the same corner on a tall card and a short one), the style's line, and a
// shadow unless the style turns it off. Without design.card the card stays the `OPF card <path>` shape it was. Import consumes the
// card shapes and returns the deck as written: no extra block, the surfaces as the stored structure names them.
const fonts = await loadFonts();
const slide = (design) => ({
  title: 'How the harbor runs', composition: {mode: 'row'}, ...(design ? {design} : {}),
  blocks: [
    {surface: 'card', text: 'A tall card whose long text runs down several lines, so it is much taller than it is wide here.'},
    {blocks: [{surface: 'card', text: 'Short'}, {surface: {preset: 'card', shadow: 'none'}, text: 'Short too'}]},
  ],
});
const deck = {name: 'Card style', language: 'en', design: {fontScheme: 'roboto', card: {stroke: {color: 'accent1', width: 2}, radius: 16, shadow: 'soft'}}, slides: [slide(), slide({card: {radius: 0}})]};
const bytes = await toPptx(deck, {fonts});
const zip = unzipSync(bytes), xml = (index) => new TextDecoder().decode(zip[`ppt/slides/slide${index}.xml`]);
const EMU = 12700 * 0.75; // one canvas pixel of a 1280 by 720 slide (13.333 in by 7.5 in), in EMU
/** Each card shape of a slide: its name, its size in canvas pixels, its roundRect adj (0 to 50000) and whether it has a shadow. */
const cards = (index) => [...xml(index).matchAll(/<p:sp>.*?<\/p:sp>/gs)].map(([shape]) => shape).filter((shape) => /name="OPF shape slides\.\d+\.blocks[.\w]*\.surface"/.test(shape)).map((shape) => {
  const [, cx, cy] = /<a:ext cx="(\d+)" cy="(\d+)"/.exec(shape);
  const adj = /<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val (\d+)"\/>/.exec(shape);
  return {name: /name="([^"]*)"/.exec(shape)[1], width: cx / EMU, height: cy / EMU, adj: adj ? Number(adj[1]) : undefined, shadow: shape.includes('<a:outerShdw'), line: /<a:ln w="(\d+)"/.exec(shape)?.[1]};
});
const first = cards(1);
assert.equal(first.length, 3, JSON.stringify(first));
for (const card of first) {
  assert.ok(card.adj !== undefined, `${card.name} is a roundRect with an adj`);
  // adj is a fraction of the shorter side in 100000ths: the corner in pixels is adj / 100000 * shorter side, 16 px on every card.
  const radius = card.adj / 100000 * Math.min(card.width, card.height);
  assert.ok(Math.abs(radius - 16) < 0.2, `${card.name}: ${radius} px`);
  assert.equal(card.line, String(Math.round(2 * 0.75 * 12700)), `${card.name}: the 2 px accent border`);
}
assert.ok(new Set(first.map((card) => card.adj)).size > 1, 'cards of different sizes get different adj values');
assert.deepEqual(Object.fromEntries(first.map((card) => [card.name, card.shadow])), {'OPF shape slides.0.blocks.0.surface': true, 'OPF shape slides.0.blocks.1.blocks.0.surface': true, 'OPF shape slides.0.blocks.1.blocks.1.surface': false}, 'the preset card with shadow "none" has no shadow');
assert.ok(!xml(1).includes('name="OPF card '), 'no plain card shape is drawn under the styled ones');
// The slide's radius 0 draws square corners.
assert.ok(cards(2).every((card) => card.adj === 0), JSON.stringify(cards(2)));

// Without design.card: FR-14 (owner, 2026-12-19, surface q1): the word `card` is the card preset's surface, never the old plain card shape.
const plain = unzipSync(await toPptx({...deck, design: {fontScheme: 'roboto'}}, {fonts}));
const plainXml = new TextDecoder().decode(plain['ppt/slides/slide1.xml']);
assert.ok(/name="OPF shape slides\.0\.blocks\.0\.surface"/.test(plainXml), 'the word card draws the card preset surface');
assert.ok(!plainXml.includes('name="OPF card slides.0.blocks.0.text"'), 'no plain card shape');

// Import: the card shapes are the cards' drawing, not content.
const issues = [];
const back = await fromPptx(bytes, {onDiagnostic: (issue) => issues.push(issue)});
assert.deepEqual(issues.filter((issue) => issue.code === 'invalid-surface-provenance'), []);
assert.deepEqual(back.design.card, deck.design.card);
assert.deepEqual(back.slides[1].design.card, {radius: 0}, "a slide's card style returns too");
assert.equal(back.slides[0].blocks.length, 2);
assert.deepEqual(back.slides[0].blocks[1].blocks.map((block) => block.surface), ['card', {preset: 'card', shadow: 'none'}]);
console.log('fr-14 design.card export: ok');
