// 0.38 chart types stock and sunburst in the PPTX export and import, on the public lookalike deck
// examples/technical/stock-and-sunburst.opf.json (invented data).
//
// Asserts the native constructs: c:stockChart with four unlined, unmarked series, then the group's data labels, hiLowLines (1 pt, muted),
// upDownBars (gap width 70, up bars in the `positive` named color and down bars in `negative`: a slot as a scheme color, the default engine green and red, as here, as literals) in CT_StockChart order; a
// chartex cx:series layoutId="sunburst" with one cx:lvl per ring (leaf first) and one colored cx:dataPt per segment. A stock chart
// takes no highlight (chart-option-adapted, in both engines). The round trip restores type, data, mapping and highlight from the data record,
// and a native-only file (no record) imports as the same types with the same columns.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unzipDrawn as unzipSync} from './helpers/drawn-colors.mjs';
import {toPptx, fromPptx} from '../dist/index.js';

const decoder = new TextDecoder();
const deck = JSON.parse(readFileSync(new URL('../../../examples/technical/stock-and-sunburst.opf.json', import.meta.url), 'utf8'));
const chartsOf = document => document.slides.flatMap(slide => [slide.chart, ...(slide.blocks ?? []).map(block => block.chart)]).filter(Boolean);
const source = chartsOf(deck);
assert.deepEqual(source.map(chart => chart.type), ['stock', 'stock', 'sunburst', 'sunburst'], 'fixture chart order');

const diagnostics = [];
const bytes = await toPptx(deck, {onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
const entries = unzipSync(bytes);
const part = name => decoder.decode(entries[name]);
const numbered = pattern => Object.keys(entries).filter(name => pattern.test(name)).sort((a, b) => Number(/(\d+)\.xml$/.exec(a)[1]) - Number(/(\d+)\.xml$/.exec(b)[1]));
const classic = numbered(/^ppt\/charts\/chart\d+\.xml$/).map(part);
const chartex = numbered(/^ppt\/charts\/chartEx\d+\.xml$/).map(part);
assert.equal(classic.length, 2, 'the two stock charts are classic chart parts');
assert.equal(chartex.length, 2, 'the two sunbursts are chartex parts');
const theme = part('ppt/theme/theme1.xml');
assert.ok(theme.includes('<a:accent4>') && theme.includes('<a:accent5>'), 'the theme has the accent slots the named colors point at');

// 1. Stock: the native construct.
for (const [index, xml] of classic.entries()) {
  const stock = xml.match(/<c:stockChart>([\s\S]*?)<\/c:stockChart>/)?.[1];
  assert.ok(stock, `stock ${index}: a c:stockChart`);
  assert.doesNotMatch(xml, /<c:lineChart>/, `stock ${index}: no line chart left`);
  const series = [...stock.matchAll(/<c:ser>([\s\S]*?)<\/c:ser>/g)].map(match => match[1]);
  assert.equal(series.length, 4, `stock ${index}: four series`);
  assert.deepEqual(series.map(ser => ser.match(/<c:v>([^<]*)<\/c:v>/)[1]), ['Open', 'High', 'Low', 'Close'], `stock ${index}: open, high, low and close in order`);
  for (const ser of series) {
    assert.match(ser, /<c:spPr><a:ln w="19050" cap="rnd"><a:noFill\/><a:round\/><\/a:ln>/, `stock ${index}: the series draws no line`);
    assert.match(ser, /<c:marker><c:symbol val="none"\/><\/c:marker>/, `stock ${index}: and no marker`);
    assert.doesNotMatch(ser, /<c:dPt>/, `stock ${index}: no per-point fills`);
  }
  // CT_StockChart: ser{3,4}, dLbls?, dropLines?, hiLowLines?, upDownBars?, axId{2}.
  const order = [...stock.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, '<c:ser/>').replace(/<c:(dLbls|hiLowLines|upDownBars)>[\s\S]*?<\/c:\1>/g, '<c:$1/>').matchAll(/<c:(\w+)\b/g)].map(match => match[1]);
  assert.deepEqual(order, ['ser', 'ser', 'ser', 'ser', 'dLbls', 'hiLowLines', 'upDownBars', 'axId', 'axId'], `stock ${index}: CT_StockChart order`);
  assert.match(stock, /<c:hiLowLines><c:spPr><a:ln w="19050"[^>]*><a:solidFill><a:schemeClr val="tx2"\/><\/a:solidFill>/, `stock ${index}: 1.5 pt high-low lines in the neutral color`);
  assert.match(stock, /<c:upDownBars><c:gapWidth val="70"\/><c:upBars><c:spPr><a:solidFill><a:srgbClr val="15803D"\/><\/a:solidFill><a:ln><a:noFill\/><\/a:ln>/, `stock ${index}: up bars in positive (the default engine green)`);
  assert.match(stock, /<c:downBars><c:spPr><a:solidFill><a:srgbClr val="B91C1C"\/><\/a:solidFill><a:ln><a:noFill\/><\/a:ln>/, `stock ${index}: down bars in negative (the default engine red)`);
  assert.doesNotMatch(xml, /<c:legend>/, `stock ${index}: no legend by default`);
}
// The example writes no stock highlight; one is dropped, with its up and down colors kept, and the export says so.
assert.deepEqual(diagnostics.filter(diagnostic => diagnostic.code === 'chart-option-adapted'), [], 'the example adapts nothing');
{
  const notes = [];
  const stock = deck.slides[0].blocks[0].chart;
  const highlighted = unzipSync(await toPptx({slides: [{title: 'Stock', chart: {...stock, highlight: {categories: [stock.data.rows[1][0]]}}}]}, {onDiagnostic: note => notes.push(note)}));
  const plain = unzipSync(await toPptx({slides: [{title: 'Stock', chart: stock}]}));
  const part = files => decoder.decode(files[Object.keys(files).find(name => /^ppt\/charts\/chart\d+\.xml$/.test(name))]);
  assert.equal(part(highlighted).replace(/<c:upDownBars>[\s\S]*$/, ''), part(plain).replace(/<c:upDownBars>[\s\S]*$/, ''), 'no period is muted');
  const adapted = notes.filter(note => note.code === 'chart-option-adapted');
  assert.deepEqual(adapted.map(note => [note.option, note.path]), [['highlight.categories', 'slides.0.chart.highlight.categories']]);
  assert.match(adapted[0].message, /stock chart's up and down bars have one color each/);
}

// 2. Sunburst: the chartex construct.
{
  const xml = chartex[0];
  assert.match(xml, /<cx:series layoutId="sunburst" uniqueId="\{[0-9A-F-]+\}">/, 'a sunburst series');
  const strDim = xml.match(/<cx:strDim type="cat">([\s\S]*?)<\/cx:strDim>/)[1];
  assert.equal(strDim.match(/<cx:f>([^<]*)<\/cx:f>/)[1], 'Sheet1!$A$2:$C$12', 'the category range spans the three ring columns');
  const levels = [...strDim.matchAll(/<cx:lvl ptCount="(\d+)">([\s\S]*?)<\/cx:lvl>/g)].map(([, count, body]) => [Number(count), [...body.matchAll(/<cx:pt idx="(\d+)">([^<]*)<\/cx:pt>/g)].map(([, idx, text]) => [Number(idx), text])]);
  assert.equal(levels.length, 3, 'one cx:lvl per ring');
  const [chartData] = chartsOf(deck).slice(2);
  const rows = chartData.data.rows;
  assert.deepEqual(levels[0][1], rows.flatMap((row, idx) => row[2] === null ? [] : [[idx, row[2]]]), 'the leaf level first, with no point for an empty cell');
  assert.deepEqual(levels[2][1], rows.map((row, idx) => [idx, row[0]]), 'the root level last');
  assert.ok(levels.every(([count]) => count === rows.length), 'every level counts every row');
  assert.match(xml, /<cx:numDim type="size"><cx:f>Sheet1!\$D\$2:\$D\$12<\/cx:f>/, 'the value column follows the ring columns');
  assert.match(xml, /<cx:tx><cx:txData><cx:f>Sheet1!\$D\$1<\/cx:f><cx:v>Sales<\/cx:v><\/cx:txData><\/cx:tx>/, 'the series name from the value heading');
  const points = [...xml.matchAll(/<cx:dataPt idx="(\d+)"><cx:spPr><a:solidFill><a:srgbClr val="([0-9A-F]{6})"\/><\/a:solidFill><a:ln w="12700"><a:solidFill>[\s\S]*?<\/a:solidFill><\/a:ln><\/cx:spPr><\/cx:dataPt>/g)].map(([, idx, color]) => [Number(idx), color]);
  // 3 channels, 7 departments (Decor has no product) and 10 products: one colored point per segment, each with the 1 pt separator.
  assert.equal(points.length, 20, `one data point per segment (${points.length})`);
  assert.deepEqual(points.map(([idx]) => idx), Array.from({length: 20}, (_, idx) => idx), 'one contiguous index for each plotted segment');
  assert.match(xml, /<cx:dataLabels pos="ctr">[\s\S]*?<cx:visibility seriesName="0" categoryName="1" value="0"\/>/, 'category-name labels at the center of each segment');
  // The highlighted sunburst: the named product's segments are the accent, every other segment the same muted color.
  const highlighted = chartex[1];
  const fills = [...highlighted.matchAll(/<cx:dataPt idx="\d+"><cx:spPr><a:solidFill>(<a:(?:srgbClr|schemeClr) val="\w+"\/?>)/g)].map(([, color]) => color);
  const counts = fills.reduce((all, color) => ({...all, [color]: (all[color] ?? 0) + 1}), {});
  assert.deepEqual(Object.values(counts).sort((a, b) => a - b), [3, 8], `three Plates segments stand out, eight are muted (${JSON.stringify(counts)})`);
  // With the parent first, Plates is North's third, South's second and West's first child.
  const accentPoints = xml => [...xml.matchAll(/<cx:dataPt idx="(\d+)"><cx:spPr><a:solidFill><a:schemeClr val="accent1"/g)].map(match => Number(match[1]));
  assert.deepEqual(accentPoints(highlighted), [3, 6, 9], 'Plates in every region, not a parent or a sibling');
  const labels = [...highlighted.matchAll(/<cx:dataLabel idx="(\d+)">[\s\S]*?<a:solidFill><a:srgbClr val="(\w+)"/g)];
  // opf#1733: the labels that fit their segments are written and the others hidden, one of the two for every point.
  const hidden = [...highlighted.matchAll(/<cx:dataLabelHidden idx="(\d+)"\/>/g)].map(match => Number(match[1]));
  assert.deepEqual([...labels.map(match => Number(match[1])), ...hidden].sort((a, b) => a - b), Array.from({length: 11}, (_, idx) => idx));
  assert.deepEqual(hidden, [], 'every label of this chart fits');
  assert.ok(labels.some(match => [3, 6, 9].includes(Number(match[1]))) && labels.every(match => (match[2] === 'FFFFFF') === [3, 6, 9].includes(Number(match[1]))), 'white on the accent, dark on the muted color');

  assert.match(xml, /<\/cx:dataLabel><cx:dataLabelHidden/, 'in the chart with three rings the labels that do not fit are hidden, after the written ones');

  // A short branch, a repeated leaf and an intervening branch all change the point numbering.
  const varied = structuredClone(deck);
  chartsOf(varied)[3].data.rows = [
    ['North', 'A', 'Mugs', 5], ['North', 'B', 'Plates', 3], ['North', 'C', 'Plates', 4],
    ['West', 'D', null, 2], ['North', 'E', 'Plates', 1],
  ];
  const variedXml = decoder.decode(unzipSync(await toPptx(varied))['ppt/charts/chartEx2.xml']);
  assert.deepEqual(accentPoints(variedXml), [2, 3, 6], 'restart the parent after West and number duplicate leaves separately');

  // A subtotal reuses the active parent. Repeated rows without an outer label share that parent too.
  const sparse = chartsOf(varied)[3];
  sparse.data.rows = [
    ['North', 'A', 'Mugs', 5], ['North', 'B', null, 3], ['North', 'C', 'Plates', 4],
    ['West', 'D', null, 2], ['West', 'E', null, 5], [null, 'F', 'Orphan', 19], ['South', 'G', 'Plates', 1],
  ];
  const sparseBytes = await toPptx(varied);
  const sparseXml = decoder.decode(unzipSync(sparseBytes)['ppt/charts/chartEx2.xml']);
  assert.deepEqual(accentPoints(sparseXml), [2, 5], 'a shortened path is not another outer segment');
  assert.doesNotMatch(sparseXml, /<cx:pt idx="5">/, 'a row without a root has no plotted name or weight');
  assert.deepEqual(chartsOf(await fromPptx(sparseBytes))[3].data, sparse.data, 'the record retains every authored cell, even in an unplotted row');
}

// 3. Round trip from the data record: the authored charts come back exactly.
const imported = chartsOf(await fromPptx(bytes));
assert.deepEqual(imported.map(chart => chart.type), source.map(chart => chart.type), 'types survive');
for (const [index, chart] of source.entries()) {
  assert.deepEqual(imported[index].data, chart.data, `chart ${index}: data`);
  assert.deepEqual(imported[index].mapping, chart.mapping, `chart ${index}: mapping`);
  assert.deepEqual(imported[index].highlight, chart.highlight, `chart ${index}: highlight`);
  assert.equal(imported[index].alt, chart.alt, `chart ${index}: alt text`);
  assert.equal(imported[index].legend, chart.legend, `chart ${index}: no legend comes back`);
}

// 4. A native-only file (no data record): c:stockChart is a stock chart with its four columns, and the sunburst comes back with its rings
// as the category column and the level columns, named from the workbook headings.
const native = chartsOf(await fromPptx(await toPptx(deck, {provenance: false})));
assert.deepEqual(native.map(chart => chart.type), ['stock', 'stock', 'sunburst', 'sunburst'], 'native types');
assert.deepEqual(native[0].data.columns.map(column => typeof column === 'string' ? column : column.name), ['Week', 'Open', 'High', 'Low', 'Close'], 'stock: the period and its four value columns');
assert.deepEqual(native[0].data.rows, source[0].data.rows, 'stock: the values');
assert.deepEqual(native[1].data.columns.map(column => typeof column === 'string' ? column : column.name), ['Week', 'Open', 'High', 'Low', 'Close'], 'stock with mapping: the four plotted columns, in order');
assert.deepEqual(native[2].data.columns.map(column => typeof column === 'string' ? column : column.name), ['Channel', 'Department', 'Product', 'Sales'], 'sunburst: the rings and the value');
assert.deepEqual(native[2].data.rows, source[2].data.rows, 'sunburst: the cells, an empty product as null');
assert.deepEqual(native[3].data.columns.map(column => typeof column === 'string' ? column : column.name), ['Region', 'Product', 'Units sold'], 'mapped sunburst: the category, the mapped level and the value');

console.log('Stock and sunburst export passed: c:stockChart (four unlined series, hiLowLines, upDownBars in the positive and negative named colors in CT_StockChart order, no highlight), chartex sunburst (levels leaf first, per-segment colors with separators, highlight), and both round trips.');
