// What a PowerPoint save (16.0 build 20625) changes around a table, a doughnut chart's labels and a title, none of it an edit: it numbers
// the themes of the slide masters before the notes master's, renumbers relationships, drops a link's empty attributes, and drops a point
// label's separator where the series states the same one.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '@openpresentation/opf-pptx';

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
console.log('powerpoint-table-save: a save without edits keeps tables with links, themes, label separators and title sides.');
