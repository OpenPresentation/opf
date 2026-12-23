// Labels at the foot of columns with error bars, and the metric format `short`, in the PPTX export and import.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';

const data = {columns: ['Team', '2024', '2025', '2026'], rows: ['North', 'South', 'East', 'West', 'Center', 'Coast', 'Lakes', 'Hills'].map((team, index) => [team, 40 + index, 50 + index, 60 + index])};
const slide = (title, dataLabels, errorBars) => ({title, chart: {type: 'column', data, ...(dataLabels ? {dataLabels} : {}), ...(errorBars ? {errorBars: [{plus: 5}]} : {})}});
const deck = {name: 'Labels', slides: [
  slide('Foot', 'all', true),
  slide('Above', {position: 'outside-end'}, true),
  slide('Plain', 'all', false),
  slide('Authored foot', {position: 'inside-base'}, false),
  {title: 'Short', metric: {value: 1250000, format: '$short', label: 'Revenue', delta: -250000, trend: 'down'}},
]};
const bytes = await toPptx(deck);
const entries = unzipSync(bytes), text = name => new TextDecoder().decode(entries[name]);
const charts = Object.keys(entries).filter(name => /^ppt\/charts\/chart\d+\.xml$/.test(name)).sort((a, b) => Number(/(\d+)\.xml$/.exec(a)[1]) - Number(/(\d+)\.xml$/.exec(b)[1]));
const positions = charts.map(name => [...new Set([...text(name).matchAll(/<c:dLblPos val="(\w+)"\/>/g)].map(match => match[1]))]);
assert.deepEqual(positions, [['inBase'], ['outEnd'], ['outEnd'], ['inBase']]);
assert.ok(Object.keys(entries).some(name => /^ppt\/slides\/slide\d+\.xml$/.test(name) && text(name).includes('<a:t>$1.25M</a:t>') && text(name).includes('-$250K')), 'the short text is drawn');

const read = (await fromPptx(bytes)).presentation ?? await fromPptx(bytes);
const chartOf = index => read.slides[index].chart ?? read.slides[index].blocks.find(block => block.chart).chart;
const labelsOf = index => chartOf(index).dataLabels;
assert.equal(labelsOf(0), 'all', 'the foot is the default under error bars');
assert.equal(labelsOf(1).position, 'outside-end');
assert.equal(labelsOf(2), 'all');
assert.equal(labelsOf(3).position, 'inside-base');
const metric = read.slides[4].metric ?? read.slides[4].blocks.find(block => block.metric).metric;
assert.equal(metric.value, 1250000);
assert.equal(metric.format, '$short');
console.log('Foot labels and short metrics checks passed.');
