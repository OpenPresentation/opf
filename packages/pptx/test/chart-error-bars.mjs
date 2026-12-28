// 0.38: chart.errorBars and mapping.offset in the PPTX export and import, on the public lookalike deck
// examples/technical/error-bars-and-offset.opf.json (invented data in the shape of the chart designer's lollipop, dots-with-error-bars,
// stream and floating-bar slides).
//
// Asserts the chart designer's native forms: the lollipop's X-direction minus 100% percentage bars without end caps (c:errDir x, 1.5pt
// round line in tx1 lumMod 33508 lumOff 66492) and the dots' custom plus and minus lengths (c:numLit, a 3 reference-pixel stroke); the offset as the first
// series of the stack with no fill, no line, no labels and a deleted legend entry; that the round trip restores the authored form from
// the data record; and that a native-only file (no record) reads the error bars and the offset back from the chart part, an edited
// part's fixed amounts included.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unzipSync, zipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';
import {clrMapOf, colorsInXml, themeColorsOf} from './helpers/scheme-colors.mjs';

const decoder = new TextDecoder(), encoder = new TextEncoder();
const deck = JSON.parse(readFileSync(new URL('../../../examples/technical/error-bars-and-offset.opf.json', import.meta.url), 'utf8'));
const chartsOf = document => document.slides.flatMap(slide => [slide.chart, ...(slide.blocks ?? []).map(block => block.chart)]).filter(Boolean);
const chartNames = entries => Object.keys(entries).filter(name => /^ppt\/charts\/chart\d+\.xml$/.test(name)).sort((a, b) => Number(/(\d+)\.xml$/.exec(a)[1]) - Number(/(\d+)\.xml$/.exec(b)[1]));

const source = chartsOf(deck);
assert.deepEqual(source.map(chart => chart.type), ['scatter', 'line-with-markers', 'stacked-area', 'stacked-bar'], 'fixture chart order');
const bytes = await toPptx(deck);
const entries = unzipSync(bytes);
const xml = chartNames(entries).map(name => decoder.decode(entries[name]));
assert.equal(xml.length, 4, 'one chart part per chart');
const errBars = part => [...part.matchAll(/<c:errBars>[\s\S]*?<\/c:errBars>/g)].map(match => match[0]);
// The designer's gray, tx1 with lumMod 33508 and lumOff 66492 on this deck's light ground, written so that it follows the background style
// (color-map-follow.mjs): any theme color with transforms that draws the same gray.
const theme = themeColorsOf(decoder.decode(entries['ppt/theme/theme1.xml'])), clrMap = clrMapOf(decoder.decode(entries['ppt/slideMasters/slideMaster1.xml']));
const drawn = part => colorsInXml(part, theme, clrMap)[0].hex;
const designerGray = drawn('<a:schemeClr val="tx1"><a:lumMod val="33508"/><a:lumOff val="66492"/></a:schemeClr>');
const grayFill = /<a:solidFill>(<a:schemeClr val="(?:bg1|tx1)">(?:<a:\w+ val="-?\d+"\/>)+<\/a:schemeClr>)<\/a:solidFill>/;
const plainGray = part => part.replace(grayFill, (_, color) => `GRAY ${drawn(color)} `);

// 1. Lollipop: the chart designer's c:errBars, element for element.
{
  const [bars, ...rest] = errBars(xml[0]);
  assert.equal(rest.length, 0, 'one error bar set');
  assert.equal(plainGray(bars), `<c:errBars><c:errDir val="x"/><c:errBarType val="minus"/><c:errValType val="percentage"/><c:noEndCap val="1"/><c:val val="100"/><c:spPr><a:noFill/><a:ln w="19050" cap="rnd">GRAY ${designerGray} <a:prstDash val="solid"/><a:round/></a:ln><a:effectLst/></c:spPr></c:errBars>`);
  const ser = /<c:ser>[\s\S]*?<\/c:ser>/.exec(xml[0])[0];
  assert.ok(ser.indexOf('<c:errBars>') < ser.indexOf('<c:xVal>'), 'c:errBars precedes the series data (CT_ScatterSer)');
}

// 2. Dots with error bars: both sides, custom lengths as literals, end caps, a 3 reference-pixel stroke; no c:errDir on a line series.
{
  const [bars] = errBars(xml[1]);
  assert.match(bars, /^<c:errBars><c:errBarType val="both"\/><c:errValType val="cust"\/><c:noEndCap val="0"\/><c:plus><c:numLit>/);
  const lengths = side => [...new RegExp(`<c:${side}>([\\s\\S]*?)</c:${side}>`).exec(bars)[1].matchAll(/<c:v>([^<]*)<\/c:v>/g)].map(match => Number(match[1]));
  assert.deepEqual(lengths('plus'), [2, 3.5, 1.5, 2.5, 1], 'plus lengths from the column');
  assert.deepEqual(lengths('minus'), [1.5, 2, 1, 2, 1], 'minus lengths from the column');
  assert.match(plainGray(bars), new RegExp(`<a:ln w="28575" cap="rnd">GRAY ${designerGray} `), '3 reference pixels (x 9525 EMU at scale 1) in the designer gray');
  const ser = /<c:ser>[\s\S]*?<\/c:ser>/.exec(xml[1])[0];
  assert.ok(ser.indexOf('</c:marker>') < ser.indexOf('<c:errBars>') && ser.indexOf('<c:errBars>') < ser.indexOf('<c:cat>'), 'c:errBars between c:marker and c:cat (CT_LineSer)');
  assert.equal([...xml[1].matchAll(/<c:ser>/g)].length, 1, 'the amount columns are not series');
}

// 3. Offset: the first series of the stack, invisible and unlabeled, its legend entry deleted where there is a legend.
for (const [index, name] of [[2, 'Baseline'], [3, 'Starts in week']]) {
  const series = [...xml[index].matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map(match => match[0]);
  const first = series[0];
  assert.match(first, new RegExp(`<c:v>${name}</c:v>`), `${name} is the first series`);
  assert.match(first, /<c:idx val="0"\/><c:order val="0"\/>/, 'c:idx 0 and c:order 0');
  assert.match(first, /<c:spPr><a:noFill\/><a:ln><a:noFill\/><\/a:ln><a:effectLst\/><\/c:spPr>/, 'no fill and no line');
  assert.doesNotMatch(first, /<c:dPt>|<c:dLbl>/, 'no points or labels of its own');
  series.slice(1).forEach((ser, position) => assert.match(ser, new RegExp(`<c:idx val="${position + 1}"/><c:order val="${position + 1}"/>`), 'every other series moves up one'));
  if (/<c:legend>/.test(xml[index])) assert.match(xml[index], /<c:legendEntry><c:idx val="0"\/><c:delete val="1"\/><\/c:legendEntry>/, 'the legend entry is deleted');
}
assert.match(/<c:ser>[\s\S]*?<\/c:ser>/.exec(xml[2])[0], /<c:dLbls><c:delete val="1"\/><\/c:dLbls>/, 'a labeled stack deletes the offset\'s labels');

// A hidden offset does not turn a single visible series into a multi-series chart.
{
  const floating = structuredClone(deck.slides[3]);
  const chart = floating.blocks[0].chart;
  delete chart.legend;
  const charts = await toPptx({...deck, slides: [floating]});
  assert.doesNotMatch(decoder.decode(unzipSync(charts)['ppt/charts/chart1.xml']), /<c:legend>/, 'a single visible series needs no default legend');
  chart.legend = 'right';
  const explicit = decoder.decode(unzipSync(await toPptx({...deck, slides: [floating]}))['ppt/charts/chart1.xml']);
  assert.match(explicit, /<c:legend><c:legendPos val="r"\/><c:legendEntry><c:idx val="0"\/><c:delete val="1"\/>/, 'an explicit legend retains only the visible series');
}

// 4. Round trip: the record restores each chart as authored.
{
  const restored = chartsOf(await fromPptx(bytes));
  for (const [index, chart] of source.entries()) {
    assert.deepEqual(restored[index].data, chart.data, `chart ${index + 1}: data`);
    assert.deepEqual(restored[index].mapping, chart.mapping, `chart ${index + 1}: mapping`);
    assert.deepEqual(restored[index].errorBars, chart.errorBars, `chart ${index + 1}: errorBars`);
    assert.equal(restored[index].type, chart.type, `chart ${index + 1}: type`);
  }
}

// 5. Native import (no record): the bars and the offset are read from the part.
{
  const native = chartsOf(await fromPptx(await toPptx(deck, {provenance: false})));
  assert.deepEqual(native[0].errorBars, [{axis: 'x', plus: 0, minus: {percent: 100}, endCap: false}], 'the lollipop reads back exactly');
  assert.deepEqual(native[1].errorBars, [{plus: {column: 'Average wait (min) error plus'}, minus: {column: 'Average wait (min) error minus'}, stroke: {width: 3}}], 'custom lengths read back as columns, the stroke in reference pixels');
  assert.deepEqual(native[1].data.rows.map(row => row.slice(2)), deck.slides[1].blocks[0].chart.data.rows.map(row => row.slice(2)), 'with their lengths');
  assert.deepEqual(native[2].mapping, {offset: 'Baseline'});
  assert.deepEqual(native[3].mapping, {offset: 'Starts in week'});
  assert.deepEqual(native[3].data.rows, deck.slides[3].blocks[0].chart.data.rows, 'the offset column holds its values');
}

// 6. A part edited in PowerPoint: a fixed amount on both sides, a plus-only percentage, a literal color, and a standard error (reported).
{
  const edited = unzipSync(await toPptx({slides: [{title: 'Edited', chart: {type: 'column', data: {columns: ['Quarter', 'Sales', 'Cost'], rows: [['Q1', 10, 6], ['Q2', 12, 7]]}, errorBars: [{plus: 1}, {series: 'Cost', plus: 1}]}}]}, {provenance: false}));
  const [name] = chartNames(edited);
  let part = decoder.decode(edited[name]), n = 0;
  part = part.replace(/<c:errBars>[\s\S]*?<\/c:errBars>/g, () => n++ === 0
    ? '<c:errBars><c:errBarType val="both"/><c:errValType val="fixedVal"/><c:noEndCap val="0"/><c:val val="2"/><c:spPr><a:ln w="12700"><a:solidFill><a:srgbClr val="C00000"/></a:solidFill></a:ln></c:spPr></c:errBars>'
    : '<c:errBars><c:errBarType val="plus"/><c:errValType val="stdErr"/><c:noEndCap val="0"/></c:errBars>');
  edited[name] = encoder.encode(part);
  const notes = [];
  const [chart] = chartsOf(await fromPptx(zipSync(edited), {onDiagnostic: note => notes.push(note)}));
  assert.deepEqual(chart.errorBars, [{plus: 2, stroke: {width: 1.33, color: '#C00000'}}], 'a fixed amount on both sides (minus takes plus), its width in reference pixels and color');
  assert.deepEqual(chart.data.columns, ['Quarter', 'Sales', 'Cost'], 'no amount columns for fixed amounts');
  assert.ok(notes.some(note => /standard error/.test(note.message ?? '')), 'a standard error amount is reported');
}

// 7. The stroke at another slide size: the width is in reference pixels, so a 4:3 slide (7.5 in short edge) and a small one scale it;
// a dash, 'none', a one-sided bar (an explicit 0 both ways) and a symmetric bar by omission round trip without the record.
{
  const data = {columns: ['Quarter', 'Sales'], rows: [['Q1', 10], ['Q2', 12]]};
  const chartFor = errorBars => ({slides: [{title: 'Stroke', chart: {type: 'column', data, errorBars}}]});
  const partOf = async (document, options) => { const files = unzipSync(await toPptx(document, options)); return decoder.decode(files[chartNames(files)[0]]); };
  const dashed = await partOf(chartFor([{plus: 1, stroke: {width: 4, dash: 'dash', color: 'accent2'}}]));
  assert.match(errBars(dashed)[0], /<a:ln w="38100" cap="rnd"><a:solidFill><a:schemeClr val="accent2"\/><\/a:solidFill><a:prstDash val="dash"\/><a:round\/><\/a:ln>/, '4 reference pixels, the dash, a theme color');
  const smallDeck = {design: {dimensions: {widthInches: 5, heightInches: 3}}, ...chartFor([{plus: 1, stroke: {width: 5}}])};
  assert.match(errBars(await partOf(smallDeck, {provenance: false}))[0], /<a:ln w="19050" cap="rnd">/, '5 reference pixels on a 3 in short edge: 5 x 0.4 x 9525 EMU');
  const [smallBack] = chartsOf(await fromPptx(await toPptx(smallDeck, {provenance: false})));
  assert.deepEqual(smallBack.errorBars, [{plus: 1, stroke: {width: 5}}], 'and back to 5 reference pixels at that scale');
  const none = await partOf(chartFor([{plus: 1, stroke: 'none'}]));
  assert.match(errBars(none)[0], /<c:spPr><a:noFill\/><a:ln><a:noFill\/><\/a:ln>/, "stroke 'none' is a line with no fill");
  for (const errorBars of [[{plus: 2, minus: 0}], [{plus: 0, minus: 2}], [{minus: 2}], [{plus: 1, stroke: {width: 4, dash: 'dash', color: 'accent2'}}], [{plus: 1, stroke: 'none'}]]) {
    const [chart] = chartsOf(await fromPptx(await toPptx(chartFor(errorBars), {provenance: false})));
    const expected = errorBars[0].minus !== undefined && errorBars[0].plus === undefined ? [{plus: 2}] : errorBars;
    assert.deepEqual(chart.errorBars, expected, `native round trip of ${JSON.stringify(errorBars)}`);
  }
}

console.log('Chart error bars and offset passed: the designer lollipop and dots XML, the offset layer, the stroke in reference pixels, the round trip and the native import.');
