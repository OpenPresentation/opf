// FF-22: every classic chart type the core catalog keeps exports the exact
// native construct and imports back to the
// same id; any other id is rejected (chart.type is a schema enum).
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {CHART_TYPES as CORE_CHART_TYPES} from '@openpresentation/opf/composition';
import {catalogDisplay} from '@openpresentation/gallery';
import {toPptx, fromPptx} from '../dist/index.js';
import {CHART_TYPES, CHARTEX_FALLBACK, resolveChartType} from '../dist/chart-types.js';

// OPF 0.15: chart types are an engine vocabulary (core CHART_TYPES); their catalog records (Open XML and renderer mappings)
// are gallery display metadata in the opt-in snapshot's catalogDisplay.chartTypes.
const chartTypeRecords = Array.isArray(catalogDisplay.chartTypes) ? catalogDisplay.chartTypes : Object.entries(catalogDisplay.chartTypes).map(([id, record]) => ({id, ...record}));

const decoder = new TextDecoder();
const categoryData = {columns: ['Quarter', 'North', 'South', 'West'], rows: [['Q1', 4, 3, 2], ['Q2', 5, 2, 3], ['Q3', 6, 4, 1]]};
const scatterData = {columns: ['Point', 'Spend', 'Revenue', 'Margin'], rows: [['a', 1, 10, 3], ['b', 2, 14, 4], ['c', 4, 19, 6]]};
// LH-60: a pie or doughnut of several series is drawn as nested rings (test/chart-fallbacks.mjs); the construct table checks one series.
const singleSeries = {columns: categoryData.columns.slice(0, 2), rows: categoryData.rows.map((row) => row.slice(0, 2))};
// 0.38: a stock chart plots exactly four value columns: open, high, low and close.
const stockData = {columns: ['Week', 'Open', 'High', 'Low', 'Close'], rows: [['W1', 20, 24, 18, 23], ['W2', 23, 25, 19, 20], ['W3', 20, 27, 19, 26]]};
const dataFor = (id) => (id === 'stock' ? stockData : CHART_TYPES[id].family === 'xy' ? scatterData : CHART_TYPES[id].family === 'circular' ? singleSeries : categoryData);

async function exportChart(type, data) {
  const bytes = await toPptx({slides: [{title: type, chart: {type, data}}]});
  const entries = unzipSync(bytes);
  const xml = decoder.decode(entries['ppt/charts/chart1.xml']);
  const imported = (await fromPptx(bytes)).slides[0];
  const chart = imported.chart ?? imported.blocks?.find((block) => block.chart)?.chart;
  return {xml, chart};
}

function construct(xml) {
  const plot = xml.match(/<c:plotArea>([\s\S]*)<\/c:plotArea>/)[1];
  const element = plot.match(/<c:(\w+Chart)>/)[1];
  const body = plot.match(new RegExp(`<c:${element}>([\\s\\S]*?)</c:${element}>`))[1];
  const val = (name) => body.match(new RegExp(`<c:${name} val="([^"]*)"/>`))?.[1];
  const series = [...body.matchAll(/<c:ser>([\s\S]*?)<\/c:ser>/g)].map((m) => m[1]);
  return {
    element,
    body,
    barDir: val('barDir'),
    grouping: val('grouping'),
    overlap: val('overlap'),
    radarStyle: val('radarStyle'),
    series,
    symbols: series.map((ser) => ser.match(/<c:marker>\s*<c:symbol val="([^"]*)"/)?.[1]),
    valFormat: plot.match(/<c:valAx>[\s\S]*?<c:numFmt formatCode="([^"]*)"/)?.[1],
  };
}

const expected = {
  column: {element: 'barChart', barDir: 'col', grouping: 'clustered'},
  'stacked-column': {element: 'barChart', barDir: 'col', grouping: 'stacked', overlap: '100'},
  '100pct-stacked-column': {element: 'barChart', barDir: 'col', grouping: 'percentStacked', overlap: '100', valFormat: '0%'},
  bar: {element: 'barChart', barDir: 'bar', grouping: 'clustered'},
  'stacked-bar': {element: 'barChart', barDir: 'bar', grouping: 'stacked', overlap: '100'},
  '100pct-stacked-bar': {element: 'barChart', barDir: 'bar', grouping: 'percentStacked', overlap: '100', valFormat: '0%'},
  line: {element: 'lineChart', grouping: 'standard', symbol: 'none'},
  'line-with-markers': {element: 'lineChart', grouping: 'standard', symbol: 'circle'},
  'stacked-line': {element: 'lineChart', grouping: 'stacked', symbol: 'none'},
  'stacked-line-with-markers': {element: 'lineChart', grouping: 'stacked', symbol: 'circle'},
  '100pct-stacked-line': {element: 'lineChart', grouping: 'percentStacked', symbol: 'none', valFormat: '0%'},
  '100pct-stacked-line-with-markers': {element: 'lineChart', grouping: 'percentStacked', symbol: 'circle', valFormat: '0%'},
  area: {element: 'areaChart', grouping: 'standard'},
  'stacked-area': {element: 'areaChart', grouping: 'stacked'},
  '100pct-stacked-area': {element: 'areaChart', grouping: 'percentStacked', valFormat: '0%'},
  pie: {element: 'pieChart', seriesCount: 1},
  doughnut: {element: 'doughnutChart', seriesCount: 1},
  scatter: {element: 'scatterChart', seriesCount: 2, symbol: 'circle'},
  // 0.38: the connected scatter (c:scatterStyle lineMarker, a visible series line) and the bubble chart (mapping.size defaults to the last column).
  'scatter-straight-lines': {element: 'scatterChart', seriesCount: 2, symbol: 'none'},
  'scatter-straight-lines-with-markers': {element: 'scatterChart', seriesCount: 2, symbol: 'circle'},
  bubble: {element: 'bubbleChart', seriesCount: 1},
  // 0.38: a stock chart is four unlined, unmarked line series in a c:stockChart (high-low lines and up/down bars draw the candles).
  stock: {element: 'stockChart', seriesCount: 4, symbol: 'none'},
  radar: {element: 'radarChart', radarStyle: 'standard', symbol: 'none'},
  'radar-with-markers': {element: 'radarChart', radarStyle: 'marker', symbol: 'circle'},
  'filled-radar': {element: 'radarChart', radarStyle: 'filled'},
};

// The combo chart (FA-15) and the bullet chart (FR-07) are mixed compositions with their own tests (test/combo-charts.mjs, test/fr-07-bands-bullet.mjs), and so have the pictogram and radial bar charts (OPF 0.40, test/chart-pictogram.mjs, test/chart-radial.mjs).
const classic = Object.keys(CHART_TYPES).filter((id) => CHART_TYPES[id].family !== 'chartex' && CHART_TYPES[id].family !== 'combo' && !CHART_TYPES[id].bullet && !CHART_TYPES[id].pictogram && !CHART_TYPES[id].radial);
assert.deepEqual(classic.sort(), Object.keys(expected).sort(), 'every classic kept chart type has an expectation');

let checked = 0;
for (const [id, want] of Object.entries(expected)) {
  const data = dataFor(id);
  const {xml, chart} = await exportChart(id, data);
  const got = construct(xml);
  for (const key of ['element', 'barDir', 'grouping', 'overlap', 'radarStyle', 'valFormat']) {
    if (want[key] !== undefined) assert.equal(got[key], want[key], `${id}: ${key}`);
  }
  if (want.seriesCount !== undefined) assert.equal(got.series.length, want.seriesCount, `${id}: series count`);
  if (want.symbol !== undefined) assert.ok(got.symbols.every((symbol) => symbol === want.symbol), `${id}: marker symbols ${got.symbols}`);
  if (got.element === 'lineChart' || got.element === 'areaChart') {
    assert.ok(got.body.startsWith(`<c:grouping val="${want.grouping}"/>`), `${id}: grouping is the first child (CT_${got.element})`);
    assert.doesNotMatch(got.body, /<c:invertIfNegative/, `${id}: invertIfNegative belongs to bar series only`);
  }
  assert.equal(chart.type, id, `${id}: imports back to the same chart type id`);
  if (id === 'pie' || id === 'doughnut') assert.deepEqual(chart.data, {columns: data.columns.slice(0, 2), rows: data.rows.map((row) => row.slice(0, 2))});
  else if (id === 'scatter') assert.deepEqual(chart.data.rows.map((row) => row.slice(1)), data.rows.map((row) => row.slice(1)), 'scatter X/Y values round-trip');
  else assert.deepEqual(chart.data, data, `${id}: data round-trips`);
  checked++;
}

// OPF 0.15: chart.type is a schema enum (core CHART_TYPES). The retired ids (deprecated aliases, the -3x spellings) and any
// other id are no chart type: the table does not resolve them and export rejects the document at validation.
for (const id of ['stacked-column-3x', 'clustered-column', 'sparkline', 'dot-plot', 'australia', 'treemap-2x', 'custom-kpi', 'donut']) {
  assert.deepEqual(resolveChartType(id), {id: null, spec: undefined}, `${id} is not a chart type`);
  await assert.rejects(exportChart(id, categoryData), {code: 'invalid-opf'}, `${id}: export rejects it`);
  checked++;
}
assert.deepEqual(Object.keys(CHART_TYPES).sort(), [...CORE_CHART_TYPES].sort(), 'the table covers exactly core CHART_TYPES');

// The table agrees with the core catalog (@openpresentation/opf chartTypeRecords): the same ids and the catalog's Open XML construct for every classic kept id, both in the table and in the exported part.
const records = new Map(chartTypeRecords.map((record) => [record.id, record]));
const keptRecords = chartTypeRecords;
assert.deepEqual(chartTypeRecords.filter((record) => record.deprecation), [], 'the bundled catalog holds no deprecated record');
assert.deepEqual(Object.keys(CHART_TYPES).sort(), keptRecords.map((record) => record.id).sort(), 'ids match the catalog');
assert.deepEqual(Object.keys(CHART_TYPES).sort(), [...CORE_CHART_TYPES].sort(), 'ids match core\'s chart.type vocabulary');
const nativeElement = {bar: 'barChart', line: 'lineChart', area: 'areaChart', pie: 'pieChart', doughnut: 'doughnutChart', scatter: 'scatterChart', radar: 'radarChart'};
for (const record of keptRecords) {
  const spec = CHART_TYPES[record.id];
  const openxml = record.mappings.openxml;
  assert.equal(spec.family === 'chartex', openxml.composition === 'extension', `${record.id}: chartex family is the catalog's extension composition`);
  if (spec.family === 'chartex') continue;
  if (spec.bullet) {
    // Bands (stacked bars), the measure (clustered bars) and the target (a scatter), exported in test/fr-07-bands-bullet.mjs.
    assert.equal(openxml.composition, 'mixed', record.id);
    assert.deepEqual(openxml.series.map((entry) => entry.element), ['barChart', 'barChart', 'scatterChart'], record.id);
    assert.equal(spec.barDir, openxml.barDir, `${record.id}: barDir`);
    assert.equal(spec.grouping, openxml.grouping, `${record.id}: grouping`);
    checked++;
    continue;
  }
  if (spec.radial) {
    // Generated as bars and written as rings, exported in test/chart-radial.mjs.
    assert.deepEqual([openxml.composition, openxml.element], ['single', 'doughnutChart'], record.id);
    checked++;
    continue;
  }
  if (spec.family === 'combo') {
    // A mixed composition: a clustered column barChart and a lineChart with markers, both exported (test/combo-charts.mjs).
    assert.equal(openxml.composition, 'mixed', record.id);
    assert.deepEqual(openxml.series.map((entry) => entry.element), ['barChart', 'lineChart'], record.id);
    assert.equal(spec.barDir, openxml.barDir, `${record.id}: barDir`);
    assert.equal(spec.grouping, openxml.grouping, `${record.id}: grouping`);
    assert.equal(spec.markers, openxml.series[1].marker === true, `${record.id}: line markers`);
    const {xml} = await exportChart(record.id, dataFor(record.id));
    assert.match(xml, /<c:barChart><c:barDir val="col"\/><c:grouping val="clustered"\/>/, `${record.id}: exported column group`);
    assert.match(xml, /<c:lineChart><c:grouping val="standard"\/>/, `${record.id}: exported line group`);
    checked++;
    continue;
  }
  assert.equal(openxml.composition, 'single', record.id);
  // 0.38: a bubble chart is an XY chart (spec.pptx scatter) written as c:bubbleChart.
  assert.equal(spec.bubble ? 'bubbleChart' : spec.stock ? 'stockChart' : nativeElement[spec.pptx], openxml.element, `${record.id}: chart element`);
  if (spec.pptx === 'bar') assert.equal(spec.barDir, openxml.barDir, `${record.id}: barDir`);
  else assert.equal(openxml.barDir, undefined, `${record.id}: only bar charts have barDir`);
  if (spec.family === 'category' && spec.pptx !== 'radar') assert.equal(spec.grouping, openxml.grouping ?? 'standard', `${record.id}: grouping (an absent catalog grouping is standard)`);
  else assert.equal(openxml.grouping, undefined, `${record.id}: no grouping`);
  assert.equal(spec.radarStyle, openxml.radarStyle, `${record.id}: radarStyle`);
  assert.equal(spec.family === 'xy' && !spec.bubble ? (spec.lines ? 'lineMarker' : 'marker') : undefined, openxml.scatterStyle, `${record.id}: scatterStyle`);
  if (spec.lines) assert.equal(spec.markers, openxml.marker === true, `${record.id}: connected scatter markers`);
  if (spec.pptx === 'line') assert.equal(spec.markers, openxml.marker === true, `${record.id}: marker`);
  if (spec.pptx === 'radar') assert.equal(spec.markers, openxml.radarStyle === 'marker', `${record.id}: radar markers`);
  // The exported part states the same construct.
  const {xml} = await exportChart(record.id, dataFor(record.id));
  const got = construct(xml);
  assert.equal(got.element, openxml.element, `${record.id}: exported element`);
  assert.equal(got.barDir, openxml.barDir, `${record.id}: exported barDir`);
  // CT_StockChart has no grouping.
  if (spec.pptx !== 'radar' && spec.family === 'category' && !spec.stock) assert.equal(got.grouping, openxml.grouping ?? 'standard', `${record.id}: exported grouping`);
  assert.equal(got.radarStyle, openxml.radarStyle, `${record.id}: exported radarStyle`);
  assert.equal(xml.match(/<c:scatterStyle val="([^"]*)"\/>/)?.[1], openxml.scatterStyle, `${record.id}: exported scatterStyle`);
  if (spec.pptx === 'scatter' && !spec.lines) assert.ok(got.series.every((ser) => /<c:spPr>[\s\S]*?<a:ln[^>]*>\s*<a:noFill\/>/.test(ser)), 'scatter markers are drawn without a connecting line');
  if (spec.lines) assert.ok(got.series.every((ser) => /<c:spPr><a:solidFill>[\s\S]*?<\/a:solidFill><a:ln w="25400" cap="rnd"><a:solidFill>/.test(ser)), `${record.id}: the points are joined by a 2 pt line`);
  if (spec.stock) assert.match(xml, /<\/c:ser><c:dLbls>[\s\S]*?<\/c:dLbls><c:hiLowLines><c:spPr><a:ln w="19050"[^>]*>[\s\S]*?<\/c:hiLowLines><c:upDownBars><c:gapWidth val="70"\/><c:upBars>[\s\S]*?<\/c:upBars><c:downBars>[\s\S]*?<\/c:downBars><\/c:upDownBars><c:axId /, `${record.id}: the candles in CT_StockChart order`);
  if (spec.bubble) assert.match(xml, /<c:bubbleScale val="\d+"\/><c:showNegBubbles val="0"\/><c:sizeRepresents val="area"\/><c:axId /, `${record.id}: the chart designer's bubble scale`);
  if (spec.pptx === 'line' || spec.pptx === 'radar') {
    const expectMarkers = openxml.marker === true || openxml.radarStyle === 'marker';
    assert.ok(got.symbols.every((symbol) => (symbol !== 'none') === expectMarkers), `${record.id}: exported marker symbols ${got.symbols}`);
  }
  checked++;
}

// No silent loss: a pie or doughnut of several series is a doughnut of nested rings (LH-60) and a chartex type is written as a
// clustered column chart; both say so.
async function diagnosticsFor(type, data) {
  const diagnostics = [];
  const bytes = await toPptx({slides: [{title: type, chart: {type, data}}]}, {onDiagnostic: (diagnostic) => diagnostics.push(diagnostic)});
  const entries = unzipSync(bytes);
  return {diagnostics: diagnostics.filter((diagnostic) => diagnostic.code === 'chart-data-adapted'), xml: entries['ppt/charts/chart1.xml'] && decoder.decode(entries['ppt/charts/chart1.xml']), chartex: Object.hasOwn(entries, 'ppt/charts/chartEx1.xml'),
    slide: decoder.decode(entries['ppt/slides/slide1.xml'])};
}
for (const type of ['pie', 'doughnut']) {
  const {diagnostics, xml} = await diagnosticsFor(type, categoryData);
  assert.deepEqual(diagnostics.map((diagnostic) => [diagnostic.adaptation, diagnostic.path]), [['chart-fallback', 'slides.0.chart']], type);
  assert.match(diagnostics[0].message, /nested-rings fallback/, type);
  assert.equal(construct(xml).element, 'doughnutChart', `${type}: a doughnut`);
  assert.equal(construct(xml).series.length, 3, `${type}: one ring per series`);
  const single = await diagnosticsFor(type, {columns: ['Quarter', 'North'], rows: [['Q1', 4], ['Q2', 5]]});
  assert.deepEqual(single.diagnostics, [], `${type}: one series is unchanged and silent`);
  checked++;
}
// By default ('auto') a confirmed chartex type is written natively (test/chartex.mjs) and no fallback is reported. RR-105: its mc:Fallback is
// a picture of the preview and no classic part is written. The unconfirmed map keeps the clustered column chart and reports it.
const chartexTypes = Object.keys(CHART_TYPES).filter((id) => CHART_TYPES[id].family === 'chartex');
for (const type of chartexTypes) {
  // LH-60: the map plots places (over quarters it is drawn as columns), and a box-and-whisker category holds several values.
  // 0.38: provinces, since countries and US states are drawn as the bundled map and written as shapes (test/chart-map.mjs).
  const single = {columns: categoryData.columns.slice(0, 2), rows: categoryData.rows.map((row, index) => [type === 'world' ? ['Ontario', 'Quebec', 'Alberta'][index] : row[0], row[1]])};
  const {diagnostics, xml, chartex, slide} = await diagnosticsFor(type, type === 'box-and-whisker' ? {...categoryData, rows: [...categoryData.rows, ...categoryData.rows]} : single);
  const unconfirmed = Boolean(resolveChartType(type).spec.unconfirmed);
  assert.deepEqual(diagnostics.map((diagnostic) => diagnostic.adaptation), unconfirmed ? ['chartex-fallback'] : [], `${type}: ${unconfirmed ? 'fallback reported' : 'no adaptation for its own data shape'}`);
  if (unconfirmed) assert.match(diagnostics[0].message, /not yet accepted natively.*chartex: 'native'/, type);
  assert.equal(chartex, !unconfirmed, `${type}: a chartEx part is written exactly for confirmed constructs`);
  if (chartex) {
    assert.equal(xml, undefined, `${type}: no classic part`);
    assert.match(slide, /<mc:Fallback><p:pic>[\s\S]*<asvg:svgBlip\b[\s\S]*<\/p:pic><\/mc:Fallback>/, `${type}: the fallback is the preview's picture`);
  } else {
    const got = construct(xml);
    assert.deepEqual([got.element, got.barDir, got.grouping], ['barChart', 'col', 'clustered'], `${type}: the classic part is a clustered column chart`);
  }
  assert.equal(CHARTEX_FALLBACK, CHART_TYPES.column);
  checked++;
}
assert.deepEqual(chartexTypes.filter((id) => CHART_TYPES[id].unconfirmed), ['world'], 'only the map is unconfirmed natively');
// A single-series chartex construct given several series keeps the first and says so, like a pie (the map's fallback keeps every series).
for (const type of ['treemap', 'waterfall', 'funnel', 'histogram']) {
  const {diagnostics} = await diagnosticsFor(type, categoryData);
  assert.deepEqual(diagnostics.map((diagnostic) => [diagnostic.adaptation, diagnostic.path]), [['series-dropped', 'slides.0.chart']], type);
}
// LH-175: a Pareto chart of several series is core's pareto-as-columns fallback: clustered columns of every series, as the preview draws.
{
  const {diagnostics, xml, chartex} = await diagnosticsFor('pareto', categoryData);
  assert.deepEqual(diagnostics.map((diagnostic) => [diagnostic.adaptation, diagnostic.path]), [['chart-fallback', 'slides.0.chart']]);
  assert.equal(chartex, false);
  assert.equal(construct(xml).series.length, categoryData.columns.length - 1, 'Pareto fallback preserves every value series');
}
// Classic ids report nothing.
for (const type of classic) {
  if (['pie', 'doughnut'].includes(type)) continue;
  const {diagnostics} = await diagnosticsFor(type, dataFor(type in CHART_TYPES ? type : 'column'));
  assert.deepEqual(diagnostics, [], `${type}: no adaptation`);
}

console.log(`Chart types passed: ${checked} exports (${Object.keys(expected).length} classic chart types, rejected retired ids) with exact constructs and same-id reimport.`);
