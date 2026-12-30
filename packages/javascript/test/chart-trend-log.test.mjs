// OPF 0.41: trendlines, axes in powers of ten, and stock charts without an opening price: what is worked out, and what validation says.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { composeSlide } from '../dist/composition.js';

const data = { columns: ['Month', 'A'], rows: [['Jan', 2], ['Feb', 4], ['Mar', 6], ['Apr', 8]] };
const deck = (chart) => ({ name: 'Deck', language: 'en', slides: [{ title: 'Plan', chart: { data, ...chart } }] });
const check = (chart) => { const result = validate(deck(chart)); return { valid: result.valid, said: result.findings.filter((entry) => /chart-(option|stock|series|mapping)/.test(entry.ruleId)).map((entry) => `${entry.ruleId} ${entry.path}`) }; };
const axis = (chart) => { const { min, max } = composeSlide(deck(chart).slides[0], { width: 1280, height: 720 }).items.find((item) => item.chart).chart.valueAxis; return [min, max]; };

test('an axis in powers of ten starts and ends on one', () => {
  const wide = { columns: ['Plan', 'Users'], rows: [['Free', 48000], ['Team', 7]] };
  assert.deepEqual(axis({ type: 'column', data: wide, axes: { value: { scale: 'log' } } }), [1, 100000]);
  assert.deepEqual(axis({ type: 'line', data: wide, axes: { value: { scale: 'log', min: 5 } } }), [5, 500000], 'as in PowerPoint, each number is ten times the one before');
  assert.deepEqual(check({ type: 'column', data: wide, axes: { value: { scale: 'log' } } }), { valid: true, said: [] });
});

test('a zero, or a chart without such an axis, keeps equal steps and is said', () => {
  const zero = check({ type: 'column', data: { columns: ['P', 'U'], rows: [['a', 0], ['b', 100]] }, axes: { value: { scale: 'log' } } });
  assert.equal(zero.valid, true);
  assert.equal(zero.said.length, 1);
  assert.match(zero.said[0], /axes\/value\/scale/);
  for (const chart of [{ type: 'column', axes: { category: { scale: 'log' } } }, { type: 'area', axes: { value: { scale: 'log' } } }, { type: 'stacked-column', axes: { value: { scale: 'log' } } }]) {
    const { valid, said } = check(chart);
    assert.deepEqual([valid, said.length], [true, 1], JSON.stringify([chart, said]));
  }
});

test('a trendline makes room on the axis, and one the values cannot give is said', () => {
  assert.deepEqual(check({ type: 'column', series: [{ name: 'A', trendline: 'linear' }] }), { valid: true, said: [] });
  const negative = { columns: ['M', 'A'], rows: [['Jan', -2], ['Feb', 4], ['Mar', 6]] };
  const gap = check({ type: 'line', data: negative, series: [{ name: 'A', trendline: 'exponential' }] });
  assert.deepEqual([gap.valid, gap.said.length], [true, 1]);
  const stacked = check({ type: 'stacked-column', series: [{ name: 'A', trendline: 'linear' }] });
  assert.deepEqual([stacked.valid, stacked.said.length], [true, 1]);
  assert.equal(check({ type: 'column', series: [{ name: 'A', trendline: 'cubic' }] }).valid, false, 'an unknown kind is not OPF');
});

test('a stock chart takes three value columns, not two', () => {
  const rows = [['Mon', 55, 11, 32]];
  assert.deepEqual(check({ type: 'stock', data: { columns: ['Day', 'High', 'Low', 'Close'], rows } }), { valid: true, said: [] });
  const two = check({ type: 'stock', data: { columns: ['Day', 'High', 'Low'], rows: rows.map((row) => row.slice(0, 3)) } });
  assert.equal(two.valid, false);
  assert.match(two.said.join(), /chart-stock-series/);
});
