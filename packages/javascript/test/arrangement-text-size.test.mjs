// LH-191: the size promise of a list drawn as a diagram. Its text is never smaller than the list's own size (the role size, or the size the
// list is fitted at when that is smaller) and never larger than 1.5 times the role size.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { composeSlide, LIST_NOMINAL_SIZE } from '../dist/composition.js';

const LAYOUTS = ['process', 'pyramid', 'inverted-pyramid', 'matrix', 'cycle', 'chevrons', 'vertical-process', 'venn'];
const LISTS = {
  'short entries': ['One', 'Two', 'Three', 'Four'],
  'three entries': ['Plan', 'Build', 'Check'],
  'long entries': [
    'Plan the regional rollout with every partner', 'Build the first three sites and train staff',
    'Check the results against the first target', 'Extend the program to the other regions',
  ],
  'eight entries': Array.from({ length: 8 }, (_, index) => `Step ${index + 1} of the regional rollout plan`),
};
const compose = (layout, list) => composeSlide({ title: 'Rollout', layout, list }, { layout: gallery.layouts[layout] });

test('the text of a diagram made from a list stays between the size of the list and 1.5 times that size', () => {
  const drawn = new Set();
  for (const layout of LAYOUTS) for (const [name, list] of Object.entries(LISTS)) {
    const fitted = compose('list', list).items.find((item) => item.field === 'list').text.fontSize;
    for (const arrangement of compose(layout, list).arrangements ?? []) {
      const least = Math.min(LIST_NOMINAL_SIZE, fitted), most = LIST_NOMINAL_SIZE * 1.5;
      assert.ok(arrangement.fontSize >= least - 0.01, `${layout}, ${name}: ${arrangement.fontSize} px is under the list's ${least} px`);
      assert.ok(arrangement.fontSize <= most + 0.01, `${layout}, ${name}: ${arrangement.fontSize} px is over ${most} px`);
      drawn.add(layout);
    }
  }
  assert.deepEqual([...drawn].sort(), [...LAYOUTS].sort(), 'every layout drew its diagram at least once');
});
