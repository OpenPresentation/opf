import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { composeSlide } from '../dist/composition.js';
import { createValidator, resolveSlideContext } from '../dist/index.js';

const compose = (slide, design = {}) => {
  const context = resolveSlideContext({ language: 'en-US', design, slides: [slide] }, 0, { catalogs: [gallery] });
  return composeSlide(context.slide, context.options);
};
const middle = (box) => box.y + box.height / 2;

test('tiles: one large emphasis tile beside smaller cards, all with the corner of the theme\'s cards', () => {
  const slide = { layout: 'tiles', title: 'The year', blocks: [{ metric: { value: '9,460', label: 'loans' } }, { metric: { value: '612', label: 'tools' } }, { metric: { value: '86', label: 'members' } }, { text: 'Spring was the busiest season.' }] };
  const result = compose(slide, { theme: 'studio' }), lead = result.blockSurfaces.find((entry) => entry.region === 'lead');
  assert.equal(lead.surface, 'emphasis');
  assert.equal(lead.radius, 16);
  assert.equal(compose(slide, { theme: 'night' }).blockSurfaces.find((entry) => entry.region === 'lead').radius, 0);
  assert.deepEqual(result.blockSurfaces.map((entry) => entry.region), ['lead', 'second', 'third', 'body']);
  const [big, small] = result.items.filter((item) => item.field === 'metric').map((item) => item.metricLayout.parts.find((part) => part.role === 'value').fit.fontSize);
  assert.ok(big > 1.5 * small, `the lone number of the large tile grows: ${big} against ${small}`);
});

test('board: the cards of a column keep the size of their text, and no line is measured as two', () => {
  const column = (heading, ...cards) => ({ blocks: [{ text: heading }, ...cards.map((text) => ({ text, surface: 'card' }))] });
  const result = compose({ layout: 'board', title: 'Plan', blocks: [column('To do', 'Order the vises', 'Print the rules', 'Tell the street'), column('Doing', 'Wire the lights', 'Paint the floor'), column('Done', 'Sign the lease')] }, { theme: 'studio' });
  const cards = result.items.filter((item) => item.frameBox);
  assert.equal(cards.length, 6);
  for (const card of cards) {
    assert.equal(card.text.lines.length, 1, card.path);
    assert.ok(card.frameBox.height < 2.5 * card.text.lineHeight, `${card.path}: ${card.frameBox.height}`);
  }
});

test('the cards of an icon list have the corner of design.card', () => {
  const slide = { title: 'Checks', blocks: [{ list: [{ text: 'Waymarks', icon: 'lucide:signpost' }, { text: 'Gates', icon: 'lucide:fence' }, { text: 'Tread', icon: 'lucide:footprints' }] }] };
  for (const [radius, expected] of [[0, 0], [16, 16], [undefined, 8]]) {
    const result = compose(slide, radius === undefined ? {} : { card: { radius } }), chips = result.steps?.flatMap((step) => step.chips ?? []) ?? [];
    if (chips.length) assert.deepEqual([...new Set(chips.map((chip) => chip.radius))], [radius === undefined ? gallery.themes.studio.design.card.radius : expected]);
  }
  const tiles = compose({ title: 'Beds', design: { background: 'dark1' }, blocks: [{ bullets: ['Plant in April', 'Share the shed', 'Meet on Sunday'] }] }, { theme: 'studio' });
  assert.deepEqual(tiles.steps[0].chips.map((chip) => chip.radius), [16, 16, 16], 'a theme\'s bullet leaves the check tiles');
  const own = compose({ title: 'Beds', design: { background: 'dark1' }, blocks: [{ bullets: ['Plant in April', 'Share the shed', 'Meet on Sunday'] }] }, { theme: 'studio', list: { bullet: { character: '–' } } });
  assert.equal(own.steps, undefined, 'the deck\'s own bullet is kept');
});

test('a quote in the card beside a table stands in its middle', () => {
  const table = { table: { columns: ['Team', 'Score'], rows: [['A', 1], ['B', 2], ['C', 3], ['D', 4]] } };
  const result = compose({ layout: 'table-beside', title: 'Teams', blocks: [table, { region: 'aside', quote: { text: 'Start small.', attribution: 'Ana' } }] }, { theme: 'studio' });
  const card = result.blockSurfaces.find((entry) => entry.region === 'aside').box, quote = result.items.find((item) => item.field === 'quote');
  assert.ok(Math.abs(middle(card) - middle(quote.quoteLayout.bounds)) <= 0.08 * card.height, `${middle(card)} and ${middle(quote.quoteLayout.bounds)}`);
});

test('a review keeps the slides of a theme with a card look', () => {
  const checker = createValidator(), deck = { language: 'en-US', design: { theme: 'night' }, slides: [{ title: 'Two columns', layout: 'two-column', blocks: [{ text: 'First.' }, { text: 'Second.' }] }] };
  checker.validate(deck, { catalogs: [gallery] });
  assert.equal(checker.cache.entries, 1);
});

test('board: a column of one card stands under its heading, not beside it', () => {
  const column = (heading, card) => ({ blocks: [{ text: heading }, { text: card, surface: 'card' }] });
  const result = compose({ layout: 'board', title: 'Plan', blocks: [column('Now', 'Fix the gates'), column('Next', 'New posts')] });
  for (const index of [0, 1]) {
    const [heading, card] = [0, 1].map((block) => result.items.find((item) => item.path === `slides.0.blocks.${index}.blocks.${block}.text`).box);
    assert.ok(card.y >= heading.y + heading.height, `column ${index + 1}`);
  }
});

test('board: a column of one card looks like a column of several', () => {
  const column = (heading, ...cards) => ({ region: 'body', blocks: [{ text: heading }, ...cards.map((text) => ({ text, surface: 'card' }))] });
  const result = compose({ layout: 'board', title: 'Plan', blocks: [column('Planned', 'New price list', 'Store in Ghent'), column('Running', 'Loyalty pilot'), column('Done', 'Freight contract', 'Team moved')] });
  const cards = [0, 1, 2].map((index) => result.items.filter((item) => item.path.startsWith(`slides.0.blocks.${index}.`) && item.frameBox));
  assert.deepEqual(cards.map((list) => list.length), [2, 1, 2]);
  const eyebrows = [0, 1, 2].map((index) => result.items.find((item) => item.eyebrow && item.path.startsWith(`slides.0.blocks.${index}.`))?.eyebrow);
  assert.ok(eyebrows.every(Boolean), 'every heading is the small label');
  assert.equal(new Set(cards.map((list) => Math.round(list[0].frameBox.y))).size, 1, 'the first cards share their top');
  for (const list of [cards[0], cards[2]]) assert.ok(list[1].frameBox.y >= list[0].frameBox.y + list[0].frameBox.height, 'cards stack');
  assert.ok(Math.abs(cards[1][0].frameBox.height - cards[0][0].frameBox.height) < 4, `${cards[1][0].frameBox.height} and ${cards[0][0].frameBox.height}`);
});
