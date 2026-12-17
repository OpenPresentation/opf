// 0.38 chart types bubble, scatter-lines and scatter-lines-with-markers in the PPTX export and import, on the public lookalike
// deck examples/technical/relationship-charts.opf.json (invented data in the shape of the chart designer's relationship slides).
//
// Asserts the native construct (c:bubbleChart with bubbleScale 55 and sizeRepresents area; c:scatterChart lineMarker with a 2pt
// round line and 12pt markers; the step line with no markers), the bubble transparency (story 80%, context 55%), that
// highlight.labels writes per-point category labels for the highlighted points only and in the accent, that the round trip
// restores type, data and highlight from the data record, and that a native-only file (no record) imports with the same types.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unzipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';

const decoder = new TextDecoder();
const deck = JSON.parse(readFileSync(new URL('../../../examples/technical/relationship-charts.opf.json', import.meta.url), 'utf8'));
const chartsOf = document => document.slides.flatMap(slide => [slide.chart, ...(slide.blocks ?? []).map(block => block.chart)]).filter(Boolean);

async function exportParts(document, options = {}) {
  const entries = unzipSync(await toPptx(document, options));
  return Object.entries(entries)
    .filter(([name]) => /^ppt\/charts\/chart\d+\.xml$/.test(name))
    .sort(([a], [b]) => Number(/(\d+)\.xml$/.exec(a)[1]) - Number(/(\d+)\.xml$/.exec(b)[1]))
    .map(([, value]) => decoder.decode(value));
}

const source = chartsOf(deck);
assert.deepEqual(source.map(chart => chart.type), ['bubble', 'bubble', 'scatter-lines-with-markers', 'scatter-lines-with-markers', 'scatter-lines'], 'fixture chart order');
const xml = await exportParts(deck);
assert.equal(xml.length, 5, 'one chart part per chart');

// Bubble: the native chart, Zack's defaults, the transparency and the per-point labels.
for (const part of xml.slice(0, 2)) {
  assert.match(part, /<c:bubbleChart>/, 'bubble exports as c:bubbleChart');
  assert.doesNotMatch(part, /<c:scatterChart>/, 'bubble is not a scatter chart');
  assert.match(part, /<c:bubbleScale val="55"\/><c:showNegBubbles val="0"\/><c:sizeRepresents val="area"\/><c:axId /, 'bubbleScale, showNegBubbles and sizeRepresents in schema order before the axes');
  assert.match(part, /<c:bubbleSize>/, 'the size column is written');
  assert.match(part, /<a:alpha val="55000"\/>/, 'context bubbles are 55% opaque');
  assert.match(part, /<a:alpha val="80000"\/>/, 'story bubbles are 80% opaque');
  const labels = [...part.matchAll(/<c:dLbl>([\s\S]*?)<\/c:dLbl>/g)].map(match => match[1]);
  assert.equal(labels.length, 3, 'highlight.labels labels the three highlighted points only');
  for (const label of labels) {
    assert.match(label, /<c:showCatName val="1"\/>/, 'a point label shows the category name');
    assert.match(label, /<a:schemeClr val="accent1"\/>/, 'a highlighted point label takes the accent');
  }
  assert.deepEqual(labels.map(label => /<a:t>([^<]*)<\/a:t>/.exec(label)[1]).sort(), ['Chairs', 'Linens', 'Tables']);
}

// Connected scatter: line with markers, 2pt round, 12pt circles, the highlighted point in the accent.
for (const part of xml.slice(2, 4)) {
  assert.match(part, /<c:scatterStyle val="lineMarker"\/>/);
  assert.match(part, /<a:ln w="25400" cap="rnd">/, '2pt round line');
  assert.match(part, /<c:marker><c:symbol val="circle"\/><c:size val="12"\/>/, '12pt circle markers');
  assert.match(part, /<c:dPt><c:idx val="\d+"\/>[\s\S]*?<a:schemeClr val="accent1"\/>/, 'the highlighted point is drawn in the accent');
  assert.match(part, /<c:smooth val="0"\/>/);
}

// Step line (scatter-lines): line, no markers.
assert.match(xml[4], /<c:scatterStyle val="lineMarker"\/>/);
assert.match(xml[4], /<a:ln w="25400" cap="rnd">/);
assert.match(xml[4], /<c:marker><c:symbol val="none"\/><\/c:marker>/, 'no markers on scatter-lines');

// Round trip with the data record: type, data and highlight come back.
const restored = chartsOf(await fromPptx(await toPptx(deck)));
assert.equal(restored.length, 5);
restored.forEach((chart, index) => {
  assert.equal(chart.type, source[index].type, `chart ${index + 1} type`);
  assert.deepEqual(chart.data, source[index].data, `chart ${index + 1} data`);
  assert.deepEqual(chart.highlight, source[index].highlight, `chart ${index + 1} highlight`);
});
assert.equal(restored[3].dataLabels, undefined, 'highlight.labels does not come back as a second dataLabels block');

// Native import with no data record: the types come back from the chart XML, the bubble sizes as the last column.
const native = chartsOf(await fromPptx(await toPptx(deck, {provenance: false})));
assert.deepEqual(native.map(chart => chart.type), source.map(chart => chart.type), 'native types');
const bubble = native[0].data;
assert.equal(bubble.columns.at(-1), 'Size', 'bubble sizes import as the last column');
assert.deepEqual(bubble.rows.map(row => row.at(-1)), source[0].data.rows.map(row => row.at(-1)), 'bubble sizes');
// A native XY chart keeps a point's name only where a label shows it, so the labelled (highlighted) points keep theirs.
const names = native[0].data.rows.map(row => row[0]);
for (const name of source[0].highlight.categories) assert.ok(names.includes(name), `the labelled point ${name} keeps its name`);

console.log('chart-relationship: 5 charts, export XML, round trip and native import');
