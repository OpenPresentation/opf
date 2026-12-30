// opf#1541, opf#1494: `mixedCharts: "picture"` (part of `reader: "keynote"`). Keynote draws charts with bands, a target, reference lines or
// highlighted columns wrong, and several charts of OPF 0.40, so such a chart also carries a picture of OPF's preview, as the mc:Fallback of its live form.
//
// 1. Only those charts get a picture, judged by the finished chart part; a plain chart and a plain combination chart are written as before, and "live" is the default.
// 2. The live chart and its overlay shapes are the mc:Choice, byte for byte; the picture has the frame's name, alt text and place.
// 3. The import takes the wrapping off: deck and notes equal those of the export without pictures.
// 4. Without a rasterizer the live chart stands alone, with chart-picture-unavailable.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {strFromU8, unzipSync} from 'fflate';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {galleryIconSets} from '@openpresentation/gallery/icon-sets';
import {defaultCatalog, toPptx} from './helpers/default-catalog.mjs';
import {OPFPptxError, fromPptx} from '../dist/index.js';
import {packageIntegrity} from './helpers/package-integrity.mjs';

const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const example = JSON.parse(await readFile(new URL('../../../examples/technical/bands-and-bullet.opf.json', import.meta.url), 'utf8'));
const data = {columns: ['Terminal', 'Wait'], rows: [['North', 42], ['South', 28], ['East', 35], ['West', 31]]};
const own = {name: 'Terminals', slides: [
  {title: 'Wait by terminal', chart: {type: 'column', data}},
  {title: 'North waits longest', chart: {type: 'column', data, highlight: {categories: ['North']}, legend: 'bottom', alt: 'North waits 42 minutes'}},
  {title: 'Above the goal', chart: {type: 'column', data, referenceLines: [{value: 30, label: 'Goal'}]}},
  {title: 'Above the goal, as bars', chart: {type: 'bar', data, referenceLines: [{value: 30, label: 'Goal'}]}},
  {title: 'Visits and wait', chart: {type: 'combo', data: {columns: ['Terminal', 'Visits', 'Wait'], rows: [['North', 90, 42], ['South', 70, 28]]}}},
]};
// What Keynote drew wrong and right in the check of 2026-12-29, one slide each.
const two = {columns: ['Quarter', 'Plan', 'Actual'], rows: [['Q1', 40, 44], ['Q2', 52, 49], ['Q3', 60, 66], ['Q4', 72, 70]]};
const wrong = {
  'an icon chart': {type: 'pictogram', data, pictogram: {icon: 'lucide:user', per: 10}},
  'rounded columns': {type: 'column', data, bars: {radius: 10}},
  'rings': {type: 'radial-bar', data: {columns: ['Team', 'Done'], rows: [['A', 80], ['B', 60], ['C', 40]]}},
  'a line over stacked columns': {type: 'combo', data: {columns: ['Q', 'A', 'B', 'Margin'], rows: [['Q1', 20, 30, 12], ['Q2', 25, 33, 14]]}, bars: {arrange: 'stacked'}, series: [{name: 'Margin', draw: 'line', axis: 'secondary'}]},
  'a change bracket': {type: 'column', data, comparisons: [{from: 'North', to: 'South'}]},
  'labels in boxes': {type: 'column', data, dataLabels: {chip: '#2D535A', color: '#FFFFFF'}},
  'a forecast': {type: 'line', data: two, series: [{name: 'Actual', forecastFrom: 'Q3'}]},
};
Object.assign(wrong, {
  'shares on an axis of their own': {type: 'column', dataLabels: 'none', data: {columns: ['Terminal', {name: 'Share', format: '0%'}], rows: [['North', 0.32], ['South', 0.24]]}},
  'an area with a gap': {type: 'area', dataLabels: 'none', data: {columns: ['Month', 'Visits'], rows: [['Jan', 12], ['Feb', null], ['Mar', 18], ['Apr', 20]]}},
  'an area with labels': {type: 'area', dataLabels: 'all', data: {columns: ['Month', 'Visits'], rows: [['Jan', 12], ['Feb', 14], ['Mar', 18]]}},
  'stacked lines': {type: 'stacked-line', dataLabels: 'none', data: two},
  'a stock chart': {type: 'stock', data: {columns: ['Day', 'Open', 'High', 'Low', 'Close'], rows: [['Mon', 10, 12, 9, 11], ['Tue', 11, 14, 10, 13]]}},
  'category names on columns': {type: 'column', dataLabels: {marks: 'all', content: 'category'}, data},
  'a trendline into the future': {type: 'scatter', dataLabels: 'none', data: {columns: ['Week', 'No.', 'Visits'], rows: [['W1', 1, 12], ['W2', 2, 15], ['W3', 3, 19]]}, series: [{name: 'Visits', trendline: {type: 'linear', forward: 1}}]},
  'trendlines on grouped columns': {type: 'column', data: two, series: [{name: 'Plan', trendline: 'linear'}]},
  '100% stacked lines': {type: '100pct-stacked-line', dataLabels: 'none', data: two},
  'a stock chart without an opening price': {type: 'stock', data: {columns: ['Day', 'High', 'Low', 'Close'], rows: [['Mon', 12, 9, 11], ['Tue', 14, 10, 13]]}},
  'category names on a line': {type: 'line', dataLabels: {marks: 'all', content: 'category'}, data: two},
});
const right = {
  'a plain area': {type: 'area', dataLabels: 'none', data: two}, 'shares of a whole': {type: '100pct-stacked-column', dataLabels: 'none', data: two},
  'plain columns': {type: 'column', data: two}, 'one ring': {type: 'doughnut', data}, 'a pie': {type: 'pie', data},
  'a trendline on a line': {type: 'line', dataLabels: 'none', legend: 'none', data, series: [{name: 'Wait', trendline: 'linear'}]}, 'a trendline on single columns': {type: 'column', data, series: [{name: 'Wait', trendline: 'linear'}]},
  'a plain line over plain columns': {type: 'combo', data: two},
};
const named = (entries, kind) => Object.entries(entries).map(([title, chart]) => ({title: `${kind}: ${title}`, chart}));
const checked = {name: 'Checked in Keynote', slides: [...named(wrong, 'wrong'), ...named(right, 'right')]};
const BLOCK = /<mc:AlternateContent\b[^>]*><mc:Choice xmlns:cx1="[^"]*" Requires="cx1">([\s\S]*?)<\/mc:Choice>(?:<mc:Fallback>([\s\S]*?)<\/mc:Fallback>)?<\/mc:AlternateContent>/g;
const slideOf = (parts, number) => strFromU8(parts[`ppt/slides/slide${number}.xml`]);
const nameOf = xml => /<p:cNvPr\b[^>]*\bname="([^"]*)"/.exec(xml)?.[1];
const read = async bytes => { const notes = []; return {deck: await fromPptx(bytes, {onDiagnostic: note => notes.push(note)}), notes}; };
const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

for (const [label, deck, expected] of [['own', own, [2, 3, 4]], ['checked', checked, Object.keys(wrong).map((_, index) => index + 1)], ['bands-and-bullet', example, undefined]]) {
  const live = await toPptx(structuredClone(deck), {fonts, mixedCharts: 'live'}), pictured = await toPptx(structuredClone(deck), {fonts, mixedCharts: 'picture'});
  assert.ok(Buffer.from(live).equals(Buffer.from(await toPptx(structuredClone(deck), {fonts}))), `${label}: live is the default`);
  const before = unzipSync(live), after = unzipSync(pictured);
  assert.deepEqual(packageIntegrity(after), packageIntegrity(before), `${label}: the package is whole`);
  const withPicture = [];
  for (let number = 1; number <= deck.slides.length; number++) {
    const xml = slideOf(after, number), relationships = strFromU8(after[`ppt/slides/_rels/slide${number}.xml.rels`]);
    let pictures = 0;
    for (const [, choice, fallback] of xml.matchAll(BLOCK)) {
      if (fallback === undefined) { assert.match(nameOf(choice), /^OPF chart \d+(?::\d+ | mark | comparison | ring | quadrant )/, 'only an overlay shape has no fallback'); continue; }
      if (!/drawingml\/2006\/chart"/.test(choice)) continue;
      pictures++;
      assert.equal(nameOf(fallback), nameOf(choice));
      assert.equal(/\sdescr="[^"]*"/.exec(fallback)?.[0], /\sdescr="[^"]*"/.exec(choice)?.[0], 'the same alt text');
      assert.equal(/<a:xfrm>([\s\S]*?)<\/a:xfrm>/.exec(fallback)[1], /<p:xfrm>([\s\S]*?)<\/p:xfrm>/.exec(choice)[1], 'the same place');
      const target = new RegExp(`Id="${/r:embed="([^"]+)"/.exec(fallback)[1]}"[^>]*Target="\\.\\./([^"]+)"`).exec(relationships)[1];
      assert.deepEqual([...after[`ppt/${target}`].subarray(1, 4)], [80, 78, 71], 'a PNG');
    }
    if (pictures) withPicture.push(number);
    assert.equal(xml.replace(BLOCK, (all, choice, fallback) => fallback && !/drawingml\/2006\/chart"/.test(choice) ? all : choice), slideOf(before, number), `${label} ${number}: the live form is unchanged`);
    const ids = [...xml.matchAll(/<p:cNvPr\b[^>]*?\sid="(\d+)"/g)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length, `${label} ${number}: every object has an id of its own`);
  }
  if (expected) assert.deepEqual(withPicture, expected, 'the charts Keynote draws wrong');
  else assert.ok(withPicture.length > 3, `${label}: bands and bullets get pictures`);
  assert.deepEqual(await read(pictured), await read(live), `${label}: the import does not see the pictures`);
}

// 5. A table with icons beside words has a second form for Keynote: the same words after no-break spaces, in cells with one margin.
{
  const long = Array(14).fill('Waiting for signature & stamp').join(' ');
  const order = {name: 'Orders', slides: [{title: 'Orders', table: {columns: ['Order', 'Status'], rows: [['1042', {value: 'Shipped', icon: 'lucide:truck'}], ['1043', 'Waiting'], ['1044', {value: long, icon: 'lucide:clock'}]]}}, {title: 'Without icons', table: {columns: ['Order'], rows: [['1042']]}}]};
  const options = {fonts, catalogs: [defaultCatalog, galleryIconSets()]};
  const live = await toPptx(structuredClone(order), options), pictured = await toPptx(structuredClone(order), {...options, mixedCharts: 'picture'});
  const parts = unzipSync(pictured), xml = slideOf(parts, 1), [[, choice, fallback], ...more] = [...xml.matchAll(BLOCK)];
  assert.equal(more.length, 0);
  assert.equal(xml.replace(BLOCK, '$1'), slideOf(unzipSync(live), 1), 'PowerPoint reads the table as before');
  assert.equal(slideOf(parts, 2), slideOf(unzipSync(live), 2), 'a table without icons is written once');
  assert.match(choice, /<a:t>Shipped<\/a:t>/);
  assert.match(fallback, /<a:t>\u00a0+Shipped<\/a:t>/);
  const words = /<a:p>(?:(?!<\/a:p>)[\s\S])*signature(?:(?!<\/a:p>)[\s\S])*<\/a:p>/.exec(fallback)[0], lines = [...words.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(match => match[1]);
  assert.ok(lines.length > 1 && lines.length === words.split('<a:br>').length, 'long words keep their lines');
  assert.ok(lines.every(line => /^\u00a0{2,}\S/.test(line)), 'every line leaves room for the icon');
  assert.equal(lines.map(line => line.trim()).join(' '), long.replaceAll('&', '&amp;'));
  assert.match(fallback, /<a:t>Waiting<\/a:t>/);
  const margins = [...fallback.matchAll(/<a:tcPr\b[^>]*\smarL="(\d+)"/g)].map(match => Number(match[1]));
  assert.ok(Math.max(...margins) - Math.min(...margins) < 25_400, 'one margin, but for the look of a cell');
  const ids = [...xml.matchAll(/<p:cNvPr\b[^>]*?\sid="(\d+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'every object has an id of its own');
  assert.deepEqual(await read(pictured), await read(live), 'the import reads the table once, in its first form');
}

// 6. A right-to-left table has a second form for Keynote too, one table width further right, because Keynote puts its right edge at the frame's left edge.
{
  const deck = {name: 'Orders', language: 'he', slides: [{title: '1042', table: {columns: ['1', '2'], rows: [['3', '4']]}}, {title: '1043', language: 'en', table: {columns: ['1', '2'], rows: [['3', '4']]}}]};
  const live = await toPptx(structuredClone(deck), {fonts}), pictured = await toPptx(structuredClone(deck), {fonts, mixedCharts: 'picture'});
  const [[, choice, fallback], ...more] = [...slideOf(unzipSync(pictured), 1).matchAll(BLOCK)];
  assert.equal(more.length, 0);
  assert.equal(slideOf(unzipSync(pictured), 1).replace(BLOCK, '$1'), slideOf(unzipSync(live), 1), 'PowerPoint reads the table as before');
  assert.equal(slideOf(unzipSync(pictured), 2), slideOf(unzipSync(live), 2), 'a left-to-right table is written once');
  const place = xml => Number(/<p:xfrm><a:off x="(-?\d+)"/.exec(xml)[1]);
  const width = [...choice.matchAll(/<a:gridCol w="(\d+)"/g)].reduce((sum, match) => sum + Number(match[1]), 0);
  assert.equal(place(fallback), place(choice) + width);
  assert.deepEqual(await read(pictured), await read(live), 'the import reads the table once, in its first form');
}

// 7. The lines of a radar have no fill in them, which Keynote would draw; a filled radar keeps its fill, and the import reads the same chart.
{
  const deck = {name: 'Skills', slides: ['radar', 'radar-with-markers', 'filled-radar'].map(type => ({title: type, chart: {type, data: two}}))};
  const live = await toPptx(structuredClone(deck), {fonts}), forKeynote = await toPptx(structuredClone(deck), {fonts, mixedCharts: 'picture'});
  const fills = bytes => Object.entries(unzipSync(bytes)).filter(([path]) => /^ppt\/charts\/chart\d+\.xml$/.test(path)).map(([, part]) => strFromU8(part)).map(xml => [/radarStyle val="(\w+)"/.exec(xml)[1], /<\/c:tx>\s*<c:spPr><a:(\w+)/.exec(xml)[1]]);
  assert.deepEqual(Object.fromEntries(fills(live)), {standard: 'solidFill', marker: 'solidFill', filled: 'solidFill'});
  assert.deepEqual(Object.fromEntries(fills(forKeynote)), {standard: 'noFill', marker: 'noFill', filled: 'solidFill'});
  assert.deepEqual(await read(forKeynote), await read(live));
}

// 8. A ring with a slice pulled out, and an axis line of its own: Keynote draws the ring smaller and the line thin and gray. Without them the chart stays live alone.
{
  const share = {columns: ['Product', 'Share'], rows: [['Cloud', 46], ['Devices', 27], ['Other', 27]]}, line = value => ({category: {line: value}});
  const pictures = async chart => {
    const files = unzipSync(await toPptx({name: 'Form', slides: [{title: 'Form', chart}]}, {fonts, mixedCharts: 'picture', svgRasterizer: () => png}));
    return Object.keys(files).filter(path => path.includes('opf-chart-picture')).length;
  };
  assert.equal(await pictures({type: 'doughnut', data: share, slices: {pulled: ['Cloud']}}), 1);
  assert.equal(await pictures({type: 'doughnut', data: share, slices: {hole: 0.7}}), 0);
  assert.equal(await pictures({type: 'column', data: share, axes: line({color: '#17212B', width: 3})}), 1);
  assert.equal(await pictures({type: 'column', data: share, axes: line('none')}), 0);
  assert.equal(await pictures({type: 'column', data: share}), 0);
}

const notes = [];
const alone = await toPptx(structuredClone(own), {fonts, mixedCharts: 'picture', svgRasterizer: () => { throw new Error('no canvas'); }, onDiagnostic: note => notes.push(note)});
assert.equal(notes.filter(note => note.code === 'chart-picture-unavailable').length, 3);
assert.ok(Buffer.from(alone).equals(Buffer.from(await toPptx(structuredClone(own), {fonts}))), 'the live charts alone');
const drawn = unzipSync(await toPptx(structuredClone(own), {fonts, reader: 'keynote', svgRasterizer: () => png}));
assert.equal(Object.keys(drawn).filter(path => path.includes('opf-chart-picture')).length, 3, 'reader "keynote" asks for the pictures');
await assert.rejects(toPptx(own, {fonts, mixedCharts: 'yes'}), error => error instanceof OPFPptxError && error.code === 'invalid-mixed-charts');
console.log('mixed charts pictures: ok');
