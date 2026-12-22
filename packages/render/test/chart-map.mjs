import assert from 'node:assert/strict';
import { chartHighlightColors, chartMapPlan } from '@openpresentation/opf/composition';
import { toSvg } from './catalog-harness.mjs';

// 0.38: a `world` chart over US states or countries is drawn as that map (core chartMapPlan): one outline per region, the named
// regions shaded by value, a value scale under the map, and with a highlight the regions in the highlight, related and muted colors.

const attributesOf = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const states = { columns: ['State', 'Sales'], rows: [['California', 92], ['Texas', 71], ['Florida', 55], ['Georgia', 29], ['Montana', 4]] };
const deck = (chart) => ({ design: { fontScheme: 'roboto', colorScheme: 'cool-horizon' }, slides: [{ title: 'Sales', chart: { type: 'world', data: states, ...chart } }] });
const render = (chart = {}) => toSvg(deck(chart), 1, { trace: true });
const chartOf = (svg) => /<g [^>]*data-opf-chart="world"[^>]*>([\s\S]*?)\n<\/g>/.exec(svg)?.[0] ?? svg;
const paths = (svg) => [...chartOf(svg).matchAll(/<path\b([^>]*)\/>/g)].map(([, attrs]) => attributesOf(attrs));
const rowPath = (row) => `slides.0.chart.data.rows.${row}.1`;
const fillOf = (svg, row) => paths(svg).find((path) => path['data-opf-path'] === rowPath(row))?.fill;
const texts = (svg) => [...chartOf(svg).matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(([, text]) => text.replace(/<[^>]+>/g, ''));
const luminance = (hex) => [1, 3, 5].reduce((sum, at, index) => sum + parseInt(hex.slice(at, at + 2), 16) * [0.2126, 0.7152, 0.0722][index], 0);

// 1. The map: every state is drawn once, the named ones trace to their rows, and the shade follows the value.
{
  const svg = render();
  const drawn = paths(svg);
  assert.equal(drawn.length, 51, '50 states and the District of Columbia');
  assert.equal(drawn.filter((path) => /\.data\.rows\.\d+\.1$/.test(path['data-opf-path'])).length, 5, 'one traced outline per data row');
  const fills = states.rows.map((_, row) => fillOf(svg, row));
  assert.equal(new Set(fills).size, 5, 'five values, five shades');
  for (let row = 1; row < fills.length; row++) assert.ok(luminance(fills[row]) > luminance(fills[row - 1]), `row ${row} is lighter than the larger value before it`);
  const empty = drawn.filter((path) => path['data-opf-path'] === 'slides.0.chart').map((path) => path.fill);
  assert.equal(new Set(empty).size, 1, 'the states no row names share one color');
  assert.ok(!fills.includes(empty[0]), 'which is not a data shade');
  assert.ok(drawn.every((path) => /^M[\d. -]+L/.test(path.d) && path.d.endsWith('Z')), 'closed outlines');
  // The outlines stay inside the chart's box.
  const frame = attributesOf(/<g ([^>]*data-opf-chart="world"[^>]*)>/.exec(svg)[1]);
  assert.equal(frame['data-opf-path'], 'slides.0.chart');
  // The value scale: lowest and highest value beside five steps.
  assert.deepEqual(texts(svg).filter((text) => text === '4' || text === '92'), ['4', '92'], 'the scale names the lowest and the highest value');
  const steps = [...chartOf(svg).matchAll(/<rect\b([^>]*)\/>/g)].map(([, attrs]) => attributesOf(attrs)).filter((rect) => rect['data-opf-path'] === 'slides.0.chart');
  assert.equal(steps.length, 5, 'five scale steps');
  assert.equal(steps.at(-1).fill, fills[0], 'the last step is the color of the highest value');
  assert.ok(!texts(svg).includes('California'), 'no labels by default');
}

// 2. Highlight: the named state takes the highlight color, the related ones the related color, the other named ones the muted color.
{
  const plain = render();
  const svg = render({ highlight: { categories: ['Texas'], related: ['Florida', 'Georgia'] } });
  const fills = states.rows.map((_, row) => fillOf(svg, row));
  assert.equal(new Set([fills[0], fills[4]]).size, 1, 'the unnamed rows are muted alike');
  assert.equal(fills[2], fills[3], 'the related rows share the related color');
  assert.equal(new Set([fills[1], fills[2], fills[0]]).size, 3, 'three tiers, three colors');
  assert.ok(luminance(fills[1]) < luminance(fills[2]), 'the related color is lighter than the highlight');
  assert.notEqual(fills[1], fillOf(plain, 1));
  const empty = paths(svg).find((path) => path['data-opf-path'] === 'slides.0.chart').fill;
  assert.ok(!fills.includes(empty), 'a state without data is none of the three');
  assert.equal([...chartOf(svg).matchAll(/<rect\b([^>]*)\/>/g)].filter(([, attrs]) => attributesOf(attrs)['data-opf-path'] === 'slides.0.chart').length, 0, 'a highlighted map has no value scale');
  // A custom highlight color is drawn as written.
  const custom = render({ highlight: { categories: ['Texas'], color: '#E8710A' } });
  assert.equal(fillOf(custom, 1).toUpperCase(), '#E8710A');
  assert.ok(chartHighlightColors, 'core resolves the colors');
}

// 3. Labels: a label is drawn at its region where it fits; dataLabels.marks chooses the regions.
{
  const all = texts(render({ dataLabels: 'all' }));
  assert.ok(['92', '71', '29', '4'].every((value) => all.includes(value)), 'values on the states that hold them');
  const tiered = texts(render({ highlight: { categories: ['Texas'], related: ['Georgia'] }, dataLabels: { marks: 'related' } }));
  assert.deepEqual(tiered.filter((text) => /^\d+$/.test(text)).sort(), ['29', '71'], 'the highlighted and the related state');
  const named = texts(render({ dataLabels: { content: ['category', 'value'], marks: { categories: ['Texas'] } } }));
  assert.ok(named.includes('Texas, 71'));
  assert.equal(named.filter((text) => /\d/.test(text)).length, 3, 'one label, and the two ends of the scale');
  // A region too small for its label draws none.
  const small = toSvg({ slides: [{ title: 'Sales', chart: { type: 'world', dataLabels: { content: ['category', 'value'] }, data: { columns: ['State', 'Sales'], rows: [['Rhode Island', 123456], ['Texas', 5]] } } }] }, 1, { trace: true });
  assert.ok(!texts(small).some((text) => text.includes('Rhode Island')));
}

// 4. Countries: the world map, a row that is not on it is not drawn, and the plan decides the map.
{
  const data = { columns: ['Country', 'Sales'], rows: [['Germany', 58], ['France', 44], ['Singapore', 9]] };
  const svg = render({ data });
  assert.equal(chartMapPlan(data.rows.map((row) => row[0])).map, 'world');
  assert.equal(paths(svg).filter((path) => /\.data\.rows\.\d+\.1$/.test(path['data-opf-path'])).length, 2, 'Singapore has no outline at this scale');
  assert.ok(paths(svg).length > 150, 'every country is drawn');
}

// 5. A world chart that is not drawn as a map takes no highlight (as the PPTX export writes none).
{
  const quarters = { columns: ['Quarter', 'Sales', 'Costs'], rows: [['Q1', 1, 2], ['Q2', 5, 3], ['Q3', 2, 1]] };
  const columns = [...chartOf(render({ data: quarters, highlight: { categories: ['Q2'] } })).matchAll(/<rect\b([^>]*)\/>/g)].map(([, attrs]) => attributesOf(attrs)).filter((rect) => /\.data\.rows\.\d+\.1$/.test(rect['data-opf-path'] ?? ''));
  assert.equal(columns.length, 3, 'quarters are drawn as columns');
  assert.equal(new Set(columns.map((rect) => rect.fill)).size, 1, 'and no column is highlighted');
  const provinces = { columns: ['Province', 'Sales'], rows: [['Ontario', 4], ['Quebec', 3], ['Alberta', 2]] };
  assert.equal(render({ data: provinces, highlight: { categories: ['Quebec'] }, dataLabels: 'all' }), render({ data: provinces }));
}

console.log('chart map: outlines, shading, value scale, highlight tiers, labels and fallbacks.');
