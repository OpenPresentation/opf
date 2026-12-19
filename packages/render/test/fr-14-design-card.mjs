import assert from 'node:assert/strict';
import {colorContrast} from '@openpresentation/opf/composition';
import {defaultCatalog, toSvg} from './catalog-harness.mjs';

// FR-14 (OPF 0.38): with design.card the preview draws every card as the card style: each card a surface frame (data-opf-surface) in the
// style's fill and border with its shadow, no plain card rectangle under it, and the text on a fixed white card on a dark slide in a
// color that reads on white. Without design.card the cards are the plain card rectangles they were.
const attrs = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
// A surface's drawing: from its data-opf-surface group up to the next surface or the first text on a card (both come after it).
const surfaceGroup = (svg, path) => svg.split(`data-opf-surface="${path}"`)[1]?.split(/data-opf-path="slides\.0\.blocks\.\d+\.text|data-opf-surface=/)[0];
const texts = (svg, prefix) => [...svg.matchAll(/<text\b([^>]*)>/g)].map(([, a]) => attrs(a)).filter((entry) => (entry['data-opf-path'] ?? '').startsWith(prefix) && entry.fill);
const blocks = [
  {surface: 'card', text: 'Harbor map: every berth and crane in one shared view.'},
  {surface: 'card', text: 'Tide feed: live water levels every five minutes.'},
  {surface: {preset: 'card', shadow: 'none'}, text: 'Crew roster: who is on which quay, shift by shift.'},
];
const deck = (design) => ({name: 'Card style', language: 'en', design: {theme: 'gazette', ...design}, slides: [{title: 'How the harbor runs', composition: {mode: 'row'}, blocks}]});
const [styled] = toSvg(deck({variant: 'dark1', card: {fill: '#FFFFFF', stroke: {color: 'accent1', width: 2}, radius: 16, shadow: 'soft'}}), {trace: true, catalogs: [defaultCatalog]});
for (const index of [0, 1, 2]) {
  const group = surfaceGroup(styled, `slides.0.blocks.${index}`);
  assert.ok(group, `card ${index} is drawn as a surface`);
  assert.match(group, /fill="#FFFFFF"/i, `card ${index} is white as written`);
}
assert.match(surfaceGroup(styled, 'slides.0.blocks.0'), /filter=/, 'the card style\'s shadow');
assert.doesNotMatch(surfaceGroup(styled, 'slides.0.blocks.2'), /filter=/, 'shadow "none" on the preset card');
for (const entry of texts(styled, 'slides.0.blocks.')) assert.ok(colorContrast(entry.fill, '#FFFFFF') >= 4.5, `${entry['data-opf-path']} ${entry.fill} reads on the white card`);
// Without design.card: the string "card" draws the card preset's surface, as { preset: "card" } does (FR-14, owner 2026-12-19, surface q1), never a plain card rectangle.
const [plain] = toSvg(deck({variant: 'dark1'}), {trace: true, catalogs: [defaultCatalog]});
assert.ok(surfaceGroup(plain, 'slides.0.blocks.0'), 'the word card is a surface');
const plainCard = /<rect\b[^>]*data-opf-path="slides\.0\.blocks\.0\.text"/;
assert.doesNotMatch(plain, plainCard, 'no plain card rectangle');
assert.doesNotMatch(styled, plainCard, 'no plain card rectangle under the styled card');
assert.ok(surfaceGroup(plain, 'slides.0.blocks.2'), 'the preset card is a surface as before');
console.log('fr-14 design.card preview: ok');
