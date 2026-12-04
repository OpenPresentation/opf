// I3 (decks study, native testing): a chart's stated colors, data labels and legend survive import.
// The native chart shows them only as what they drew: series fills softened towards the backdrop, label flags, a legend or none. Import
// used to drop every color list (a bar chart silently, a line chart with a finding) and change data label and legend settings to what the
// drawing implies. The chart data record (OPF_DATA_V1) now keeps the stated keys (`options`) with a hash of what the part shows of them
// (`look`), and import restores them as written while the part looks as exported. A chart recolored in PowerPoint imports the series
// colors it now shows; a chart without records imports as before.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const scheme = {name: 'Harbor', dark1: '#1C2430', light1: '#F7F5F0', dark2: '#2F3A4A', light2: '#E9E4DA', accent1: '#2E6F95', accent2: '#C2593A', accent3: '#4E8A5B', accent4: '#B08A2E', accent5: '#7A5C8E', accent6: '#5C7480'};
const data = {columns: ['Quarter', 'North', 'South'], rows: [['Q1', 12, 9], ['Q2', 15, 11], ['Q3', 14, 13], ['Q4', 18, 12]]};
const one = {columns: ['Region', 'Share'], rows: [['North', 42], ['South', 33], ['West', 25]]};
const charts = [
  {type: 'column', data, colors: ['accent3', 'accent4'], dataLabels: true, legend: 'bottom'},
  {type: 'doughnut', data: one, colors: ['accent1', 'accent2', 'accent3'], dataLabels: false, legend: 'none'},
  {type: 'bar', data: {columns: ['Region', 'Share'], rows: one.rows}, colors: ['#8E4F7A'], legend: 'none'},
  {type: 'line', data, colors: ['#2E6F95', '#C2593A']},
  {type: 'stacked-column', data, colors: ['accent1', 'accent2', 'accent3', 'accent4'], legend: 'none'}
];
const deck = {name: 'Chart options', design: {colorScheme: scheme, variant: 'light1'}, slides: charts.map((chart, index) => ({title: `Chart ${index + 1}`, chart}))};
const picked = chart => Object.fromEntries(['colors', 'dataLabels', 'legend'].filter(key => chart?.[key] !== undefined).map(key => [key, chart[key]]));
const chartParts = files => Object.keys(files).filter(path => /^ppt\/charts\/chart\d+\.xml$/.test(path)).sort((a, b) => Number(/(\d+)\.xml$/.exec(a)[1]) - Number(/(\d+)\.xml$/.exec(b)[1]));
const read = async files => {
  const diagnostics = [];
  const imported = await fromPptx(zipSync(files), {onDiagnostic: item => diagnostics.push(item)});
  return {imported, diagnostics};
};
const exported = unzipSync(await toPptx(deck));

// 1. The export and its import: every stated key returns as written, and a line chart's stated colors no longer report its paint.
{
  const {imported, diagnostics} = await read(exported);
  imported.slides.forEach((slide, index) => assert.deepEqual(picked(slide.chart), picked(charts[index]), `chart ${index + 1} keeps its stated colors, labels and legend`));
  assert.deepEqual(diagnostics.filter(item => item.code === 'chart-option-adapted'), [], 'nothing is reported as adapted');
}

// 2. PowerPoint's form: a save drops the label blocks that show nothing (each hidden series label block) and rewrites cache format codes
//    it does not show. The look is unchanged, so the keys still return.
{
  const saved = {...exported};
  for (const path of chartParts(exported)) {
    saved[path] = strToU8(strFromU8(exported[path])
      .replace(/<c:dLbls>(?:(?!<\/c:dLbls>)[\s\S])*?<\/c:dLbls>/g, block => /<c:show(?:Val|CatName|Percent|SerName) val="1"\/>/.test(block) ? block : '')
      .replace(/<c:formatCode>[^<]*<\/c:formatCode>/g, '<c:formatCode>General</c:formatCode>'));
  }
  const {imported, diagnostics} = await read(saved);
  imported.slides.forEach((slide, index) => assert.deepEqual(picked(slide.chart), picked(charts[index]), `chart ${index + 1} survives the save`));
  assert.deepEqual(diagnostics.filter(item => /chart-option-adapted|provenance-changed/.test(item.code)).map(item => item.code), []);
}

// 3. A series recolored in PowerPoint: the chart imports the colors it now shows (theme slots by name, others as hex) and says so.
{
  const recolored = {...exported};
  const [first] = chartParts(exported);
  let count = 0;
  recolored[first] = strToU8(strFromU8(exported[first]).replace(/<c:ser>[\s\S]*?<\/c:ser>/g, series => series.replace(/(<c:spPr>\s*<a:solidFill>)[\s\S]*?(<\/a:solidFill>)/, (_match, open, close) => `${open}<a:srgbClr val="${count++ === 0 ? '112233' : '445566'}"/>${close}`)));
  assert.equal(count, 2);
  const {imported, diagnostics} = await read(recolored);
  assert.deepEqual(imported.slides[0].chart.colors, ['#112233', '#445566'], 'the colors the chart now shows');
  assert.ok(diagnostics.some(item => item.code === 'chart-option-adapted' && item.path?.startsWith('slides.0.')), 'the change is reported');
  assert.deepEqual(imported.slides.slice(1).map(slide => picked(slide.chart)), charts.slice(1).map(picked), 'the other charts are unchanged');
}

// 4. Without records the import is what it was: no colors, and a line chart's explicit paint is still reported.
{
  const {imported, diagnostics} = await read(unzipSync(await toPptx(deck, {provenance: false})));
  // Without the slide records a chart imports as a chart block.
  const chartOf = slide => slide.chart ?? slide.blocks?.find(block => block.type === 'chart')?.chart;
  assert.deepEqual(imported.slides.map(slide => chartOf(slide)?.type), charts.map(chart => chart.type), 'every chart imports');
  assert.deepEqual(imported.slides.map(slide => chartOf(slide).colors), charts.map(() => undefined));
  assert.ok(diagnostics.some(item => item.code === 'chart-option-adapted' && /line\.color$/.test(item.path ?? '')), 'the line chart reports its paint');
}

// 5. A tampered record (an options key OPF does not know) is refused as a whole and the chart imports what it shows.
{
  const files = {...exported};
  const tags = Object.keys(files).filter(path => /^ppt\/tags\/opfData\d+\.xml$/.test(path));
  assert.ok(tags.length >= charts.length, 'every chart with stated options has a data record');
  const decode = hex => JSON.parse(new TextDecoder().decode(Uint8Array.from(hex.match(/../g), byte => parseInt(byte, 16))));
  const encode = value => [...new TextEncoder().encode(JSON.stringify(value))].map(byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  const target = tags.find(path => decode(/val="([0-9A-F]+)"/.exec(strFromU8(files[path]))[1]).options?.legend === 'bottom');
  files[target] = strToU8(strFromU8(files[target]).replace(/val="([0-9A-F]+)"/, (_match, hex) => `val="${encode({...decode(hex), options: {...decode(hex).options, palette: 'warm'}})}"`));
  const {imported, diagnostics} = await read(files);
  assert.ok(diagnostics.some(item => item.code === 'invalid-data-provenance' && item.path?.startsWith('slides.0.')));
  assert.equal(imported.slides[0].chart.colors, undefined, 'the tampered record restores nothing');
}

console.log('import-chart-options passed: stated colors, labels and legend return while the look matches, edited looks are read natively and reported, tampered records restore nothing.');
