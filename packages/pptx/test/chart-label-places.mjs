// opf#1276 and opf#2092: stacked charts write their reference lines and read them back, and the labels OPF moves off a line are written as data
// labels with their own place that import as no choice of the author's.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unzipSync, strFromU8 } from 'fflate';
import { toPptx, fromPptx } from '../dist/index.js';

const part = 'ppt/charts/chart1.xml';
const deck = (chart) => ({ design: { fontScheme: 'roboto' }, slides: [{ title: 'Results', chart }] });
const stack = { columns: ['Quarter', 'Self-serve', 'Sales', 'Partners'], rows: [['Q1', 22, 30, 12], ['Q2', 28, 34, 15], ['Q3', 35, 36, 18], ['Q4', 44, 41, 22]] };
const months = { columns: ['Month', 'Orders'], rows: [['Jan', 42], ['Feb', 55], ['Mar', 48], ['Apr', 67], ['May', 72], ['Jun', 64], ['Jul', 83]] };
const points = { columns: ['Name', 'Spend', 'Sales'], rows: [['A', 12, 30], ['B', 18, 52], ['C', 25, 41], ['D', 31, 66], ['E', 38, 58], ['F', 44, 80]] };
const own = (xml) => [...xml.matchAll(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g)].map(([label]) => label).filter((label) => label.includes('<c:dLblPos') || label.includes('<c:manualLayout>'));

for (const type of ['stacked-column', 'stacked-bar', 'stacked-area', 'stacked-line', 'stacked-line-with-markers', '100pct-stacked-column', '100pct-stacked-bar', '100pct-stacked-area', '100pct-stacked-line', '100pct-stacked-line-with-markers'])
  test(`${type}: a reference line survives the round trip`, async () => {
    const referenceLines = [{ value: type.startsWith('100pct') ? 0.5 : 90, label: 'Goal' }];
    const back = (await fromPptx(await toPptx(deck({ type, data: stack, referenceLines })))).slides[0];
    assert.equal(back.chart?.type, type, JSON.stringify(Object.keys(back)));
    assert.deepEqual(back.chart.referenceLines, referenceLines.map((line) => ({ ...line, axis: 'value' })));
    assert.deepEqual(back.chart.data.rows, stack.rows);
    assert.equal(back.chart.legend, undefined);
    assert.equal(back.chart.dataLabels, undefined);
  });

for (const [name, chart, moved] of [
  ['line', { type: 'line', data: { columns: months.columns, rows: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'].map((month, index) => [month, index % 2 ? 20 : 80]) } }, true],
  ['column with a trend line', { type: 'column', data: months, series: [{ name: 'Orders', trendline: { type: 'linear' } }] }, true],
  ['bar with a reference line', { type: 'bar', data: months, referenceLines: [{ value: 69 }] }, true],
  ['scatter with error bars', { type: 'scatter', data: { columns: ['Spend', 'Sales'], rows: points.rows.map((row) => row.slice(1)) }, errorBars: [{ plus: 6, minus: 6 }] }, true],
  ['connected scatter', { type: 'scatter-straight-lines-with-markers', data: points, dataLabels: { content: ['category', 'value'] } }, true],
  ['bubble with a trend line', { type: 'bubble', data: points, series: [{ name: 'Sales', trendline: { type: 'linear' } }] }, undefined],
]) test(`${name}: moved labels have their own place and import without a position`, async () => {
  const authored = { dataLabels: 'all', ...chart }, bytes = await toPptx(deck(authored)), xml = strFromU8(unzipSync(bytes)[part]);
  if (moved) assert.ok(own(xml).length > 0, xml.slice(0, 200));
  assert.deepEqual((await fromPptx(bytes)).slides[0].chart.dataLabels, authored.dataLabels);
  // With the usual position written out, nothing moves.
  const position = { bar: 'outside-end', column: 'outside-end' }[chart.type] ?? 'above';
  const fixed = strFromU8(unzipSync(await toPptx(deck({ ...authored, dataLabels: { ...(typeof authored.dataLabels === 'object' ? authored.dataLabels : {}), position } })))[part]);
  assert.ok(!fixed.includes('<c:dLbls>') || own(fixed).every((label) => !label.includes('<c:manualLayout>')));
  assert.equal(new Set(own(fixed).map((label) => /<c:dLblPos val="(\w+)"/.exec(label)?.[1])).size <= 1, true);
});
