// FR-18: the preview draws a title's rule from design.titleRule (above or below the title, in its own color, length and thickness) and the
// hairlines of blocks that ask for a rule (geometry.blockRules) as one filled rectangle each at core's box: the block rule in its own color
// or the scheme's border neutral (the color of list rows' rules). A deck without the keys draws no new rectangle.
import assert from 'node:assert/strict';
import {resolvePresentation, toSvg} from './catalog-harness.mjs';

const deck = {design: {background: 'light1', titleRule: {position: 'below', length: 64, color: 'accent2'}}, slides: [
  {title: 'Three notes from the field', blocks: [
    {text: 'First note: the crews finished the north span a week early.', rule: 'below'},
    {text: 'Second note: the south ramp waits on one permit.', rule: {position: 'below', color: 'accent1', thickness: 2}},
    {text: 'Third note: the lighting arrives next week.'},
  ]},
  {title: 'Plain title', design: {titleRule: 'none'}, blocks: [{text: 'One short note.'}]},
]};
const resolved = resolvePresentation(deck), svgs = toSvg(deck, {trace: true});
const rects = (svg, name) => [...svg.matchAll(/<rect\b([^>]*)>/g)].map(([, attrs]) => attrs).filter(attrs => attrs.includes(`${name}=`));
const attr = (attrs, name) => new RegExp(String.raw`(?:^|\s)${name}="([^"]*)"`).exec(attrs)?.[1];
const near = (drawn, box, label) => {
  for (const [name, value] of [['x', box.x], ['y', box.y], ['width', box.width], ['height', box.height]]) assert.ok(Math.abs(Number(attr(drawn, name)) - value) < .01, `${label} ${name}`);
};

// The title rule: below the title, 64 px wide, in accent2.
const [first, second] = resolved.slides;
assert.equal(first.geometry.titleRule.position, 'below');
const [titleRule] = rects(svgs[0], 'data-opf-title-rule');
near(titleRule, first.geometry.titleRule.box, 'title rule');
assert.equal(first.geometry.titleRule.box.width, 64);
assert.equal(attr(titleRule, 'fill').toUpperCase(), first.design.roles.accents[1].toUpperCase());
// A slide's 'none' overrides the deck's rule.
assert.equal(second.geometry.titleRule, undefined);
assert.equal(rects(svgs[1], 'data-opf-title-rule').length, 0);

// The block rules: one per block that asks, the default in the border neutral at 1 px, the second in accent1 at 2 px.
const drawn = rects(svgs[0], 'data-opf-block-rule');
assert.deepEqual(drawn.map(attrs => attr(attrs, 'data-opf-block-rule')), ['slides.0.blocks.0', 'slides.0.blocks.1']);
for (const [index, rule] of first.geometry.blockRules.entries()) near(drawn[index], rule.box, rule.path);
assert.equal(first.geometry.blockRules[0].box.height, 1);
assert.equal(first.geometry.blockRules[1].box.height, 2);
assert.equal(attr(drawn[0], 'fill').toUpperCase(), first.design.roles.neutrals.border.hex.toUpperCase());
assert.equal(attr(drawn[1], 'fill').toUpperCase(), first.design.roles.accents[0].toUpperCase());
assert.equal(rects(svgs[1], 'data-opf-block-rule').length, 0);

// Without the keys the drawing is the same as before: no title or block rule on an automatic slide.
const plain = toSvg({design: {background: 'light1'}, slides: deck.slides.map(({design, ...slide}) => ({...slide, blocks: slide.blocks.map(({rule, ...block}) => block)}))}, {trace: true});
for (const svg of plain) assert.equal(rects(svg, 'data-opf-title-rule').length + rects(svg, 'data-opf-block-rule').length, 0);
console.log('fr-18-rules: ok');
