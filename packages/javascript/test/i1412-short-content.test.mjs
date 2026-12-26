// #1412: two or three one-line texts stand under each other (TXT-1), four or more short texts or lists in a row sit in the middle of the body
// (A6), and a short text or list beside a quote grows (A8).
import assert from 'node:assert/strict';
import test from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { composeSlide } from '../dist/composition.js';

const [grew, flat, hiring] = ['Revenue grew in every region.', 'Costs stayed flat.', 'Hiring starts in March.'].map((text) => ({ text }));
const longer = [{ text: 'Revenue grew in every region. North led with 42 percent.' }, { text: 'Costs stayed flat. We hired two people and closed one office.' }];
const body = (composed) => composed.items.filter((item) => item.path.includes('blocks'));
const columns = (composed) => new Set(body(composed).map((item) => Math.round(item.box.x))).size;
const compose = (slide, options = {}) => composeSlide({ title: 'The year in short', ...slide }, options);
const layout = Object.values(gallery.layouts).find((record) => record.id === 'text');

test('short texts stand under each other, one line each', () => {
  for (const options of [{}, { layout }, { direction: 'rtl' }]) for (const blocks of [[grew, flat], [grew, flat, hiring]]) {
    const composed = compose({ blocks }, { ...options, explain: true });
    assert.equal(columns(composed), 1);
    assert.equal(new Set(body(composed).map((item) => item.text.fontSize)).size, 1);
    for (const item of body(composed)) assert.equal(item.text.lines.length, 1, item.path);
    const row = compose({ blocks, composition: { mode: 'row' } }, options);
    assert.ok(body(composed)[0].text.fontSize >= body(row)[0].text.fontSize, 'no smaller than the row');
    if (!options.layout) assert.equal(composed.explanation.decisions[0].reason, 'text-stack');
  }
});

test('longer texts, an arrangement of the author and `fill: false` keep the row', () => {
  assert.equal(columns(compose({ blocks: longer })), 2);
  for (const composition of [{ mode: 'row' }, { columns: 2, mode: 'grid' }, { weights: [2, 1] }, { gap: 0.05 }]) assert.equal(columns(compose({ blocks: [grew, flat], composition })), 2, JSON.stringify(composition));
  assert.equal(columns(compose({ blocks: [grew, flat] }, { fill: false })), 2);
});

test('a row of four or more short texts or lists sits in the middle of the body', () => {
  for (const blocks of [['Plan it.', 'Build it.', 'Test it.', 'Ship it.'].map((text) => ({ text })), ['Plan', 'Build', 'Test', 'Ship', 'Learn'].map((entry) => ({ items: [entry] }))]) {
    const composed = compose({ blocks, composition: { mode: 'row' } }), items = body(composed), title = composed.items.find((item) => item.field === 'title');
    const top = title.box.y + title.box.height, bottom = composed.contentBox.y + composed.contentBox.height, first = items[0];
    assert.equal(new Set(items.map((item) => Math.round(item.box.y))).size, 1);
    const above = first.box.y - top, below = bottom - first.box.y - first.text.lines.length * first.text.lineHeight;
    assert.ok(Math.abs(above - below) < 40, `${above} above, ${below} below`);
  }
});

test('a short text or list beside a quote grows; the quote keeps its size', () => {
  const quote = { quote: { text: 'It saved us a week every month.', attribution: 'Ana Ruiz' } };
  for (const block of [{ text: 'Customers notice the difference.' }, { items: ['Faster setup', 'Lower cost'] }]) {
    const [small, large] = [{ fill: false }, {}].map((options) => compose({ blocks: [block, quote] }, options));
    assert.ok(body(large)[0].text.fontSize > body(small)[0].text.fontSize);
    const size = (composed) => composed.items.find((item) => item.quoteLayout).quoteLayout.parts[0].fit.fontSize;
    assert.ok(size(large) >= size(small));
  }
});
