// LH-200: a layout record nests four levels of region lists. The renderer draws each block of a four-level board in the cell
// core composed for it, and a record with a fifth level (a validate finding) still draws: the slide composes automatically.
import assert from 'node:assert/strict';
import {resolvePresentation, toSvg} from './catalog-harness.mjs';

const card = name => ({name, accepts: ['metric', 'text'], max: 1});
// Level 1: the record's column. Level 2: a row (lead beside the cards). Level 3: a column of cards. Level 4: a pair side by side.
const board = {name: 'Card board', direction: 'column', regions: [{name: 'title'}, {direction: 'row', regions: [
  {name: 'lead', size: 2, accepts: ['text'], max: 1, anchor: {y: 'middle'}},
  {direction: 'column', size: 3, regions: [card('wide'), {direction: 'row', regions: [card('left'), card('right')]}]},
]}]};
const deeper = structuredClone(board);
deeper.regions[1].regions[1].regions[1].regions[1] = {direction: 'column', regions: [card('right'), {name: 'below', accepts: ['text'], max: 1}]};
const deck = record => ({name: 'Depth', slides: [{layout: 'board', title: 'Spring orders at the bakery', blocks: [
  {text: 'Three shops ordered more rye than last spring.', region: 'lead'},
  {metric: {value: '1,240', label: 'loaves a week'}, region: 'wide'},
  {metric: {value: '18%', label: 'more rye'}, region: 'left'},
  {metric: {value: '3', label: 'new shops'}, region: 'right'},
]}], catalogs: {custom: {layouts: {board: record}}}});

const num = (attrs, name) => Number(new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1]);
const traced = (svg, path) => {
  const attrs = [...svg.matchAll(/<g\b([^>]*)>/g)].map(match => match[1]).find(candidate => candidate.includes(`data-opf-path="${path}"`) && candidate.includes('data-opf-box-y='));
  assert.ok(attrs, `${path}: traced box`);
  return {x: num(attrs, 'data-opf-box-x'), y: num(attrs, 'data-opf-box-y'), width: num(attrs, 'data-opf-box-width'), height: num(attrs, 'data-opf-box-height')};
};
const inside = (inner, outer, label) => assert.ok(inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5 && inner.x + inner.width <= outer.x + outer.width + 0.5 && inner.y + inner.height <= outer.y + outer.height + 0.5, `${label}: ${JSON.stringify(inner)} inside ${JSON.stringify(outer)}`);

// Four levels: the regions are where the record puts them, and each block is drawn inside its own region.
const four = deck(board);
const [bound] = resolvePresentation(four).slides;
const region = name => bound.geometry.regions.find(entry => entry.name === name);
assert.deepEqual(bound.geometry.regions.map(entry => entry.name), ['lead', 'wide', 'left', 'right']);
const svg = toSvg(four, 1, {trace: true});
const paths = {lead: 'slides.0.blocks.0.text', wide: 'slides.0.blocks.1.metric.value', left: 'slides.0.blocks.2.metric.value', right: 'slides.0.blocks.3.metric.value'};
for (const [name, path] of Object.entries(paths)) inside(traced(svg, path), region(name).box, name);
const [lead, wide, left, right] = ['lead', 'wide', 'left', 'right'].map(name => region(name).box);
assert.ok(lead.x + lead.width <= wide.x, 'the lead is at the start of the board');
assert.ok(wide.y + wide.height <= left.y, 'the wide card is above the pair');
assert.ok(Math.abs(left.y - right.y) < 0.5 && left.x + left.width <= right.x, 'the pair is side by side, on the fourth level');
for (const text of ['1,240', '18%', '3', 'Three shops ordered']) assert.ok(svg.includes(text), `draws ${text}`);

// Five levels: validate reports opf/layout-template, and rendering refuses the embedded record with that finding at its
// exact path (docs/validate.md), never an internal error.
const five = deck(deeper);
assert.throws(() => toSvg(five, 1), error => error.code === 'invalid-opf' && error.details?.findings?.some(f => f.ruleId === 'opf/layout-template' && f.path === '/catalogs/custom/layouts/board/regions/1/regions/1/regions/1/regions/1/regions'));
console.log('lh-200-region-depth: four levels draw in their cells; a fifth level is refused with the layout-template issue');
