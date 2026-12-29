// OPF 0.40 (opf#1953): the pictogram chart: how many icons a row draws, what one stands for, what it takes from the other options, and its rules.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { chartOptionSupport, chartOptionTarget, composeSlide, documentIcons, pictogramCounts, resolveChartOptions } from '../dist/composition.js';

const data = { columns: ['Team', 'People'], rows: [['Design', 9], ['Sales', 5.5], ['Support', null]] };
const deck = (more = {}, own = data) => ({ name: 'Deck', slides: [{ title: 'Who reviews work', chart: { type: 'pictogram', data: own, ...more } }] });
const compose = (document) => composeSlide(document.slides[0], { width: 1280, height: 720, presentation: document, slideIndex: 0 });
const layer = (more, own) => compose(deck(more, own)).items.find((item) => item.field === 'chart').chart.layer;

test('one icon stands for a round number that keeps a row within twenty, and never more than a hundred', () => {
  const counts = (values, pictogram) => pictogramCounts({ type: 'pictogram', ...(pictogram ? { pictogram } : {}) }, values);
  assert.deepEqual(counts([9, 5]), { per: 1, icons: 9, rest: false });
  assert.deepEqual(counts([4.2]), { per: 1, icons: 5, rest: false });
  const large = counts([4500000, 1900000]);
  assert.ok(large.icons <= 20 && large.per >= 4500000 / 20, JSON.stringify(large));
  assert.equal(large.per, Number(large.per.toPrecision(2)));
  assert.deepEqual(counts([9, 5], { total: 10 }), { per: 1, icons: 10, rest: true });
  assert.equal(counts([12, 5], { total: 10 }).icons, 12, 'a value past the total makes every row longer');
  const raised = counts([5000], { per: 1 });
  assert.ok(raised.icons <= 100 && raised.per > 1);
  assert.equal(raised.raised, 1);
});

test('the layer holds the rows, the place of an icon and the values beside them', () => {
  const { pictogram } = layer({ pictogram: { total: 10 } });
  assert.equal(pictogram.icons, 10);
  assert.equal(pictogram.per, 1);
  assert.equal(pictogram.rest, true);
  assert.deepEqual(pictogram.values, [9, 5.5, null]);
  assert.equal(pictogram.labels.after, 'row');
  assert.equal(layer({}).pictogram.rest, false);
  assert.equal(layer({ dataLabels: 'none' }).pictogram.labels, undefined);
  assert.equal(layer({ type: 'bar' }).pictogram, undefined);
});

test('it draws one series and says what it leaves out', () => {
  const target = chartOptionTarget('pictogram'), support = chartOptionSupport(target);
  assert.equal(target.kind, 'pictogram');
  assert.equal(support.legend, false);
  assert.deepEqual(support.axisTitles, { category: false, value: false, secondary: false });
  assert.deepEqual([...support.dataLabels.content], ['value']);
  const dropped = (chart) => resolveChartOptions(chart, chartOptionTarget(chart.type)).diagnostics.map((entry) => entry.option);
  assert.deepEqual(dropped({ type: 'pictogram', legend: 'top', bars: { width: 0.5 } }).sort(), ['bars.width', 'legend']);
  assert.deepEqual(dropped({ type: 'bar', pictogram: { total: 10 } }), ['pictogram']);
  const many = deck({}, { columns: ['T', 'A', 'B'], rows: [['x', 3, 4]] });
  assert.deepEqual(compose(many).items.find((item) => item.field === 'chart').chart.layer.pictogram.values, [3]);
  assert.ok(validate(many).findings.some((entry) => (entry.ruleId ?? entry.id) === 'opf/chart-series-dropped'));
});

test('the icon belongs to the document, and wrong settings are errors', () => {
  assert.equal(documentIcons(deck({ pictogram: { icon: 'lucide:user' } })).length, 1);
  const ok = (pictogram) => validate(deck({ pictogram })).valid ?? validate(deck({ pictogram })).ok;
  assert.equal(ok({ icon: 'lucide:user', per: 0.5, total: 10 }), true);
  for (const wrong of [{ per: 0 }, { total: 0 }, { total: 101 }, { total: 2.5 }, { icon: 5 }, { size: 3 }]) assert.equal(ok(wrong), false, JSON.stringify(wrong));
});
