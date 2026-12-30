// #1905: the value labels of a combo chart keep clear of the lines, of each other and of the columns' edges.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chartComboLabels } from '../dist/composition.js';

const font = 20, lineHeight = 30, band = 200, unit = 15, floor = 400;
const plan = (columns, lines, extra = {}) => chartComboLabels({
  columns: columns.map((values, j) => values.map((value, i) => value === null ? null : { x: i * band + 100 + (j - (columns.length - 1) / 2) * 60, width: columns.length > 1 ? 60 : 110, end: floor - value * unit, base: floor, label: 24 })),
  lines: lines.map(values => values.map((value, i) => value === null ? null : { x: i * band + 100, y: floor - value * unit, label: 24 })),
  fontPx: font, lineHeight, marker: 4, top: -lineHeight, bottom: floor, ...extra,
});

test('a line far from the columns leaves every label at its default', () => {
  const { columns, lines } = plan([[5, 6, 7]], [[20, 21, 22]]);
  assert.deepEqual(columns, [['outside-end', 'outside-end', 'outside-end']]);
  assert.deepEqual(lines[0], [0, 1, 2].map(() => ({ position: 'above', ground: null, plate: false })));
});

test('a line at the tops of the columns moves all column labels to one place inside', () => {
  const { columns, lines } = plan([[12, 15, 22, 18]], [[13, 15, 20, 19]]);
  assert.equal(new Set(columns[0]).size, 1, 'one place for the whole chart');
  assert.notEqual(columns[0][0], 'outside-end');
  assert.deepEqual(lines[0][0], { position: 'above', ground: null, plate: false });
  assert.ok(lines[0].every(label => label.plate || label.ground === null || label.ground.series === 0));
});

test('a line label on a column names the column it stands on', () => {
  const { lines } = plan([[22, 22]], [[10, 10]]);
  assert.deepEqual(lines[0].map(label => label.ground), [{ series: 0, point: 0 }, { series: 0, point: 1 }]);
});

test('no clear side: the label stands on a plate', () => {
  // The point lies on the seam of two columns, inside both.
  const { lines } = plan([[22, 22, 22], [22, 22, 22]], [[10, 10, 10]]);
  assert.equal(lines[0][1].plate, true, 'the line runs on to both sides');
  assert.equal(lines[0][1].ground, null);
});

test('gaps and unlabeled marks have no place', () => {
  const { columns, lines } = plan([[12, null]], [[null, 15]]);
  assert.equal(columns[0][1], null);
  assert.equal(lines[0][0], null);
});

test('#2092: a reference line through a line label moves it to another side; the columns keep theirs', () => {
  const at = value => floor - value * unit, reference = value => [{ x1: 0, x2: 600, y1: at(value), y2: at(value), pad: 1 }];
  const free = plan([[5, 6, 7]], [[20, 20, 20]]), met = plan([[5, 6, 7]], [[20, 20, 20]], { references: reference(21.8) });
  assert.ok(free.lines[0].every(label => label.position === 'above'));
  assert.ok(met.lines[0].every(label => label.position === 'below' && !label.plate));
  assert.deepEqual(met.columns, free.columns);
});
