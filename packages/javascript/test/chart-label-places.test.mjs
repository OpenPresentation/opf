// opf#2092: a value label OPF places keeps off the lines its chart draws; a position the author wrote stays.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chartLabelPlaces, chartTrendStrokes, resolveChartData} from '../dist/composition.js';

const plot = {x: 0, y: 0, width: 600, height: 400}, frame = {x: -40, y: -40, width: 680, height: 480};
const plan = (chart, {position, category, layer, width = () => 24} = {}) => chartLabelPlaces({
  chart, data: resolveChartData(chart), ...(layer ? {layer} : {}), value: {min: 0, max: 100}, ...(category ? {category} : {}), plot, frame, position, width, labelPx: () => 14, fontPx: 14, scale: 1,
});
const months = (...values) => ({columns: ['Month', 'Orders'], rows: values.map((value, index) => [`M${index + 1}`, value])});

test('a point in a dip moves below its line; the others stay above', () => {
  const chart = {type: 'line', data: months(80, 20, 80), dataLabels: 'all'}, places = plan(chart, {position: 'above'});
  assert.equal(places[0][1].position, 'below');
  assert.equal(places[0][1].plate, undefined);
});

test('nothing moves where no line meets a label', () => {
  assert.equal(plan({type: 'line', data: months(50, 50, 50), dataLabels: 'all'}, {position: 'above'}), undefined);
  assert.equal(plan({type: 'column', data: months(40, 60, 50), dataLabels: 'all'}, {position: 'outside-end'}), undefined);
});

test('a position the author wrote stays, whatever crosses it', () => {
  assert.equal(plan({type: 'line', data: months(80, 20, 80), dataLabels: {position: 'above'}}, {position: 'above'}), undefined);
});

test('a label stands past its own error bar', () => {
  const data = {columns: ['X', 'Y'], rows: [[1, 50], [2, 50]]}, chart = {type: 'scatter', data, errorBars: [{plus: 10, minus: 10}], dataLabels: 'all'};
  const places = plan(chart, {position: 'above', category: {min: 0, max: 3}})?.[0] ?? [];
  assert.ok(places.length === 2 && places.every(place => place.position === 'above' && place.dy < -30 && !place.plate), JSON.stringify(places));
});

test('a trend line lifts only the column labels it meets, and never turns one onto another line', () => {
  const chart = {type: 'column', data: months(42, 55, 48, 67, 72, 64, 83), dataLabels: 'all', series: [{name: 'Orders', trendline: {type: 'linear'}}]};
  const places = plan(chart, {position: 'outside-end'})[0], moved = places.filter(Boolean);
  assert.ok(moved.length > 0 && moved.length < 7 && moved.every(place => place.position === 'outside-end' && place.dy < 0), JSON.stringify(places));
  assert.ok(chartTrendStrokes(chart, resolveChartData(chart), (_series, x, y) => [x, y], 1).length > 0);
});

test('a number in a stacked segment moves along it, off a reference line; with no room it takes a plate', () => {
  const data = {columns: ['Q', 'A', 'B'], rows: [['Q1', 40, 40], ['Q2', 40, 4]]}, chart = {type: 'stacked-column', data, dataLabels: 'all'};
  const line = value => ({value, x1: 0, x2: 600, y1: 400 - value * 4, y2: 400 - value * 4, strokeWidth: 1, native: true});
  const places = plan(chart, {position: 'center', layer: {references: {lines: [line(60), line(42)], diagnostics: []}}});
  assert.ok(places[1][0].position === 'center' && Math.abs(places[1][0].dy) > 3 && !places[1][0].plate);
  assert.deepEqual(places[1][1], {position: 'center', plate: true});
  assert.deepEqual(places[0], [null, null]);
});

test('a label that is not drawn is never placed', () => {
  assert.equal(plan({type: 'line', data: months(80, 20, 80), dataLabels: 'all'}, {position: 'above', width: () => 0}), undefined);
});
