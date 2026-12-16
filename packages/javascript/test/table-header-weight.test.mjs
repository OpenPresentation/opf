// A header cell with `bold: false` is measured and drawn as regular text; an unset header stays bold, and `bold: true` bolds a body cell.
import assert from 'node:assert/strict';
import test from 'node:test';

import {layoutTable} from '../dist/composition.js';

test('table header weight follows the header cell style, defaulting to bold', () => {
  const seen = new Map();
  const textMeasurement = {measure: (text, size, style) => { seen.set(text, style.fontWeight); return text.length * size * .5; }};
  const table = {columns: [{value: 'Region', style: {bold: false}}, 'Revenue'], rows: [[{value: 'North', style: {bold: true}}, '12']]};
  layoutTable(table, {x: 0, y: 0, width: 800, height: 400}, {textMeasurement});
  assert.deepEqual(['Region', 'Revenue', 'North', '12'].map(text => seen.get(text)), [400, 700, 700, 400]);
});
