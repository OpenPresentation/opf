// C02: opf#1959: a quote beside a chart stands on the aside's card, in its middle, with no card of its own inside it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '@openpresentation/opf/composition';
import { gallery } from '../dist/index.js';

const middle = (box) => box.y + box.height / 2;
test('chart-beside: a quote stands in the middle of the card beside the chart', () => {
  const chart = { chart: { type: 'column', title: 'Task completion by week', data: { columns: ['Week', 'Completion'], rows: [['1', 0.68], ['2', 0.72], ['3', 0.76], ['4', 0.84]] } } };
  const quote = { quote: { text: 'We can now see where participants need help.', attribution: 'Pilot lead' } };
  const result = composeSlide({ title: 'The largest gain came in week four', blocks: [chart, quote] }, { width: 1280, height: 720, layout: gallery.layouts['chart-beside'] });
  const item = result.items.find((entry) => entry.field === 'quote'), region = result.regions.find((entry) => entry.name === 'aside');
  assert.equal(item.frameBox, undefined, 'no card inside the card');
  assert.equal(result.blockSurfaces.find((entry) => entry.region === 'aside').surface, 'card');
  assert.ok(Math.abs(middle(item.quoteLayout.bounds) - middle(region.box)) <= 0.05 * region.box.height, 'the quote stands in the middle of the card');
});
