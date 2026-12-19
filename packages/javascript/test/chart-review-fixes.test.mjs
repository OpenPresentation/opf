import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveChartData, resolveChartOptions, chartOptionTarget, chartErrorBarExtents, chartErrorBarStroke, chartBubbleRadii } from '../dist/composition.js';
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

test('dataLabels.marks: all by default, highlighted labels only the highlighted marks, adapted without a highlight or off XY', () => {
  const data = { columns: ['Line', 'Markdown', 'Margin', 'Sales'], rows: [['Desks', 10, 5, 30], ['Lamps', 20, -2, 40]] };
  const target = chartOptionTarget('bubble');
  const plain = resolveChartOptions({ type: 'bubble', data, dataLabels: { content: ['category'] } }, target);
  assert.equal(plain.dataLabels.marks, undefined, "'all' is the default");
  assert.equal(resolveChartOptions({ type: 'bubble', data, dataLabels: 'all' }, target).dataLabels.marks, undefined, 'true labels every mark');
  const marked = resolveChartOptions({ type: 'bubble', data, highlight: { categories: ['Desks'] }, dataLabels: { content: ['category'], position: 'right', marks: 'highlighted' } }, target);
  assert.equal(marked.dataLabels.marks, 'highlighted');
  assert.equal(marked.dataLabels.position, 'right', 'the labels keep their own position');
  assert.deepEqual(marked.diagnostics, []);
  const alone = resolveChartOptions({ type: 'bubble', data, dataLabels: { content: ['category'], marks: 'highlighted' } }, target);
  assert.equal(alone.dataLabels.marks, undefined, 'without a highlight every mark is labeled');
  assert.deepEqual(codes(alone.diagnostics, 'chart-option-adapted').map((entry) => entry.option), ['dataLabels.marks']);
  const empty = resolveChartOptions({ type: 'scatter', data, highlight: { categories: [] }, dataLabels: { marks: 'highlighted' } }, chartOptionTarget('scatter'));
  assert.equal(empty.dataLabels.marks, undefined, 'a highlight that names nothing is no highlight');
  const column = resolveChartOptions({ type: 'column', data, highlight: { categories: ['Desks'] }, dataLabels: { marks: 'highlighted' } }, chartOptionTarget('column'));
  assert.equal(column.dataLabels.marks, undefined, 'only the XY types');
  assert.ok(codes(column.diagnostics, 'chart-option-adapted').some((entry) => entry.option === 'dataLabels.marks'));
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
