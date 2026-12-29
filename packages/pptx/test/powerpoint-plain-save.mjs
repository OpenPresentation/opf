// What a PowerPoint save (16.0 build 20625) changes around a table, a doughnut chart's labels and a title, none of it an edit: it numbers
// the themes of the slide masters before the notes master's, renumbers relationships, drops a link's empty attributes, and drops a point
// label's separator where the series states the same one.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '@openpresentation/opf-pptx';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const table = {columns: ['Phase', 'Budget'], rows: [[['Phase ', {text: 'one', link: 'https://example.com/one'}], '10'], ['Phase two', '20']]};
const deck = {language: 'ar-EG', slides: [
  {title: 'خطة الميناء', text: 'مرحبا', notes: 'ملاحظات'},
  {title: 'Budget', language: 'en-US', table, notes: 'Notes'},
  {title: '港の計画', language: 'ja-JP', text: 'こんにちは'},
  {title: 'Requests', language: 'en-US', chart: {type: 'doughnut', data: {columns: ['Channel', 'Requests'], rows: [['Email', 46], ['Chat', 31], ['Phone', 23]]}, dataLabels: {content: ['category', 'percent'], separator: ': '}, legend: 'none'}},
]};
const files = unzipSync(await toPptx(deck)), read = path => strFromU8(files[path]);
const relsOf = path => path.replace(/([^/]+)$/, '_rels/$1.rels');
const load = async parts => { const codes = [], result = await fromPptx(zipSync(parts), {onDiagnostic: entry => codes.push(`${entry.code} ${entry.path ?? ''}`)}); return {deck: result.presentation ?? result, codes}; };
const before = await load(files);
assert.deepEqual(before.deck.slides[1].table, table);

const saved = {...files}, edit = (path, change) => { const xml = strFromU8(saved[path]), next = change(xml); assert.notEqual(next, xml, path); saved[path] = strToU8(next); };
// Themes: the notes master's (theme2) goes after the other masters'.
const themes = Object.keys(files).filter(path => /^ppt\/theme\/theme\d+\.xml$/.test(path)).length;
assert.ok(themes >= 3, 'a deck with a second slide master and a notes master');
const moved = number => number === 2 ? themes : number > 2 ? number - 1 : number;
for (let number = 1; number <= themes; number += 1) saved[`ppt/theme/theme${moved(number)}.xml`] = files[`ppt/theme/theme${number}.xml`];
for (const path of Object.keys(files).filter(name => /^ppt\/(?:slideMasters|notesMasters|_rels)\/(?:_rels\/)?[^/]+\.rels$/.test(name))) saved[path] = strToU8(read(path).replace(/theme\/theme(\d+)\.xml/g, (_all, number) => `theme/theme${moved(Number(number))}.xml`));
// The linked cell.
const slide = 'ppt/slides/slide2.xml', id = /<a:hlinkClick r:id="([^"]+)"/.exec(read(slide))[1];
edit(slide, xml => xml.replace(/<a:hlinkClick r:id="[^"]+"[^>]*?(\/?)>/g, '<a:hlinkClick r:id="rId88"$1>'));
edit(relsOf(slide), xml => xml.replace(`Id="${id}"`, 'Id="rId88"'));
// The doughnut's point labels.
const chart = Object.keys(files).find(path => /charts\/chart\d+\.xml$/.test(path) && read(path).includes('c:doughnutChart'));
edit(chart, xml => xml.replace(/<c:dLbl>[\s\S]*?<\/c:dLbl>/g, label => label.replace(/<c:separator>[\s\S]*?<\/c:separator>/, '')));
const after = await load(saved);
assert.deepEqual(after.codes, before.codes);
assert.deepEqual(after.deck, before.deck);

// A changed link, a changed theme or another separator is still an edit.
const other = async (path, change) => load({...saved, [path]: strToU8(change(strFromU8(saved[path])))});
assert.ok((await other(relsOf(slide), xml => xml.replace('example.com/one', 'example.com/two'))).codes.some(code => code.startsWith('table-data-provenance-changed')));
assert.ok((await other('ppt/theme/theme1.xml', xml => xml.replace(/<a:accent1>[\s\S]*?<\/a:accent1>/, '<a:accent1><a:srgbClr val="123456"/></a:accent1>'))).codes.some(code => code.startsWith('table-data-provenance-changed')));
assert.ok((await other(chart, xml => xml.replace(/<c:separator>[^<]*/, '<c:separator> | '))).codes.some(code => code.startsWith('chart-look-changed')));

// A left-to-right title after a right-to-left first slide stands at its start, also in a file without OPF's records.
const bare = await toPptx(deck, {provenance: false});
const titles = (await fromPptx(bare)), slides = (titles.presentation ?? titles).slides;
assert.equal(slides[1].design?.title?.align, undefined);
// A line on second axes moves behind the reference lines on the first, and the spaces inside a back picture go.
const image = `data:image/png;base64,${PNG.toString('base64')}`;
const second = {slides: [
  {title: 'Margin', chart: {type: 'combo', data: {columns: ['Quarter', {name: 'Revenue', format: '$#,##0'}, {name: 'Margin', format: '0%'}], rows: [['Q1', 12, 0.31], ['Q2', 18, 0.34]]}, series: [{name: 'Margin', draw: 'line', axis: 'secondary'}], referenceLines: [{value: 15, label: 'Plan'}]}},
  {title: 'Photo', text: 'Harbor', design: {background: {image: {src: image, alt: 'Harbor', overlay: {color: 'dark1', opacity: 0.7}}}}},
]};
const parts = unzipSync(await toPptx(second)), first = await load(parts);
const combo = Object.keys(parts).find(path => /charts\/chart\d+\.xml$/.test(path)), groups = strFromU8(parts[combo]).match(/<c:lineChart>[\s\S]*?<\/c:lineChart>/g);
assert.equal(groups.length, 2);
const resaved = change => ({...parts, [combo]: strToU8(change(strFromU8(parts[combo]).replace(/<c:lineChart>[\s\S]*?<\/c:lineChart>/g, group => groups[1 - groups.indexOf(group)]))),
  'ppt/slides/slide2.xml': strToU8(strFromU8(parts['ppt/slides/slide2.xml']).replace(/<p:(blipFill|spPr)>[\s\S]*?<\/p:\1>/g, xml => xml.replace(/>\s+</g, '><')))});
const again = await load(resaved(xml => xml));
assert.notEqual(strFromU8(resaved(xml => xml)['ppt/slides/slide2.xml']), strFromU8(parts['ppt/slides/slide2.xml']));
assert.deepEqual(again.codes, first.codes);
assert.deepEqual(again.deck, first.deck);
assert.ok((await load(resaved(xml => xml.replace(/<c:v>0\.34</, '<c:v>0.4<')))).codes.some(code => code.startsWith('chart-data-provenance-changed')));

// A table's frame becomes as wide as its columns; a right-to-left one keeps its right edge. Its slide keeps blocks, regions and ids.
const mirrored = {language: 'ar-EG', slides: [{title: 'خطة', blocks: [{id: 'facts', bullets: ['واحد', 'اثنان']}, {id: 'plan', table: {columns: ['أ', 'ب', 'ج'], rows: [['1', '2', '3'], ['4', '5', '6']]}}]}]};
const page = 'ppt/slides/slide1.xml', plain = unzipSync(await toPptx(mirrored)), whole = await load(plain), source = strFromU8(plain[page]);
const FRAME = /(<p:xfrm>\s*<a:off x=")(\d+)("[^>]*>\s*<a:ext cx=")(\d+)(")/, columns = [...source.matchAll(/<a:gridCol w="(\d+)"/g)].reduce((sum, [, width]) => sum + Number(width), 0);
const [, , left, , width] = FRAME.exec(source).map(Number);
// Whatever this deck's own rounding is, one EMU more in a column stands for the case where it differs (the frame follows the columns).
for (const extra of [0, 1, -1]) {
  const total = columns + extra, wide = source.replace(/<a:gridCol w="(\d+)"/, (_all, first) => `<a:gridCol w="${Number(first) + extra}"`)
    .replace(FRAME, (_all, before, _x, between, _cx, after) => `${before}${left - (total - width)}${between}${total}${after}`);
  const kept = await load({...plain, [page]: strToU8(wide)});
  assert.ok(!kept.codes.some(code => code.startsWith('slide-reference-changed')), `${extra}: ${kept.codes}`);
  assert.deepEqual(kept.deck.slides[0].blocks.map(block => block.id), ['facts', 'plan']);
}
const shifted = await load({...plain, [page]: strToU8(source.replace(FRAME, (_all, before, x, ...rest) => `${before}${Number(x) + 5000}${rest.slice(0, 3).join('')}`))});
assert.ok(!whole.codes.some(code => code.startsWith('slide-reference-changed')));
assert.ok(shifted.codes.some(code => code.startsWith('slide-reference-changed')), 'a moved table is an edit');

console.log('powerpoint-plain-save: a save without edits keeps tables with links, themes, label separators, title sides, line order, back pictures and table widths.');
