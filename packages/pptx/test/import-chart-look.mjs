// opf#1847: a chart's stated colors, data labels and legend survive export and import, also after a save in PowerPoint; an edit made there is
// kept, and what does not return is reported.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';
import {chartLookRecord} from '../dist/chart-look.js';

const data = {columns: ['Quarter', 'North', 'South'], rows: [['Q1', 12, 9], ['Q2', 15, 11], ['Q3', 14, 13]]};
const share = {columns: ['Region', 'Share'], rows: [['North', 42], ['South', 33], ['West', 25]]};
const charts = [
  {type: 'column', colors: ['accent3', 'accent4'], dataLabels: 'all', legend: 'bottom', data},
  {type: 'doughnut', colors: ['accent1', 'accent2', 'accent3'], dataLabels: 'none', legend: 'none', data: share},
  {type: 'bar', colors: ['#8E4F7A'], legend: 'none', data: share},
  {type: 'line', colors: ['#2E6F95', '#C2593A'], data},
  {type: 'stacked-column', colors: ['accent1', 'accent2', 'accent3', 'accent4'], legend: 'none', data},
  {type: 'funnel', colors: ['accent5'], data: share},
];
const deck = {name: 'Charts', slides: charts.map((chart, index) => ({title: `Chart ${index + 1}`, chart}))};
const look = chart => ({colors: chart?.colors, dataLabels: chart?.dataLabels, legend: chart?.legend});
const exported = unzipSync(await toPptx(deck));
const read = async files => {
  const reported = [];
  const imported = await fromPptx(zipSync(files), {onDiagnostic: ({code, path, message}) => { if (/chart|data-provenance/.test(code)) reported.push({code, path, message}); }});
  return {charts: imported.slides.map(slide => slide.chart ?? slide.blocks?.find(block => block.chart)?.chart), reported};
};
const partOf = index => `ppt/charts/chart${index + 1}.xml`;
const edit = (index, change) => {
  const before = strFromU8(exported[partOf(index)]), after = change(before);
  assert.notEqual(after, before, 'the edit applies');
  return {...exported, [partOf(index)]: strToU8(after)};
};
// Runs `change` on the nth c:ser or c:dPt of a part.
const nth = (xml, tag, at, change) => { let count = 0; return xml.replace(new RegExp(`<c:${tag}>[\\s\\S]*?</c:${tag}>`, 'g'), match => count++ === at ? change(match) : match); };
const fill = color => match => match.replace(/(<c:spPr>\s*)<a:solidFill>[\s\S]*?<\/a:solidFill>/, `$1<a:solidFill>${color}</a:solidFill>`);
const others = (result, edited) => result.charts.forEach((chart, index) => { if (index !== edited) assert.deepEqual(look(chart), look(charts[index]), `chart ${index + 1} is untouched`); });

// Unedited: as written, with nothing to report.
{
  const {charts: back, reported} = await read(exported);
  back.forEach((chart, index) => assert.deepEqual(look(chart), look(charts[index]), `chart ${index + 1}`));
  assert.deepEqual(reported, []);
}

// What a PowerPoint save rewrites: label blocks that show nothing and default positions go.
{
  const files = {...exported};
  for (const path of Object.keys(files).filter(name => /^ppt\/charts\/chart\d+\.xml$/.test(name))) {
    files[path] = strToU8(strFromU8(files[path])
      .replace(/<c:dLbls>(?:(?!<\/c:dLbls>)[\s\S])*?<\/c:dLbls>/g, block => /<c:show(?:Val|CatName|Percent|SerName) val="1"\/>/.test(block) ? block : '')
      .replace(/<c:dLblPos val="outEnd"\/>/g, ''));
  }
  const {charts: back, reported} = await read(files);
  back.forEach((chart, index) => assert.deepEqual(look(chart), look(charts[index]), `chart ${index + 1} after a save`));
  assert.deepEqual(reported, []);
}

// A recolored series, slice and line import the color they show; the other colors, the labels and the legend stay as stated.
for (const [index, tag, at, color, colors, line] of [
  [0, 'ser', 1, '<a:srgbClr val="112233"/>', ['accent3', '#112233']],
  [1, 'dPt', 2, '<a:schemeClr val="accent6"><a:lumMod val="75000"/></a:schemeClr>', ['accent1', 'accent2', {color: 'accent6', darken: 0.25}]],
  [3, 'ser', 0, '<a:srgbClr val="445566"/>', ['#445566', '#C2593A'], true],
]) {
  const result = await read(edit(index, xml => nth(xml, tag, at, match => line ? match.replace(/(<a:ln\b[^>]*>)<a:solidFill>[\s\S]*?<\/a:solidFill>/, `$1<a:solidFill>${color}</a:solidFill>`) : fill(color)(match))));
  assert.deepEqual(look(result.charts[index]), {...look(charts[index]), colors});
  assert.deepEqual(result.reported.map(({code, path}) => [code, path]), [['chart-look-changed', `slides.${index}.charts.0`]]);
  others(result, index);
}

// A moved legend stays moved and costs the chart neither its colors nor its labels.
{
  const result = await read(edit(0, xml => xml.replace('<c:legendPos val="b"/>', '<c:legendPos val="r"/>')));
  assert.deepEqual(look(result.charts[0]), {...look(charts[0]), legend: 'right'});
  assert.match(result.reported[0].message, /legend/);
  others(result, 0);
}

// Labels switched off stay off.
{
  const result = await read(edit(0, xml => xml.replace(/<c:showVal val="1"\/>/g, '<c:showVal val="0"/>')));
  assert.deepEqual(look(result.charts[0]), {...look(charts[0]), dataLabels: 'none'});
  assert.match(result.reported[0].message, /data labels/);
}

// A gradient has no OPF form: the colors are not restored, and that is reported.
{
  const result = await read(edit(0, xml => nth(xml, 'ser', 0, match => match.replace(/<a:solidFill>[\s\S]*?<\/a:solidFill>/, '<a:gradFill><a:gsLst><a:gs pos="0"><a:srgbClr val="112233"/></a:gs><a:gs pos="100000"><a:srgbClr val="445566"/></a:gs></a:gsLst></a:gradFill>'))));
  assert.equal(result.charts[0].colors, undefined);
  assert.match(result.reported[0].message, /colors/);
}

// A file PowerPoint really saved, with reference lines: every chart shows the same look as before the save.
for (const [name, xml] of Object.entries(unzipSync(await readFile(new URL('./fixtures/reference-powerpoint-save/original.pptx', import.meta.url)))).filter(([name]) => /^ppt\/charts\/chart\d+\.xml$/.test(name))) {
  const saved = unzipSync(await readFile(new URL('./fixtures/reference-powerpoint-save/saved.pptx', import.meta.url)));
  const stated = {colors: ['accent1'], dataLabels: 'all', legend: 'none'};
  assert.deepEqual(chartLookRecord(strFromU8(saved[name]), stated), chartLookRecord(strFromU8(xml), stated), name);
}

// An edited value is an edit of the data: it is kept, and the look returns.
{
  const result = await read(edit(0, xml => xml.replace('<c:v>15</c:v>', '<c:v>19</c:v>')));
  assert.equal(result.charts[0].data.rows[1][1], 19);
  assert.deepEqual(look(result.charts[0]), look(charts[0]));
  assert.deepEqual(result.reported, []);
}

// A tampered record restores nothing.
{
  const files = {...exported}, path = Object.keys(files).find(name => /^ppt\/tags\/opfData\d+\.xml$/.test(name));
  files[path] = strToU8(strFromU8(files[path]).replace(/val="([0-9A-F]+)"/, (_match, hex) => {
    const record = JSON.parse(Buffer.from(hex, 'hex').toString());
    return `val="${Buffer.from(JSON.stringify({...record, options: {...record.options, type: 'pie'}})).toString('hex').toUpperCase()}"`;
  }));
  const {charts: back, reported} = await read(files);
  assert.equal(back[0].colors, undefined);
  assert.ok(reported.some(({code}) => code === 'invalid-data-provenance'));
}
console.log('import-chart-look passed: stated colors, labels and legend return, edits are kept and reported.');
