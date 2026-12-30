// opf#1276: reference lines on stacked and 100% stacked charts. A value is a total of the stack, or a share on a 100% axis.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHART_REFERENCE_TYPES, chartAxisFraction, composeSlide} from '../dist/composition.js';
import {check, errorsOf, warningsOf} from './support/validation.mjs';

const data = {columns: ['Quarter', 'Self-serve', 'Sales', 'Partners'], rows: [['Q1', 22, 30, 12], ['Q2', 28, 34, 15], ['Q3', 35, 36, 18], ['Q4', 44, 41, 22]]};
const deck = chart => ({slides: [{title: 'Revenue', chart: {data, ...chart}}]});
const composed = chart => { const doc = deck(chart); return composeSlide(doc.slides[0], {presentation: doc}).items.find(item => item.field === 'chart').chart; };
const STACKED = [...CHART_REFERENCE_TYPES].filter(type => type.includes('stacked'));

test('every stacked type takes a reference line without an error', () => {
  assert.equal(STACKED.length, 10);
  for (const type of STACKED) {
    const value = type.startsWith('100pct') ? 0.5 : 90, doc = deck({type, referenceLines: [{value, label: 'Goal'}]});
    assert.deepEqual(errorsOf(check(doc)), [], type);
    const {valueAxis, layer} = composed({type, referenceLines: [{value, label: 'Goal'}]}), [line] = layer.references.lines;
    assert.ok(line.label === 'Goal' && line.labelBox, type);
    // The line stands where the axis has the total (or the share): along the same ratio of every other line.
    const [low, high] = composed({type, referenceLines: [{value: valueAxis.min}, {value: (valueAxis.min + valueAxis.max) / 2}]}).layer.references.lines;
    const share = type.endsWith('bar') ? (line.x1 - low.x1) / (high.x1 - low.x1) / 2 : (line.y1 - low.y1) / (high.y1 - low.y1) / 2;
    assert.ok(Math.abs(share - chartAxisFraction(value, valueAxis)) < 0.01, `${type} ${share}`);
  }
});

test('a total past the tallest stack grows the axis; a share never does', () => {
  const plain = composed({type: 'stacked-column'}).valueAxis, grown = composed({type: 'stacked-column', referenceLines: [{value: 150}]}).valueAxis;
  assert.ok(plain.max < 150 && grown.max >= 150);
  assert.deepEqual(composed({type: '100pct-stacked-column', referenceLines: [{value: 0.5}]}).valueAxis, composed({type: '100pct-stacked-column'}).valueAxis);
});

test('a percentage written as a whole number on a 100% axis is a warning with the fraction to write, and draws nothing', () => {
  const chart = {type: '100pct-stacked-bar', referenceLines: [{value: 60, label: 'Goal'}]};
  assert.deepEqual(errorsOf(check(deck(chart))), []);
  const found = warningsOf(check(deck(chart), {only: ['layout']})).filter(entry => entry.ruleId === 'opf/chart-option-adapted');
  assert.equal(found.length, 1);
  assert.equal(found[0].path, '/slides/0/chart/referenceLines/0/value');
  assert.match(found[0].message, /0\.6/);
  assert.equal(composed(chart).layer?.references?.lines?.length ?? 0, 0);
});

test('only a stack of columns or areas keeps native lines in PowerPoint', () => {
  const native = type => composed({type, referenceLines: [{value: type.startsWith('100pct') ? 0.5 : 90}]}).layer.references.lines[0].native;
  assert.deepEqual(STACKED.filter(native).sort(), ['stacked-area', 'stacked-column']);
});
