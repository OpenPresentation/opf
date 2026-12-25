// #1620: cards of different heights in one column start their text on one left edge. #1412: on an automatic slide a short text or list grows
// with the one metric or table beside it. A metric's figure never breaks over two lines.
import assert from 'node:assert/strict';
import test from 'node:test';
import { composeSlide } from '../dist/composition.js';

const long = 'We ran the pilot for six weeks with three teams. Each team kept one shared workflow, named an owner for every decision and met once a week to review what had changed since the last review.';
// The room between the card's edge and its text on the side the text starts from.
const insets = (composed, rtl) => composed.items.filter((item) => item.frameBox).map(({ box, frameBox }) => Math.round(rtl ? frameBox.x + frameBox.width - box.x - box.width : box.x - frameBox.x));

for (const direction of ['ltr', 'rtl'])
  test(`#1620 (${direction}): the cards of a column share one inset across`, () => {
    for (const weights of [[1, 4], [1, 2], [3, 1]]) {
      const composition = { mode: 'column', weights }, blocks = [{ text: 'Short.' }, { text: long }];
      const composed = composeSlide({ title: 'Notes', composition, blocks }, { surface: 'card', direction });
      const cards = composed.items.filter((item) => item.frameBox);
      assert.equal(cards.length, blocks.length);
      assert.ok(new Set(cards.map((card) => Math.round(card.frameBox.height))).size > 1, 'the cards differ in height');
      assert.equal(new Set(insets(composed, direction === 'rtl')).size, 1, `${weights}: ${insets(composed, direction === 'rtl')}`);
    }
  });

test('#1412: a short text or list grows with the metric or table beside it', () => {
  const metric = { metric: { value: '4.2%', label: 'Monthly churn' } }, table = { table: { columns: ['Region', 'Sales'], rows: [['North', 120], ['South', 90], ['West', 60]] } };
  for (const [name, blocks] of Object.entries({ metric: [{ text: 'Churn fell after the new onboarding.' }, metric], list: [{ items: ['Two teams live', 'One in training'] }, metric], table: [{ text: 'North leads.' }, table] })) {
    const size = (fill) => composeSlide({ title: 'Now', blocks }, fill ? {} : { fill: false }).items.find((item) => item.field === 'text' && item.path !== 'slides.0.title' || item.field === 'items').text.fontSize;
    assert.ok(size(true) > size(false), `${name}: ${size(false)} -> ${size(true)}`);
  }
});

test('a figure in a narrow tile stays on one line', () => {
  const title = 'Six numbers that show how the new onboarding changed the first month for customers in every region where we run it today, by quarter';
  const label = 'Customers told us onboarding took too long, so we rebuilt it around three steps, measured';
  for (const surface of ['card', 'none']) {
    const composed = composeSlide({ title, blocks: [40, 41, 42, 43, 44, 45].map((value) => ({ metric: { value: `${value}%`, label } })) }, { surface });
    for (const item of composed.items.filter((entry) => entry.metricLayout)) assert.equal(item.metricLayout.parts.find((part) => part.role === 'value').fit.lines.length, 1, item.path);
  }
});
