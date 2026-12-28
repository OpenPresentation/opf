// OPF's own chart writer (src/chart-writer.js, src/chart-workbook-writer.js) against PptxGenJS: every deck below
// is exported with both and the two files are byte-identical. scripts/compare-writers.mjs does the same over the example decks.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {toPptx} from '../dist/index.js';
import {chartParts, chartWriterPlan} from '../dist/chart-writer.js';
import {chartWorkbookParts, columnName} from '../dist/chart-workbook-writer.js';
import {PACKAGE_WRITER} from '../dist/package-writer.js';
import {compareWriters, packageDifferences} from '../scripts/compare-writers.mjs';
import {pptxgenjsPackage} from '../scripts/pptxgenjs-package.mjs';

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
  'titles, legend and labels': deck({type: 'column', axes: {category: { title: 'Quarter' }, value: { title: 'USD "m"' }}, legend: 'right', dataLabels: 'all', data}),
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
  [`${type}: legend, titles and labels`]: deck({type, axes: {category: { title: 'Quarter' }, value: { title: 'USD "m"' }}, legend: 'right', dataLabels: 'all', data}),
  [`${type}: right to left`]: deck({type, data}, {language: 'ar'}),
});
// Several chart types in one chart, on one pair of axes or two.
const plain = {columns: ['Month', 'North', 'South'], rows: [['Jan', 92, 88], ['Feb', 96, 91], ['Mar', null, 95], ['Apr', 98, 97]]};
const target = {value: 95, label: 'Target 95', stroke: {color: 'accent2', width: 2, dash: 'dash'}};
const bands = [{to: 90, label: 'Low', color: 'accent3'}, {to: 100, label: 'High'}];
const combo = {type: 'combo', data: plain, series: [{ name: 'South', draw: 'line' }]};
Object.assign(covered, {
  'combo, one value axis': deck(combo),
  'combo, two value axes': deck({...combo, series: [{ name: 'South', axis: 'secondary' }], legend: 'top', dataLabels: 'all', axes: {category: { title: 'Month' }, value: { title: 'Units' }, secondary: { title: 'Share & "more"' }}}),
  'combo, right to left': deck({...combo, series: [{ name: 'South', axis: 'secondary' }]}, {language: 'ar'}),
  'pareto': deck({type: 'pareto', data: {columns: ['Cause', 'Count'], rows: [['a', 40], ['b', 25], ['c', 5]]}}),
  'column with a reference line': deck({type: 'column', data: plain, referenceLines: [target]}),
  'bar with a reference line': deck({type: 'bar', data: plain, referenceLines: [target]}),
  'line with two reference lines': deck({type: 'line', data: plain, referenceLines: [target, {value: 90, label: 'Floor'}]}),
  'area with a reference line': deck({type: 'area', data: plain, referenceLines: [target]}),
  'column with bands': deck({type: 'column', data: plain, bands}),
  'bar with bands': deck({type: 'bar', data: plain, bands}),
  'line with bands and a reference line': deck({type: 'line', data: plain, bands, referenceLines: [target]}),
});
// Radar, slices, x and y values, and several levels of categories.
const axes = {category: {title: 'Across'}, value: {title: 'Up & "down"'}};
const slices = {columns: ['K', 'V'], rows: [['a', 3], ['b <c>', 0], ['c', null], ['d', 5]]};
const pairs = {columns: ['X', 'North', 'South & <x>'], rows: [[1, 3, 4], [2, null, 5], [4, -2, 0]]};
const sizes = {columns: ['Name', 'X', 'Y', 'Size'], rows: [['a', 1, 2, 3], ['b', 2, 3, 8]]};
for (const type of ['pie', 'doughnut']) Object.assign(covered, {
  [type]: deck({type, data: slices}),
  [`${type}: legend and labels`]: deck({type, data: slices, legend: 'right', dataLabels: 'all'}),
  [`${type}: several series`]: deck({type, data: {columns: ['K', 'V', 'W'], rows: [['a', 3, 1], ['b', 2, 2], ['c', 1, 4]]}}),
});
for (const type of ['radar', 'radar-with-markers', 'filled-radar']) covered[type] = deck({type, data: plain});
for (const type of ['scatter', 'scatter-straight-lines', 'scatter-straight-lines-with-markers']) Object.assign(covered, {
  [type]: deck({type, data: pairs}),
  [`${type}: titles, legend and labels`]: deck({type, data: pairs, axes, legend: 'right', dataLabels: 'all'}),
});
covered.bubble = deck({type: 'bubble', data: sizes});
covered['bubble: titles and labels'] = deck({type: 'bubble', data: sizes, axes, dataLabels: 'all'});
covered.stock = deck({type: 'stock', data: {columns: ['Day', 'Open', 'High', 'Low', 'Close'], rows: [['a', 1, 4, 0, 2], ['b', 2, 5, 1, 3]]}});
covered.bullet = deck({type: 'bullet', data: {columns: ['K', 'V', 'Target'], rows: [['a', 3, 4], ['b', 2, 5]]}});
// Only a sunburst has levels: PowerPoint's own chart part draws it and this writer's workbook holds its data, one column per level.
const tree = {columns: ['City', 'Region', 'Sales'], rows: [['Oslo', 'North', 4], ['Bergen <b>', 'North', 2], ['Rome', 'South', 5], ['Bari', '', 3]]};
covered['sunburst: two levels of categories'] = deck({type: 'sunburst', data: tree, mapping: {levels: ['Region']}});
for (const type of ['stacked-column', '100pct-stacked-column', 'stacked-bar', '100pct-stacked-bar', 'stacked-line', 'stacked-line-with-markers', 'stacked-area', '100pct-stacked-area']) covered[type] = deck({type, data: {columns, rows: rows.map(([key], index) => [key, index, index + 2])}});

for (const [name, presentation] of Object.entries(covered)) assert.deepEqual(await compareWriters(presentation), [], `${name}: the file is PptxGenJS's, byte for byte`);

// Past the palette the colors start again, in the order of the preview. PptxGenJS picked them at random.
{
  const chartColors = ['112233', '445566'], labels = ['a', 'b', 'c', 'd', 'e'], many = labels.map(name => ({name, labels: ['x'], values: [1]}));
  const colors = (type, data, more, element) => [...strFromU8(chartParts(chartWriterPlan(type, data, {chartColors, ...more}).plan).chart).matchAll(new RegExp(`<c:${element}>[\\s\\S]*?</c:${element}>`, 'g'))].map(([part]) => part.match(/<a:srgbClr val="(\w+)"/)[1]);
  const again = ['112233', '445566', '112233', '445566', '112233'];
  assert.deepEqual(colors('pie', [{name: 'V', labels, values: [1, 2, 3, 4, 5]}], {}, 'dPt'), again);
  assert.deepEqual(colors('line', many, {}, 'marker'), again);
  assert.deepEqual(colors('scatter', [{name: 'X', labels: ['x'], values: [1]}, ...many], {lineSize: 0}, 'marker'), again);
}

// An option or value that the writer does not know has a reason, and toPptx refuses it (test/package-writer.mjs).
const series = () => [{name: 'V', labels: ['a', 'b'], values: [1, 2]}];
const options = {barDir: 'col', barGapWidthPct: 150, chartColors: ['112233']};
assert.ok(chartWriterPlan('bar', series(), options).plan);
assert.ok(chartWriterPlan('bar', series(), {...options, shadow: undefined}).plan, 'an option that is not set does not count');
for (const [change, reason] of [[{shadow: {}}, 'option shadow'], [{chartColors: ['accent1']}, 'value of option chartColors'], [{showValue: true}, 'value of option showValue'], [{barGrouping: 'other'}, 'value of option barGrouping'], [{barGrouping: 'standard'}, 'bar options of another chart type'], [{barGapWidthPct: undefined}, 'missing options']]) {
  assert.deepEqual(chartWriterPlan('bar', series(), {...options, ...change}), {reason});
}
assert.deepEqual(chartWriterPlan('area', series(), options).plan?.groups[0].type, 'area');
assert.deepEqual(chartWriterPlan('area', series(), {...options, barDir: 'bar'}), {reason: 'bar options of another chart type'});
assert.deepEqual(chartWriterPlan('bar', [], options), {reason: 'no series'});
assert.deepEqual(chartWriterPlan('bar', [{...series()[0], errorrate: [1]}], options), {reason: 'series errorrate'});
assert.deepEqual(chartWriterPlan('bar', [{...series()[0], labels: [['a', 'b'], ['x', '']]}], options).plan.series[0].levels, [['a', 'b'], ['x', '']]);
assert.deepEqual(chartWriterPlan('bar', [{...series()[0], labels: [['a', 'b'], ['x']]}], options), {reason: 'category levels of different lengths'});
const colors = {chartColors: ['112233', '445566']};
assert.equal(chartWriterPlan('area3D', series(), colors).reason, 'chart type area3D');
assert.equal(chartWriterPlan('scatter', [...series(), ...series()], colors).reason, 'missing options', 'a scatter with lines');
assert.equal(chartWriterPlan('scatter', series(), {...colors, lineSize: 0}).reason, 'no series');
assert.equal(chartWriterPlan('bubble', [...series(), ...series()], {...colors, lineSize: 0}).reason, 'no bubble sizes');
assert.equal(chartWriterPlan('radar', series(), {...colors, dataBorder: {}}).reason, 'option dataBorder', "another chart type's option");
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
}

// A blank category name keeps its row: PptxGenJS left it out of the workbook's strings, and PowerPoint could not open the workbook.
for (const type of ['column', 'line', 'area', 'pie', 'radar']) {
  const presentation = deck({type, data: {columns: ['Quarter', 'V'], rows: [['Q1', 1], ['', 2], ['Q3', 3], ['Q4', 4]]}});
  const names = async options => {
    const parts = unzipSync(await toPptx(presentation, options));
    const workbook = unzipSync(parts[Object.keys(parts).find(path => path.endsWith('.xlsx'))]);
    const strings = [...strFromU8(workbook['xl/sharedStrings.xml']).matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(match => match[1]);
    return [...strFromU8(workbook['xl/worksheets/sheet1.xml']).matchAll(/<c r="A(?!1")\d+" t="s"><v>(\d+)<\/v>/g)].map(match => strings[Number(match[1])]);
  };
  assert.deepEqual(await names({}), ['Q1', '', 'Q3', 'Q4']);
  assert.deepEqual(await names({[PACKAGE_WRITER]: pptxgenjsPackage}), ['Q1', 'Q3', 'Q4', undefined], 'PptxGenJS has the fault this writer corrects');
  const differences = await compareWriters(presentation);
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
console.log(`PASS ${Object.keys(covered).length} charts are byte-identical to PptxGenJS's; what the writer does not know has a reason.`);
