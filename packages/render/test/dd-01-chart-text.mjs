// DD-01 (P0.6: no pure black, soft text): a chart drawn in a tinted gallery color scheme writes no #000000 or #FFFFFF text where a scheme text
// color reads. The chart-text neutral that misses 4.5:1 on the surface gives way to the scheme's primary text color (core textColorForFill's
// fallback), and a label inside a mark takes the text color, else the slide's background color, before black or white. `night` (a dark
// ground) is the reverse check.
import assert from 'node:assert/strict';
import { colorContrast } from '@openpresentation/opf/composition';
import { resolvePresentation, toSvg } from './catalog-harness.mjs';

const data = { columns: ['Quarter', 'North', 'South'], rows: [['Q1', 12, 9], ['Q2', 15, 11], ['Q3', 9, 14], ['Q4', 17, 13]] };
const charts = [
  { type: 'column', alt: 'Sales by quarter.', data, legend: 'right' },
  { type: 'column', alt: 'Sales by quarter.', data, legend: 'right', dataLabels: { position: 'inside-end' } },
  { type: 'column', alt: 'Sales by quarter.', data, legend: 'right', bands: [{ to: 6, label: 'Low' }, { to: 12, label: 'Target' }, { to: 18 }] },
];
const designs = [
  { theme: 'classic', colorScheme: 'studio', variant: 'light1' },
  { theme: 'classic', colorScheme: 'gazette', variant: 'light1' },
  { theme: 'classic', colorScheme: 'slate-gray', variant: 'light1' },
  { theme: 'classic', colorScheme: 'night', variant: 'dark1' },
];
let checks = 0;
const unavoidable = new Set();
for (const design of designs) for (const chart of charts) {
  const deck = { design: { fontScheme: 'roboto', ...design }, slides: [{ title: 'Sales', chart }] };
  const svg = toSvg(deck, 1, { trace: true });
  const d = resolvePresentation(deck).slides[0].design, surface = d.backgroundColor ?? d.colors.background;
  const chartGroup = svg.slice(svg.indexOf('data-opf-chart="'));
  const name = `${design.colorScheme} ${chart.dataLabels ? 'data labels' : chart.bands ? 'band labels' : 'axes and legend'}`;
  assert.ok(/<text\b/.test(chartGroup), `${name}: the chart draws text`);
  // A label inside a mark keeps 4.5:1: the text color, else the slide's background color, else black or white. Black or white is kept only on a
  // mark where neither scheme color reaches 4.5:1 (a mid-lightness series, which the scheme draws for 3:1 marks, not for text); they are counted.
  const candidates = [d.colors.text, d.colors.background];
  const marks = new Map([...chartGroup.matchAll(/<rect\b[^>]*data-opf-path="(slides\.0\.chart\.data\.rows\.\d+\.\d+)"[^>]*\bfill="(#[0-9A-Fa-f]{6})"/g)].map(([, path, fill]) => [path, fill]));
  const pure = [...chartGroup.matchAll(/<text\b[^>]*data-opf-path="([^"]*)"[^>]*\bfill="(#000000|#FFFFFF)"/gi)].map(([, path, fill]) => ({ path, fill }));
  for (const { path, fill } of pure) {
    const mark = marks.get(path);
    assert.ok(mark && candidates.every((color) => colorContrast(color, mark) < 4.5), `${name}: ${path} is ${fill} only where no scheme text color reads (mark ${mark ?? 'none'})`);
    unavoidable.add(`${design.colorScheme} ${mark}`);
  }
  if (!chart.dataLabels) assert.deepEqual(pure, [], `${name}: no pure black or white chart text`);
  // The category text keeps 4.5:1 on the surface.
  const axis = /<text\b[^>]*data-opf-path="slides\.0\.chart\.data\.rows\.0\.0"[^>]*\bfill="(#[0-9A-Fa-f]{6})"/.exec(chartGroup)?.[1];
  assert.ok(axis && colorContrast(axis, surface) >= 4.5, `${name}: category text ${axis} keeps 4.5:1 on ${surface}`);
  checks += 3;
}
console.log(`dd-01 chart text (render): ${checks} checks; black or white kept inside marks where no scheme text color reads 4.5:1: ${[...unavoidable].join(', ') || 'none'}`);
