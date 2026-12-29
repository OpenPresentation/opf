// DD-23: the export writes a table's header row in core's tableHeaderColor of the ground (an sRGB literal) with the header text in the
// text color, no fill on a plain body cell (a:noFill), every cell anchored in the middle between even insets (TABLE_CELL_PADDING), and a
// main-block table's stretched rows (ComposedItem.tableRowHeight) as native row heights, as the preview draws them. DD-26: an agenda's
// badges in cards are written after the card, so PowerPoint draws them over it.
import {bare} from './helpers/bare-theme.mjs';
import assert from 'node:assert/strict';
import {unzipDrawn as unzipSync} from './helpers/drawn-colors.mjs';
import {XMLParser} from 'fast-xml-parser';
import {TABLE_CELL_PADDING, tableHeaderColor} from '@openpresentation/opf/composition';
import {toPptx, resolvePresentation} from './helpers/default-catalog.mjs';

const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const list = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const emu = value => Number(value) / 9525;
const table = {columns: ['Furnace', 'Charge', 'Pour temperature'], rows: [['Old reverberatory', '900 kg', '1,120 °C'], ['New crucible', '350 kg', '1,095 °C']]};
const deck = {
  slides: [
    {layout: 'table', title: 'Two furnaces now share the work', blocks: [{table}]},
    {layout: 'table', design: {background: 'light1'}, title: 'Two furnaces now share the work', blocks: [{table}]},
    {layout: 'table', design: {surface: 'card'}, title: 'Two furnaces now share the work', blocks: [{table}]},
  ],
};
const resolved = resolvePresentation(deck), zip = unzipSync(await toPptx(deck));
for (const [index, slide] of resolved.slides.entries()) {
  const {geometry, design} = slide, item = geometry.items.find(entry => entry.field === 'table');
  const ground = item.frameBox ? design.roles.neutrals.card.hex : design.backgroundColor ?? design.colors.background;
  const xml = parser.parse(new TextDecoder().decode(zip[`ppt/slides/slide${index + 1}.xml`]));
  const frame = list(xml['p:sld']['p:cSld']['p:spTree']['p:graphicFrame']).find(entry => entry['p:nvGraphicFramePr']['p:cNvPr'].name.startsWith('OPF table'));
  const rows = list(frame['a:graphic']['a:graphicData']['a:tbl']['a:tr']);
  assert.equal(rows.length, 3);
  // Native rows of the composed height, as the preview draws them.
  assert.ok(item.tableRowHeight > 54, `slide ${index + 1}: ${item.tableRowHeight}`);
  for (const row of rows) assert.ok(Math.abs(emu(row.h) - item.tableRowHeight) < 0.01, `slide ${index + 1}: row ${emu(row.h)} vs ${item.tableRowHeight}`);
  const header = list(rows[0]['a:tc'])[0]['a:tcPr'], body = list(rows[1]['a:tc'])[0]['a:tcPr'];
  assert.equal(header['a:solidFill']?.['a:srgbClr']?.val, tableHeaderColor(ground, design.colors.text).slice(1).toUpperCase(), `slide ${index + 1}: header fill`);
  assert.ok('a:noFill' in body && !('a:solidFill' in body), `slide ${index + 1}: no fill under a plain body cell`);
  for (const cell of [header, body]) {
    assert.equal(cell.anchor, 'ctr', `slide ${index + 1}: text in the middle of the row`);
    assert.equal(cell.marT, cell.marB, 'even top and bottom insets');
    assert.ok(Math.abs(emu(cell.marT) - TABLE_CELL_PADDING.top) < 0.01, `inset ${emu(cell.marT)}`);
  }
  // The header text is the text color (a theme reference or the literal), not a color picked for an accent fill.
  const run = list(list(list(rows[0]['a:tc'])[0]['a:txBody']['a:p'])[0]['a:r'])[0]['a:rPr'];
  const color = run['a:solidFill'];
  const literal = color['a:srgbClr']?.val;
  if (literal) assert.equal(literal, design.colors.text.slice(1).toUpperCase(), `slide ${index + 1}: header text`);
  else assert.ok(['tx1', 'dk1', 'tx2', 'dk2', 'bg1', 'lt1'].includes(color['a:schemeClr']?.val), `slide ${index + 1}: ${JSON.stringify(color)}`);
}

// DD-26: the agenda's badges sit on its card: the card shape comes first, then the badges.
const agenda = bare({slides: [{layout: 'agenda', design: {surface: 'card'}, title: 'What this report covers', blocks: [{list: ['The casting year', 'Tuning and tone', 'The apprentices', 'Next year’s ring']}]}]});
const [{geometry}] = resolvePresentation(agenda).slides, [steps] = geometry.steps;
const agendaXml = parser.parse(new TextDecoder().decode(unzipSync(await toPptx(agenda))['ppt/slides/slide1.xml']));
const names = list(agendaXml['p:sld']['p:cSld']['p:spTree']['p:sp']).map(shape => shape['p:nvSpPr']['p:cNvPr'].name);
const card = names.findIndex(name => name.startsWith('OPF card ')), badges = names.flatMap((name, at) => name.startsWith(`OPF steps ${steps.path} badge `) ? [at] : []);
assert.ok(card >= 0, 'the card');
assert.equal(badges.length, steps.badges.length);
assert.ok(badges.every(at => at > card), `every badge after its card: ${names.join(' | ')}`);
const firstList = names.findIndex(name => name.startsWith('OPF list '));
if (firstList >= 0) assert.ok(badges.every(at => at < firstList), 'and before the list text');
console.log('DD-23 native tables and DD-26 badges over cards passed.');
