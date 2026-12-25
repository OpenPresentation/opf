// A reference line stops only at the value labels it runs through: those have a fill of the slide's color, as in the preview, and every other
// label has none. A fill behind each label cut a line chart's own line and showed as boxes on a gradient.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unzipSync, strFromU8 } from 'fflate';
import { toPptx, fromPptx } from '../dist/index.js';
import { chartOrderProblems } from './helpers/chart-schema-order.mjs';

const deck = (chart, slide = {}) => ({ language: 'en-US', slides: [{ title: 'Punctuality', ...slide, chart: { dataLabels: 'all', ...chart } }] });
async function plates(document) {
  const bytes = await toPptx(document), xml = strFromU8(unzipSync(bytes)['ppt/charts/chart1.xml']);
  assert.deepEqual(chartOrderProblems(xml), []);
  const series = [...xml.matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map(([ser]) => {
    const block = /<c:dLbls>([\s\S]*?)<\/c:dLbls>/.exec(ser)?.[1] ?? '', group = block.replace(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g, '');
    assert.doesNotMatch(group, /<c:spPr>\s*<a:solidFill>/, 'the labels of a series as a whole have no fill');
    return [...block.matchAll(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g)].map(([label]) => label).filter((label) => /<c:spPr>\s*<a:solidFill>/.test(label));
  });
  return { bytes, series, points: series.map((labels) => labels.map((label) => Number(/<c:idx val="(\d+)"/.exec(label)[1]))) };
}
const imported = async (bytes) => { const slide = (await fromPptx(bytes)).slides[0]; return slide.chart ?? slide.blocks.find((block) => block.chart).chart; };

test('a line chart whose reference line meets no label has no fill behind its labels', async () => {
  const { points } = await plates(deck({ type: 'line', data: { columns: ['Year', { name: 'Punctuality', format: '0.0%' }], rows: [['2021', .934], ['2022', .941], ['2023', .928], ['2024', .952]] }, referenceLines: [{ value: .92, label: 'Goal 92%' }] }));
  assert.deepEqual(points[0], []);
});

for (const [name, chart, expected] of [
  ['column', { type: 'column', data: { columns: ['Quarter', 'Sales'], rows: [['Q1', 20], ['Q2', 47], ['Q3', 80], ['Q4', 48]] }, referenceLines: [{ value: 50 }] }, [[1, 3]]],
  ['line', { type: 'line', data: { columns: ['Quarter', 'Sales'], rows: [['Q1', 20], ['Q2', 45], ['Q3', 80], ['Q4', 60]] }, referenceLines: [{ value: 50 }] }, [[1]]],
  ['line, labels below', { type: 'line', dataLabels: { position: 'below' }, data: { columns: ['Quarter', 'Sales'], rows: [['Q1', 20], ['Q2', 45], ['Q3', 80], ['Q4', 56]] }, referenceLines: [{ value: 50 }] }, [[3]]],
]) test(`${name}: only the labels the reference line runs through are filled, and the import keeps the chart`, async () => {
  const { bytes, series, points } = await plates(deck(chart));
  assert.deepEqual(points.slice(0, expected.length), expected);
  for (const label of series[0]) {
    assert.match(label, /<c:showVal val="1"\/>/, 'the label still shows its value');
    assert.match(label, /<c:txPr>/, 'in the text of the other labels');
  }
  const back = await imported(bytes);
  assert.deepEqual(back.dataLabels, chart.dataLabels ?? 'all');
  assert.deepEqual(back.referenceLines?.map((line) => line.value), [50]);
});

test('a label that stands on the reference line of its own value has no fill', async () => {
  const { points } = await plates(deck({ type: 'column', data: { columns: ['Quarter', 'Sales'], rows: [['Q1', 20], ['Q2', 50], ['Q3', 80]] }, referenceLines: [{ value: 50 }] }));
  assert.deepEqual(points[0], []);
});
