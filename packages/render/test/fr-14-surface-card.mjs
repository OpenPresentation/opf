import assert from 'node:assert/strict';
import {colorContrast} from '@openpresentation/opf/composition';
import {toSvg} from './catalog-harness.mjs';

// FR-14 (owner, 2026-12-19, round 3): the preview draws the word `"card"` and `{ "preset": "card" }` as the same card (one card per group,
// also every group of a deck with cards; a lone block's card hugs; a row of tiles keeps equal cards), and a card with a `variant` and no
// fill in the variant's background with readable text, a written fill as written.
const rect = (svg, path) => {
  const group = svg.split(`data-opf-surface="${path}"`)[1]?.split('</g>')[0];
  if (!group) return undefined;
  // The frame: its first path's outline and fill (a border is a second path with no fill).
  const [, d, fill] = group.match(/<path\b[^>]*\bd="([^"]*)"[^>]*\bfill="([^"]*)"/) ?? [];
  return {d, fill};
};
const attrs = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const texts = (svg, prefix) => [...svg.matchAll(/<text\b([^>]*)>/g)].map(([, a]) => attrs(a)).filter((entry) => (entry['data-opf-path'] ?? '').startsWith(prefix) && entry.fill);
const group = (surface, head, body) => ({...(surface !== undefined ? {surface} : {}), blocks: [{text: head}, {text: body}]});
const row = (surface) => [group(surface, 'Pickup', 'A driver collects the order within two hours.'), group(surface, 'Overnight sorting and routing', 'Parcels are scanned and routed overnight.')];
const slides = (surface) => [
  {title: 'How a parcel moves', composition: {mode: 'row'}, blocks: row(surface)},
  {title: 'Plans', composition: {mode: 'row'}, blocks: [
    {surface, blocks: [{metric: {value: '$19', label: 'Starter'}}]},
    {surface: {preset: 'card', variant: 'accent1'}, blocks: [{metric: {value: '$49', label: 'Team'}}, {text: 'Three depots, same-day pickup.'}]},
    {surface: {preset: 'card', variant: 'accent1', fill: 'light2'}, blocks: [{metric: {value: '$129', label: 'Fleet'}}]},
  ]},
];
let checked = 0;
for (const design of [{theme: 'gazette', surface: 'card'}, {theme: 'gazette', variant: 'dark1', surface: 'card'}, {theme: 'gazette'}]) {
  const draw = (surface) => toSvg({name: 'Cards', language: 'en-US', design, slides: slides(surface)}, {trace: true});
  const word = draw('card'), object = draw({preset: 'card'});
  const label = JSON.stringify(design);
  for (const index of [0, 1]) for (const path of [`slides.0.blocks.${index}`]) {
    assert.ok(rect(word[0], path), `${label}: the word draws ${path}'s card`);
    assert.deepEqual(rect(word[0], path), rect(object[0], path), `${label}: the word and the object draw the same card for ${path}`);
  }
  assert.equal(word[0], object[0], `${label}: the same slide`);
  if (design.surface === 'card') {
    // A plain group of a deck with cards is one card too (FR-14 q6): its short first line is the eyebrow label of the card, a longer one a
    // heading at the size of the text under it.
    const plain = draw(undefined)[0];
    for (const index of [0, 1]) {
      const [heading, body] = [0, 1].map((child) => texts(plain, `slides.0.blocks.${index}.blocks.${child}.text`)[0]);
      assert.ok(heading && body, `${label}: group ${index} draws its heading and its text`);
      if (index === 0) {
        assert.ok(Number(heading['font-size']) < Number(body['font-size']), `${label}: group 0's short heading is an eyebrow, under the text's size`);
        assert.notEqual(heading['letter-spacing'], undefined, `${label}: group 0's eyebrow is spaced`);
      } else {
        assert.equal(heading['font-size'], body['font-size'], `${label}: group 1's four-word heading is no eyebrow`);
        assert.equal(heading['letter-spacing'], undefined, `${label}: group 1's heading is not spaced as an eyebrow`);
      }
    }
  }
  // The variant card: filled in the variant's background, its text readable; a written fill drawn as written.
  const team = rect(word[1], 'slides.1.blocks.1'), fleet = rect(word[1], 'slides.1.blocks.2');
  assert.ok(team && fleet, `${label}: the variant cards are drawn`);
  assert.notEqual(team.fill.toUpperCase(), fleet.fill.toUpperCase(), `${label}: the variant card is not the card's fill`);
  for (const text of texts(word[1], 'slides.1.blocks.1.')) assert.ok(colorContrast(text.fill.slice(0, 7), team.fill.slice(0, 7)) >= 4.5, `${label}: ${text['data-opf-path']} ${text.fill} on ${team.fill}`);
  checked++;
}
assert.equal(checked, 3);
console.log('fr-14-surface-card: the word and the object draw one card; a variant colors its card');
