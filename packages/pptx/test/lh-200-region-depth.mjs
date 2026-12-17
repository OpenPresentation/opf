// LH-200: a layout record nests four levels of region lists. The export writes the record as PowerPoint's own slide layout with
// one placeholder per region, the fourth level included, and the slide uses that layout and draws every block. A record with a
// fifth level is refused with the layout-template issue (a validate finding).
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {toPptx} from '../dist/index.js';

const card = name => ({name, accepts: ['metric', 'text'], max: 1});
const board = {name: 'Card board', direction: 'column', regions: [{name: 'title'}, {direction: 'row', regions: [
  {name: 'lead', size: 2, accepts: ['text'], max: 1, anchor: {y: 'middle'}},
  {direction: 'column', size: 3, regions: [card('wide'), {direction: 'row', regions: [card('left'), card('right')]}]},
]}]};
const deeper = structuredClone(board);
deeper.regions[1].regions[1].regions[1].regions[1] = {direction: 'column', regions: [card('right'), {name: 'below', accepts: ['text'], max: 1}]};
const slide = {layout: 'board', title: 'Spring orders at the bakery', blocks: [
  {text: 'Three shops ordered more rye than last spring.', region: 'lead'},
  {metric: {value: '1,240', label: 'loaves a week'}, region: 'wide'},
  {metric: {value: '18%', label: 'more rye'}, region: 'left'},
  {metric: {value: '3', label: 'new shops'}, region: 'right'},
]};
const deck = record => ({name: 'Depth', slides: [slide], catalogs: {custom: {layouts: {board: record}}}});

const files = unzipSync(await toPptx(deck(board), {catalogs: [gallery]}));
const text = name => strFromU8(files[name]);
const layoutName = /Target="\.\.\/slideLayouts\/(slideLayout\d+\.xml)"/.exec(text('ppt/slides/_rels/slide1.xml.rels'))?.[1];
assert.ok(layoutName, 'the slide names a slide layout');
const layout = text(`ppt/slideLayouts/${layoutName}`);
assert.ok(layout.includes('<p:cSld name="Card board">'), 'the slide uses the record as its own layout');
// One placeholder per region, the pair on the fourth level included; its frame is the region's cell (EMU, 12700 per point).
const frame = name => {
  const shape = layout.split('<p:sp>').find(part => part.includes(`name="${name}"`));
  assert.ok(shape, `${name}: placeholder`);
  const [, x, y] = /<a:off x="(\d+)" y="(\d+)"\/>/.exec(shape);
  const [, cx, cy] = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(shape);
  return {x: Number(x), y: Number(y), width: Number(cx), height: Number(cy)};
};
const [lead, wide, left, right] = ['lead', 'wide', 'left', 'right'].map(frame);
assert.ok(lead.x + lead.width <= wide.x, 'the lead is at the start of the board');
assert.ok(wide.y + wide.height <= left.y, 'the wide card is above the pair');
assert.equal(left.y, right.y, 'the pair shares one row');
assert.ok(left.x + left.width <= right.x, 'the pair is side by side');
assert.ok(Math.abs(wide.x - left.x) <= 12700 && Math.abs(wide.x + wide.width - (right.x + right.width)) <= 12700, 'the wide card spans the pair');
// The slide's blocks are drawn: every value and the lead text are on the slide.
const slideXml = text('ppt/slides/slide1.xml');
for (const value of ['1,240', '18%', 'new shops', 'Three shops ordered']) assert.ok(slideXml.includes(value), `slide draws ${value}`);

// A fifth level: the export refuses the record with the same typed issue as composition.
await assert.rejects(toPptx(deck(deeper), {catalogs: [gallery]}), error => error.name === 'OPFLayoutTemplateError' && error.code === 'layout-template');
console.log('lh-200-region-depth: a four-level record exports as a native layout with a placeholder per region');
