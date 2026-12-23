import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveChartData, resolveChartOptions, chartOptionTarget, chartErrorBarExtents, chartErrorBarStroke, chartBubbleRadii, chartLabelMarks } from '../dist/composition.js';
import { validate } from '../dist/index.js';

// 0.38 chart review fixes (opf#1712, opf#1715, opf#1718): the renamed scatter-straight-lines types, dataLabels.marks in place of
// highlight.labels, the bubble size default and its warning, error bars' axis and stroke and symmetric amounts, and the stock chart's
// dropped highlight. Each is decided in core, so the preview and the PPTX export read the same answer.

const schemaValid = (chart) => validate({ slides: [{ title: 'Chart', chart }] }).schemaValid;
const codes = (diagnostics, code) => diagnostics.filter((entry) => entry.code === code);

test('the connected scatter types are scatter-straight-lines and scatter-straight-lines-with-markers; the old names are gone', () => {
  const data = { columns: ['Year', 'Sales', 'Profit'], rows: [['2021', 10, 2], ['2022', 14, 3]] };
  for (const type of ['scatter-straight-lines', 'scatter-straight-lines-with-markers']) {
    assert.equal(schemaValid({ type, data }), true, type);
    assert.equal(chartOptionTarget(type)?.kind, 'scatter', type);
  }
  for (const type of ['scatter-lines', 'scatter-lines-with-markers']) assert.equal(schemaValid({ type, data }), false, type);
});

test('dataLabels.marks: all by default, highlighted labels only the highlighted marks, adapted without a highlight or on a kind that cannot', () => {
  const data = { columns: ['Line', 'Markdown', 'Margin', 'Sales'], rows: [['Desks', 10, 5, 30], ['Lamps', 20, -2, 40]] };
  const target = chartOptionTarget('bubble');
  const plain = resolveChartOptions({ type: 'bubble', data, dataLabels: { content: ['category'] } }, target);
  assert.equal(plain.dataLabels.marks, undefined, "'all' is the default");
  assert.equal(resolveChartOptions({ type: 'bubble', data, dataLabels: 'all' }, target).dataLabels.marks, undefined, 'true labels every mark');
  const marked = resolveChartOptions({ type: 'bubble', data, highlight: { categories: ['Desks'] }, dataLabels: { content: ['category'], position: 'right', marks: 'highlighted' } }, target);
  assert.deepEqual(marked.dataLabels.marks, { tier: 'highlighted', series: [], categories: [] });
  assert.equal(marked.dataLabels.position, 'right', 'the labels keep their own position');
  assert.deepEqual(marked.diagnostics, []);
  const alone = resolveChartOptions({ type: 'bubble', data, dataLabels: { content: ['category'], marks: 'highlighted' } }, target);
  assert.equal(alone.dataLabels.marks, undefined, 'without a highlight every mark is labeled');
  assert.deepEqual(codes(alone.diagnostics, 'chart-option-adapted').map((entry) => entry.option), ['dataLabels.marks']);
  const empty = resolveChartOptions({ type: 'scatter', data, highlight: { categories: [] }, dataLabels: { marks: 'highlighted' } }, chartOptionTarget('scatter'));
  assert.equal(empty.dataLabels.marks, undefined, 'a highlight that names nothing is no highlight');
  // The label choice works wherever a chart draws one label per mark; the Office 2016 kinds label every mark.
  const column = resolveChartOptions({ type: 'column', data, highlight: { categories: ['Desks'] }, dataLabels: { marks: 'highlighted' } }, chartOptionTarget('column'));
  assert.deepEqual(column.dataLabels.marks, { tier: 'highlighted', series: [], categories: [] });
  assert.deepEqual(column.diagnostics, []);
  const waterfall = resolveChartOptions({ type: 'waterfall', data, dataLabels: { marks: { categories: ['Desks'] } } }, chartOptionTarget('waterfall'));
  assert.equal(waterfall.dataLabels.marks, undefined, 'not on the Office 2016 kinds');
  assert.ok(codes(waterfall.diagnostics, 'chart-option-adapted').some((entry) => entry.option === 'dataLabels.marks'));
  assert.equal(resolveChartOptions({ type: 'bubble', data, highlight: { categories: ['Desks'] }, dataLabels: 'none' }, target).dataLabels, undefined, 'false labels nothing');
  assert.equal(schemaValid({ type: 'bubble', data, highlight: { categories: ['Desks'], labels: true } }), false, 'highlight.labels is gone');
  assert.equal(schemaValid({ type: 'bubble', data, dataLabels: { marks: 'some' } }), false);
});

test('the bubble size: the last of four columns, mapping.size, and a warning when no size column is named', () => {
  const four = { columns: ['Line', 'Markdown', 'Margin', 'Sales'], rows: [['Desks', 10, 5, 30], ['Lamps', 20, -2, 40]] };
  const plain = resolveChartData({ type: 'bubble', data: four });
  assert.equal(plain.size.column, 'Sales');
  assert.deepEqual(codes(plain.diagnostics, 'chart-mapping-adapted'), [], 'four columns: the last is the size, silently');
  const three = resolveChartData({ type: 'bubble', data: { columns: ['Markdown', 'Margin', 'Sales'], rows: [[10, 5, 30], [20, -2, 40]] } });
  assert.equal(three.size, undefined, "PowerPoint's three-column layout (X, Y, size) reads as point name, X and Y: no size column");
  assert.equal(codes(three.diagnostics, 'chart-mapping-adapted').length, 1, 'and says so');
  const twoSeries = resolveChartData({ type: 'bubble', data: { columns: ['Line', 'Markdown', 'Margin', 'Growth'], rows: [['Desks', 10, 5, 3], ['Lamps', 20, -2, 4]] }, mapping: { series: ['Margin', 'Growth'] } });
  assert.equal(twoSeries.size, undefined, 'both Y columns are series: nothing is left to size the bubbles');
  const [warning] = codes(twoSeries.diagnostics, 'chart-mapping-adapted');
  assert.equal(warning?.path, '/mapping/series');
  const series = resolveChartData({ type: 'bubble', data: four, mapping: { series: ['Margin'] } });
  assert.equal(series.size, undefined, 'mapping.series without mapping.size: no column sizes the bubbles');
  assert.equal(codes(series.diagnostics, 'chart-mapping-adapted')[0]?.path, '/mapping/series', 'and says so');
  const twoY = resolveChartData({ type: 'bubble', data: { columns: ['Line', 'Markdown', 'Margin', 'Growth'], rows: [['Desks', 10, 5, 3]] } });
  assert.equal(twoY.size?.column, 'Growth', 'two Y series and no mapping: the last column is the size, as documented');
  const mapped = resolveChartData({ type: 'bubble', data: four, mapping: { series: ['Margin'], size: 'Sales' } });
  assert.deepEqual(codes(mapped.diagnostics, 'chart-mapping-adapted'), [], 'a named size column is no warning');
  const radii = chartBubbleRadii([30, 0, -5, Number.NaN], 4, 400, 300);
  assert.ok(radii[0] > 0);
  assert.deepEqual(radii.slice(1), [null, null, null], 'a zero or negative size draws no bubble');
});

test('error bars: axis value or x, the stroke in reference pixels, symmetric amounts, a duplicate is adapted', () => {
  const data = { columns: ['Team', 'Score', 'Spread'], rows: [['North', 62, 4], ['South', 55, 6]] };
  const onlyMinus = resolveChartData({ type: 'column', data, errorBars: [{ minus: 3 }] }).errorBars[0];
  assert.deepEqual([onlyMinus.plusValues, onlyMinus.minusValues], [[3, 3], [3, 3]], 'an absent plus takes the minus amount');
  const onlyPlus = resolveChartData({ type: 'column', data, errorBars: [{ plus: { column: 'Spread' } }] }).errorBars[0];
  assert.deepEqual([onlyPlus.plusValues, onlyPlus.minusValues], [[4, 6], [4, 6]], 'an absent minus takes the plus column');
  const oneSided = resolveChartData({ type: 'column', data, errorBars: [{ plus: 2, minus: 0 }] }).errorBars[0];
  assert.deepEqual([oneSided.plusValues, oneSided.minusValues], [[2, 2], [null, null]], 'an explicit 0 draws one side');
  const percent = resolveChartData({ type: 'column', data, errorBars: [{ plus: { percent: 10 } }] }).errorBars[0];
  assert.deepEqual(percent.plusValues.map((value) => Math.round(value * 100) / 100), [6.2, 5.5], 'percent is on the 0 to 100 scale');
  assert.deepEqual(chartErrorBarStroke(undefined), { width: 2, dash: 'solid' });
  assert.deepEqual(chartErrorBarStroke({ color: 'accent2', width: 3, dash: 'dash' }), { color: 'accent2', width: 3, dash: 'dash' });
  assert.equal(chartErrorBarStroke('none').width, 0);
  const duplicate = resolveChartData({ type: 'column', data, errorBars: [{ plus: 1 }, { plus: 2, stroke: { width: 4 } }] });
  assert.equal(duplicate.errorBars.length, 1, 'the second set for the same series and axis is ignored');
  assert.deepEqual(codes(duplicate.diagnostics, 'chart-option-adapted').map((entry) => entry.path), ['/errorBars/1']);
  const xy = resolveChartData({ type: 'scatter', data: { columns: ['Item', 'X', 'Y'], rows: [['A', 40, 1], ['B', 25, 2]] }, errorBars: [{ axis: 'x', plus: 0, minus: { percent: 100 } }, { plus: 0.5 }] });
  assert.deepEqual(xy.errorBars.map((bar) => bar.axis), ['x', 'value'], 'one set per axis');
  assert.deepEqual(chartErrorBarExtents(xy.errorBars, (bar, row) => [40, 25][row], 'x'), [0, 0], 'the X bars run back to zero');
  assert.deepEqual(chartErrorBarExtents(xy.errorBars, (bar, row) => [1, 2][row], 'value'), [1.5, 0.5, 2.5, 1.5], 'the value bars');
  assert.equal(schemaValid({ type: 'column', data, errorBars: [{ plus: 1, axis: 'y' }] }), false, "the axis is 'value' or 'x'");
  assert.equal(schemaValid({ type: 'column', data, errorBars: [{ plus: 1, stroke: 'none' }] }), true);
});

test('a stock chart takes no highlight; its series are positional', () => {
  const prices = { columns: ['Week', 'Open', 'High', 'Low', 'Close'], rows: [['W1', 20, 24, 19, 23], ['W2', 23, 25, 18, 19]] };
  const resolved = resolveChartOptions({ type: 'stock', data: prices, highlight: { categories: ['W2'], series: ['Close'] } }, chartOptionTarget('stock'));
  assert.equal(resolved.highlight, undefined);
  assert.deepEqual(codes(resolved.diagnostics, 'chart-option-adapted').map((entry) => entry.option).sort(), ['highlight.categories', 'highlight.series']);
  const named = resolveChartData({ type: 'stock', data: { columns: ['Week', 'C', 'L', 'H', 'O'], rows: prices.rows }, mapping: { series: ['O', 'H', 'L', 'C'] } });
  assert.deepEqual(named.columns, ['Week', 'O', 'H', 'L', 'C'], 'mapping.series reads open, high, low, close by position');
});

test('dataLabels.marks by tier and by name: related includes the highlighted marks, names add marks, a label never changes a tier', () => {
  const data = { columns: ['Line', 'Profit', 'Sales'], rows: [['Tables', -18, 40], ['Bookcases', -4, 30], ['Supplies', -1, 20], ['Chairs', 27, 90]] };
  const shape = { columns: data.columns, rows: data.rows };
  const resolved = (dataLabels, highlight = { categories: ['Tables'], related: ['Bookcases'] }) => resolveChartOptions({ type: 'bar', data, highlight, dataLabels }, chartOptionTarget('bar'));
  assert.equal(chartLabelMarks(resolved('all'), shape), undefined, 'all: no mask');
  assert.equal(chartLabelMarks(resolved({ marks: 'all' }), shape), undefined);
  assert.deepEqual(chartLabelMarks(resolved({ marks: 'highlighted' }), shape), [[true, false, false, false], [true, false, false, false]]);
  assert.deepEqual(chartLabelMarks(resolved({ marks: 'related' }), shape), [[true, true, false, false], [true, true, false, false]]);
  assert.deepEqual(chartLabelMarks(resolved({ marks: 'related' }, { categories: ['Tables'] }), shape), [[true, false, false, false], [true, false, false, false]], 'no related names: as highlighted');
  assert.deepEqual(chartLabelMarks(resolved({ marks: { tier: 'highlighted', categories: ['Chairs'] } }), shape), [[true, false, false, true], [true, false, false, true]]);
  assert.deepEqual(chartLabelMarks(resolved({ marks: { series: ['Sales'] } }), shape), [[false, false, false, false], [true, true, true, true]]);
  const named = resolved({ marks: { tier: 'highlighted', categories: ['Chairs'] } }, { categories: [] });
  assert.deepEqual(named.dataLabels.marks, { series: [], categories: ['Chairs'] }, 'without a highlight the tier goes and the names stay');
  assert.ok(codes(named.diagnostics, 'chart-option-adapted').some((entry) => entry.option === 'dataLabels.marks'));
  assert.deepEqual(resolved({ marks: { categories: ['Chairs'] } }).highlight.categories, ['Tables'], 'the highlight is untouched');
  assert.equal(schemaValid({ type: 'bar', data, dataLabels: { marks: { tier: 'highlighted', categories: ['Chairs'] } } }), true);
  assert.equal(schemaValid({ type: 'bar', data, dataLabels: { marks: {} } }), false);
  assert.equal(schemaValid({ type: 'bar', data, dataLabels: { marks: { tier: 'all' } } }), false);
});

test('dataLabels.content takes one part as a bare string', () => {
  const data = { columns: ['Line', 'Profit'], rows: [['Tables', -18], ['Chairs', 27]] };
  assert.equal(schemaValid({ type: 'bar', data, dataLabels: { content: 'category' } }), true);
  assert.equal(schemaValid({ type: 'bar', data, dataLabels: { content: 'name' } }), false);
  assert.deepEqual(resolveChartOptions({ type: 'bar', data, dataLabels: { content: 'category' } }, chartOptionTarget('bar')).dataLabels.content, ['category']);
});
