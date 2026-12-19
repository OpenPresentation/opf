// OPF 0.38 title keys: the preview draws a title rule and a subtitle rule (geometry.titleRule, geometry.subtitleRule) where core composes
// them, a rule's own color when design.title.rule sets one, and a title in design.title.color. A full title rule below stands under the
// subtitle. design.title.color does not reach a title slide (the studio section keeps its light title on its green ground); design.titleSlide.title.color does.
import assert from 'node:assert/strict';
import {resolvePresentation, toSvg} from './catalog-harness.mjs';

const deck = {design: {background: 'light1', title: {color: '#7A1F5C', rule: {position: 'below', length: 'full', thickness: 3, color: '#1F7A4D'}}, subtitle: {rule: 'above'}}, slides: [
  {title: 'Revenue grew in every region', subtitle: 'Quarterly review', items: ['North up twelve percent on last year', 'South held steady through the winter']},
  {title: 'Revenue grew in every region', items: ['North up twelve percent on last year'], design: {title: {rule: 'none'}, subtitle: {rule: 'none'}}},
]};
const resolved = resolvePresentation(deck), svgs = toSvg(deck, {trace: true});
const rects = svg => [...svg.matchAll(/<rect\b([^>]*)>/g)].map(([, attrs]) => attrs).filter(attrs => attrs.includes('data-opf-title-rule='));
const attr = (attrs, name) => new RegExp(String.raw`(?:^|\s)${name}="([^"]*)"`).exec(attrs)?.[1];
const first = resolved.slides[0].geometry;
assert.ok(first.titleRule && first.subtitleRule, 'both rules are composed');
const drawn = rects(svgs[0]);
assert.equal(drawn.length, 2, 'the preview draws both');
const title = first.items.find(item => item.field === 'title');
assert.ok(first.titleRule.box.y >= title.box.y + title.box.height - 1, 'the title rule stands below the title');
assert.ok(Math.abs(first.titleRule.box.width - title.box.width) < 1, 'full: the title box width');
const titleRect = drawn.find(attrs => attr(attrs, 'data-opf-title-rule') === first.titleRule.path && Math.abs(Number(attr(attrs, 'y')) - first.titleRule.box.y) < .01);
assert.equal(attr(titleRect, 'fill').toUpperCase(), '#1F7A4D', 'the rule draws in its own color');
assert.match(svgs[0], /fill="#7A1F5C"/i, 'the title draws in design.title.color');
assert.equal(rects(svgs[1]).length, 0, "a slide's rule none removes the deck's rules");
assert.ok(first.titleRule.box.y >= first.items.find(item => item.field === 'subtitle').box.y, 'the full title rule stands under the subtitle');
const titleFill = (svg, index) => /fill="([^"]+)"/.exec([...svg.matchAll(/<text\b[^>]*>/g)].map(([tag]) => tag).find(tag => tag.includes(`data-opf-path="slides.${index}.title"`)))?.[1]?.toUpperCase();
const colored = {design: {theme: 'studio', title: {color: 'primary'}}, slides: [{layout: 'section', title: 'Part two'}, {layout: 'cover', title: 'Annual review'}, {title: 'Revenue', items: ['North']}]};
const plain = toSvg({...colored, design: {theme: 'studio'}}, {trace: true}), drawnColored = toSvg(colored, {trace: true});
assert.equal(titleFill(drawnColored[0], 0), titleFill(plain[0], 0), 'the section keeps the title color of its ground');
assert.equal(titleFill(drawnColored[1], 1), titleFill(plain[1], 1), 'the cover keeps the title color of its ground');
assert.notEqual(titleFill(drawnColored[2], 2), titleFill(plain[2], 2), 'the content slide takes design.title.color');
const titleSlide = toSvg({...colored, design: {...colored.design, titleSlide: {title: {color: '#C8102E'}}}}, {trace: true});
assert.equal(titleFill(titleSlide[0], 0), '#C8102E', 'design.titleSlide.title.color colors the section title');
console.log('title-keys: ok');
