import assert from 'node:assert/strict';
import { chartHighlightColors, sentimentColor } from '@openpresentation/opf/composition';
import { resolvePresentation, toSvg } from '../dist/svg.js';

// 0.38: the stock (open-high-low-close) and sunburst chart types in the preview. A stock chart draws a wick from low to high and a
// body from open to close for each period: up periods (close at or above open) in the scheme's `positive` color, down periods in `negative`.
// A sunburst draws one ring per level, the first level innermost, each segment's angle in proportion to the values under it.

const attributesOf = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const elements = (svg, name) => [...svg.matchAll(new RegExp(`<${name}\\b([^>]*)/?>`, 'g'))].map(([, attrs]) => attributesOf(attrs));
const traced = (svg, name, pattern) => elements(svg, name).filter((mark) => pattern.test(mark['data-opf-path'] ?? ''));
const texts = (svg) => [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(([, t]) => t.replace(/<[^>]+>/g, '').trim());
const deck = (chart) => ({ slides: [{ title: 'Chart', chart }] });
const render = (chart) => toSvg(deck(chart), 1, { trace: true });
const designOf = (chart) => resolvePresentation(deck(chart)).slides[0].design;
const upper = (color) => String(color).toUpperCase();

const prices = { columns: ['Week', 'Open', 'High', 'Low', 'Close'], rows: [['W1', 20, 24, 18, 23], ['W2', 23, 25, 19, 20], ['W3', 20, 27, 19, 26], ['W4', 26, 28, 22, 24]] };

// 1. Stock: one wick and one body per period, up bodies good and down bodies bad, no legend by default.
{
  const chart = { type: 'stock', data: prices };
  const svg = render(chart);
  assert.match(svg, /data-opf-chart="stock"/);
  const bodies = traced(svg, 'rect', /^slides\.0\.chart\.data\.rows\.\d+\.4$/);
  assert.equal(bodies.length, 4, 'one body per period, traced to its close cell');
  const wicks = traced(svg, 'line', /^slides\.0\.chart\.data\.rows\.\d+\.2$/).concat(traced(svg, 'path', /^slides\.0\.chart\.data\.rows\.\d+\.2$/));
  assert.equal(wicks.length, 4, 'one wick per period, traced to its high cell');
  const design = designOf(chart);
  const positive = upper(sentimentColor('positive', design.colors.background)), negative = upper(sentimentColor('negative', design.colors.background));
  const fills = bodies.map((body) => upper(body.fill));
  assert.equal(fills[0], fills[2], 'the two up periods share a color');
  assert.equal(fills[1], fills[3], 'the two down periods share a color');
  assert.notEqual(fills[0], fills[1], 'up and down differ');
  assert.equal(fills[0], positive, 'up bodies are the positive color');
  assert.equal(fills[1], negative, 'down bodies are the negative color');
  // A body spans open to close: W3 (20 to 26) is twice as tall as W1 (20 to 23).
  const height = (index) => Number(bodies[index].height);
  assert.ok(Math.abs(height(2) / height(0) - 2) < 0.02, `bodies span open to close (${height(2)} vs ${height(0)})`);
  // The body is narrower than the slot: gap width 70 (body = slot / 1.7).
  const xs = bodies.map((body) => Number(body.x) + Number(body.width) / 2), slot = xs[1] - xs[0];
  assert.ok(Math.abs(Number(bodies[0].width) - slot / 1.7) < 0.5, `gap width 70 (${bodies[0].width} of ${slot})`);
  assert.equal(traced(svg, 'rect', /^slides\.0\.chart\.data\.columns\.\d+$/).length, 0, 'no legend by default');
  assert.ok(['W1', 'W2', 'W3', 'W4'].every((label) => texts(svg).includes(label)), 'the periods label the category axis');
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
}

// 2. Stock with mapping.series: the four named columns in order, whatever the data order; extra columns are not plotted.
{
  const shuffled = { columns: ['Week', 'Close', 'Volume', 'Open', 'High', 'Low'], rows: prices.rows.map(([week, open, high, low, close]) => [week, close, 1000, open, high, low]) };
  const svg = render({ type: 'stock', data: shuffled, mapping: { series: ['Open', 'High', 'Low', 'Close'] } });
  const bodies = traced(svg, 'rect', /^slides\.0\.chart\.data\.rows\.\d+\.\d+$/);
  assert.equal(bodies.length, 4, 'one body per period');
  assert.ok(bodies.every((body) => body['data-opf-path'].endsWith('.1')), 'the bodies trace to the Close column');
  assert.deepEqual(bodies.map((body) => upper(body.fill)), traced(render({ type: 'stock', data: prices }), 'rect', /rows\.\d+\.4$/).map((body) => upper(body.fill)), 'the same up and down colors');
}

// 3. Stock with a highlight: PowerPoint's up and down bars have one color each, so the preview mutes nothing either and says so.
{
  const diagnostics = [];
  const chart = { type: 'stock', data: prices, highlight: { categories: ['W3'] } };
  const svg = toSvg(deck(chart), 1, { trace: true, onDiagnostic: (entry) => diagnostics.push(entry) });
  const bodies = traced(svg, 'rect', /^slides\.0\.chart\.data\.rows\.\d+\.4$/);
  const plain = traced(render({ type: 'stock', data: prices }), 'rect', /rows\.\d+\.4$/);
  assert.deepEqual(bodies.map((body) => upper(body.fill)), plain.map((body) => upper(body.fill)), 'every period keeps its up or down color');
  assert.deepEqual(diagnostics.filter((entry) => entry.code === 'chart-option-adapted').map((entry) => [entry.option, entry.path]), [['highlight.categories', 'slides.0.chart.highlight.categories']]);
}

// 4. Fewer than four value columns is an error: no candlestick can be drawn.
assert.throws(() => render({ type: 'stock', data: { columns: ['Week', 'Open', 'Close'], rows: [['W1', 1, 2]] } }), (error) => error.code === 'invalid-opf' && JSON.stringify(error.details).includes('chart-stock-series'));

const sales = { columns: ['Region', 'Product', 'Sales'], rows: [['North', 'Bikes', 40], ['North', 'Helmets', 20], ['South', 'Bikes', 30], ['South', 'Locks', 10], ['West', null, 25]] };

// 5. Sunburst: an inner ring of regions and an outer ring of products, angles in proportion, branch colors from the palette. A
// top-level segment traces to its category cell, a deeper one to its row's value cell.
const ring = (svg, column) => traced(svg, 'path', new RegExp(`^slides\\.0\\.chart\\.data\\.rows\\.\\d+\\.${column}$`));
{
  const chart = { type: 'sunburst', data: sales };
  const svg = render(chart);
  assert.match(svg, /data-opf-chart="sunburst"/);
  const inner = ring(svg, 0), outer = ring(svg, 2);
  assert.deepEqual(inner.map((segment) => segment['data-opf-path']), [0, 2, 4].map((row) => `slides.0.chart.data.rows.${row}.0`), 'one inner segment per region, at its first row');
  assert.deepEqual(outer.map((segment) => segment['data-opf-path']), [0, 1, 2, 3].map((row) => `slides.0.chart.data.rows.${row}.2`), 'one outer segment per product (West has none)');
  // The palette is the treemap's: one color per top-level branch, in data order.
  const palette = traced(render({ type: 'treemap', data: { columns: ['Region', 'Sales'], rows: [['North', 60], ['South', 40], ['West', 25]] } }), 'rect', /rows\.\d+\.1$/).map((tile) => upper(tile.fill));
  assert.deepEqual(inner.map((segment) => upper(segment.fill)), palette, 'top-level branches take the palette in order');
  const outerFills = outer.map((segment) => upper(segment.fill));
  assert.ok(outerFills.every((fill) => !palette.includes(fill)), 'deeper rings are tints of their branch');
  assert.equal(outerFills[0], outerFills[1], 'both North products share the North tint');
  assert.notEqual(outerFills[1], outerFills[2], 'South\'s products take South\'s tint');
  const design = designOf(chart);
  assert.ok([...inner, ...outer].every((segment) => Number(segment['stroke-width']) > 0 && upper(segment.stroke) === upper(design.backgroundColor ?? design.colors.background)), 'segments are separated by a background-colored line');
  for (const label of ['North', 'South', 'West', 'Bikes']) assert.ok(texts(svg).includes(label), `${label} is labeled`);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
}

// 6. Sunburst with a highlight: the named branch and what is inside it take the highlight color, the rest are muted.
{
  const chart = { type: 'sunburst', data: sales, highlight: { categories: ['North'] } };
  const svg = render(chart);
  const design = designOf(chart);
  const colors = chartHighlightColors(design.backgroundColor ?? design.colors.background, design.colors.primary, design.colors.text);
  const inner = ring(svg, 0).map((segment) => upper(segment.fill)), outer = ring(svg, 2).map((segment) => upper(segment.fill));
  assert.deepEqual(inner.slice(1), [upper(colors.muted), upper(colors.muted)], 'South and West are muted');
  assert.notEqual(inner[0], upper(colors.muted), 'North is not muted');
  assert.deepEqual(outer.slice(2), [upper(colors.muted), upper(colors.muted)], 'South\'s products are muted');
  assert.ok(outer.slice(0, 2).every((fill) => fill !== upper(colors.muted)), 'North\'s products follow North');
  // A leaf can be named too: only the Bikes segments (in both regions) stand out.
  const leaves = ring(render({ type: 'sunburst', data: sales, highlight: { categories: ['Bikes'] } }), 2).map((segment) => upper(segment.fill));
  assert.deepEqual(leaves.map((fill) => fill === upper(colors.muted)), [false, true, false, true], 'the Bikes segments stand out');
}

console.log('Stock and sunburst preview passed: candles (wick, body, up/down colors, gap width, mapping, highlight) and rings (segments, branch colors and tints, separators, labels, highlight).');
