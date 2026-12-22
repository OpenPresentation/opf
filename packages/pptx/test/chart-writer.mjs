// OPF's own column, bar, line, area and combined chart writer (src/chart-writer.js, src/chart-workbook-writer.js) against the vendored fork: every deck below
// is exported with both and the two files are byte-identical. scripts/compare-chart-writer.mjs does the same over the example decks.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {toPptx} from '../dist/index.js';
import {CHART_WRITER, chartWriterPlan} from '../dist/chart-writer.js';
import {chartWorkbookParts, columnName} from '../dist/chart-workbook-writer.js';
import {compareChartWriters, packageDifferences} from '../scripts/compare-chart-writer.mjs';

const columns = ['Quarter', 'North', 'South & "East"'];
const rows = [['Q1', 5, 2.5], ['Q2 <late>', 0, -3], ['Q3', null, 4], ['Q4', -1.25, 0], ["Q5's", 'n/a', 1234567]];
const data = {columns, rows};
const deck = (chart, extra = {}) => ({name: 'Chart writer', ...extra, slides: [{title: 'Chart', chart}]});
const many = {columns: ['K', ...Array.from({length: 30}, (_, index) => `Series ${index + 1}`)], rows: [['a', ...Array(30).fill(1)], ['b', ...Array(30).fill(2)]]};

// Each deck, and whether OPF writes its chart.
const covered = {
  'blank, zero and negative values': deck({type: 'column', data}),
  'one series': deck({type: 'column', data: {columns: columns.slice(0, 2), rows: rows.map(row => row.slice(0, 2))}}),
  'negative values only': deck({type: 'column', data: {columns: ['K', 'V'], rows: [['a', -1], ['b', -8]]}}),
  'one category': deck({type: 'column', data: {columns: ['K', 'V'], rows: [['a', 3]]}}),
  'thirty series': deck({type: 'column', data: many}),
  'horizontal bars': deck({type: 'bar', data}),
  'colors by category': deck({type: 'column', colorBy: 'category', data: {columns: ['K', 'V'], rows: [['a', 1], ['b', -2], ['c', 3]]}}),
  'authored colors': deck({type: 'column', colors: ['#112233', 'accent3'], data}),
  'titles, legend and labels': deck({type: 'column', axisTitles: {category: 'Quarter', value: 'USD "m"'}, legend: 'right', dataLabels: 'all', data}),
  'legend at the bottom': deck({type: 'column', legend: 'bottom', data}),
  'highlight': deck({type: 'column', highlight: {categories: ['Q3']}, data}),
  'number formats': deck({type: 'column', data: {columns: ['K', {name: 'Share', format: '0.0%'}], rows: [['a', 0.25], ['b', 0]]}}),
  'right to left': deck({type: 'column', data}, {language: 'ar'}),
  'horizontal, right to left': deck({type: 'bar', data}, {language: 'he'}),
  'dark variant': deck({type: 'column', data}, {design: {variant: 'dark1'}}),
};
for (const type of ['line', 'line-with-markers', 'area']) Object.assign(covered, {
  [`${type}: blank, zero and negative values`]: deck({type, data}),
  [`${type}: one series`]: deck({type, data: {columns: columns.slice(0, 2), rows: rows.map(row => row.slice(0, 2))}}),
  [`${type}: legend, titles and labels`]: deck({type, axisTitles: {category: 'Quarter', value: 'USD "m"'}, legend: 'right', dataLabels: 'all', data}),
  [`${type}: right to left`]: deck({type, data}, {language: 'ar'}),
});
// Several chart types in one chart, on one pair of axes or two.
const plain = {columns: ['Month', 'North', 'South'], rows: [['Jan', 92, 88], ['Feb', 96, 91], ['Mar', null, 95], ['Apr', 98, 97]]};
const target = {value: 95, label: 'Target 95', stroke: {color: 'accent2', width: 2, dash: 'dash'}};
const bands = [{to: 90, label: 'Low', color: 'accent3'}, {to: 100, label: 'High'}];
const combo = {type: 'combo', data: plain, lineSeries: ['South']};
Object.assign(covered, {
  'combo, one value axis': deck(combo),
  'combo, two value axes': deck({...combo, secondaryAxis: ['South'], legend: 'top', dataLabels: 'all', axisTitles: {category: 'Month', value: 'Units', secondary: 'Share & "more"'}}),
  'combo, right to left': deck({...combo, secondaryAxis: ['South']}, {language: 'ar'}),
  'pareto': deck({type: 'pareto', data: {columns: ['Cause', 'Count'], rows: [['a', 40], ['b', 25], ['c', 5]]}}),
  'column with a reference line': deck({type: 'column', data: plain, referenceLines: [target]}),
  'bar with a reference line': deck({type: 'bar', data: plain, referenceLines: [target]}),
  'line with two reference lines': deck({type: 'line', data: plain, referenceLines: [target, {value: 90, label: 'Floor'}]}),
  'area with a reference line': deck({type: 'area', data: plain, referenceLines: [target]}),
  'column with bands': deck({type: 'column', data: plain, bands}),
  'bar with bands': deck({type: 'bar', data: plain, bands}),
  'line with bands and a reference line': deck({type: 'line', data: plain, bands, referenceLines: [target]}),
});
for (const type of ['stacked-column', '100pct-stacked-column', 'stacked-bar', '100pct-stacked-bar', 'stacked-line', 'stacked-line-with-markers', 'stacked-area', '100pct-stacked-area']) covered[type] = deck({type, data: {columns, rows: rows.map(([key], index) => [key, index, index + 2])}});

for (const [name, presentation] of Object.entries(covered)) {
  const {charts, differences} = await compareChartWriters(presentation);
  assert.deepEqual(charts, [{chart: 'OPF chart 1', covered: true}], `${name}: OPF writes the chart`);
  assert.deepEqual(differences, [], `${name}: the file is the fork's, byte for byte`);
}

// What is not covered stays with the fork, whole, and says why.
for (const [type, reason] of [['pie', 'chart type pie'], ['radar', 'chart type radar'], ['scatter', 'chart type scatter']]) {
  const {charts} = await compareChartWriters(deck({type, data: {columns: ['K', 'V'], rows: [['1', 1], ['2', 2]]}}));
  assert.deepEqual(charts, [{chart: 'OPF chart 1', covered: false, reason}], type);
}
const series = () => [{name: 'V', labels: ['a', 'b'], values: [1, 2]}];
const options = {barDir: 'col', barGapWidthPct: 150, chartColors: ['112233']};
assert.ok(chartWriterPlan('bar', series(), options).plan);
assert.ok(chartWriterPlan('bar', series(), {...options, shadow: undefined}).plan, 'an option that is not set does not count');
for (const [change, reason] of [[{shadow: {}}, 'option shadow'], [{chartColors: ['accent1']}, 'value of option chartColors'], [{showValue: true}, 'value of option showValue'], [{barGrouping: 'other'}, 'value of option barGrouping'], [{barGrouping: 'standard'}, 'bar options of another chart type'], [{barGapWidthPct: undefined}, 'missing options']]) {
  assert.deepEqual(chartWriterPlan('bar', series(), {...options, ...change}), {reason});
}
assert.deepEqual(chartWriterPlan('line', [...series(), ...series(), ...series()], {chartColors: ['112233', '445566']}), {reason: 'more line series than colors'});
assert.deepEqual(chartWriterPlan('area', series(), options).plan?.groups[0].type, 'area');
assert.deepEqual(chartWriterPlan('area', series(), {...options, barDir: 'bar'}), {reason: 'bar options of another chart type'});
assert.deepEqual(chartWriterPlan('bar', [], options), {reason: 'no series'});
assert.deepEqual(chartWriterPlan('bar', [{...series()[0], errorrate: [1]}], options), {reason: 'series errorrate'});
assert.deepEqual(chartWriterPlan('bar', [{...series()[0], labels: [['a', 'b'], ['x', '']]}], options), {reason: 'several category levels'});
{
  const shared = {chartColors: ['112233', '445566']}, bar = {type: 'bar', data: series()}, line = {type: 'line', data: series()}, second = {secondaryValAxis: true, secondaryCatAxis: true};
  const reason = (types, change = {}) => chartWriterPlan(types, {...shared, ...change}, undefined).reason;
  assert.equal(reason([bar, line]), undefined);
  assert.equal(reason([bar, {...line, options: second}], {valAxes: [{}, {}], catAxes: [{}, {}]}), undefined);
  assert.equal(reason([bar, {type: 'scatter', data: series()}]), 'chart type scatter in a combined chart');
  assert.equal(reason([bar, {...line, options: {shadow: {}}}]), 'option shadow of a chart type');
  assert.equal(reason([bar, {...line, options: second}]), 'axes that no chart type uses');
  assert.equal(reason([bar, line], {valAxes: [{}, {}], catAxes: [{}, {}]}), 'axes that no chart type uses');
  assert.equal(reason([{...line, options: second}], {valAxes: [{}, {}], catAxes: [{}, {}]}), 'no chart type on the primary axes');
  assert.equal(reason([bar, {...line, options: second}], {valAxes: [{}, {valAxisLogScaleBase: 10}], catAxes: [{}, {}]}), 'option valAxisLogScaleBase of an axis');
  assert.equal(reason([bar, line, line]), 'more line series than colors');
}

// A blank category name keeps its row: the fork left it out of the workbook's strings, and PowerPoint could not open the workbook.
for (const type of ['column', 'line', 'area']) {
  const presentation = deck({type, data: {columns: ['Quarter', 'V'], rows: [['Q1', 1], ['', 2], ['Q3', 3], ['Q4', 4]]}});
  const names = async mode => {
    const parts = unzipSync(await toPptx(presentation, {[CHART_WRITER]: {mode}}));
    const workbook = unzipSync(parts[Object.keys(parts).find(path => path.endsWith('.xlsx'))]);
    const strings = [...strFromU8(workbook['xl/sharedStrings.xml']).matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(match => match[1]);
    return [...strFromU8(workbook['xl/worksheets/sheet1.xml']).matchAll(/<c r="A(?!1")\d+" t="s"><v>(\d+)<\/v>/g)].map(match => strings[Number(match[1])]);
  };
  assert.deepEqual(await names('own'), ['Q1', '', 'Q3', 'Q4']);
  assert.deepEqual(await names('vendor'), ['Q1', 'Q3', 'Q4', undefined], 'the fork still has the fault this writer corrects');
  const {differences} = await compareChartWriters(presentation);
  assert.deepEqual(differences.map(({part}) => part.replace(/^.*!/, '')), ['xl/sharedStrings.xml'], 'nothing else differs, the drawn chart included');
}

// The comparison sees a difference, inside a workbook too.
{
  const one = await toPptx(covered['one series']), other = await toPptx(covered['one category']);
  const parts = packageDifferences(one, other).map(({part}) => part);
  assert.ok(parts.includes('ppt/charts/chart1.xml') && parts.some(part => part.endsWith('.xlsx!xl/worksheets/sheet1.xml')));
  assert.deepEqual(packageDifferences(one, one), []);
}

assert.deepEqual([1, 26, 27, 52, 53, 702, 703].map(columnName), ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']);
assert.match(chartWorkbookParts([{name: 'a\u0001<b>', labels: ['\ud800x'], values: [0]}])['xl/sharedStrings.xml'], /<t>a&lt;b&gt;<\/t><\/si><si><t>x<\/t>/, 'characters XML forbids are dropped');
console.log(`PASS ${Object.keys(covered).length} column, bar, line, area and combined charts are byte-identical to the fork's; the others are reported.`);
