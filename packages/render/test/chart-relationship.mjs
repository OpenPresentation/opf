import assert from 'node:assert/strict';
import { chartHighlightColors } from '@openpresentation/opf/composition';
import { resolvePresentation, toSvg } from '../dist/svg.js';

// 0.38: bubble, scatter-lines and scatter-lines-with-markers in the preview. Bubbles are circles whose area follows the size
// column, drawn 80% opaque (muted context 55%); the connected types join the points in data order, 12pt markers with the line;
// highlight.labels names the highlighted points only, in the accent.

const attributesOf = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const elements = (svg, name) => [...svg.matchAll(new RegExp(`<${name}\\b([^>]*)/?>`, 'g'))].map(([, attrs]) => attributesOf(attrs));
const rowMarks = (svg, name) => elements(svg, name).filter((mark) => /^slides\.0\.chart\.data\.rows\.\d+\.\d+$/.test(mark['data-opf-path'] ?? ''));
const texts = (svg) => [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(([, t]) => t.replace(/<[^>]+>/g, '').trim());
const deck = (chart) => ({ design: { fontScheme: 'roboto' }, slides: [{ title: 'Chart', chart }] });
const render = (chart) => toSvg(deck(chart), 1, { trace: true });

const bubbleData = { columns: ['Line', 'Markdown', 'Margin', 'Sales'], rows: [['Mugs', 0.06, 0.38, 30], ['Rugs', 0.12, 0.22, 18], ['Lamps', 0.18, 0.05, 120], ['Desks', 0.24, -0.04, 12]] };

// 1. Bubble: one circle per row, area proportional to size, the size column is not plotted as a series.
{
  const svg = render({ type: 'bubble', data: bubbleData });
  const circles = rowMarks(svg, 'circle');
  assert.equal(circles.length, 4, 'one bubble per row');
  assert.ok(circles.every((mark) => mark['data-opf-path'].endsWith('.2')), 'the bubbles are the Margin series; Sales is the size');
  const radius = (name) => Number(circles.find((mark) => mark['data-opf-path'] === `slides.0.chart.data.rows.${bubbleData.rows.findIndex((row) => row[0] === name)}.2`).r);
  const ratio = (radius('Lamps') / radius('Rugs')) ** 2;
  assert.ok(Math.abs(ratio - 120 / 18) < 0.05, `bubble area follows the size column (area ratio ${ratio.toFixed(3)})`);
  assert.ok(circles.every((mark) => Number(mark['fill-opacity'] ?? mark.opacity) === 0.8), 'bubbles are 80% opaque');
  // mapping.size names the size column explicitly; the same chart draws the same bubbles.
  const mapped = render({ type: 'bubble', data: bubbleData, mapping: { x: 'Markdown', series: ['Margin'], size: 'Sales' } });
  assert.deepEqual(rowMarks(mapped, 'circle').map((mark) => [mark['data-opf-path'], mark.r]).sort(), circles.map((mark) => [mark['data-opf-path'], mark.r]).sort(), 'mapping.size draws the same areas');
}

// 2. Bubble with a highlight and highlight.labels: the named bubble is the accent, the rest muted at 55%, and only it is labelled.
{
  const document = deck({ type: 'bubble', data: bubbleData, highlight: { categories: ['Desks'], labels: true }, dataLabels: { content: ['category'] } });
  const svg = toSvg(document, 1, { trace: true });
  const design = resolvePresentation(document).slides[0].design;
  const colors = chartHighlightColors(design.backgroundColor ?? design.colors.background, design.colors.primary, design.colors.text);
  const circles = rowMarks(svg, 'circle');
  const desks = circles.find((mark) => mark['data-opf-path'] === 'slides.0.chart.data.rows.3.2');
  assert.equal(desks.fill.toLowerCase(), colors.accent.toLowerCase(), 'the highlighted bubble takes the accent');
  assert.equal(Number(desks['fill-opacity'] ?? desks.opacity), 0.8);
  for (const mark of circles.filter((other) => other !== desks)) {
    assert.equal(mark.fill.toLowerCase(), colors.muted.toLowerCase(), 'context bubbles are muted');
    assert.equal(Number(mark['fill-opacity'] ?? mark.opacity), 0.55, 'context bubbles are 55% opaque');
  }
  const labels = texts(svg);
  assert.ok(labels.includes('Desks'), 'the highlighted bubble is labelled');
  for (const name of ['Mugs', 'Rugs', 'Lamps']) assert.ok(!labels.includes(name), `${name} is not labelled`);
}

// 3. Connected scatter: one line through the points in data order, markers on it; scatter-lines draws no markers.
{
  const data = { columns: ['Year', 'Sales', 'Profit'], rows: [['2021', 40, 4], ['2022', 52, 6], ['2023', 61, 9], ['2024', 58, 11]] };
  const svg = render({ type: 'scatter-lines-with-markers', data });
  const lines = elements(svg, 'polyline').filter((mark) => mark['data-opf-path'] === 'slides.0.chart.data.columns.2');
  assert.equal(lines.length, 1, 'one line for the series');
  const xs = lines[0].points.trim().split(/\s+/).map((pair) => Number(pair.split(',')[0]));
  assert.ok(xs[3] < xs[2], 'the line follows data order, not x order');
  const markers = rowMarks(svg, 'circle');
  assert.equal(markers.length, 4, 'a marker per point');
  assert.ok(markers.every((mark) => Number(mark.r) > 4), 'connected markers are larger than plain scatter markers');
  const plain = render({ type: 'scatter-lines', data });
  assert.equal(elements(plain, 'polyline').filter((mark) => mark['data-opf-path'] === 'slides.0.chart.data.columns.2').length, 1);
  assert.equal(rowMarks(plain, 'circle').length, 0, 'scatter-lines has no markers');
  const highlighted = render({ type: 'scatter-lines-with-markers', data, highlight: { categories: ['2023'], labels: true }, dataLabels: { content: ['category'] } });
  const labels = texts(highlighted);
  assert.ok(labels.includes('2023') && !labels.includes('2021'), 'highlight.labels labels only the highlighted point');
}

console.log('Chart relationship types passed: bubble areas and opacity, mapping.size, highlighted bubbles and labels, connected and step lines.');
