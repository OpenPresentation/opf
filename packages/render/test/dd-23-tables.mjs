// DD-23: the preview draws a table's header row on core's tableHeaderColor of the ground (the slide background, or the card fill inside a
// card) with the header text in the text color, no fill under a plain body cell, and a main-block table's stretched rows
// (ComposedItem.tableRowHeight). DD-26: an agenda's badges in cards are drawn over the card, not under it.
import assert from 'node:assert/strict';
import {tableHeaderColor} from '@openpresentation/opf/composition';
import {toSvg, resolvePresentation} from './catalog-harness.mjs';

const attrs = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const rects = (svg) => [...svg.matchAll(/<rect\b([^>]*?)\/?>/g)].map(([whole, a], index) => ({...attrs(a), at: svg.indexOf(whole), index}));
const table = {columns: ['Furnace', 'Charge', 'Pour temperature'], rows: [['Old reverberatory', '900 kg', '1,120 °C'], ['New crucible', '350 kg', '1,095 °C']]};
const deck = {
  slides: [
    {layout: 'table', title: 'Two furnaces now share the work', blocks: [{table}]},
    {layout: 'table', design: {contentBox: true}, title: 'Two furnaces now share the work', blocks: [{table}]},
    {layout: 'table', design: {background: 'light1'}, title: 'Two furnaces now share the work', blocks: [{table}]},
  ],
};
const resolved = resolvePresentation(deck), svgs = toSvg(deck, {trace: true});
for (const [index, svg] of svgs.entries()) {
  const {geometry, design} = resolved.slides[index], item = geometry.items.find((entry) => entry.field === 'table');
  const ground = item.frameBox ? design.roles.neutrals.card.hex : design.backgroundColor ?? design.colors.background;
  const cells = rects(svg);
  const header = cells.find((rect) => rect['data-opf-path'] === `slides.${index}.blocks.0.table.columns.0`);
  const body = cells.find((rect) => rect['data-opf-path'] === `slides.${index}.blocks.0.table.rows.0.0`);
  assert.ok(header && body, `slide ${index + 1}: header and body cells`);
  assert.equal(header.fill.toUpperCase(), tableHeaderColor(ground, design.colors.text).toUpperCase(), `slide ${index + 1}: the header is the ground mixed toward the text`);
  assert.equal(body.fill, 'none', `slide ${index + 1}: a plain body cell has no fill`);
  // The header text is the text color, bold.
  const headerText = svg.match(new RegExp(`<text\\b([^>]*data-opf-path="slides\\.${index}\\.blocks\\.0\\.table\\.columns\\.0"[^>]*)>`))?.[1] ?? svg.match(new RegExp(`data-opf-path="slides\\.${index}\\.blocks\\.0\\.table\\.columns\\.0"[^>]*>\\s*<text\\b([^>]*)>`))?.[1];
  assert.ok(headerText, `slide ${index + 1}: the header text`);
  assert.equal(attrs(headerText).fill?.toUpperCase(), design.colors.text.toUpperCase(), `slide ${index + 1}: header text in the text color`);
  // Stretched rows: every row of the main-block table is the composed row height.
  assert.ok(item.tableRowHeight > 54, `slide ${index + 1}: ${item.tableRowHeight}`);
  const rowHeights = cells.filter((rect) => /\.table\.(columns|rows\.\d+)\.0$/.test(rect['data-opf-path'] ?? '')).map((rect) => Number(rect.height));
  assert.equal(rowHeights.length, 3);
  for (const height of rowHeights) assert.ok(Math.abs(height - item.tableRowHeight) < 0.01, `slide ${index + 1}: ${height} vs ${item.tableRowHeight}`);
}

// DD-26: an agenda in cards (design.contentBox) draws its badges after the card, so the numerals stay on the primary circles.
const agenda = {slides: [{layout: 'agenda', design: {contentBox: true}, title: 'What this report covers', blocks: [{items: ['The casting year', 'Tuning and tone', 'The apprentices', 'Next year’s ring']}]}]};
const [agendaSvg] = toSvg(agenda, {trace: true}), {geometry} = resolvePresentation(agenda).slides[0];
const card = geometry.items.find((item) => item.frameBox)?.frameBox;
assert.ok(card && geometry.steps?.length, 'the agenda has a card and badges');
const cardAt = rects(agendaSvg).find((rect) => Number(rect.x) === card.x && Number(rect.y) === card.y && Number(rect.width) === card.width)?.at;
const circles = [...agendaSvg.matchAll(/<circle\b/g)].map((match) => match.index);
assert.equal(circles.length, geometry.steps[0].badges.length);
assert.ok(cardAt !== undefined && circles.every((at) => at > cardAt), 'every badge is drawn after (over) its card');
// Without cards the badges stay under the content, before the first text.
const [plainSvg] = toSvg({slides: [{...agenda.slides[0], design: undefined}]}, {trace: true});
assert.ok(plainSvg.indexOf('<circle') < plainSvg.indexOf('data-opf-path="slides.0.blocks.0'), 'without a card the badges come before the list');
console.log('DD-23 tables and DD-26 badges over cards passed.');
