// opf#1895: the value labels at the ends of an area stand inside it.
import assert from 'node:assert/strict';
import test from 'node:test';
import {chartAreaLabels, chartAreaLabelSpans} from '../dist/composition.js';

const shifts = places => places.map(place => place && place.shift);

test('the first and last label of an area move inside, the others stay on their points', () => {
  assert.deepEqual(shifts(chartAreaLabels([9, 8, 9, 7], [30, 30, 30, 20], 100, 5)), [20, 0, 0, -15]);
});
test('a gap ends an area, and a lone value has none behind its label', () => {
  const places = chartAreaLabels([9, 8, null, 7], [30, 30, 0, 30], 100, 5);
  assert.deepEqual(shifts(places), [20, -20, null, 0]);
  assert.deepEqual(places.map(place => place && place.lone), [false, false, null, true]);
});
test('a label never moves into the next one', () => {
  assert.deepEqual(shifts(chartAreaLabels([9, 8, 9], [30, 30, 30], 40, 5)), [10, 0, -10]);
  assert.deepEqual(shifts(chartAreaLabels([9, 8], [30, 30], 40, 5)), [5, -5]);
  assert.deepEqual(shifts(chartAreaLabels([9, 8, 9], [30, 30, 30], 20, 5)).map(Math.abs), [0, 0, 0]);
});

test('where the area crosses zero it ends for the label', () => {
  assert.deepEqual(shifts(chartAreaLabels([9, 8, -6, -9, -8], [30, 30, 30, 30, 30], 100, 5)), [20, -20, 20, 0, -20]);
  assert.deepEqual(shifts(chartAreaLabels([9, 8, -6, 7, 9], [30, 30, 30, 30, 30], 100, 5)), [20, -20, 0, 20, -20], 'a loss between two gains stays on its point');
  assert.deepEqual(shifts(chartAreaLabels([null, 9, -6, -9], [0, 30, 30, 30], 100, 5)), [null, 20, 20, -20], 'the end of the area comes first');
  assert.deepEqual(shifts(chartAreaLabels([9, 0, -6], [30, 30, 30], 100, 5)), [20, 0, -20], 'zero joins both sides');
});

// opf#1900: labels where one area covers another. One unit is one pixel here.
const spans = (values, height = 20) => chartAreaLabelSpans(values, (from, to) => Math.abs(to - from), height);

test('a label stands in the part of its area that shows', () => {
  assert.deepEqual(spans([[120, 150], [70, 60]]), [[{from: 70, to: 120, behind: 0}, {from: 60, to: 150, behind: 0}], [{from: 0, to: 70, behind: 1}, {from: 0, to: 60, behind: 1}]]);
  assert.deepEqual(spans([[-120, -150], [-70, -60]])[0][0], {from: -70, to: -120, behind: 0});
  assert.deepEqual(spans([[120, 150], [-70, -60]])[0][0], {from: 0, to: 120, behind: 0}, 'an area on the other side of zero covers nothing');
});
test('a hidden area\'s label stands on the area in front, clear of its label', () => {
  assert.deepEqual(spans([[120, 120], [150, 115]])[0], [{from: 100, to: 120, behind: 1}, {from: 95, to: 115, behind: 1}]);
  assert.deepEqual(spans([[80, 80], [150, 150]])[0][0], {from: 0, to: 80, behind: 1}, 'halfway up where the other label is in the way');
});
test('a lone value in front covers nothing, and a gap has no label', () => {
  assert.deepEqual(spans([[120, null, 90], [null, 80, null]]), [[{from: 0, to: 120, behind: null}, null, {from: 0, to: 90, behind: null}], [null, {from: 0, to: 80, behind: null}, null]]);
});
