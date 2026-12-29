// OPF 0.40 (opf#1953): a table's look is a real PowerPoint table style, its gap wide lines in the ground's color, the icons of its cells shapes in
// one group with it; import reads all of it back, also after an edit in PowerPoint.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets} from '@openpresentation/gallery/icon-sets';
import {fromPptx, toPptx} from '../dist/index.js';

const catalogs = [gallery, galleryIconSets()];
const yes = {icon: 'lucide:check', alt: 'Yes & more'}, no = {icon: 'lucide:minus', alt: 'No'};
const columns = ['Plan', 'Free', 'Pro'], rows = [['Seats', 'One', 'Ten'], ['Decks', 'Five', 'Fifty'], ['Help', 'Forum', 'Phone']];
const tables = {
  lines: {columns, rows},
  banded: {style: 'banded', columns, rows},
  grid: {style: 'grid', columns, rows},
  plain: {style: {preset: 'plain', header: {color: 'accent2'}}, columns, rows},
  icons: {highlight: {columns: ['Pro']}, columns, rows: [['Seats', yes, yes], ['Decks', no, {icon: 'lucide:truck', value: 'Shipped'}]]},
  tiles: {gap: 8, columns: ['', {paragraphs: [{text: 'Free'}, {text: '$0 a month', fontSize: 12}]}, 'Pro'], rows},
};
const names = Object.keys(tables), at = name => names.indexOf(name);
const deck = {name: 'Looks', language: 'en', slides: names.map(name => ({title: `The ${name} table`, table: tables[name]}))};
const bytes = await toPptx(deck, {catalogs}), files = unzipSync(bytes);
const slide = name => strFromU8(files[`ppt/slides/slide${at(name) + 1}.xml`]);
const styles = strFromU8(files['ppt/tableStyles.xml']);
const styleOf = name => { const id = /<a:tableStyleId>([^<]+)</.exec(slide(name))?.[1]; return id && new RegExp(`<a:tblStyle styleId="${id.replace(/[{}]/g, '\\$&')}" styleName="([^"]+)">([\\s\\S]*?)</a:tblStyle>`).exec(styles); };
const cellsOf = name => [...slide(name).matchAll(/<a:tc\b[^>]*>[\s\S]*?<\/a:tc>/g)].map(match => match[0]);

// The default look names no style and writes what it always wrote.
assert.doesNotMatch(slide('lines'), /tableStyleId|bandRow/);
assert.match(cellsOf('lines')[0], /<a:lnB /);

// A look is a style of the file, and its cells write no fill, line or text color of their own.
assert.deepEqual(['banded', 'grid', 'plain', 'tiles'].map(name => styleOf(name)[1]), ['OPF Banded', 'OPF Grid', 'OPF Plain', 'OPF Lines Tiles']);
for (const name of ['banded', 'grid', 'plain']) for (const cell of cellsOf(name)) assert.doesNotMatch(cell, /<a:ln[LRTB]\b|<a:solidFill>|<a:noFill/, name);
assert.match(slide('banded'), /<a:tblPr firstRow="1" bandRow="1">/);
assert.match(styleOf('banded')[2], /<a:band1H>[\s\S]*<a:firstRow>[\s\S]*<a:schemeClr val="accent1"\/>/);
// The colors follow PowerPoint's background styles: grays are transforms of the text or background, and text on a fill that stays names its slot.
for (const name of ['banded', 'grid', 'plain', 'tiles']) assert.doesNotMatch(styleOf(name)[2], /<a:srgbClr val="(?!FFFFFF|000000)/, name);
assert.doesNotMatch(styleOf('plain')[2] + styleOf('banded')[2], /<a:firstRow><a:tcTxStyle b="on"><a:fontRef idx="minor"\/><a:schemeClr val="bg1"/);
// Every edge is stated: PowerPoint draws a black grid for one a style leaves out.
for (const name of ['banded', 'grid', 'plain', 'tiles']) for (const edge of ['left', 'right', 'top', 'bottom', 'insideH', 'insideV']) assert.match(styleOf(name)[2], new RegExp(`<a:wholeTbl>[\\s\\S]*<a:${edge}><a:ln\\b[\\s\\S]*</a:wholeTbl>`), `${name} ${edge}`);
assert.match(slide('tiles'), /b="0"[^>]*>(?:(?!<a:t>)[\s\S])*<a:t>\$0 a month/, 'the line under a header is regular over the bold of the style');
assert.equal(new Set([...styles.matchAll(/styleId="([^"]+)"/g)].map(match => match[1])).size, (styles.match(/<a:tblStyle /g) ?? []).length);
assert.equal(strFromU8(unzipSync(await toPptx(deck, {catalogs}))['ppt/tableStyles.xml']), styles, 'the same deck writes the same styles');

// The icons and their table are one group; each icon says its alt; the highlighted column is filled in the cells.
const group = /<p:grpSp><p:nvGrpSpPr><p:cNvPr id="\d+" name="OPF table \d+ group"\/>[\s\S]*?<\/p:grpSp>/.exec(slide('icons'))[0];
assert.match(group, /<p:graphicFrame>[\s\S]*<a:graphicFrameLocks\/>/);
assert.equal((group.match(/descr="Yes &amp; more"/g) ?? []).length, 2);
assert.equal(new Set([...group.matchAll(/name="OPF icon (\S+) /g)].map(match => match[1])).size, 4);
assert.match(cellsOf('icons')[2], /<a:solidFill>[\s\S]*<a:t>Pro/);

// Unchanged, every table comes back as written.
const imported = await fromPptx(bytes, {catalogs}), tableAt = (deck, name) => { const found = deck.slides[at(name)]; return found.table ?? found.blocks.find(block => block.table).table; };
for (const name of names) assert.deepEqual(tableAt(imported, name), tables[name], name);

const edited = async (name, change) => {
  const part = `ppt/slides/slide${at(name) + 1}.xml`, xml = strFromU8(files[part]), next = change(xml);
  assert.notEqual(next, xml, `the ${name} edit changes the slide`);
  return tableAt(await fromPptx(zipSync({...files, [part]: strToU8(next)}), {catalogs}), name);
};
const textOf = cell => { const value = cell?.value ?? cell; return Array.isArray(value) ? value.map(run => run.text).join('') : value; };
// One cell's text edited: the look stays, and the cell takes no fill or lines from it.
const retyped = await edited('banded', xml => xml.replace('<a:t>Ten</a:t>', '<a:t>Twelve</a:t>'));
assert.equal(retyped.style, 'banded');
assert.equal(textOf(retyped.rows[0][2]), 'Twelve');
assert.deepEqual([retyped.rows[0][2].style?.fill, retyped.rows[0][2].style?.borders, retyped.rows[0][2].style?.padding], [undefined, undefined, undefined]);
// Banded rows switched off in PowerPoint: no shading, the header as it was.
const unbanded = await edited('banded', xml => xml.replace(' bandRow="1"', ''));
assert.equal(unbanded.style.preset, 'plain');
assert.match(unbanded.style.header.fill, /^#[0-9A-F]{6}$/i);
// A gap survives an edit without its tiles' insets becoming padding.
const tile = await edited('tiles', xml => xml.replace('<a:t>Ten</a:t>', '<a:t>Twelve</a:t>'));
assert.equal(tile.gap, 8);
assert.equal(tile.rows[0][2].style?.padding, undefined);
// The group moved, and an icon deleted.
const moved = await edited('icons', xml => xml.replace(/(name="OPF table \d+ group"\/>[\s\S]*?<a:off x=")(\d+)/, (_match, head, x) => `${head}${Number(x) + 91440}`));
assert.deepEqual(moved.rows, tables.icons.rows);
const deleted = await edited('icons', xml => xml.replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*name="OPF icon [^"]*rows\.0\.1\.icon [^"]*"[\s\S]*?<\/p:sp>/g, ''));
assert.deepEqual(deleted.rows, [['Seats', '', yes], tables.icons.rows[1]]);
// Text typed beside an icon keeps the icon.
const beside = await edited('icons', xml => xml.replace('<a:t>Shipped</a:t>', '<a:t>Sent</a:t>'));
assert.deepEqual([beside.rows[1][2].icon, textOf(beside.rows[1][2]), beside.rows[1][2].style?.padding], ['lucide:truck', 'Sent', undefined]);

// A save in PowerPoint without edits: identity extensions, attributes in another order, no whitespace, a frame as wide as its columns.
{
  let id = 0;
  const EXT = (uri, name) => `<a:extLst><a:ext uri="{${uri}}"><a16:${name} xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" val="${10000 + id++}"/></a:ext></a:extLst>`;
  const save = xml => xml
    .replace(/<a:pPr\b([^>]*)>/g, (_match, attributes) => `<a:pPr${[...attributes.matchAll(/\s[\w:]+="[^"]*"/g)].reverse().join('')}>`)
    .replace(/(<a:tcPr\b[^>]*)>\s*<\/a:tcPr>/g, '$1/>').replace(/\s+(<\/a:tcPr>|<\/a:tc>)/g, '$1')
    .replace(/<a:gridCol w="(\d+)"\/>/g, (_match, width) => `<a:gridCol w="${width}">${EXT('9D8B030D-6E8A-4147-A177-3AD203B41FA5', 'colId')}</a:gridCol>`)
    .replace(/<\/a:tc><\/a:tr>/g, () => `</a:tc>${EXT('0D108BD9-81ED-4DB2-BD59-A6C34878D82A', 'rowId')}</a:tr>`);
  for (const name of names) {
    const [, width] = /<p:graphicFrame>[\s\S]*?<a:ext cx="(\d+)"/.exec(slide(name)), columnsWidth = [...slide(name).matchAll(/<a:gridCol w="(\d+)"/g)].reduce((sum, match) => sum + Number(match[1]), 0);
    if (!['lines', 'icons'].includes(name)) assert.equal(Number(width), columnsWidth, `${name}: the frame is as wide as its columns`);
  }
  const notes = [], saved = await fromPptx(zipSync(Object.fromEntries(Object.entries(files).map(([part, data]) => [part, /^ppt\/slides\/slide\d+\.xml$/.test(part) ? strToU8(save(strFromU8(data))) : data]))), {catalogs, onDiagnostic: note => notes.push(note)});
  for (const name of names) assert.deepEqual(tableAt(saved, name), tables[name], `${name} after a save`);
  assert.deepEqual(notes.filter(note => /table|slide-reference/.test(note.code)), []);
}
// Every cell restyled in PowerPoint, one icon deleted and the table moved: the other icons stay with their words.
const restyled = await edited('icons', xml => xml.replace(/<a:tcPr\b/g, '<a:tcPr anchorCtr="1"').replace(/(name="OPF table \d+ group"\/>[\s\S]*?<a:off x=")(\d+)/, (_match, head, x) => `${head}${Number(x) + 91440}`)
  .replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*name="OPF icon [^"]*rows\.0\.1\.icon [^"]*"[\s\S]*?<\/p:sp>/g, ''));
assert.deepEqual(restyled.rows.map(row => row.slice(1).map(cell => cell?.icon)), [[undefined, 'lucide:check'], ['lucide:minus', 'lucide:truck']]);
assert.deepEqual([restyled.rows[0][2].alt, textOf(restyled.rows[1][2]), restyled.rows[0][1]?.style?.padding, restyled.rows[1][2].style?.padding], ['Yes & more', 'Shipped', undefined, undefined]);

// A look set for the deck or a slide returns to where it was written; a style picked in PowerPoint is the table's own.
{
  const look = {preset: 'lines', header: {fill: 'accent1', color: 'light1'}, body: {fill: 'light2'}}, table = {columns, rows};
  const designed = {name: 'Designed', design: {table: {preset: 'grid'}}, slides: [{title: 'Deck', table}, {title: 'Slide', design: {table: look}, table}, {title: 'Own', table: {...table, style: 'banded'}}]};
  const parts = unzipSync(await toPptx(designed, {catalogs})), idOf = index => /<a:tableStyleId>([^<]+)</.exec(strFromU8(parts[`ppt/slides/slide${index}.xml`]))[1];
  const back = await fromPptx(zipSync(parts));
  assert.deepEqual([back.design.table, back.slides.map(({design}) => design?.table), back.slides.map(({table}) => table.style)], [{preset: 'grid'}, [undefined, look, undefined], [undefined, undefined, 'banded']]);
  parts['ppt/slides/slide2.xml'] = strToU8(strFromU8(parts['ppt/slides/slide2.xml']).replace(idOf(2), idOf(3)));
  assert.equal((await fromPptx(zipSync(parts))).slides[1].table.style.header.fill.toUpperCase(), '#046B56');
}
// A gap over a picture is reported.
const notes = [];
await toPptx({name: 'Gap', slides: [{title: 'Over a gradient', design: {background: {gradient: {angle: 90, stops: [{color: '#FFFFFF', position: 0}, {color: '#CCDDFF', position: 1}]}}}, table: tables.tiles}]}, {catalogs, onDiagnostic: note => notes.push(note)});
assert.deepEqual(notes.filter(note => note.feature === 'table-gap-ground').map(note => note.code), ['export-lossy']);
console.log('table looks passed: table styles, a highlighted column, a gap, grouped icons, and the round trip after edits.');
