import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  resolveChartData, resolveChartOptions, chartOptionTarget, chartValueAxis, chartSunburstPlan, chartSunburstHighlight, chartSunburstColors,
  chartSunburstHole, chartSunburstLabelRotation, chartSunburstLabels, chartSunburstTint, CHART_SUNBURST_TINT_MAX, CHART_STOCK_GAP_WIDTH, CHART_STOCK_WICK_WIDTH
} from '../dist/composition.js';
import { validate } from '../dist/index.js';

// 0.38: the stock (open-high-low-close) and sunburst chart types. Core resolves a stock chart's four value columns and a sunburst's
// hierarchy (mapping.levels), lays out the sunburst's rings and colors its segments; the preview and the PPTX export draw what core resolves.

const prices = { columns: ['Week', 'Open', 'High', 'Low', 'Close'], rows: [['W1', 20, 24, 18, 23], ['W2', 23, 25, 19, 20], ['W3', 20, 27, 19, 26]] };
const sales = { columns: ['Region', 'Product', 'Sales'], rows: [['North', 'Bikes', 40], ['North', 'Helmets', 20], ['South', 'Bikes', 30], ['South', 'Locks', 10], ['West', null, 25]] };
// Format findings only: the accessibility checks (alt text, colors told apart in grayscale) are not what these tests are about.
const findings = (chart) => validate({ language: 'en', slides: [{ title: 'Chart', chart: { alt: 'Chart.', ...chart } }] }).findings.filter((finding) => finding.category === 'format' || finding.ruleId === 'opf/chart-mapping-adapted');
const codes = (chart, severity) => findings(chart).filter((finding) => !severity || finding.severity === severity).map((finding) => finding.validation?.params?.code ?? finding.ruleId);

test('stock: the four value columns after the category, in order', () => {
  const resolved = resolveChartData({ type: 'stock', data: prices });
  assert.equal(resolved.ok, true);
  assert.deepEqual(resolved.columns, ['Week', 'Open', 'High', 'Low', 'Close']);
  assert.deepEqual(findings({ type: 'stock', data: prices }), []);
  assert.equal(CHART_STOCK_GAP_WIDTH, 70);
  assert.equal(CHART_STOCK_WICK_WIDTH, 1.5);
});

test('stock: mapping.series names open, high, low and close; other columns are not plotted', () => {
  const data = { columns: ['Week', 'Close', 'Volume', 'Open', 'High', 'Low'], rows: prices.rows.map(([week, open, high, low, close]) => [week, close, 900, open, high, low]) };
  const resolved = resolveChartData({ type: 'stock', data, mapping: { series: ['Open', 'High', 'Low', 'Close'] } });
  assert.equal(resolved.ok, true);
  assert.deepEqual(resolved.columns, ['Week', 'Open', 'High', 'Low', 'Close']);
  assert.deepEqual(resolved.rows[0], ['W1', 20, 24, 18, 23]);
});

test('stock: fewer than four value columns is an error', () => {
  const short = { columns: ['Week', 'Open', 'High', 'Close'], rows: [['W1', 20, 24, 23]] };
  const errors = findings({ type: 'stock', data: short }).filter((finding) => finding.severity === 'error');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].ruleId, 'opf/chart-stock-series');
  assert.equal(errors[0].path, '/slides/0/chart/data/columns');
  const mapped = findings({ type: 'stock', data: prices, mapping: { series: ['Open', 'Close'] } }).filter((finding) => finding.severity === 'error');
  assert.deepEqual(mapped.map((finding) => [finding.ruleId, finding.path]), [['opf/chart-stock-series', '/slides/0/chart/mapping/series']]);
});

test('stock: a category value axis like a line chart, no highlight, no legend by default', () => {
  const chart = { type: 'stock', data: prices };
  const axis = chartValueAxis(chart, resolveChartData(chart), { width: 800, height: 450, scale: 1 });
  assert.ok(axis, 'a value axis');
  assert.ok(axis.max >= 27 && axis.min <= 18, `the axis spans every low and high (${axis.min} to ${axis.max})`);
  const target = chartOptionTarget('stock');
  assert.deepEqual(target, { kind: 'stock' });
  const resolved = resolveChartOptions({ type: 'stock', data: prices, highlight: { categories: ['W3'] } }, target);
  assert.equal(resolved.highlight, undefined, 'the highlight is dropped in both engines');
  assert.deepEqual(resolved.diagnostics.map((entry) => [entry.code, entry.option]), [['chart-option-adapted', 'highlight.categories']]);
});

test('sunburst: the text columns after the category are its levels; the value column is never a level', () => {
  const resolved = resolveChartData({ type: 'sunburst', data: sales });
  assert.equal(resolved.ok, true);
  assert.deepEqual(resolved.columns, ['Region', 'Sales'], 'the levels are not plotted columns');
  assert.deepEqual(resolved.levels, { columns: ['Product'], values: [['Bikes', 'Helmets', 'Bikes', 'Locks', null]] });
  assert.deepEqual(findings({ type: 'sunburst', data: sales }), []);
  // A one-level sunburst (category and value) has no levels.
  const flat = resolveChartData({ type: 'sunburst', data: { columns: ['Region', 'Sales'], rows: [['North', 1]] } });
  assert.equal(flat.ok, true);
  assert.equal(flat.levels, undefined);
});

test('sunburst: mapping.levels names the rings; an unknown name is an error; other chart types ignore it', () => {
  const data = { columns: ['Region', 'Team', 'Product', 'Sales'], rows: [['North', 'A', 'Bikes', 4], ['North', 'B', 'Locks', 2]] };
  const resolved = resolveChartData({ type: 'sunburst', data, mapping: { levels: ['Product'] } });
  assert.equal(resolved.ok, true);
  assert.deepEqual(resolved.levels.columns, ['Product']);
  assert.deepEqual(resolved.columns, ['Region', 'Sales']);
  assert.ok(codes({ type: 'sunburst', data, mapping: { levels: ['Missing'] } }, 'error').length >= 1, 'an unknown level is an error');
  assert.deepEqual(codes({ type: 'column', data: { columns: ['A', 'B'], rows: [['x', 1]] }, mapping: { levels: ['A'] } }, 'warning'), ['chart-mapping-adapted']);
});

test('sunburst plan: rings in data order, angles in proportion to the values below', () => {
  const plan = chartSunburstPlan(sales.rows.map((row) => row[0]), [sales.rows.map((row) => row[1])], sales.rows.map((row) => row[2]));
  assert.equal(plan.total, 125);
  assert.equal(plan.depth, 2);
  assert.deepEqual(plan.nodes.map((node) => [node.name, node.level, node.value, node.leaf]), [
    ['North', 0, 60, false], ['Bikes', 1, 40, true], ['Helmets', 1, 20, true],
    ['South', 0, 40, false], ['Bikes', 1, 30, true], ['Locks', 1, 10, true],
    ['West', 0, 25, true],
  ]);
  const north = plan.nodes[0], bikes = plan.nodes[1], helmets = plan.nodes[2];
  assert.equal(north.start, 0);
  assert.ok(Math.abs(north.end - 60 / 125) < 1e-12, 'a branch spans its share of the total');
  assert.ok(Math.abs(bikes.end - 40 / 125) < 1e-12 && Math.abs(helmets.start - bikes.end) < 1e-12 && Math.abs(helmets.end - north.end) < 1e-12, 'children fill their parent');
  assert.equal(plan.nodes.at(-1).end, 1, 'the rings close');
  assert.deepEqual(plan.nodes.map((node) => node.branch), [0, 0, 0, 1, 1, 1, 2]);
});

test('sunburst colors: one palette color per branch, tinted outward; a highlight names segments and what is inside them', () => {
  const plan = chartSunburstPlan(sales.rows.map((row) => row[0]), [sales.rows.map((row) => row[1])], sales.rows.map((row) => row[2]));
  const fills = chartSunburstColors(plan, ['#204080', '#806020', '#208040'], '#FFFFFF');
  assert.deepEqual([fills[0], fills[3], fills[6]], ['#204080', '#806020', '#208040']);
  assert.equal(fills[1], fills[2], 'children of one branch share a tint');
  assert.equal(chartSunburstTint(0), 0);
  assert.ok(chartSunburstTint(1) > 0 && chartSunburstTint(1) < chartSunburstTint(2));
  assert.equal(chartSunburstTint(20), CHART_SUNBURST_TINT_MAX, 'the tint is capped');
  const lighter = (hex) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
  assert.ok(lighter(fills[1]) > lighter(fills[0]), 'the outer ring is mixed toward the surface');
  const marked = chartSunburstHighlight(plan, ['North']);
  assert.deepEqual(marked, [true, true, true, false, false, false, false]);
  assert.deepEqual(chartSunburstHighlight(plan, ['Bikes']), [false, true, false, false, true, false, false], 'a leaf name marks it under every branch');
  assert.equal(chartSunburstHighlight(plan, ['Nowhere']), undefined);
  assert.deepEqual(chartSunburstColors(plan, ['#204080'], '#FFFFFF', { marked, accent: '#aa0000', muted: '#cccccc' }), ['#AA0000', '#AA0000', '#AA0000', '#CCCCCC', '#CCCCCC', '#CCCCCC', '#CCCCCC']);
});

test('sunburst: an empty deeper cell ends a path, an empty category is not drawn, values at or below zero take no angle', () => {
  const plan = chartSunburstPlan(['A', 'A', '', 'B'], [['x', null, 'y', 'z'], ['deep', 'ignored', null, null]], [3, 1, 5, -2]);
  assert.deepEqual(plan.nodes.map((node) => node.path.join('/')), ['A', 'A/x', 'A/x/deep', 'B', 'B/z']);
  assert.equal(plan.total, 4);
  assert.equal(plan.nodes[3].end - plan.nodes[3].start, 0, 'a negative value takes no angle');
});

test('sunburst: the hole is as deep as a ring, siblings run from the largest to the smallest, and labels follow the radius (opf#1733)', () => {
  for (const depth of [1, 2, 3, 4]) assert.ok(Math.abs(chartSunburstHole(depth) - 1 / (depth + 1)) < 1e-12);
  const plan = chartSunburstPlan(['A', 'B', 'C', 'D'], [], [10, 40, 10, 20]);
  assert.deepEqual([...plan.nodes].sort((a, b) => a.start - b.start).map((node) => node.name), ['B', 'D', 'C', 'A'], 'largest first, equals in the reverse of the row order, as PowerPoint draws them');
  assert.deepEqual(plan.nodes.map((node) => node.branch), [0, 1, 2, 3], 'the colors keep the row order');
  assert.equal(chartSunburstLabelRotation({ start: 0, end: 0.5 }), 0);
  assert.equal(chartSunburstLabelRotation({ start: 0, end: 0.25 }), -45);
  assert.equal(chartSunburstLabelRotation({ start: 0.5, end: 0.75 }), -45, 'turned the right way up on the left half');
});

test('sunburst labels: lines break where PowerPoint breaks them, and none nearly fills its ring (opf#1733)', () => {
  // Rings of 63.3 px; a character is `share` of the text size wide.
  const at = (name, share) => {
    const chart = { type: 'sunburst', data: { columns: ['Site', 'Unit', 'Cost'], rows: [[name, 'A', 60], ['B', 'C', 40]] } };
    return chartSunburstLabels(chart, resolveChartData(chart), { box: { x: 0, y: 0, width: 600, height: 400 }, scale: 1, measure: (text, size) => text.length * size * share });
  };
  const ring = 380 / 2 / 3;
  for (let share = 0.2; share < 0.6; share += 0.01) {
    const { fontSizePx, labels } = at('Asia Pacific', share);
    for (const label of labels) for (const line of label.lines) assert.ok(line.length * fontSizePx * share <= ring * 0.9 + 1e-9, `${share}: ${line}`);
    const lines = labels.find((label) => label.lines[0].startsWith('Asia'))?.lines, whole = 12 * fontSizePx * share;
    if (lines) assert.equal(lines.length, whole > ring ? 2 : 1, `${share}: PowerPoint breaks only a line longer than the ring`);
  }
});

test('sunburst labels: a label that is longer than its ring or wider than its segment is left out, never broken inside a word (opf#1733)', () => {
  const chart = { type: 'sunburst', data: { columns: ['Site', 'Unit', 'Cost'], rows: [['South pier', 'Office', 90], ['South pier', 'Incomprehensibilities', 60], ['Depot', 'Tiny', 1]] } };
  const layer = (value) => chartSunburstLabels(value, resolveChartData(value), { box: { x: 0, y: 0, width: 600, height: 400 }, scale: 1, measure: (text, size) => text.length * size * 0.5 });
  const { fontSizePx, labels } = layer(chart);
  assert.ok(fontSizePx >= 16 && fontSizePx <= 20);
  assert.deepEqual(labels.map((label) => label.lines), [['South', 'pier'], ['Office']]);
  assert.equal(layer({ ...chart, dataLabels: 'none' }), undefined);
  assert.equal(layer({ type: 'treemap', data: chart.data }), undefined);
});
