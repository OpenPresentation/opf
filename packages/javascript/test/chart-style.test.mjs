// OPF 0.40 (opf#1953): the look of a chart's axes and of its single series: what is resolved, what is adapted, and names the chart does not have.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { chartAxisStyle, chartOptionTarget, chartSeriesColors, chartSeriesRole, chartSeriesStyles, chartTakesStyle, composeSlide, resolveChartOptions } from '../dist/composition.js';

const data = { columns: ['Quarter', 'Plan', 'Actual'], rows: [['Q1', 40, 44], ['Q2', 52, 49], ['Q3', 60, 66], ['Q4', 72, 70]] };
const names = ['Plan', 'Actual'], rows = data.rows.map((row) => row[0]);
const styles = (chart) => chartSeriesStyles({ data, ...chart }, names, rows);
const adapted = (chart) => resolveChartOptions({ data, ...chart }, chartOptionTarget(chart.type)).diagnostics.map((entry) => entry.option);
const deck = (chart) => ({ name: 'Deck', language: 'en', slides: [{ title: 'Plan', chart: { data, ...chart } }] });
const findings = (chart) => validate(deck(chart)).findings.map((entry) => `${entry.ruleId} ${entry.path}`);
const axis = (chart) => composeSlide(deck(chart).slides[0], { width: 1280, height: 720 }).items.find((item) => item.chart).chart.valueAxis;

test('an axis takes a line by its dash name or in parts, and "none"', () => {
  const chart = { type: 'column', axes: { value: { gridlines: 'dot', labels: 'none', step: 20, line: { width: 0 } }, category: { step: 2, gridlines: { color: 'accent1', width: 2 } }, secondary: { step: 1 } } };
  assert.deepEqual(chartAxisStyle(chart, 'value'), { gridlines: { dash: 'dot' }, line: false, labels: false, step: 20 });
  assert.deepEqual(chartAxisStyle(chart, 'category'), { gridlines: { color: 'accent1', width: 2 } });
  assert.equal(chartAxisStyle(chart, 'secondary'), undefined);
  assert.deepEqual(adapted(chart), ['axes.secondary.step', 'axes.category.step']);
});

test('a step sets the numbers of the axis, and its ends stand on them', () => {
  assert.deepEqual([axis({ type: 'line', axes: { value: { step: 25 } } })].map(({ min, max, majorUnit }) => [min, max, majorUnit]), [[0, 75, 25]]);
  const automatic = axis({ type: 'line' });
  // More than a hundred numbers are not drawn.
  assert.deepEqual(axis({ type: 'line', axes: { value: { step: 0.5 } } }), automatic);
  // Percent points on a 100% stacked chart.
  assert.equal(axis({ type: '100pct-stacked-column', axes: { value: { step: 50 } } }).majorUnit, 0.5);
});

test('a small chart keeps the value axis it states something about', () => {
  const small = (axes) => composeSlide(deck({ type: 'column', data: { columns: ['Team', 'People'], rows: [['A', 3], ['B', 5]] }, ...(axes ? { axes } : {}) }).slides[0], { width: 1280, height: 720 }).items.find((item) => item.chart).chart.layer?.small?.valueAxis;
  assert.equal(small(), false);
  assert.notEqual(small({ value: { gridlines: 'dot' } }), false);
  assert.equal(small({ value: { gridlines: 'none' } }), false);
});

test('a series is drawn by its type, and a combo chart takes its last one as the line', () => {
  assert.deepEqual(names.map((name) => chartSeriesRole({ type: 'combo', data }, name)), ['bar', 'line']);
  assert.deepEqual(names.map((name) => chartSeriesRole({ type: 'combo', series: [{ name: 'Plan', draw: 'line' }] }, name)), ['line', 'bar']);
  assert.equal(chartSeriesRole({ type: 'combo', data: { dataset: 'x' } }, 'Actual', names), 'line');
  assert.deepEqual(['stacked-area', 'scatter', 'scatter-straight-lines', 'bubble', '100pct-stacked-bar'].map((type) => chartSeriesRole({ type }, 'Plan')), ['area', 'point', 'line', 'bubble', 'bar']);
  assert.deepEqual(['pie', 'radar', 'waterfall', 'pictogram', 'world'].map(chartTakesStyle), [false, false, false, false, false]);
});

test('each series is resolved by its name', () => {
  assert.equal(styles({ type: 'line' }), undefined);
  assert.deepEqual(styles({ type: 'line', series: [{ name: 'Actual', stroke: { width: 4 }, forecastFrom: 'Q3', curve: 'smooth', marker: { shape: 'square', size: 10 }, opacity: 0.5, dataLabels: { fontSize: 14 } }] }),
    [undefined, { role: 'line', stroke: { width: 4 }, forecastFrom: 2, smooth: true, marker: { shape: 'square', size: 10 }, opacity: 0.5, dataLabels: { fontSize: 14 } }]);
  assert.deepEqual(styles({ type: 'column', series: [{ name: 'Plan', fill: 'none', marker: 'square', curve: 'smooth' }] })[0], { role: 'bar', hollow: true });
  assert.deepEqual(adapted({ type: 'column', series: [{ name: 'Plan', marker: 'square', curve: 'smooth' }] }).sort(), ['series.0.curve', 'series.0.marker']);
  assert.deepEqual(adapted({ type: 'area', series: [{ name: 'Plan', forecastFrom: 'Q2' }] }), ['series.0.forecastFrom']);
  assert.deepEqual(adapted({ type: 'pie', axes: { value: { gridlines: 'none' } }, series: [{ name: 'Plan', opacity: 0.5 }] }), ['axes.value.gridlines', 'series.0.opacity']);
});

test('a color of a series takes its place in the colors of the chart', () => {
  const own = (chart) => chartSeriesColors({ data, ...chart }, names);
  assert.equal(own({ type: 'column' }), undefined);
  assert.deepEqual(own({ type: 'column', colors: ['#111111', '#222222'], series: [{ name: 'Actual', fill: 'accent3' }] }), ['#111111', 'accent3']);
  assert.deepEqual(own({ type: 'line', colors: ['#111111'], series: [{ name: 'Actual', fill: 'accent3', stroke: { color: '#333333' } }] }), ['#111111', '#333333']);
  assert.deepEqual(own({ type: 'column', series: [{ name: 'Plan', fill: 'none', stroke: { color: '#333333' } }] }), undefined);
});

test('names the chart does not have, and a series named twice', () => {
  assert.deepEqual(findings({ type: 'line', series: [{ name: 'Actuals' }, { name: 'Plan', forecastFrom: 'Q9' }] }).filter((entry) => entry.includes('unknown-')),
    ['opf/chart-mapping-unknown-column /slides/0/chart/series/0/name', 'opf/chart-highlight-unknown-name /slides/0/chart/series/1/forecastFrom']);
  assert.ok(findings({ type: 'line', series: [{ name: 'Plan', opacity: 0.4 }, { name: 'Plan', curve: 'smooth' }] }).some((entry) => /adapted.*series\/1/.test(entry)));
  assert.ok(!findings({ type: 'line', series: [{ name: 'Plan', forecastFrom: 'Q3' }], axes: { value: { step: 20 } } }).some((entry) => /unknown-name|adapted/.test(entry)));
});

test('labels of one series alone', () => {
  const labels = (chart) => resolveChartOptions({ data, ...chart }, chartOptionTarget(chart.type)).dataLabels;
  assert.ok(labels({ type: 'line', dataLabels: 'none', series: [{ name: 'Actual', dataLabels: { fontSize: 20 } }] }), 'the chart has labels');
  assert.equal(labels({ type: 'line', dataLabels: 'none', series: [{ name: 'Actual', opacity: 0.5 }] }), undefined);
});

test('a step counts from an end the author fixed, and an end that would cut off data gives way', () => {
  const of = (value) => { const { min, max, majorUnit } = axis({ type: 'column', axes: { value } }); return [min, max, majorUnit]; };
  assert.deepEqual(of({ step: 25 }), [0, 75, 25]);
  assert.deepEqual(of({ step: 25, max: 110 }), [0, 110, 25]);
  assert.deepEqual(of({ step: 25, max: 50 }), [0, 75, 25]);
  assert.deepEqual(of({ step: 50, min: -20 }), [-20, 80, 50]);
});

test('a combo chart draws the same series as lines as its data plan', () => {
  const roles = (series) => names.map((name) => chartSeriesRole({ type: 'combo', data, ...(series ? { series } : {}) }, name));
  assert.deepEqual(roles(), ['bar', 'line']);
  assert.deepEqual(roles([{ name: 'Actual', draw: 'column' }]), ['line', 'bar']);
  assert.deepEqual(roles([{ name: 'Plan', draw: 'line' }, { name: 'Actual', draw: 'line' }]), ['bar', 'line']);
  assert.deepEqual(roles([{ name: 'Actual', axis: 'secondary', stroke: { width: 4 } }]), ['bar', 'line']);
});
