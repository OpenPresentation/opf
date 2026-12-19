// OPF 0.38 (FR-18 Q3, Q4 and the title slide color, the owner's picks of 2026-12-18): the PPTX export follows core's composed boxes.
// A deck's title rule replaces a cover's accent bar (one native rule, below, at core's box); a full title rule below stands under the
// subtitle; design.title.color does not reach a title slide, whose title keeps the text color of its ground, and design.titleSlide.title.color does.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {XMLParser} from 'fast-xml-parser';
import {resolvePresentation, toPptx} from './helpers/default-catalog.mjs';

const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false}), list = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const emu = value => Number(value) / 9525;
const shapesOf = (zip, index) => list(parser.parse(new TextDecoder().decode(zip[`ppt/slides/slide${index + 1}.xml`]))['p:sld']['p:cSld']['p:spTree']['p:sp']);
const rulesOf = (zip, index) => shapesOf(zip, index).filter(shape => shape['p:nvSpPr']['p:cNvPr'].name.startsWith('OPF title rule '));
const sameBox = (shape, box, label) => {
  const frame = shape['p:spPr']['a:xfrm'];
  for (const [actual, expected] of [[frame['a:off'].x, box.x], [frame['a:off'].y, box.y], [frame['a:ext'].cx, box.width], [frame['a:ext'].cy, box.height]]) assert.ok(Math.abs(emu(actual) - expected) < .02, `${label}: ${emu(actual)} vs ${expected}`);
};

const hairline = {position: 'below', length: 'full', thickness: 1};
const deck = {design: {theme: 'studio', title: {rule: hairline}}, slides: [
  {layout: 'cover', title: 'Annual review', subtitle: 'What we shipped this year'},
  {title: 'Revenue grew in every region', subtitle: 'Fiscal year 2026', items: ['North up twelve percent', 'South up nine percent']},
  {layout: 'section', title: 'Part two', design: {title: {rule: 'none'}}},
]};
const geometry = resolvePresentation(deck).slides.map(slide => slide.geometry);
const zip = unzipSync(await toPptx(deck));
// The cover: the deck's hairline replaces the layout's bar: one rule, below, under the subtitle, at core's box.
assert.equal(geometry[0].titleRule.position, 'below');
const [coverRule, ...extra] = rulesOf(zip, 0);
assert.equal(extra.length, 0, 'one rule on the cover, not the bar and the deck rule');
sameBox(coverRule, geometry[0].titleRule.box, 'cover rule');
// The content slide: the full rule stands under the subtitle.
const subtitle = geometry[1].items.find(item => item.field === 'subtitle');
assert.ok(geometry[1].titleRule.box.y >= subtitle.box.y + subtitle.box.height - .5);
sameBox(rulesOf(zip, 1)[0], geometry[1].titleRule.box, 'content rule');
// The section: the slide's none removes the layout's bar.
assert.equal(rulesOf(zip, 2).length, 0);

// The title color of a title slide.
const titleColor = (bytes, index) => {
  const xml = new TextDecoder().decode(unzipSync(bytes)[`ppt/slides/slide${index + 1}.xml`]);
  const title = /<p:sp>(?:(?!<\/p:sp>)[\s\S])*?<p:ph type="(?:ctrTitle|title)"[\s\S]*?<\/p:sp>/.exec(xml)?.[0] ?? '';
  return /<a:rPr[^>]*>\s*<a:solidFill>\s*<a:(srgbClr|schemeClr) val="([^"]+)"/.exec(title)?.slice(1).join(':');
};
const slides = [{layout: 'section', title: 'Part two'}, {layout: 'cover', title: 'Annual review'}, {title: 'Revenue', items: ['North']}];
const plain = await toPptx({design: {theme: 'studio'}, slides}), primary = await toPptx({design: {theme: 'studio', title: {color: 'primary'}}, slides});
assert.equal(titleColor(primary, 0), titleColor(plain, 0), 'the section title keeps the color of its ground');
assert.equal(titleColor(primary, 1), titleColor(plain, 1), 'the cover title keeps the color of its ground');
assert.notEqual(titleColor(primary, 2), titleColor(plain, 2), 'the content title takes design.title.color');
const own = await toPptx({design: {theme: 'studio', title: {color: 'primary'}, titleSlide: {title: {color: '#C8102E'}}}, slides});
assert.match(titleColor(own, 0) ?? '', /C8102E/i, 'design.titleSlide.title.color colors the section title');
// The slide's own design.title applies on its title slide (color and size), over the deck's design.titleSlide.title.
const titleSize = (bytes, index) => {
  const xml = new TextDecoder().decode(unzipSync(bytes)[`ppt/slides/slide${index + 1}.xml`]);
  const title = /<p:sp>(?:(?!<\/p:sp>)[\s\S])*?<p:ph type="(?:ctrTitle|title)"[\s\S]*?<\/p:sp>/.exec(xml)?.[0] ?? '';
  return Number(/<a:rPr[^>]*\bsz="(\d+)"/.exec(title)?.[1]) / 100;
};
const slideOwn = await toPptx({design: {theme: 'studio', title: {color: 'primary'}, titleSlide: {title: {color: '#C8102E', fontSize: 60}}},
  slides: [{layout: 'section', title: 'Part two', design: {title: {color: '#1F6FEB', fontSize: 40}}}, {layout: 'cover', title: 'Annual review', design: {title: {color: '#1F6FEB', fontSize: 40}}}]});
for (const index of [0, 1]) {
  assert.match(titleColor(slideOwn, index) ?? '', /1F6FEB/i, `slide ${index + 1}: the slide's own title color`);
  assert.equal(titleSize(slideOwn, index), 40, `slide ${index + 1}: the slide's own title size`);
}
console.log('title-rule-title-slides: ok');
