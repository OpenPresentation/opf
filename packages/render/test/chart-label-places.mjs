// opf#1276 and opf#2092 in the preview: a stacked chart draws its reference line, and no label OPF places stands on a line of its chart.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toSvg } from './catalog-harness.mjs';

const attrs = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const tags = (svg, name) => [...svg.matchAll(new RegExp(`<${name}\\b([^>]*)>`, 'g'))].map(([, text]) => attrs(text));
const svgOf = (chart) => toSvg({ design: { fontScheme: 'roboto' }, slides: [{ title: 'Results', chart }] }, 1, { trace: true });
const labels = (svg, column) => tags(svg, 'text').filter((entry) => new RegExp(`^slides\\.0\\.chart\\.data\\.rows\\.\\d+\\.${column}$`).test(entry['data-opf-path'] ?? ''));

test('stacked and 100% charts draw a reference line across the plot', () => {
  const data = { columns: ['Quarter', 'A', 'B'], rows: [['Q1', 22, 30], ['Q2', 28, 34], ['Q3', 35, 36]] };
  for (const type of ['stacked-column', 'stacked-bar', 'stacked-area', 'stacked-line', '100pct-stacked-column', '100pct-stacked-bar', '100pct-stacked-area', '100pct-stacked-line']) {
    const line = tags(svgOf({ type, data, referenceLines: [{ value: type.startsWith('100pct') ? 0.5 : 60, label: 'Goal' }] }), 'line').find((entry) => entry['data-opf-path'] === 'slides.0.chart.referenceLines.0');
    assert.ok(line, type);
    assert.equal(type.endsWith('bar') ? line.x1 === line.x2 : line.y1 === line.y2, true, type);
  }
});

test('the label of a dip moves below the line, and stays above where the author asks for it', () => {
  const chart = { type: 'line', data: { columns: ['Month', 'Orders'], rows: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'].map((month, index) => [month, index % 2 ? 20 : 80]) } };
  const [, free] = labels(svgOf({ ...chart, dataLabels: 'all' }), 1), [, fixed] = labels(svgOf({ ...chart, dataLabels: { position: 'above' } }), 1);
  assert.ok(Number(free.y) > Number(fixed.y) + 20, `${free.y} ${fixed.y}`);
});
