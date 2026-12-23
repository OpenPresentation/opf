import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  resolveChartData, resolveChartOptions, chartLayerDataLabels, chartOptionTarget, chartValueAxis, stackCategoryValues, chartErrorBarColor, chartErrorBarExtents, chartErrorBarLengths,
  chartErrorBarsSupported, chartOffsetSupported, CHART_ERROR_BAR_WIDTH, CHART_ERROR_BAR_MUTED_LUMINANCE
} from '../dist/composition.js';
import { validate } from '../dist/index.js';

// 0.38: chart.errorBars and mapping.offset. Core resolves which series each set of error bars belongs to, each row's length on each side
// and the default color; and the invisible offset layer a stack stands on. The preview and the PPTX export draw what core resolves.

const dots = { columns: ['Team', 'Score', 'Spread', 'Low'], rows: [['North', 62, 4, 3], ['South', 55, 6, null], ['East', null, 3, 2]] };
const findings = (chart) => validate({ slides: [{ title: 'Chart', chart }] }).findings;

test('the supported chart types', () => {
  for (const type of ['column', 'bar', 'line', 'line-with-markers', 'scatter', 'scatter-straight-lines', 'scatter-straight-lines-with-markers', 'bubble']) assert.equal(chartErrorBarsSupported(type), true, type);
  for (const type of ['pie', 'stacked-column', 'area', 'radar', 'combo']) assert.equal(chartErrorBarsSupported(type), false, type);
  for (const type of ['stacked-area', 'stacked-column', 'stacked-bar']) assert.equal(chartOffsetSupported(type), true, type);
  for (const type of ['100pct-stacked-column', 'column', 'area', 'line']) assert.equal(chartOffsetSupported(type), false, type);
});

test('amounts: a number, a percent of the value and a column; an absent side takes the other; a zero side draws nothing', () => {
  const resolved = resolveChartData({ type: 'line-with-markers', data: dots, errorBars: [{ plus: { column: 'Spread' }, minus: { column: 'Low' } }] });
  assert.equal(resolved.ok, true);
  assert.deepEqual(resolved.columns, ['Team', 'Score'], 'amount columns are not plotted');
  const [bars] = resolved.errorBars;
  assert.equal(bars.series, 0);
  assert.equal(bars.column, 'Score');
  assert.equal(bars.axis, 'value');
  assert.equal(bars.endCap, true);
  assert.deepEqual(bars.stroke, { width: CHART_ERROR_BAR_WIDTH, dash: 'solid' });
  assert.deepEqual(bars.plusValues, [4, 6, null], 'no bar where the series has no value');
  assert.deepEqual(bars.minusValues, [3, null, null], 'no bar where the amount has no value');
  const percent = resolveChartData({ type: 'column', data: { columns: ['Q', 'Sales'], rows: [['Q1', 200], ['Q2', -50]] }, errorBars: [{ plus: { percent: 10 } }] }).errorBars[0];
  assert.deepEqual(percent.plusValues, [20, 5], 'a percent of the magnitude');
  assert.deepEqual(percent.minusValues, [20, 5], 'minus defaults to plus');
  const lollipop = resolveChartData({ type: 'scatter', data: { columns: ['Item', 'Value', 'Rank'], rows: [['A', 40, 1], ['B', 25, 2]] }, mapping: { x: 'Value', series: ['Rank'] }, errorBars: [{ axis: 'x', plus: 0, minus: { percent: 100 }, endCap: false }] }).errorBars[0];
  assert.equal(lollipop.axis, 'x');
  assert.deepEqual(lollipop.plusValues, [null, null], 'a zero side draws nothing');
  assert.deepEqual(lollipop.minusValues, [40, 25], 'minus 100% of X reaches zero');
  assert.deepEqual(chartErrorBarLengths(3, [1, null, -2]), [3, null, 3]);
});

test('series names a plotted series; an unknown or unplotted one is reported', () => {
  const two = { columns: ['Team', 'Score', 'Target', 'Spread'], rows: [['North', 62, 60, 4]] };
  const named = resolveChartData({ type: 'column', data: two, errorBars: [{ series: 'Target', plus: 1 }] });
  assert.equal(named.errorBars[0].series, 1);
  const unknown = resolveChartData({ type: 'column', data: two, errorBars: [{ series: 'Nope', plus: 1 }] });
  assert.ok(unknown.diagnostics.some((entry) => entry.code === 'chart-mapping-unknown-column' && entry.severity === 'error' && entry.path === '/errorBars/0/series'));
  assert.equal(unknown.errorBars, undefined);
  const missing = resolveChartData({ type: 'column', data: two, errorBars: [{ plus: { column: 'Nope' } }] });
  assert.ok(missing.diagnostics.some((entry) => entry.code === 'chart-mapping-unknown-column' && entry.path === '/errorBars/0/plus/column'), 'an unknown amount column');
  const unplotted = resolveChartData({ type: 'column', data: two, mapping: { series: ['Score'] }, errorBars: [{ series: 'Target', plus: 1 }] });
  assert.ok(unplotted.diagnostics.some((entry) => entry.code === 'chart-mapping-adapted'), 'a series that is not plotted');
  assert.equal(unplotted.errorBars, undefined);
});

test('unsupported types and axes are adapted', () => {
  const pie = resolveChartOptions({ type: 'pie', data: dots, errorBars: [{ plus: 1 }] }, chartOptionTarget('pie'));
  assert.ok(pie.diagnostics.some((entry) => entry.code === 'chart-option-adapted' && entry.option === 'errorBars'));
  const column = resolveChartOptions({ type: 'column', data: dots, errorBars: [{ axis: 'x', plus: 1 }] }, chartOptionTarget('column'));
  assert.ok(column.diagnostics.some((entry) => entry.code === 'chart-option-adapted' && entry.option === 'errorBars.0.axis'));
  assert.equal(resolveChartData({ type: 'column', data: dots, errorBars: [{ axis: 'x', plus: 1 }] }).errorBars[0].axis, 'value', 'drawn along the value axis');
  assert.ok(findings({ type: 'pie', data: dots, errorBars: [{ plus: 1 }] }).some((finding) => finding.path === '/slides/0/chart/errorBars'));
});

test('the schema: at least one amount, at most eight sets, the amount forms', () => {
  assert.equal(validate({ slides: [{ title: 'C', chart: { type: 'column', data: dots, errorBars: [{ plus: 1 }, { minus: { percent: 5 } }, { plus: { column: 'Spread' } }] } }] }).schemaValid, true);
  for (const errorBars of [[], [{ series: 'Score' }], [{ plus: -1 }], [{ plus: { percent: 5, column: 'Spread' } }], [{ plus: 1, stroke: { width: 65 } }], [{ plus: 1, direction: 'x' }], [{ plus: 1, width: 2 }], [{ plus: 1, color: 'accent1' }], Array.from({ length: 9 }, () => ({ plus: 1 }))]) {
    assert.equal(validate({ slides: [{ title: 'C', chart: { type: 'column', data: dots, errorBars } }] }).schemaValid, false, JSON.stringify(errorBars).slice(0, 60));
  }
});

test('the axis holds the error bar ends', () => {
  const data = { columns: ['Q', 'Sales'], rows: [['Q1', 100], ['Q2', 80]] };
  const plain = chartValueAxis({ type: 'column', data }, resolveChartData({ type: 'column', data }), { width: 800, height: 450, scale: 1 });
  const chart = { type: 'column', data, errorBars: [{ plus: 45 }] };
  const withBars = chartValueAxis(chart, resolveChartData(chart), { width: 800, height: 450, scale: 1 });
  assert.ok(withBars.max >= 145 && withBars.max > plain.max, `the axis reaches 145 (${withBars.max})`);
  const resolved = resolveChartData(chart);
  assert.deepEqual(chartErrorBarExtents(resolved.errorBars, (bar, row) => resolved.rows[row][bar.series + 1], 'value'), [145, 55, 125, 35]);
});

test('the default color: the designer gray on a light chart, the muted neutral on a dark one', () => {
  assert.deepEqual(CHART_ERROR_BAR_MUTED_LUMINANCE, { lumMod: 33508, lumOff: 66492 });
  assert.deepEqual(chartErrorBarColor('#FFFFFF', '#000000'), { hex: '#AAAAAA', designer: true });
  const dark = chartErrorBarColor('#1A1A1A', '#FFFFFF');
  assert.equal(dark.designer, false);
  assert.match(dark.hex, /^#[0-9A-F]{6}$/);
});

test('mapping.offset: an invisible first layer of a stack', () => {
  const data = { columns: ['Task', 'Start', 'Length'], rows: [['Plan', 0, 3], ['Build', 3, 5]] };
  const resolved = resolveChartData({ type: 'stacked-bar', data, mapping: { offset: 'Start' } });
  assert.deepEqual(resolved.columns, ['Task', 'Length'], 'the offset is not a series');
  assert.deepEqual(resolved.offset, { column: 'Start', values: [0, 3] });
  const stacks = stackCategoryValues([{ values: [3, 5] }], 2, 'bar', 'stacked', 'chart', resolved.offset.values);
  assert.deepEqual(stacks[0].map((point) => [point.from, point.to]), [[0, 3], [3, 8]], 'the layers stand on the offset');
  const axis = chartValueAxis({ type: 'stacked-bar', data, mapping: { offset: 'Start' } }, resolved, { width: 800, height: 450, scale: 1 });
  assert.ok(axis.max >= 8, 'the axis holds the stack on its offset');
  const percent = resolveChartData({ type: '100pct-stacked-column', data, mapping: { offset: 'Start' } });
  assert.ok(percent.diagnostics.some((entry) => entry.code === 'chart-mapping-adapted'), 'a 100% stack has no offset');
  assert.equal(percent.offset, undefined);
  assert.ok(resolveChartData({ type: 'stacked-bar', data, mapping: { offset: 'Nope' } }).diagnostics.some((entry) => entry.code === 'chart-mapping-unknown-column' && entry.path === '/mapping/offset'), 'an unknown offset column');
});

test('labels of a column or bar chart with error bars sit at the foot by default', () => {
  const position = (chart) => resolveChartOptions({ dataLabels: 'all', data: dots, errorBars: [{ plus: 5 }], ...chart }, chartOptionTarget(chart.type)).dataLabels.position;
  assert.equal(position({ type: 'column' }), 'inside-base');
  assert.equal(position({ type: 'bar' }), 'inside-base');
  assert.equal(position({ type: 'column', errorBars: undefined }), 'outside-end');
  assert.equal(position({ type: 'column', dataLabels: { position: 'outside-end' } }), 'outside-end', 'an authored position is kept');
  assert.equal(position({ type: 'line' }), 'above');
  const small = (chart) => chartLayerDataLabels(resolveChartOptions(chart, chartOptionTarget('column')), { small: { labels: true } }, 'bar').dataLabels.position;
  assert.equal(small({ type: 'column', data: dots, errorBars: [{ plus: 5 }] }), 'inside-base');
  assert.equal(small({ type: 'column', data: dots }), 'outside-end');
});
