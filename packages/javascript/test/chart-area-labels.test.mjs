// opf#1895: the value labels at the ends of an area stand inside it.
import assert from 'node:assert/strict';
import test from 'node:test';
import {chartAreaLabels} from '../dist/composition.js';

const shifts = places => places.map(place => place && place.shift);

test('the first and last label of an area move inside, the others stay on their points', () => {
  assert.deepEqual(shifts(chartAreaLabels([true, true, true, true], [30, 30, 30, 20], 100, 5)), [20, 0, 0, -15]);
});
test('a gap ends an area, and a lone value has none behind its label', () => {
  const places = chartAreaLabels([true, true, false, true], [30, 30, 0, 30], 100, 5);
  assert.deepEqual(shifts(places), [20, -20, null, 0]);
  assert.deepEqual(places.map(place => place && place.lone), [false, false, null, true]);
});
test('a label never moves into the next one', () => {
  assert.deepEqual(shifts(chartAreaLabels([true, true, true], [30, 30, 30], 40, 5)), [10, 0, -10]);
  assert.deepEqual(shifts(chartAreaLabels([true, true], [30, 30], 40, 5)), [5, -5]);
  assert.deepEqual(shifts(chartAreaLabels([true, true, true], [30, 30, 30], 20, 5)).map(Math.abs), [0, 0, 0]);
});
