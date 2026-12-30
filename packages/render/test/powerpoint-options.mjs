// OPF 0.41: the preview draws 100% stacked lines, stock charts without an opening price, smooth scatter lines, axes in powers of ten and
// trendlines, and marks the parts a morph moves.
import assert from 'node:assert/strict';
import {toSvg} from '../dist/index.js';

const draw = chart => toSvg({name: 'T', language: 'en', slides: [{title: 'A', chart}]}, 1);
const texts = svg => [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(match => match[1].replace(/<[^>]*>/g, ''));
const count = (svg, pattern) => (svg.match(pattern) ?? []).length;

const years = {columns: ['Year', 'A', 'B'], rows: [['2022', 60, 20], ['2023', 58, 34], ['2024', 55, 48]]};
assert.ok(texts(draw({type: '100pct-stacked-line', data: years})).some(text => text.includes('100%')), 'the axis is in percent');

const stock = draw({type: 'stock', data: {columns: ['Day', 'High', 'Low', 'Close'], rows: [['Mon', 55, 11, 32], ['Tue', 57, 12, 35]]}});
assert.ok(texts(stock).includes('Mon') && count(stock, /<(?:line|path|rect)\b/g) > 6);
assert.ok(!/NaN|undefined/.test(stock));

const curve = series => draw({type: 'scatter-straight-lines', series, data: {columns: ['P', 'X', 'A'], rows: [['1', 1, 2], ['2', 2, 9], ['3', 4, 5]]}});
assert.ok(count(curve([{name: 'A', curve: 'smooth'}]), / C ?[\d.-]/g) > count(curve(undefined), / C ?[\d.-]/g), 'a curve');

const log = texts(draw({type: 'line', axes: {value: {scale: 'log', labels: {fontSize: 12}}}, data: {columns: ['P', 'A'], rows: [['x', 7], ['y', 300], ['z', 48000]]}}));
for (const label of ['1', '10', '100']) assert.ok(log.includes(label), `${label}: ${log}`);

const trend = trendline => draw({type: 'column', series: [{name: 'A', ...(trendline ? {trendline} : {})}], data: {columns: ['M', 'A'], rows: [['Jan', 20], ['Feb', 28], ['Mar', 25], ['Apr', 34]]}});
// Over grouped bars the trendline of every series runs through the middle of the categories, as in PowerPoint.
{
  const svg = draw({type: 'column', series: [{name: 'A', trendline: 'linear'}, {name: 'B', trendline: 'linear'}], data: {columns: ['M', 'A', 'B'], rows: [['Jan', 20, 30], ['Feb', 28, 22], ['Mar', 25, 41]]}});
  const starts = [...svg.matchAll(/<path d="M ([\d.]+) [\d.]+ L ([\d.]+) [\d.]+"[^>]*stroke-dasharray/g)].map(([, from, to]) => [from, to]);
  assert.equal(starts.length, 2);
  assert.deepEqual(starts[0], starts[1]);
}
for (const type of ['linear', 'exponential', 'logarithmic', 'polynomial', 'power', 'moving-average']) assert.ok(count(trend(type), /stroke-dasharray/g) > count(trend(), /stroke-dasharray/g), type);

const morph = {name: 'M', design: {transition: 'morph'}, slides: [{title: 'Plan', text: 'Stores'}, {title: 'More', text: 'Stores'}]};
assert.equal(count(toSvg(morph, 2), /data-opf-morph/g), 0, 'a picture of a slide says nothing about it');
assert.ok(count(toSvg(morph, 2, {reveals: true}), /data-opf-morph/g) >= 2);
console.log('render PowerPoint options: drawn');
