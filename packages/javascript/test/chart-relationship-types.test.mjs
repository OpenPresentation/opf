import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chartOptionTarget, resolveChartData, isXYChartType, chartBubbleRadii, CHART_BUBBLE_SCALE, CHART_BUBBLE_OPACITY, CHART_BUBBLE_MUTED_OPACITY, CHART_CONNECTED_MARKER_SIZE } from '../dist/composition.js';

// 0.38: bubble, scatter-straight-lines and scatter-straight-lines-with-markers. Core says what each type is (an XY scatter construct, with lines,
// markers or bubbles), which column sizes the bubbles, and how big each bubble is drawn, so the preview and the export agree.

const data = { columns: ['Line', 'Markdown', 'Margin', 'Sales'], rows: [['Mugs', 0.06, 0.38, 30], ['Rugs', 0.12, 0.22, 120], ['Desks', 0.24, -0.04, 0]] };

test('the three types are XY scatter constructs', () => {
  for (const type of ['bubble', 'scatter-straight-lines', 'scatter-straight-lines-with-markers']) {
    assert.equal(isXYChartType(type), true, `${type} is an XY chart`);
    assert.equal(chartOptionTarget(type)?.kind, 'scatter', `${type} highlights and labels as a scatter`);
  }
  assert.deepEqual(['lines', 'markers', 'bubble'].map((key) => Boolean(chartOptionTarget('scatter-straight-lines')[key])), [true, false, false]);
  assert.deepEqual(['lines', 'markers', 'bubble'].map((key) => Boolean(chartOptionTarget('scatter-straight-lines-with-markers')[key])), [true, true, false]);
  assert.equal(chartOptionTarget('bubble').bubble, true);
});

test('a bubble chart sizes by its last numeric column, or by mapping.size', () => {
  const plain = resolveChartData({ type: 'bubble', data });
  assert.equal(plain.ok, true);
  assert.equal(plain.size.column, 'Sales', 'the fourth column is the size');
  assert.deepEqual(plain.size.values, [30, 120, 0]);
  assert.deepEqual(plain.columns, ['Line', 'Markdown', 'Margin'], 'the size column is not plotted as a series');
  const mapped = resolveChartData({ type: 'bubble', data, mapping: { x: 'Sales', series: ['Margin'], size: 'Markdown' } });
  assert.equal(mapped.size.column, 'Markdown');
  assert.equal(resolveChartData({ type: 'scatter', data }).size, undefined, 'a plain scatter has no size');
});

test('bubble radii follow area at the chart designer bubble scale, and a non-positive size draws no bubble', () => {
  assert.equal(CHART_BUBBLE_SCALE, 55);
  assert.equal(CHART_BUBBLE_OPACITY, 0.8);
  assert.equal(CHART_BUBBLE_MUTED_OPACITY, 0.55);
  assert.equal(CHART_CONNECTED_MARKER_SIZE, 12);
  const radii = chartBubbleRadii([30, 120, 0], 3, 400, 300);
  assert.equal(radii[1], 0.25 * 300 * 0.55 / 2, 'the largest bubble is 25% of the shorter side at scale 100, here 55%');
  assert.ok(Math.abs((radii[0] / radii[1]) ** 2 - 30 / 120) < 1e-9, 'area is proportional to size');
  assert.equal(radii[2], null);
});
