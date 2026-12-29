// OPF 0.40 (opf#1955): where core places the quadrants of a scatter or bubble chart and the brackets of `comparisons`, and what it says about them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { chartOptionTarget, comparisonText, composeSlide, quadrantNameOpacity, resolveChartOptions } from '../dist/composition.js';

const ideas = { columns: ['Effort', 'Value'], rows: [[24, 78], [72, 88], [18, 34], [62, 22]] };
const years = { columns: ['Year', 'Revenue'], rows: [['2022', 32], ['2023', 38], ['2024', 44], ['2025', 52]] };
const two = { columns: ['Quarter', 'Plan', 'Actual'], rows: [['Q1', 40, 44], ['Q2', 52, 49], ['Q3', 60, 66], ['Q4', 72, 70]] };
const names = ['Quick wins', 'Big bets', 'Fill-ins', 'Time sinks'];
const compose = (chart, size = { width: 1280, height: 720 }) => composeSlide({ title: 'A', chart }, size);
const layer = (chart) => compose(chart).items.find((item) => item.chart).chart.layer;
const adapted = (chart) => resolveChartOptions(chart, chartOptionTarget(chart.type)).diagnostics.map((entry) => entry.option);
const near = (a, b, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('quadrants divide the plot in the middle, or where they say', () => {
  const middle = layer({ type: 'scatter', data: ideas, quadrants: {} }).quadrants;
  const [x, y] = middle.lines;
  assert.deepEqual([middle.x, middle.y, middle.names], [40, 50, []]);
  near(x.x1, (y.x1 + y.x2) / 2);
  near(y.y1, (x.y1 + x.y2) / 2);
  const stated = layer({ type: 'scatter', data: ideas, quadrants: { x: 20, y: 80, names } }).quadrants;
  near(stated.lines[0].x1, y.x1 + (y.x2 - y.x1) / 4);
  near(stated.lines[1].y1, x.y1 + (x.y2 - x.y1) / 5);
  assert.deepEqual(stated.names.map((entry) => [entry.index, entry.text, entry.align]), names.map((name, index) => [index, name, index % 2 ? 'right' : 'left']));
  const [first, , , last] = stated.names;
  assert.ok(first.box.x > y.x1 && first.box.y > x.y1 && last.box.x + last.box.width < y.x2 && last.box.y + last.box.height < x.y2, 'the names stand in the outer corners');
  assert.deepEqual(layer({ type: 'scatter', data: ideas, quadrants: { names: ['', 'Big bets', '', ''] } }).quadrants.names.map((entry) => entry.index), [1]);
});

test('an axis grows to hold a line outside its points', () => {
  const axes = layer({ type: 'scatter', data: ideas, quadrants: { x: 140, y: -20 } }).numericAxes;
  assert.ok(axes.category.max >= 140 && axes.value.min <= -20);
});

test('a comparison states the change on the series it names, and the plot makes room for it', () => {
  const plain = compose({ type: 'column', data: years }), chart = { type: 'column', data: years, comparisons: [{ from: '2022', to: '2025' }] };
  const drawn = layer(chart), [bracket] = drawn.comparisons;
  assert.deepEqual([bracket.text, bracket.computed, bracket.from, bracket.to], ['+63%', true, '2022', '2025']);
  const [start, up, across, end] = bracket.points;
  assert.ok(start[0] === up[0] && up[1] === across[1] && across[0] === end[0] && start[0] < end[0] && up[1] < end[1] && end[1] < start[1], 'up, across and down to the higher column');
  assert.ok(drawn.plot.top > (plain.items.find((item) => item.chart).chart.layer?.header?.height ?? 0));
  assert.ok(bracket.box.x + bracket.box.width / 2 > start[0] && bracket.box.x + bracket.box.width / 2 < end[0]);
  const text = (part, data = two, type = 'column') => layer({ type, data, comparisons: [{ from: 'Q1', to: 'Q4', ...part }] }).comparisons[0].text;
  assert.deepEqual([text({}), text({ series: 'Actual' }), text({ as: 'difference' }), text({ label: 'Up' }), text({}, two, 'stacked-column'), text({ series: 'Plan' }, two, 'stacked-column')], ['+80%', '+59%', '+32', 'Up', '+69%', '+80%']);
});

test('brackets that overlap stand one over the other', () => {
  const lanes = layer({ type: 'column', data: years, comparisons: [{ from: '2022', to: '2025' }, { from: '2022', to: '2023' }, { from: '2024', to: '2025' }] }).comparisons.map((entry) => entry.points[1][1]);
  assert.ok(lanes[0] < lanes[1] && lanes[1] === lanes[2]);
});

test('the change in words', () => {
  assert.deepEqual([[32, 52], [52, 32], [100, 103.2], [10, 10], [0, 5], [-4, 6]].map(([from, to]) => comparisonText(from, to, 'percentage', undefined, 'en')), ['+63%', '-38%', '+3.2%', '0%', '+5', '+10']);
  assert.equal(comparisonText(1200, 1500, 'difference', undefined, 'en'), '+300');
});

test('other types, unknown names and charts too low say so', () => {
  assert.deepEqual(adapted({ type: 'column', data: years, quadrants: {} }), ['quadrants']);
  assert.deepEqual(adapted({ type: 'bar', data: years, comparisons: [{ from: '2022', to: '2025' }] }), ['comparisons']);
  assert.deepEqual([adapted({ type: 'scatter', data: ideas, quadrants: {} }), adapted({ type: 'line', data: years, comparisons: [{ from: '2022', to: '2025' }] })], [[], []]);
  const findings = (part) => validate({ name: 'D', language: 'en', slides: [{ title: 'A', chart: { type: 'column', data: two, comparisons: [{ from: 'Q1', to: 'Q4', ...part }] } }] }).findings.filter((entry) => entry.severity === 'error').map((entry) => entry.path);
  assert.deepEqual([findings({}).length, findings({ to: 'Q9' }).length, findings({ series: 'Nobody' }).length], [0, 1, 1]);
});

test('names are three quarters strong where that still reads', () => {
  assert.deepEqual([quadrantNameOpacity('#26333A', '#F8F5EF', false), quadrantNameOpacity('#26333A', '#F8F5EF', true), quadrantNameOpacity('#767676', '#FFFFFF', false)], [0.75, 1, 1]);
});
