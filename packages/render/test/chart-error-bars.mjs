import assert from 'node:assert/strict';
import { chartErrorBarColor, chartHighlightColors } from '@openpresentation/opf/composition';
import { resolvePresentation, toSvg } from '../dist/svg.js';

// 0.38: chart.errorBars and mapping.offset in the preview. Error bars are round-capped lines from each point's value, with a tick across
// each end (as wide as the marker on a line or scatter); a lollipop is an X-direction minus 100% bar without end caps. mapping.offset is
// an invisible first layer of a stack: not drawn, but every visible layer stands on it.

const attributesOf = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const elements = (svg, name) => [...svg.matchAll(new RegExp(`<${name}\\b([^>]*)/?>`, 'g'))].map(([, attrs]) => attributesOf(attrs));
const errorLines = (svg, index = 0) => elements(svg, 'line').filter((mark) => mark['data-opf-path'] === `slides.0.chart.errorBars.${index}`);
const rowMarks = (svg, name) => elements(svg, name).filter((mark) => /^slides\.0\.chart\.data\.rows\.\d+\.\d+$/.test(mark['data-opf-path'] ?? ''));
const texts = (svg) => [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(([, t]) => t.replace(/<[^>]+>/g, '').trim());
const deck = (chart) => ({ design: { fontScheme: 'roboto' }, slides: [{ title: 'Chart', chart }] });
const render = (chart) => toSvg(deck(chart), 1, { trace: true });
const n = (value) => Number(value);
const close = (a, b, message) => assert.ok(Math.abs(a - b) < 0.01, `${message} (${a} vs ${b})`);

const dots = { columns: ['Team', 'Score', 'Spread'], rows: [['North', 62, 4], ['South', 55, 6], ['East', 70, 3]] };

// 1. Dots with error bars: line-with-markers, plus and minus from a column. Each row draws two sides and two end caps, in the designer's
// gray on a light chart, under the markers, with caps as wide as a marker.
{
  const svg = render({ type: 'line-with-markers', data: dots, errorBars: [{ plus: { column: 'Spread' } }] });
  const lines = errorLines(svg);
  assert.equal(lines.length, 12, 'two sides and two caps per row');
  const design = resolvePresentation(deck({ type: 'line', data: dots })).slides[0].design;
  const gray = chartErrorBarColor(design.backgroundColor ?? design.colors.background, design.colors.text).hex;
  assert.ok(lines.every((mark) => mark.stroke.toLowerCase() === gray.toLowerCase()), 'the default color is the designer gray');
  assert.ok(lines.every((mark) => mark['stroke-linecap'] === 'round'), 'round ends');
  close(n(lines[0]['stroke-width']), 2, 'the default width is 2 reference pixels (1.5pt on a 7.5in short edge)');
  assert.ok(lines.every((mark) => mark['stroke-dasharray'] === undefined), 'solid by default');
  // Each side is as long as the row's Spread: North's 4 against South's 6.
  const sides = lines.filter((mark) => mark.x1 === mark.x2);
  const caps = lines.filter((mark) => mark.y1 === mark.y2);
  assert.equal(sides.length, 6);
  assert.equal(caps.length, 6);
  const length = (mark) => Math.abs(n(mark.y2) - n(mark.y1));
  close(length(sides[0]) / length(sides[2]), 4 / 6, 'bar length follows the column');
  const marker = rowMarks(svg, 'circle')[0];
  close(Math.abs(n(caps[0].x2) - n(caps[0].x1)), n(marker.r) * 2, 'the cap is as wide as a marker');
  assert.equal(rowMarks(svg, 'circle').length, 3, 'Spread is not plotted as a series');
  assert.ok(svg.indexOf('slides.0.chart.errorBars.0') < svg.indexOf('slides.0.chart.data.rows.0.1"'), 'error bars sit under the markers');
}

// 2. Lollipop: a scatter of values against positions, X-direction minus 100%, no end caps. Each bar runs from the point to x = 0.
{
  const data = { columns: ['Item', 'Value', 'Position'], rows: [['Tea', 40, 1], ['Coffee', 25, 2], ['Juice', 60, 3]] };
  const svg = render({ type: 'scatter', data, mapping: { x: 'Value', series: ['Position'] }, errorBars: [{ axis: 'x', plus: 0, minus: { percent: 100 }, endCap: false }] });
  const lines = errorLines(svg);
  assert.equal(lines.length, 3, 'one horizontal stick per point, no caps');
  assert.ok(lines.every((mark) => mark.y1 === mark.y2), 'the sticks are horizontal');
  const zero = n(lines[0].x2);
  assert.ok(lines.every((mark) => Math.abs(n(mark.x2) - zero) < 0.01), 'every stick ends at x = 0');
  const markers = rowMarks(svg, 'circle');
  for (const mark of lines) assert.ok(markers.some((m) => Math.abs(n(m.cx) - n(mark.x1)) < 0.01 && Math.abs(n(m.cy) - n(mark.y1)) < 0.01), 'each stick starts at its point');
}

// 3. Column with a percent amount and a fixed one-sided bar; the axis holds the bar ends; an authored color is drawn as written.
{
  const data = { columns: ['Quarter', 'Sales'], rows: [['Q1', 100], ['Q2', 80]] };
  const svg = render({ type: 'column', data, errorBars: [{ plus: { percent: 10 }, minus: 0, stroke: { color: '#C00000', width: 3, dash: 'dash' } }] });
  const lines = errorLines(svg);
  assert.equal(lines.length, 4, 'one side and one cap per column');
  assert.ok(lines.every((mark) => mark.stroke.toLowerCase() === '#c00000'), 'the authored color');
  close(n(lines[0]['stroke-width']), 3, 'the authored width, in reference pixels');
  assert.ok(lines.every((mark) => typeof mark['stroke-dasharray'] === 'string' && mark['stroke-dasharray'].length > 0), 'the authored dash');
  // stroke 'none' draws no error bars; an absent minus takes the plus amount (a symmetric bar: two sides per row).
  assert.equal(errorLines(render({ type: 'column', data, errorBars: [{ plus: 1, stroke: 'none' }] })).length, 0, "stroke 'none' draws nothing");
  const symmetric = errorLines(render({ type: 'column', data, errorBars: [{ minus: { percent: 10 } }] }));
  assert.equal(symmetric.length, errorLines(render({ type: 'column', data, errorBars: [{ plus: { percent: 10 }, minus: { percent: 10 } }] })).length, 'an absent plus takes the minus amount');
  const sides = lines.filter((mark) => mark.x1 === mark.x2);
  const bars = rowMarks(svg, 'rect');
  const height = (rect) => n(rect.height);
  close(Math.abs(n(sides[0].y2) - n(sides[0].y1)) / height(bars[0]), 0.1, 'plus 10% of the value');
  close(Math.abs(n(sides[1].y2) - n(sides[1].y1)) / height(bars[1]), 0.1, 'plus 10% of the value');
  close(n(sides[0].x1), n(bars[0].x) + n(bars[0].width) / 2, 'the bar stands in the middle of the column');
  // The bars are drawn over the columns (PowerPoint draws error bars over the fill).
  assert.ok(svg.indexOf('slides.0.chart.errorBars.0') > svg.indexOf('slides.0.chart.data.rows.1.1"'));
}

// 4. With an authored highlight, the highlighted series' bars take the accent and the others the muted color.
{
  const data = { columns: ['Team', 'Score', 'Target', 'Spread'], rows: [['North', 62, 60, 4], ['South', 55, 58, 6]] };
  const document = deck({ type: 'line-with-markers', data, mapping: { series: ['Score', 'Target'] }, highlight: { series: ['Score'] }, errorBars: [{ series: 'Score', plus: { column: 'Spread' } }, { series: 'Target', plus: 2 }] });
  const svg = toSvg(document, 1, { trace: true });
  const design = resolvePresentation(document).slides[0].design;
  const colors = chartHighlightColors(design.backgroundColor ?? design.colors.background, design.colors.primary, design.colors.text);
  assert.ok(errorLines(svg, 0).every((mark) => mark.stroke.toLowerCase() === colors.accent.toLowerCase()), 'highlighted series: accent');
  assert.ok(errorLines(svg, 1).every((mark) => mark.stroke.toLowerCase() === colors.muted.toLowerCase()), 'other series: muted');
}

// 5. mapping.offset: a floating stacked bar. The offset column draws nothing, has no legend entry, and lifts the visible layers.
{
  const data = { columns: ['Task', 'Start', 'Length'], rows: [['Plan', 0, 3], ['Build', 3, 5], ['Test', 7, 2]] };
  const floating = render({ type: 'stacked-bar', data, mapping: { category: 'Task', offset: 'Start', series: ['Length'] } });
  const bars = rowMarks(floating, 'rect');
  assert.equal(bars.length, 3, 'only the visible layer is drawn');
  assert.ok(bars.every((rect) => rect['data-opf-path'].endsWith('.2')), 'the bars are the Length series (source column 2)');
  assert.ok(!texts(floating).includes('Start'), 'the offset has no legend entry');
  const left = (name) => n(bars[data.rows.findIndex((row) => row[0] === name)].x);
  assert.ok(left('Build') > left('Plan') && left('Test') > left('Build'), 'each bar starts at its offset');
  const width = (name) => n(bars[data.rows.findIndex((row) => row[0] === name)].width);
  close(width('Build') / width('Plan'), 5 / 3, 'the bar length is the series value');
  // A stream: stacked-area with an offset draws its visible layers only.
  const stream = render({ type: 'stacked-area', data: { columns: ['Year', 'Base', 'A', 'B'], rows: [['2020', 5, 2, 3], ['2021', 4, 3, 4], ['2022', 6, 1, 2]] }, mapping: { offset: 'Base' } });
  const areas = elements(stream, 'path').filter((mark) => /^slides\.0\.chart\.data\.columns\.\d+$/.test(mark['data-opf-path'] ?? ''));
  assert.deepEqual(areas.map((mark) => mark['data-opf-path']).sort(), ['slides.0.chart.data.columns.2', 'slides.0.chart.data.columns.3'], 'two visible layers (source columns A and B)');
}

console.log('Chart error bars and offset passed: dots with error bars, lollipop sticks, percent and fixed amounts, highlight colors, floating bars and streams.');
