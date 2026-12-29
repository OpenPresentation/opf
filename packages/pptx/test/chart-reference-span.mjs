// #1630: a reference line with `span: "plot"` crosses the whole plot: the preview's line from edge to edge, and in PowerPoint a linear
// trendline over the unpainted helper series, half a category longer at each end. Without `span` nothing changes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unzipSync, strFromU8, strToU8, zipSync } from 'fflate';
import { composeSlide } from '@openpresentation/opf/composition';
import { toPptx, fromPptx } from '../dist/index.js';

const data = { columns: ['Quarter', 'Actual', 'Plan'], rows: [['Q1', 10, 12], ['Q2', 20, 18], ['Q3', 30, 26]] };
const line = { value: 25, label: 'Target', stroke: { color: '#BC1234', width: 2, dash: 'dash' } };
const deck = (chart) => ({ design: { fontScheme: 'roboto' }, slides: [{ title: 'Results', chart }] });
const placed = (chart) => composeSlide(deck(chart).slides[0], { presentation: deck(chart) }).items.find((item) => item.field === 'chart').chart.layer.references.lines;
const part = 'ppt/charts/chart1.xml';

for (const [name, chart] of [
  ['column', { type: 'column', data }],
  ['line', { type: 'line', data }],
  ['area', { type: 'area', data }],
  ['combo', { type: 'combo', data, series: [{ name: 'Plan', draw: 'line', axis: 'secondary' }] }],
]) test(`${name}: the line reaches both edges of the plot in the preview and the export, and imports back`, async () => {
  const second = { value: 15, ...(name === 'combo' ? { axis: 'secondary' } : {}), span: 'plot' };
  const authored = { ...chart, referenceLines: [{ ...line, span: 'plot' }, { value: 22 }, second] };
  const [whole, middles] = placed(authored), half = (whole.x2 - whole.x1) / data.rows.length / 2;
  assert.ok(Math.abs(middles.x1 - whole.x1 - half) < 0.1 && Math.abs(whole.x2 - middles.x2 - half) < 0.1, 'half a category longer at each end');
  assert.deepEqual(whole.labelBox, placed({ ...chart, referenceLines: [line, { value: 22 }, { ...second, span: undefined }] })[0].labelBox, 'the label keeps its place');
  const bytes = await toPptx(deck(authored)), xml = strFromU8(unzipSync(bytes)[part]);
  const helpers = [...xml.matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map(([ser]) => ser).filter((ser) => ser.includes('chart-references'));
  assert.deepEqual(helpers.map((ser) => ser.includes('<c:trendline>')).sort(), [false, true, true]);
  for (const ser of helpers.filter((entry) => entry.includes('<c:trendline>'))) {
    assert.match(ser, /<c:spPr><a:ln><a:noFill\/><\/a:ln><\/c:spPr>/);
    assert.match(ser, /<c:trendlineType val="linear"\/><c:forward val="0.5"\/><c:backward val="0.5"\/>/);
  }
  // The legend names neither the helpers nor their trendlines, which it counts after every series.
  const legend = /<c:legend>[\s\S]*?<\/c:legend>/.exec(xml)?.[0];
  if (legend) assert.deepEqual([...legend.matchAll(/<c:legendEntry><c:idx val="(\d+)"/g)].map((m) => Number(m[1])).sort((a, b) => a - b), name === 'combo' ? [1, 2, 4, 5, 6] : [2, 3, 4, 5, 6]);
  const back = (await fromPptx(bytes)).slides[0].chart;
  assert.deepEqual(back.referenceLines.map((ref) => ref.span), ['plot', undefined, 'plot']);
  assert.deepEqual(back.referenceLines[0].stroke, line.stroke);
  assert.deepEqual(back.data.rows, data.rows);
});

test('a chart with bands keeps a full-width line', async () => {
  const bytes = await toPptx(deck({ type: 'line', data, bands: [{ to: 15 }, { to: 28 }], referenceLines: [{ ...line, span: 'plot' }] }));
  const back = (await fromPptx(bytes)).slides[0].chart;
  assert.equal(back.referenceLines[0].span, 'plot');
  assert.equal(back.bands.length, 2);
});

test('a bar chart and a single category already cross the plot: `span` changes nothing', () => {
  for (const chart of [{ type: 'bar', data }, { type: 'column', data: { ...data, rows: data.rows.slice(0, 1) } }]) {
    const [plain] = placed({ ...chart, referenceLines: [line] }), [whole] = placed({ ...chart, referenceLines: [{ ...line, span: 'plot' }] });
    assert.deepEqual([whole.x1, whole.y1, whole.x2, whole.y2], [plain.x1, plain.y1, plain.x2, plain.y2]);
  }
});

test('a trendline edited in PowerPoint is not read as the reference: its series stays data', async () => {
  const parts = unzipSync(await toPptx(deck({ type: 'column', data, referenceLines: [{ ...line, span: 'plot' }] })));
  const edited = strFromU8(parts[part]).replace('<c:forward val="0.5"/>', '<c:forward val="2"/>');
  const found = [], back = (await fromPptx(zipSync({ ...parts, [part]: strToU8(edited) }), { onDiagnostic: (entry) => found.push(entry.code) })).slides[0].chart;
  assert.equal(back.referenceLines, undefined);
  assert.equal(back.data.columns.length, 4);
  assert.ok(found.includes('chart-reference-ownership-uncertain'));
});

test('opf#1944: a value label the full-width line runs through moves above it, because PowerPoint draws a trendline over the labels', async () => {
  const chart = (span) => ({ type: 'column', dataLabels: 'all', data: { columns: ['Quarter', 'Sales'], rows: [['Q1', 20], ['Q2', 47], ['Q3', 80], ['Q4', 30]] }, referenceLines: [{ value: 50, ...(span ? { span } : {}) }] });
  const labels = async (span) => {
    const bytes = await toPptx(deck(chart(span))), ser = /<c:ser>[\s\S]*?<\/c:ser>/.exec(strFromU8(unzipSync(bytes)[part]))[0];
    return { bytes, own: [...ser.matchAll(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g)].map(([label]) => ({ index: Number(/<c:idx val="(\d+)"/.exec(label)[1]), lift: Number(/<c:manualLayout><c:x val="0"\/><c:y val="([^"]+)"/.exec(label)?.[1] ?? 0), plate: /<c:spPr>\s*<a:solidFill>/.test(label) })) };
  };
  const whole = await labels('plot'), moved = whole.own.filter((label) => label.lift);
  assert.deepEqual(moved.map((label) => label.index), [1]);
  assert.ok(moved[0].lift < 0 && moved[0].lift > -0.15 && !moved[0].plate, JSON.stringify(moved));
  assert.deepEqual((await labels()).own.filter((label) => label.lift), [], 'a line under the labels keeps the fill instead');
  // The line touches only the top of Q4's 70, which has room to come down; Q2's 72 stands on the line and goes above it.
  const near = await toPptx(deck({ ...chart('plot'), data: { columns: ['Quarter', 'Sales'], rows: [['Q1', 62], ['Q2', 72], ['Q3', 84], ['Q4', 69.5]] }, referenceLines: [{ value: 75, label: 'Target', span: 'plot' }] }));
  const shifts = [...strFromU8(unzipSync(near)[part]).matchAll(/<c:idx val="(\d+)"\/><c:layout><c:manualLayout><c:x val="0"\/><c:y val="([^"]+)"/g)].map(([, index, lift]) => [index, Math.sign(lift)]);
  assert.deepEqual(shifts, [['1', -1], ['3', 1]]);
  const back = (await fromPptx(whole.bytes)).slides[0].chart;
  assert.equal(back.dataLabels, 'all');
  assert.deepEqual(back.referenceLines.map(({ value, span }) => [value, span]), [[50, 'plot']]);
});
