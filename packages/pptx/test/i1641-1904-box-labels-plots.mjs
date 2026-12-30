// opf#1641: the value labels of a box-and-whisker chart are the same in the preview and the export, which hides the others by PowerPoint's
// numbering of a box's points (its values from low to high, then first quartile, median, third quartile and mean).
// opf#1904: scatter, bubble, stock and radar charts carry the preview's plot as an inner manual layout.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {resolveChartData} from '@openpresentation/opf';
import {toSvg} from '../../render/dist/index.js';
import {fromPptx, toPptx} from '../dist/index.js';

const groups = {Alpha: [10, 12, 13, 18, 20, 26, 29, 33], Beta: [20, 22, 23, 25, 26, 29, 30.5, 60], Gamma: [5, 6, 6, 7, 8, 9, 40, 41]};
const rows = Object.entries(groups).flatMap(([name, values]) => values.map(value => [name, value]));
const data = {columns: ['Team', 'Days'], rows};
const box = extra => ({type: 'box-and-whisker', data, ...extra});
const deckOf = charts => ({name: 'Charts', language: 'en-US', slides: charts.map(chart => ({title: 'Cycle time', chart}))});
const partsOf = async (charts, pattern) => {
  const bytes = await toPptx(deckOf(charts), {seed: 1}), files = unzipSync(bytes);
  return {bytes, parts: Object.keys(files).filter(name => pattern.test(name)).sort().map(name => strFromU8(files[name]))};
};

// 1. Which labels: the median, the whisker ends and the quartiles that stand clear; never the mean, whose cross marks it.
const charts = [box({dataLabels: 'all'}), box({dataLabels: {position: 'left'}}), box({}), box({dataLabels: 'all', data: {columns: ['Team', 'Days', 'Cost'], rows: rows.map(row => [...row, row[1] * 2])}})];
const {bytes, parts} = await partsOf(charts, /^ppt\/charts\/chartEx\d+\.xml$/);
assert.equal(parts.length, 4);
const hidden = part => [...part.matchAll(/<cx:dataLabelHidden idx="(\d+)"\/>/g)].map(match => Number(match[1]));
// Alpha: only the first quartile (8) and the mean (11). Beta starts at 12: its highest value within the whiskers (30.5) ends too close above
// the box for a label, its outlier (60, index 7) has one. Gamma starts at 24: the whisker below its box is as short.
for (const part of parts.slice(0, 2)) assert.deepEqual(hidden(part).sort((a, b) => a - b), [8, 11, 18, 20, 23, 24, 32, 35]);
assert.match(parts[0], /<cx:dataLabels pos="r">/);
assert.match(parts[1], /<cx:dataLabels pos="l">/);
assert.doesNotMatch(parts[2], /cx:dataLabels/, 'no labels without the option');

const texts = svg => [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(match => match[1].replace(/<[^>]*>/g, '').trim());
const [right, left, none, several] = toSvg(deckOf(charts));
for (const svg of [right, left]) {
  for (const label of ['33', '28.25', '19', '10', '25.5', '30.125', '41', '32.25', '7.5']) assert.ok(texts(svg).includes(label), `the preview labels ${label}`);
  for (const label of ['30.5', '20.125', '12.25', '5']) assert.ok(!texts(svg).includes(label), `the preview leaves out ${label}`);
}
assert.ok(!texts(none).includes('28.25'));

// 2. Several series: no room beside the boxes, so no labels in either engine, and a warning.
assert.equal(hidden(parts[3]).length > 0, true);
assert.ok(!texts(several).includes('28.25'));
const reported = chart => resolveChartData(chart).diagnostics.filter(entry => entry.code === 'chart-option-adapted' && /one series/.test(entry.message)).length;
assert.deepEqual([reported(charts[3]), reported(charts[0]), reported({...charts[3], dataLabels: 'none'})], [1, 0, 0], 'the dropped labels are reported');

// 3. The option comes back, with and without the data record.
for (const options of [{}, {provenance: 'ignore'}]) {
  const imported = (await fromPptx(bytes, options)).slides.map(slide => slide.chart?.dataLabels);
  assert.deepEqual(imported.slice(0, 3), ['all', {position: 'left'}, undefined]);
}

// 4. The plots (opf#1904).
const points = {columns: ['Spend', 'Leads'], rows: [[10, 40], [20, 55], [30, 90], [45, 120]]};
const stock = {columns: ['Day', 'Open', 'High', 'Low', 'Close'], rows: [['Mon', 10, 14, 9, 12], ['Tue', 12, 15, 11, 14], ['Wed', 14, 16, 10, 11]]};
const radar = {columns: ['Skill', 'Now', 'Goal'], rows: [['Speed', 3, 4], ['Cost', 2, 5], ['Quality', 4, 5], ['Reach', 3, 3]]};
const bubble = {columns: ['Region', 'Spend', 'Leads', 'Deals'], rows: [['A', 10, 40, 5], ['B', 20, 55, 9], ['C', 30, 90, 14]]};
const plots = (await partsOf([{type: 'scatter', data: points}, {type: 'bubble', data: bubble, mapping: {category: 'Region', x: 'Spend', series: ['Leads'], size: 'Deals'}}, {type: 'stock', data: stock}, {type: 'radar', data: radar}], /^ppt\/charts\/chart\d+\.xml$/)).parts;
assert.equal(plots.length, 4);
for (const [index, name] of ['scatter', 'bubble', 'stock', 'radar'].entries()) {
  const layout = /<c:plotArea>\s*<c:layout>\s*<c:manualLayout>([\s\S]*?)<\/c:manualLayout>/.exec(plots[index])?.[1];
  assert.ok(layout, `${name}: a manual layout`);
  assert.match(layout, /<c:layoutTarget val="inner"\/>/, name);
  for (const key of ['x', 'y', 'w', 'h']) {
    const value = Number(new RegExp(`<c:${key} val="([^"]+)"`).exec(layout)?.[1]);
    assert.ok(value > 0 && value < 1, `${name}: ${key} ${value}`);
  }
}

// 5. The last label of a formatted X axis stays inside the chart: PowerPoint moved a plot whose label would leave it, onto the axis title.
{
  const money = format => ({type: 'scatter', data: {columns: ['Year', {name: 'Sales', format}, 'Profit'], rows: [['2019', 410000, 38], ['2020', 455000, 47], ['2022', 690000, 74]]}, axes: {value: {title: 'Profit'}}});
  const inner = async chart => {
    const part = (await partsOf([chart], /^ppt\/charts\/chart\d+\.xml$/)).parts[0];
    const [x, w] = ['x', 'w'].map(key => Number(new RegExp(`<c:${key} val="([^"]+)"`).exec(part)[1]));
    return {x, right: x + w};
  };
  const long = await inner(money('$#,##0')), short = await inner(money('0'));
  assert.equal(long.x, short.x, 'the left side stays');
  assert.ok(long.right < short.right - 0.005, `a long last label takes room at the right (${long.right}, ${short.right})`);
}

console.log('Box labels and plots passed: the same labels in the preview and the export, hidden points by index, one series only, round trip; inner plots of scatter, bubble, stock and radar charts.');
