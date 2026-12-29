// OPF 0.40 (opf#1953): the form of bars, slices and data labels: what is drawn where, what is adapted, and names that no slice has.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { chartBarCorner, chartBarGapWidth, chartBarGrouping, chartBarRadius, chartComboLabels, chartLabelFontPx, chartOptionTarget, chartSliceForm, resolveChartOptions } from '../dist/composition.js';

const chart = (type, more = {}) => ({ type, data: { columns: ['Product', 'Share'], rows: [['Cloud', 46], ['Devices', 27], ['Other', 10]] }, ...more });
const options = (value) => resolveChartOptions(value, chartOptionTarget(value.type));
const adapted = (value) => options(value).diagnostics.map((entry) => entry.option);
const findings = (value) => validate({ name: 'Deck', slides: [{ title: 'Shares', chart: value }] }).findings.map((entry) => entry.ruleId ?? entry.id);

test('a bar width is the share of the category its bars fill together, as a whole gap width', () => {
  assert.equal(chartBarGapWidth({}, 1, 'clustered'), 80);
  assert.equal(chartBarGapWidth({}, 1, 'stacked'), 50);
  assert.equal(chartBarGapWidth({ bars: { width: 0.4 } }, 1, 'clustered'), 150);
  assert.equal(chartBarGapWidth({ bars: { width: 0.5 } }, 2, 'clustered'), 200);
  assert.equal(chartBarGapWidth({ bars: { width: 0.5 } }, 2, 'stacked'), 100);
  assert.equal(chartBarGapWidth({ bars: { width: 1 } }, 3, 'clustered'), 0);
  // PowerPoint's widest gap.
  assert.equal(chartBarGapWidth({ bars: { width: 0.05 } }, 1, 'clustered'), 500);
});

test('corners are at most half a bar, and only bars side by side have them', () => {
  assert.equal(chartBarRadius({ bars: { radius: 12 } }, 'clustered'), 12);
  assert.equal(chartBarRadius({ bars: { radius: 12 } }, 'stacked'), 0);
  assert.equal(chartBarCorner(100, { width: 40, height: 200 }, false), 20);
  assert.equal(chartBarCorner(100, { width: 200, height: 30 }, true), 15);
  assert.equal(chartBarGrouping({ type: 'combo', bars: { arrange: 'stacked' } }, 'clustered'), 'stacked');
  assert.equal(chartBarGrouping({ type: 'column', bars: { arrange: 'stacked' } }, 'clustered'), 'clustered');
});

test('slices take a hole, a start and names', () => {
  const rows = [['Cloud', 46], [2024, 27], ['Other', 10]];
  assert.deepEqual(chartSliceForm({}, rows), { hole: 0.5, startAngle: 0, pulled: [] });
  assert.deepEqual(chartSliceForm({ slices: { hole: 0.724, startAngle: 360, pulled: ['2024'] } }, rows), { hole: 0.72, startAngle: 0, pulled: [1] });
  assert.deepEqual(chartSliceForm({ slices: { pulled: ['Cloud'] } }, rows, 2).pulled, []);
});

test('a part the type cannot draw is adapted', () => {
  assert.deepEqual(adapted(chart('column', { bars: { width: 0.4, radius: 8 } })), []);
  assert.deepEqual(adapted(chart('stacked-column', { bars: { width: 0.4, radius: 8 } })), ['bars.radius']);
  assert.deepEqual(adapted(chart('column', { bars: { arrange: 'stacked' } })), ['bars.arrange']);
  assert.deepEqual(adapted(chart('line', { bars: { width: 0.4 }, slices: { hole: 0.4 } })), ['bars.width', 'slices']);
  assert.deepEqual(adapted(chart('pie', { slices: { hole: 0.4, pulled: ['Cloud'] } })), ['slices.hole']);
  assert.deepEqual(adapted(chart('funnel', { dataLabels: { chip: 'accent1', fontSize: 12 } })), ['dataLabels.fontSize', 'dataLabels.chip']);
});

test('labels keep their size, color and box, and stand around a ring where asked', () => {
  const labels = options(chart('doughnut', { dataLabels: { position: 'outside-end', fontSize: 14, color: '#FFFFFF', chip: 'accent3' } })).dataLabels;
  assert.deepEqual([labels.position, labels.fontSize, labels.color, labels.chip], ['outside-end', 14, '#FFFFFF', 'accent3']);
  assert.equal(options(chart('doughnut', { dataLabels: { position: 'center' } })).dataLabels.position, null);
  assert.equal(chartLabelFontPx({ dataLabels: { fontSize: 12 } }, 2), 32);
  assert.equal(chartLabelFontPx({ dataLabels: 'all' }, 2), undefined);
});

test('labels of stacked combo columns stay inside their part', () => {
  assert.equal(options({ ...chart('combo'), bars: { arrange: 'stacked' }, dataLabels: 'all' }).dataLabels.position, 'center');
  assert.deepEqual(adapted({ ...chart('combo'), bars: { arrange: 'stacked' }, dataLabels: { position: 'outside-end' } }).filter((option) => option === 'dataLabels.position').length > 0, true);
  const placed = chartComboLabels({ stacked: true, columns: [[{ x: 50, width: 40, end: 100, base: 200, label: 20 }], [{ x: 50, width: 40, end: 20, base: 100, label: 20 }]], lines: [], fontPx: 16, lineHeight: 24, marker: 4, top: 0, bottom: 200 });
  assert.deepEqual(placed.columns, [['center'], ['center']]);
});

test('a pulled slice names a category', () => {
  assert.ok(findings(chart('pie', { slices: { pulled: ['Clouds'] } })).some((id) => id.includes('chart-highlight-unknown-name')));
  assert.ok(!findings(chart('pie', { slices: { pulled: ['Cloud'] } })).some((id) => id.includes('chart-highlight-unknown-name')));
  for (const wrong of [{ bars: { width: 0 } }, { bars: { width: 1.2 } }, { bars: { arrange: 'piled' } }, { slices: { hole: 0.95 } }, { slices: { startAngle: -5 } }, { bars: {} }]) assert.ok(findings(chart('column', wrong)).some((id) => /schema/.test(id)), JSON.stringify(wrong));
});
