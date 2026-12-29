import {bare} from './helpers/bare-theme.mjs';
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {XMLParser} from 'fast-xml-parser';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {toPptx} from './helpers/default-catalog.mjs';

// FR-14 (owner, 2026-12-19, round 3): the export draws the word `"card"` and `{ "preset": "card" }` as the same card (one frame per group, in
// a deck with cards too), and a card with a `variant` and no fill in the variant's background; a written fill as written.
const fonts = await loadFonts();
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false, preserveOrder: false});
const list = (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const group = (surface, head, body) => ({...(surface !== undefined ? {surface} : {}), blocks: [{text: head}, {text: body}]});
const deck = (surface, design) => ({
  name: 'Cards', design: {theme: 'gazette', fontScheme: 'roboto', ...design},
  slides: [
    {title: 'How a parcel moves', composition: {mode: 'row'}, blocks: [group(surface, 'Pickup', 'A driver collects the order within two hours.'), group(surface, 'Overnight sorting and routing', 'Parcels are scanned and routed overnight.')]},
    {title: 'Plans', composition: {mode: 'row'}, blocks: [
      {surface: {preset: 'card', variant: 'accent1'}, blocks: [{metric: {value: '$49', label: 'Team'}}]},
      {surface: {preset: 'card', variant: 'accent1', fill: 'light2'}, blocks: [{metric: {value: '$129', label: 'Fleet'}}]},
    ]},
  ],
});
// Each surface frame of a slide: its name and its position, size and fill.
const frames = async (document) => {
  const zip = unzipSync(await toPptx(document, {fonts}));
  return [1, 2].map((index) => list(parser.parse(new TextDecoder().decode(zip[`ppt/slides/slide${index}.xml`]))['p:sld']['p:cSld']['p:spTree']['p:sp'])
    .filter((node) => /^OPF (shape|surface|card) slides\.\d+\.blocks\.\d+(\.surface)?$/.test(node['p:nvSpPr']['p:cNvPr'].name))
    .map((node) => ({name: node['p:nvSpPr']['p:cNvPr'].name, xfrm: JSON.stringify(node['p:spPr']['a:xfrm']), fill: JSON.stringify(node['p:spPr']['a:solidFill'])})));
};
for (const design of [{surface: 'card'}, {}]) {
  const word = await frames(deck('card', design)), object = await frames(deck({preset: 'card'}, design));
  assert.equal(word[0].length, 2, `${JSON.stringify(design)}: one frame per group: ${JSON.stringify(word[0])}`);
  assert.deepEqual(word[0], object[0], `${JSON.stringify(design)}: the word and the object export the same frames`);
}
// A deck with cards: plain groups are one card each.
const plain = await frames(bare(deck(undefined, {surface: 'card', theme: undefined})));
const cardsOfFirst = (await (async () => {
  const zip = unzipSync(await toPptx(bare(deck(undefined, {surface: 'card', theme: undefined})), {fonts}));
  return [...new TextDecoder().decode(zip['ppt/slides/slide1.xml']).matchAll(/name="(OPF card[^"]*)"/g)].map(([, name]) => name);
})());
assert.equal(plain[0].length, 0, 'no surface frames: the design\'s cards');
assert.deepEqual(cardsOfFirst.map((name) => name.split(' ')[2].split('.').slice(0, 4).join('.')), ['slides.0.blocks.0', 'slides.0.blocks.1'], `plain groups of a deck with cards: one card each: ${cardsOfFirst}`);
// The variant card is filled with the variant (not the written fill's color); the written fill wins on the other.
const [team, fleet] = (await frames(deck('card', {})))[1];
assert.ok(team && fleet, 'both cards are exported');
assert.notEqual(team.fill, fleet.fill, 'the variant card is not drawn in the written fill');
assert.equal(team.fill, JSON.stringify({'a:schemeClr': {val: 'accent1'}}), `the variant card is in the accent: ${team.fill}`);
console.log('fr-14-surface-card: the word and the object export one card; a variant colors its card');
