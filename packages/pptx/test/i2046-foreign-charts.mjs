// opf#2046: PowerPoint charts OPF has no type or option for. Each imports as the nearest chart with every number, reports what changed, and
// never stops the deck from opening. The native parts are written here from an exported chart without its records.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {fromPptx, toPptx} from '../dist/index.js';

const original = unzipSync(await toPptx({slides: [
  {title: 'One', chart: {type: 'column', data: {columns: ['Day', 'A'], rows: [['Mon', 1], ['Tue', 2]]}}},
  {title: 'Two', text: 'The slide after the chart'},
]}, {provenance: false}));
const chartPart = Object.keys(original).find(path => /^ppt\/charts\/chart\d+\.xml$/.test(path));
const days = ['Mon', 'Tue', 'Wed'];
const points = values => `<c:ptCount val="${values.length}"/>${values.map((value, idx) => `<c:pt idx="${idx}"><c:v>${value}</c:v></c:pt>`).join('')}`;
const num = (tag, values) => `<c:${tag}><c:numLit>${points(values)}</c:numLit></c:${tag}>`;
const NO_LINE = '<c:spPr><a:ln w="28575"><a:noFill/></a:ln></c:spPr>', LINE = '<c:spPr><a:ln w="19050"><a:solidFill><a:srgbClr val="336699"/></a:solidFill></a:ln></c:spPr>';
let order = 0;
const head = (name, paint = '') => `<c:idx val="${order}"/><c:order val="${order++}"/><c:tx><c:strRef><c:f>x</c:f><c:strCache>${points([name])}</c:strCache></c:strRef></c:tx>${paint}`;
const ser = (name, values, {paint, before = '', after = ''} = {}) => `<c:ser>${head(name, paint)}${before}<c:cat><c:strLit>${points(days)}</c:strLit></c:cat>${num('val', values)}${after}</c:ser>`;
const xy = (name, xs, ys, {paint, smooth} = {}) => `<c:ser>${head(name, paint)}${num('xVal', xs)}${num('yVal', ys)}${smooth === undefined ? '' : `<c:smooth val="${smooth}"/>`}</c:ser>`;
const AX = '<c:axId val="1"/><c:axId val="2"/>', AX2 = '<c:axId val="3"/><c:axId val="4"/>';
const axes = (scaling = '', [cat, val] = [1, 2]) => `<c:catAx><c:axId val="${cat}"/><c:scaling/><c:delete val="0"/><c:axPos val="b"/><c:crossAx val="${val}"/></c:catAx><c:valAx><c:axId val="${val}"/><c:scaling>${scaling}</c:scaling><c:delete val="0"/><c:axPos val="l"/><c:crossAx val="${cat}"/></c:valAx>`;
async function read(plot) {
  order = 0;
  const entries = {...original};
  entries[chartPart] = strToU8(strFromU8(entries[chartPart]).replace(/<c:plotArea>[\s\S]*<\/c:plotArea>/, () => `<c:plotArea><c:layout/>${plot()}</c:plotArea>`));
  const notes = [];
  const deck = await fromPptx(zipSync(entries), {onDiagnostic: note => notes.push(note)});
  assert.equal(validate(deck).valid, true, 'the deck is valid OPF');
  assert.equal(deck.slides.length, 2, 'the other slide is there');
  const [slide] = deck.slides, chart = slide.chart ?? slide.blocks?.find(block => block.chart)?.chart;
  return {chart, notes: notes.filter(note => note.code === 'chart-option-adapted').map(note => note.message), codes: notes.map(note => note.code)};
}
const names = chart => chart.data.columns.map(column => column.name ?? column);
const said = ({notes}, pattern) => assert.equal(notes.filter(note => pattern.test(note)).length, 1, `one note ${pattern}: ${JSON.stringify(notes)}`);
const prices = [['High', [55, 57, 58]], ['Low', [11, 12, 13]], ['Close', [32, 35, 34]]];
const priced = (list = prices) => list.map(([name, values]) => ser(name, values, {paint: NO_LINE})).join('');

// 1. Stock charts. High, low and close: lines that show, not the hidden lines of the native series.
{
  const result = await read(() => `<c:stockChart>${priced()}<c:hiLowLines/>${AX}</c:stockChart>${axes()}`);
  assert.equal(result.chart.type, 'stock');
  assert.deepEqual(result.chart.data.rows, [['Mon', 55, 11, 32], ['Tue', 57, 12, 35], ['Wed', 58, 13, 34]]);
  assert.deepEqual(result.notes, []);
}
// Two prices are no stock chart.
{
  const result = await read(() => `<c:stockChart>${priced(prices.slice(0, 2))}<c:hiLowLines/>${AX}</c:stockChart>${axes()}`);
  assert.equal(result.chart.type, 'line');
  assert.deepEqual(names(result.chart).slice(1), ['High', 'Low']);
  assert.deepEqual(result.chart.data.rows, [['Mon', 55, 11], ['Tue', 57, 12], ['Wed', 58, 13]]);
  assert.doesNotMatch(JSON.stringify(result.chart.series ?? []), /none|opacity/, 'no line is hidden');
  said(result, /high, low and close price/);
  assert.ok(!result.codes.includes('chart-unreadable'));
}
// With volume, with and without an opening price: columns, and the prices as lines on their own axis.
for (const list of [prices, [['Open', [20, 30, 33]], ...prices]]) {
  const result = await read(() => `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/>${ser('Volume', [700, 1200, 800])}${AX}</c:barChart><c:stockChart>${priced(list)}<c:hiLowLines/>${AX2}</c:stockChart>${axes()}${axes('', [3, 4])}`);
  assert.equal(result.chart.type, 'combo');
  assert.deepEqual(names(result.chart).slice(1), ['Volume', ...list.map(([name]) => name)]);
  assert.deepEqual(result.chart.data.rows[1].slice(1), [1200, ...list.map(([, values]) => values[1])]);
  assert.deepEqual(result.chart.series.map(({name, draw, axis}) => [name, draw, axis]), list.map(([name]) => [name, 'line', 'secondary']));
  said(result, /no volume columns/);
  assert.ok(!result.notes.some(note => /draw markers/.test(note)), 'the lines keep having no markers');
}
// Open, high, low and close stay a stock chart, without a note.
{
  const result = await read(() => `<c:stockChart>${priced([['Open', [20, 30, 33]], ...prices])}<c:hiLowLines/><c:upDownBars/>${AX}</c:stockChart>${axes()}`);
  assert.equal(result.chart.type, 'stock');
  assert.deepEqual(result.notes, []);
}
// 2. Surface and contour.
for (const element of ['surfaceChart', 'surface3DChart']) {
  const result = await read(() => `<c:${element}>${ser('North', [1, 2, 3])}${ser('South', [4, 5, 6])}${AX}<c:axId val="9"/></c:${element}>${axes()}`);
  assert.equal(result.chart.type, 'line');
  assert.deepEqual(result.chart.data.rows, [['Mon', 1, 4], ['Tue', 2, 5], ['Wed', 3, 6]]);
  said(result, /no surface or contour chart/);
}
// 3. Smooth scatter lines stay lines; a scatter without lines stays one.
{
  const scatter = (style, options) => read(() => `<c:scatterChart><c:scatterStyle val="${style}"/>${xy('Y', [1, 2, 4], [3, 9, 5], options)}${AX}</c:scatterChart>${axes()}`);
  for (const [style, options] of [['smoothMarker', {smooth: 1}], ['smoothMarker', {paint: LINE, smooth: 1}], ['lineMarker', {smooth: 1}]]) {
    const result = await scatter(style, options);
    assert.match(result.chart.type, /^scatter-straight-lines/, `${style} ${JSON.stringify(options)}`);
    assert.deepEqual(result.chart.data.rows.map(row => row.slice(1)), [[1, 3], [2, 9], [4, 5]]);
    assert.deepEqual(result.chart.series, [{name: 'Y', curve: 'smooth'}]);
    assert.deepEqual(result.notes, []);
  }
  for (const [style, options] of [['smoothMarker', {paint: NO_LINE, smooth: 1}], ['lineMarker', {paint: NO_LINE, smooth: 0}]]) {
    const result = await scatter(style, options);
    assert.equal(result.chart.type, 'scatter');
    assert.deepEqual(result.notes, []);
  }
}
// 4. What changes or goes is said, once each, and every number stays.
const bars = (more = {}, scaling = '', rest = '') => `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/>${ser('A', [1, 10, 100], more)}${AX}</c:barChart>${axes(scaling)}${rest}`;
const line = (grouping, extra = '') => `<c:lineChart><c:grouping val="${grouping}"/>${ser('A', [1, 10, 100])}${extra}${AX}</c:lineChart>${axes()}`;
for (const [type, pattern, plot] of [
  ['pie', /second pie or bar/, () => `<c:ofPieChart><c:ofPieType val="bar"/>${ser('A', [1, 10, 100])}</c:ofPieChart>`],
  ['pie', /3-D pie/, () => `<c:pie3DChart>${ser('A', [1, 10, 100])}</c:pie3DChart>`],
  ['column', /3-D bar or column/, () => bars().replaceAll('barChart', 'bar3DChart')],
  ['column', /no data table/, () => bars({}, '', '<c:dTable><c:showKeys val="1"/></c:dTable>')],
  ['line-with-markers', /no drop lines/, () => line('standard', '<c:dropLines/>')],
  ['line-with-markers', /no high-low lines/, () => line('standard', '<c:hiLowLines/>')],
]) {
  const result = await read(plot);
  assert.equal(result.chart.type, type, String(pattern));
  assert.deepEqual(result.chart.data.rows.map(row => row[1]), [1, 10, 100]);
  said(result, pattern);
  assert.equal(result.notes.length, 1, `${pattern}: ${JSON.stringify(result.notes)}`);
}
for (const plot of [() => bars(), () => line('standard'), () => line('stacked')]) assert.deepEqual((await read(plot)).notes, [], 'an ordinary chart has no note');
// 5. A combination OPF cannot show names what is left out.
{
  const result = await read(() => `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/>${ser('A', [1, 2, 3])}${AX}</c:barChart><c:scatterChart><c:scatterStyle val="lineMarker"/>${xy('Y', [1, 2], [3, 4], {paint: LINE})}${AX2}</c:scatterChart>${axes()}`);
  assert.equal(result.chart.type, 'column');
  said(result, /1 series is not imported/);
}
// 6. A series whose numbers have a format keeps its look: the line without markers, the dash.
for (const format of [undefined, '0%']) {
  const series = [{name: 'Share', draw: 'line', axis: 'secondary', marker: 'none', stroke: {dash: 'dash'}}];
  const file = await toPptx({slides: [{title: 'Combo', chart: {type: 'combo', data: {columns: ['Day', 'Orders', format ? {name: 'Share', format} : 'Share'], rows: [['Mon', 4, 0.2], ['Tue', 6, 0.5]]}, series}}]}, {provenance: false});
  const {slides: [slide]} = await fromPptx(file), chart = slide.chart ?? slide.blocks.find(block => block.chart).chart;
  assert.equal(chart.series[0].marker, 'none', `no markers with format ${format}`);
  assert.ok(chart.series[0].stroke?.dash, `a dashed line with format ${format}`);
}
console.log('pptx foreign charts: every number kept, every change reported');
