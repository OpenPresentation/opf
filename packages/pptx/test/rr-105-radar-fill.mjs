// RR-105 finding 06: a radar writes core's value axis and, in a narrow box, its legend under the web at core's box with the plot above;
// the import reads that legend as the default, so the document comes back unchanged.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {unzipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';
import {chartOrderProblems} from './helpers/chart-schema-order.mjs';

const decoder = new TextDecoder();
const skills = {columns: ['Skill', 'Team A', 'Team B'], rows: [['Design', 4, 3], ['Research', 3, 5], ['Build', 5, 4], ['Test', 2, 4], ['Ship', 4, 3]]};
const attr = (xml, element) => new RegExp(`<c:${element} val="([^"]*)"/>`).exec(xml)?.[1];
const valAx = (xml) => /<c:valAx>[\s\S]*?<\/c:valAx>/.exec(xml)[0];

test("three radars in a row: bottom legend at a manual position, the preview's plot above it (opf#1904), axis 0 to 6 by 2; import keeps no legend option", async () => {
  const doc = {design: {fontScheme: 'roboto', background: 'light1'}, slides: [{title: 'Two teams, five skills', blocks: ['radar', 'radar-with-markers', 'filled-radar'].map((type) => ({chart: {type, data: structuredClone(skills)}}))}]};
  const bytes = await toPptx(doc), entries = unzipSync(bytes);
  for (const part of ['ppt/charts/chart1.xml', 'ppt/charts/chart2.xml', 'ppt/charts/chart3.xml']) {
    const xml = decoder.decode(entries[part]);
    assert.deepEqual(chartOrderProblems(xml), [], part);
    assert.match(xml, /<c:legend>\s*<c:legendPos val="b"\/><c:layout><c:manualLayout>/, part);
    assert.match(xml, /<c:plotArea><c:layout><c:manualLayout><c:layoutTarget val="inner"\/>/, part);
    const axis = valAx(xml);
    assert.equal(attr(axis, 'max'), '6', part);
    assert.equal(attr(axis, 'min'), '0', part);
    assert.equal(attr(axis, 'majorUnit'), '2', part);
  }
  const imported = await fromPptx(bytes);
  const charts = imported.slides[0].blocks.map((block) => block.chart);
  assert.deepEqual(charts.map((chart) => chart.type), ['radar', 'radar-with-markers', 'filled-radar']);
  for (const chart of charts) {
    assert.equal(chart.legend, undefined, 'the default legend imports as no option');
    assert.deepEqual(chart.data, skills);
  }
});

test('a wide radar keeps its side legend and writes its axis; an authored bottom legend imports as authored', async () => {
  const wide = await toPptx({design: {fontScheme: 'roboto'}, slides: [{title: 'One radar', chart: {type: 'radar', data: skills}}]});
  const xml = decoder.decode(unzipSync(wide)['ppt/charts/chart1.xml']);
  assert.equal(attr(xml, 'legendPos'), 'r');
  assert.equal(attr(valAx(xml), 'max'), '6');
  assert.equal((await fromPptx(wide)).slides[0].chart.legend, undefined);
  const authored = await toPptx({design: {fontScheme: 'roboto'}, slides: [{title: 'One radar', chart: {type: 'radar', data: skills, legend: 'bottom'}}]});
  assert.equal((await fromPptx(authored)).slides[0].chart.legend, 'bottom');
});

test('PowerPoint has room for every spoke label on one line: left of the plot, the widest label and 14 pt; the web keeps its center', async () => {
  // Measured in PowerPoint on this chart: a side of 137.3 pt broke "Research" into "Researc / h", 135.8 pt and less kept it whole.
  const doc = {design: {background: 'light1'}, slides: [{title: 'Two teams, five skills', blocks: ['radar', 'radar-with-markers', 'filled-radar'].map((type) => ({chart: {type, data: structuredClone(skills)}}))}]};
  const entries = unzipSync(await toPptx(doc)), xml = decoder.decode(entries['ppt/charts/chart1.xml']);
  const [frame] = /<p:graphicFrame>[\s\S]*?<a:ext cx="(\d+)" cy="(\d+)"/.exec(decoder.decode(entries['ppt/slides/slide1.xml'])).slice(1).map((emu) => Number(emu) / 12700);
  const layout = /<c:plotArea><c:layout>[\s\S]*?<\/c:layout>/.exec(xml)[0], [x, w] = ['x', 'w'].map((key) => Number(new RegExp(`<c:${key} val="([^"]+)"`).exec(layout)[1]) * frame);
  assert.ok(w <= 135.8 && w > 120, `side ${w}`);
  assert.ok(Math.abs(x + w / 2 - frame / 2) < 0.5, `center ${x + w / 2} of ${frame}`);
});
