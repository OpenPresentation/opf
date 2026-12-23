import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { resolveMetric } from '../dist/data.js';
import { validate } from '../dist/index.js';
import { gallery } from '@openpresentation/gallery';


const draw = (value, format, extra = {}) => resolveMetric({ value, format, ...extra }, {}).metric;
const deck = (...metrics) => ({ name: 'Numbers', slides: [{ title: 'Numbers', blocks: metrics.map((metric) => ({ metric })) }] });

describe('the metric format short', () => {
  test('writes a big number with K, M or B and three digits', () => {
    const cases = [[0, '0'], [0.5, '0.5'], [950, '950'], [842.55, '842.55'], [1000, '1K'], [1250, '1.25K'], [12500, '12.5K'], [125400, '125K'], [999499, '999K'], [999999, '1M'], [1250000, '1.25M'], [12340000, '12.3M'], [99960000, '100M'], [2.5e9, '2.5B'], [1.25e12, '1,250B'], [-1250000, '-1.25M']];
    for (const [value, text] of cases) assert.equal(draw(value, 'short').value, text);
  });

  test('keeps the text around it and the sign of its section', () => {
    assert.equal(draw(1250000, '$short').value, '$1.25M');
    assert.equal(draw(-1250000, '$short').value, '-$1.25M');
    assert.equal(draw(1250000, 'short users').value, '1.25M users');
    assert.equal(draw(-1250000, '$short;($short)').value, '($1.25M)');
    assert.equal(draw(1250000, '$short', { delta: 250000 }).delta, '+$250K');
    assert.equal(draw(1250000, '$short', { delta: -250000 }).delta, '-$250K');
  });

  test('is not read in quoted text or beside a number pattern', () => {
    assert.equal(draw(12, '0 short').value, '12 short');
    assert.equal(resolveMetric({ value: 12, format: '"short"' }, {}).diagnostics[0].code, 'number-format-invalid');
    assert.equal(resolveMetric({ value: 0.5, format: 'short%' }, {}).diagnostics[0].code, 'number-format-invalid');
  });

  test('formats a computed value and its change', () => {
    const datasets = { arr: { columns: ['Month', 'ARR'], rows: [['2026-10', 1000000], ['2026-11', 1250000]] } };
    const metric = { value: 1250000, delta: 250000, format: '$short', data: { dataset: 'arr', field: 'ARR', aggregate: 'last', delta: { compare: 'previous', format: '+$short;-$short;$0' } } };
    const result = resolveMetric(metric, datasets);
    assert.equal(result.metric.value, '$1.25M');
    assert.equal(result.metric.delta, '+$250K');
    assert.deepEqual(result.diagnostics, []);
  });

  test('is valid in a metric and not in a table column', () => {
    assert.equal(validate(deck({ value: 1250000, format: '$short' })).valid, true);
    const table = validate({ name: 'T', slides: [{ title: 'T', table: { columns: ['A', { name: 'B', format: 'short' }], rows: [['x', 1250000]] } }] });
    assert.ok(table.findings.some((finding) => finding.ruleId === 'opf/number-format-invalid'));
  });
});

describe('a format that prints a letter without scaling', () => {
  const codes = (value, format) => resolveMetric({ value, format }, {}).diagnostics.map((entry) => entry.code);
  test('is reported for a number too big for its letter', () => {
    assert.deepEqual(codes(1250000, '$#,##0.0M'), ['metric-format-unscaled']);
    assert.deepEqual(codes(1250000, '$#,##0.0,,"M"'), ['metric-format-unscaled']);
    assert.match(resolveMetric({ value: 1250000, format: '$#,##0.0M' }, {}).diagnostics[0].message, /"\$short" draws \$1\.25M/);
  });
  test('is not reported for a number already in thousands or millions, or another word', () => {
    assert.deepEqual(codes(12.4, '$#,##0.0M'), []);
    assert.deepEqual(codes(1250, '$#,##0M'), []);
    assert.deepEqual(codes(1250000, '#,##0 members'), []);
    assert.deepEqual(codes(1250000, '#,##0 km'), []);
  });
});

test('big numbers side by side shrink together instead of breaking', () => {
  for (const slide of [
    { title: 'Quarter', layout: 'dashboard', blocks: ['48,200', '1,250,000', '93%', '14'].map((value, index) => ({ region: 'lead', metric: { value, label: `Metric ${index + 1}` } })) },
    { title: 'Quarter', layout: 'metrics', blocks: ['$1,250,000', '$1,084,000', '$166,000'].map((value, index) => ({ metric: { value, label: `Metric ${index + 1}` } })) },
  ]) {
    const composed = composeSlide(slide, { presentation: { name: 'Q', slides: [slide] }, layout: gallery.layouts[slide.layout] });
    const values = composed.items.filter((item) => item.field === 'metric');
    assert.equal(values.length, slide.blocks.length);
    for (const item of values) assert.equal(item.text.lines.length, 1, `${item.value.value}: ${item.text.lines.join(' / ')}`);
  }
});

test('a row of bare numbers over a chart sits in the middle of its band', () => {
  const metrics = ['93%', '14', '6.2'].map((value, index) => ({ region: 'lead', metric: { value, label: `Metric ${index + 1}` } }));
  const chart = { region: 'body', chart: { type: 'column', data: { columns: ['Quarter', 'Revenue'], rows: [['Q1', 98], ['Q2', 104], ['Q3', 113], ['Q4', 125]] } } };
  const slide = { title: 'Quarter', layout: 'dashboard', blocks: [...metrics, chart] };
  const { items } = composeSlide(slide, { presentation: { name: 'Q', slides: [slide] }, layout: gallery.layouts.dashboard });
  const of = (field) => items.filter((item) => item.field === field);
  const [title] = of('title'), [plot] = of('chart'), row = of('metric').map((item) => item.metricLayout.bounds);
  assert.equal(new Set(row.map((bounds) => bounds.y)).size, 1, 'the values keep one line');
  const above = row[0].y - (title.box.y + title.box.height), below = plot.box.y - (row[0].y + row[0].height);
  assert.ok(Math.abs(above - below) < 2, `${above} above, ${below} below`);
});
