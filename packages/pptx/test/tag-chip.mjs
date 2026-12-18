// OPF 0.38 (F5): design.tag.chip exports as the native preset at core's box (geometry.tagChip), under the tag's text box, tagged as the
// heading's drawing (OPF_TITLE_RULE_V1, the tag's path), and import consumes it; the tag's text takes the chip's text color.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {XMLParser} from 'fast-xml-parser';
import {fromPptx, resolvePresentation, toPptx} from './helpers/default-catalog.mjs';

const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false}), list = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const deck = {design: {background: 'light1', tag: {chip: {}}}, slides: [
  {tag: 'Quarterly review', title: 'Revenue grew in every region', items: ['North', 'South']},
  {tag: 'Part 2', title: 'How we deliver', items: ['Teams'], design: {tag: {chip: {shape: 'rect', fill: 'light2', color: 'accent2'}}}},
  {title: 'No tag, no chip', items: ['One']},
]};
const geometry = resolvePresentation(deck).slides.map(slide => slide.geometry);
assert.equal(geometry[2].tagChip, undefined);
const bytes = await toPptx(deck), zip = unzipSync(bytes), emu = value => Number(value) / 9525;
for (const [index, slide] of geometry.entries()) {
  const xml = new TextDecoder().decode(zip[`ppt/slides/slide${index + 1}.xml`]), shapes = list(parser.parse(xml)['p:sld']['p:cSld']['p:spTree']['p:sp']);
  const names = shapes.map(shape => shape['p:nvSpPr']['p:cNvPr'].name);
  const chips = shapes.filter(shape => shape['p:nvSpPr']['p:cNvPr'].name.startsWith('OPF tag chip '));
  if (!slide.tagChip) { assert.equal(chips.length, 0); continue; }
  assert.equal(chips.length, 1);
  const [chip] = chips, position = chip['p:spPr']['a:xfrm'], {box} = slide.tagChip;
  assert.equal(chip['p:spPr']['a:prstGeom'].prst, slide.tagChip.shape);
  assert.equal(slide.tagChip.shape, index === 0 ? 'roundRect' : 'rect');
  for (const [actual, expected] of [[position['a:off'].x, box.x], [position['a:off'].y, box.y], [position['a:ext'].cx, box.width], [position['a:ext'].cy, box.height]]) assert.ok(Math.abs(emu(actual) - expected) < .02, `${actual} vs ${expected}`);
  assert.equal(chip['p:spPr']['a:solidFill']['a:schemeClr']?.val, index === 0 ? 'accent1' : 'bg2');
  assert.ok(chip['p:nvSpPr']['p:nvPr']['p:custDataLst'], 'tagged');
  // The chip is drawn under the tag's text: it comes first in the shape tree.
  const tagText = shapes.findIndex(shape => JSON.stringify(shape['p:txBody'] ?? '').includes(index === 0 ? 'Quarterly review' : 'Part 2'));
  assert.ok(tagText > names.indexOf(chip['p:nvSpPr']['p:cNvPr'].name), 'the chip is under the tag');
  // The tag's text color on the chip: the scheme's light color on the primary, the chip's own accent2 on the second slide.
  const runColors = JSON.stringify(shapes[tagText]['p:txBody']);
  assert.match(runColors, index === 0 ? /"val":"(bg1|FFFFFF)"|"val":"FFFFFF"/ : /"val":"accent2"/);
}
const imported = await fromPptx(bytes);
assert.deepEqual(imported.slides.map(slide => (slide.blocks ?? []).length), [0, 0, 0], 'no chip imports as content');
assert.deepEqual(imported.slides.map(slide => slide.tag), deck.slides.map(slide => slide.tag));
console.log('tag-chip: ok');
