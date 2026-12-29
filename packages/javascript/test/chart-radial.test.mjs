// OPF 0.40 (opf#1955): the radial bar chart: where its rings and labels stand, what a full ring is worth, what it takes from the other options.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { chartOptionSupport, chartOptionTarget, composeSlide, radialBarFull, resolveChartOptions } from '../dist/composition.js';

const data = { columns: ['Team', { name: 'Trained', format: '0%' }], rows: [['Support', 0.92], ['Sales', 0.76], ['Product', null], ['Finance', 0.41]] };
const deck = (more = {}, own = data) => ({ name: 'Deck', slides: [{ title: 'Who is trained', chart: { type: 'radial-bar', data: own, ...more } }] });
const compose = (document) => composeSlide(document.slides[0], { width: 1280, height: 720, presentation: document, slideIndex: 0 });
const chartItem = (more, own) => compose(deck(more, own)).items.find((item) => item.field === 'chart').chart;

test('a full ring is 100%, 100 or a round number past the largest value', () => {
  assert.equal(radialBarFull([0.92, 0.4], '0%'), 1);
  assert.equal(radialBarFull([64], undefined), 100);
  assert.equal(radialBarFull([100, 3], undefined), 100);
  assert.ok(radialBarFull([1240, 870], undefined) >= 1240);
  assert.ok(radialBarFull([1.3], '0%') >= 1.3, 'past 100% the ring holds the largest value');
  assert.ok(radialBarFull([4], undefined) >= 4 && radialBarFull([4], undefined) <= 10);
  assert.equal(radialBarFull([null, -2, 0], undefined), 1);
});

test('the rings stand one inside the other, each label beside the start of its ring', () => {
  const { radialBars: bars } = chartItem().layer;
  assert.equal(bars.full, 1);
  assert.deepEqual(bars.values, [0.92, 0.76, null, 0.41]);
  assert.deepEqual(bars.labels.map(({ name, value }) => [name, value]), [['Support', '92%'], ['Sales', '76%'], ['Product', ''], ['Finance', '41%']]);
  assert.ok(Math.abs(bars.step * 4 - bars.radius * (1 - bars.hole)) < 1e-9);
  for (const { row, box } of bars.labels) {
    assert.ok(box.x + box.width < bars.cx, 'left of the start of the ring');
    assert.ok(Math.abs(box.y + box.height / 2 - (bars.cy - bars.radius + bars.step * (row + 0.5))) < 1e-9, 'in the middle of its ring');
  }
  assert.ok(chartItem({ dataLabels: 'none' }).layer.radialBars.labels.every(({ value }) => value === ''), 'names alone');
  assert.equal(chartItem({ type: 'bar' }).layer.radialBars, undefined);
  const long = chartItem({}, { columns: ['Site', 'Orders'], rows: [['A distribution center with quite a long name of its own '.repeat(3).trim(), 5], ['South', 4]] }).layer.radialBars;
  assert.match(long.labels[0].name, /…$/);
});

test('it draws one series and says what it leaves out', () => {
  const target = chartOptionTarget('radial-bar'), support = chartOptionSupport(target);
  assert.equal(target.kind, 'radial-bar');
  assert.equal(support.legend, false);
  assert.deepEqual(support.axisTitles, { category: false, value: false, secondary: false });
  const dropped = (chart) => resolveChartOptions(chart, chartOptionTarget(chart.type)).diagnostics.map((entry) => entry.option);
  assert.deepEqual(dropped({ type: 'radial-bar', legend: 'top', bars: { width: 0.5 }, highlight: { categories: ['Sales'] } }).sort(), ['bars.width', 'legend']);
  assert.deepEqual(dropped({ type: 'radial-bar', colorBy: 'category' }), []);
  const many = deck({}, { columns: ['T', 'A', 'B'], rows: [['x', 3, 4]] });
  assert.deepEqual(chartItem({}, many.slides[0].chart.data).layer.radialBars.values, [3]);
  assert.ok(validate(many).findings.some((entry) => (entry.ruleId ?? entry.id) === 'opf/chart-series-dropped'));
  assert.equal(validate(deck()).valid, true);
});

test('many rings make small names, which is said', () => {
  const said = (count) => compose(deck({}, { columns: ['T', 'A'], rows: Array.from({ length: count }, (_, index) => [`Team ${index}`, index + 1]) })).diagnostics.some(({ message }) => /names of this radial bar chart are small/.test(message));
  assert.equal(said(4), false);
  assert.equal(said(18), true);
});
