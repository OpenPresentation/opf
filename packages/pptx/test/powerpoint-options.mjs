// OPF 0.41: 100% stacked lines, stock charts without an opening price, smooth scatter lines, axes in powers of ten, trendlines, PowerPoint's
// built-in table styles and Morph. What the file says in PowerPoint's own markup, and that it reads back without our records.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {fromPptx, toPptx} from '../dist/index.js';
import {builtInTableStyle} from '../dist/builtin-table-styles.js';

const plain = {provenance: false};
async function trip(chart) {
  const deck = {name: 'T', language: 'en', slides: [{title: 'One', chart}]};
  assert.equal(validate(deck).valid, true, JSON.stringify(validate(deck).findings));
  const bytes = await toPptx(deck, plain), entries = unzipSync(bytes), path = Object.keys(entries).find(name => /^ppt\/charts\/chart\d+\.xml$/.test(name));
  const back = await fromPptx(bytes), [slide] = back.slides;
  assert.equal(validate(back).valid, true);
  return {xml: strFromU8(entries[path]), back: slide.chart ?? slide.blocks.find(block => block.chart).chart};
}
const years = {columns: ['Year', 'A', 'B'], rows: [['2022', 60, 25], ['2023', 58, 34], ['2024', 55, 48]]};

// 1. 100% stacked lines.
for (const type of ['100pct-stacked-line', '100pct-stacked-line-with-markers']) {
  const {xml, back} = await trip({type, data: years});
  assert.match(xml, /<c:lineChart><c:grouping val="percentStacked"\/>/);
  assert.equal(back.type, type);
  assert.deepEqual(back.data.rows, years.rows, 'the numbers, not the shares');
}

// 2. High, low and close: three series, no bars between open and close, and a mark at the close.
{
  const data = {columns: ['Day', 'High', 'Low', 'Close'], rows: [['Mon', 55, 11, 32], ['Tue', 57, 12, 35]]};
  const {xml, back} = await trip({type: 'stock', data});
  assert.equal(xml.match(/<c:ser>/g).length, 3);
  assert.ok(xml.includes('<c:hiLowLines>') && !xml.includes('<c:upDownBars>'));
  assert.equal(xml.match(/<c:symbol val="dash"\/>/g).length, 1);
  assert.deepEqual([back.type, back.data.rows], ['stock', data.rows]);
  const four = await trip({type: 'stock', data: {columns: ['Day', 'Open', 'High', 'Low', 'Close'], rows: [['Mon', 20, 55, 11, 32]]}});
  assert.ok(four.xml.includes('<c:upDownBars>') && !four.xml.includes('val="dash"/>'), 'with an opening price as before');
}

// 3. Smooth scatter lines, series by series.
{
  const {xml, back} = await trip({type: 'scatter-straight-lines', series: [{name: 'A', curve: 'smooth'}], data: {columns: ['P', 'X', 'A', 'B'], rows: [['1', 1, 2, 4], ['2', 2, 9, 5], ['3', 4, 5, 6]]}});
  assert.deepEqual([...xml.matchAll(/<c:smooth val="(\d)"\/>/g)].map(match => match[1]), ['1', '0']);
  assert.deepEqual([back.type, back.series], ['scatter-straight-lines', [{name: 'A', curve: 'smooth'}]]);
}

// 4. Powers of ten. With a zero among the values the axis is an ordinary one.
{
  const chart = {type: 'column', axes: {value: {scale: 'log'}}, data: {columns: ['Plan', 'Users'], rows: [['Free', 48000], ['Team', 7]]}};
  const {xml, back} = await trip(chart);
  const scaling = /<c:valAx>[\s\S]*?<c:scaling>([\s\S]*?)<\/c:scaling>/.exec(xml)[1];
  assert.match(scaling, /<c:logBase val="10"\/>/);
  assert.match(scaling, /<c:max val="100000"\/>/);
  assert.equal(back.axes.value.scale, 'log');
  const zero = await trip({...chart, data: {columns: ['Plan', 'Users'], rows: [['Free', 48000], ['Team', 0]]}});
  assert.ok(!zero.xml.includes('logBase'));
  const both = await trip({type: 'scatter', axes: {value: {scale: 'log'}, category: {scale: 'log'}}, data: {columns: ['P', 'X', 'Y'], rows: [['a', 500, 2], ['b', 90000, 900]]}});
  assert.equal(both.xml.match(/<c:logBase val="10"\/>/g).length, 2);
}

// 5. Trendlines are PowerPoint's own.
{
  const data = {columns: ['M', 'A'], rows: [['Jan', 20], ['Feb', 28], ['Mar', 25], ['Apr', 34], ['May', 41]]};
  const say = {linear: 'linear', exponential: 'exp', logarithmic: 'log', polynomial: 'poly', power: 'power', 'moving-average': 'movingAvg'};
  for (const [type, native] of Object.entries(say)) {
    const {xml, back} = await trip({type: 'column', data, series: [{name: 'A', trendline: type}]});
    assert.match(xml, new RegExp(`<c:trendline>[\\s\\S]*<c:trendlineType val="${native}"/>`), type);
    const read = back.series[0].trendline;
    assert.equal(read.type ?? read, type);
  }
  const {xml, back} = await trip({type: 'scatter', data: {columns: ['P', 'X', 'Y'], rows: [['a', 2, 2], ['b', 3, 4], ['c', 5, 7]]}, series: [{name: 'Y', trendline: {type: 'linear', forward: 3, backward: 1}}]});
  assert.match(xml, /<c:forward val="3"\/><c:backward val="1"\/>/);
  assert.deepEqual(back.series[0].trendline, {type: 'linear', forward: 3, backward: 1});
  // A trendline keeps a color and a width of its own; those OPF draws anyway are not stated.
  const own = {type: 'linear', stroke: {color: 'accent2', width: 4, dash: 'solid'}};
  for (const type of ['line', 'column']) {
    const {back: styled} = await trip({type, data, series: [{name: 'A', trendline: own}]});
    assert.deepEqual(styled.series[0].trendline, own, type);
  }
}

// A goal on an axis in powers of ten: the last label keeps its room inside the chart (PowerPoint moves the plot otherwise), and the goal is
// still one after PowerPoint saved the file, which writes the layout's numbers in full and drops two spaces.
{
  const deck = {slides: [{chart: {type: 'bar', data: {columns: ['Plan', 'Users'], rows: [['Free', 48000], ['Team', 2100], ['Enterprise', 7]]}, axes: {value: {scale: 'log'}}, referenceLines: [{value: 1000, label: 'Goal'}]}}]};
  const files = unzipSync(await toPptx(deck)), part = Object.keys(files).find(path => /charts\/chart\d+\.xml$/.test(path)), xml = strFromU8(files[part]);
  const [, x, , w] = /<c:x val="([\d.]+)"\/>\s*<c:y val="([\d.]+)"\/>\s*<c:w val="([\d.]+)"\/>/.exec(xml).map(Number);
  const frame = /<p:graphicFrame>[\s\S]*?<a:ext cx="(\d+)"/.exec(strFromU8(files['ppt/slides/slide1.xml'])), room = (1 - x - w) * Number(frame[1]) / 12700;
  assert.ok(room > 32, `${room} points beside the plot`);
  files[part] = strToU8(xml.replace(/\s+<\/c:scaling>/g, '</c:scaling>').replace(/<c:w val="[\d.]+"/, `<c:w val="${w.toPrecision(17)}"`));
  const {slides: [slide]} = await fromPptx(zipSync(files)), chart = slide.chart ?? slide.blocks.find(block => block.chart).chart;
  assert.deepEqual(chart.referenceLines.map(({value, label}) => [value, label]), [[1000, 'Goal']]);
}

// The same room beside a scatter chart whose X axis is in powers of ten; without it PowerPoint moves the plot.
{
  const rows = [['A', 500, 2], ['B', 12000, 45], ['C', 90000, 900]];
  const roomOf = async axes => {
    const files = unzipSync(await toPptx({slides: [{chart: {type: 'scatter', dataLabels: 'none', data: {columns: ['Town', 'Income', 'Visits'], rows}, ...(axes ? {axes} : {})}}]}));
    const xml = strFromU8(files[Object.keys(files).find(path => /charts\/chart\d+\.xml$/.test(path))]);
    const [, x, , w] = /<c:x val="([\d.]+)"\/>\s*<c:y val="([\d.]+)"\/>\s*<c:w val="([\d.]+)"\/>/.exec(xml).map(Number);
    return (1 - x - w) * Number(/<p:graphicFrame>[\s\S]*?<a:ext cx="(\d+)"/.exec(strFromU8(files['ppt/slides/slide1.xml']))[1]) / 12700;
  };
  const linear = await roomOf(), log = await roomOf({category: {scale: 'log'}, value: {scale: 'log'}});
  assert.ok(log > 32 && log > linear + 5, `${log} points beside the plot, ${linear} on a linear axis`);
}

// 6. A table that names a built-in style and brings no definition. Medium Style 2 - Accent 1 has a filled first row and tinted rows.
{
  const bytes = await toPptx({name: 'T', language: 'en', slides: [{title: 'T', table: {columns: ['Plan', 'Users'], rows: [['Free', 1], ['Team', 2], ['Plus', 3]]}}]}, plain);
  const entries = unzipSync(bytes), theme = strFromU8(entries['ppt/theme/theme1.xml']), accent = /<a:accent1><a:srgbClr val="(\w+)"/.exec(theme)[1];
  const styled = async (id) => {
    const slide = strFromU8(entries['ppt/slides/slide1.xml'])
      .replace(/<a:tcPr\b[^>]*(?:\/>|>[\s\S]*?<\/a:tcPr>)/g, '<a:tcPr/>')
      .replace(/<a:rPr\b[^>]*(?:\/>|>[\s\S]*?<\/a:rPr>)/g, '<a:rPr/>')
      .replace(/<a:tblPr\b[^>]*(?:\/>|>[\s\S]*?<\/a:tblPr>)/, `<a:tblPr firstRow="1" bandRow="1"><a:tableStyleId>${id}</a:tableStyleId></a:tblPr>`);
    const notes = [], deck = await fromPptx(zipSync({...entries, 'ppt/slides/slide1.xml': strToU8(slide)}), {onDiagnostic: note => notes.push(note.code)});
    assert.equal(validate(deck).valid, true);
    return {json: JSON.stringify(deck.slides[0]).toUpperCase(), notes};
  };
  const known = await styled('{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}');
  assert.ok(known.json.includes(accent) || known.json.includes('ACCENT1'), known.json.slice(0, 900));
  assert.ok(!known.notes.includes('unsupported-table-style'), String(known.notes));
  const unknown = await styled('{00000000-1111-2222-3333-444444444444}');
  assert.ok(unknown.notes.includes('unsupported-table-style'), 'any other missing definition is still said');
  assert.equal(builtInTableStyle('{00000000-1111-2222-3333-444444444444}'), undefined);
}

// 7. Morph: PowerPoint pairs objects by name, so what two slides share gets one, unique on its slide, and the import takes it off again.
{
  const deck = {name: 'M', language: 'en', design: {transition: 'morph'}, slides: [
    {title: 'Our plan', blocks: [{metric: {value: '42%', label: 'Growth'}}, {text: 'Three new stores opened.'}]},
    {title: 'Our plan in detail', blocks: [{text: 'Three new stores opened.'}, {metric: {value: '48%', label: 'Growth'}}]},
  ]};
  const bytes = await toPptx(deck, plain), entries = unzipSync(bytes);
  const [one, two] = [1, 2].map(number => strFromU8(entries[`ppt/slides/slide${number}.xml`]));
  const names = xml => [...xml.matchAll(/<p:cNvPr [^>]*name="(!![^"]+)"/g)].map(match => match[1]).sort();
  assert.ok(names(one).length >= 3, String(names(one)));
  assert.deepEqual(names(one), names(two));
  assert.equal(new Set(names(two)).size, names(two).length, 'no name twice on a slide');
  assert.match(two, /<mc:AlternateContent[\s\S]*<p159:morph option="byObject"\/>[\s\S]*<mc:Fallback>[\s\S]*<p:fade/);
  const back = await fromPptx(bytes);
  assert.ok(!JSON.stringify(back).includes('!!opf'));
  const transition = back.slides[1].design?.transition ?? back.design?.transition;
  assert.equal(transition.type ?? transition, 'morph');
  const still = unzipSync(await toPptx({...deck, design: {transition: 'fade'}}, plain));
  assert.deepEqual(names(strFromU8(still['ppt/slides/slide1.xml'])), [], 'no names without a morph');
}
console.log('pptx PowerPoint options: 100% lines, stock, smooth scatter, powers of ten, trendlines, built-in table styles and Morph read and write PowerPoint\'s own');
