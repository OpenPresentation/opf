// FR-18: the preview draws a title's rule from design.title.rule (above or below the title, in its own color, length and thickness) and the
// hairlines of blocks that ask for a rule (geometry.blockRules) as one filled rectangle each at core's box: the block rule in its own color
// or the scheme's border neutral (the color of list rows' rules). A deck without the keys draws no new rectangle.
import assert from 'node:assert/strict';
import {loadFonts} from '../dist/fonts-node.js';
import {resolvePresentation, toSvg} from './catalog-harness.mjs';
import {APTOS_FONT_SCHEME} from './helpers/former-default.mjs';

const deck = {design: {background: 'light1', title: {rule: {position: 'below', length: 64, color: 'accent2'}}}, slides: [
  {title: 'Three notes from the field', blocks: [
    {text: 'First note: the crews finished the north span a week early.', rule: 'below'},
    {text: 'Second note: the south ramp waits on one permit.', rule: {position: 'below', color: 'accent1', thickness: 2}},
    {text: 'Third note: the lighting arrives next week.'},
  ]},
  {title: 'Plain title', design: {title: {rule: 'none'}}, blocks: [{text: 'One short note.'}]},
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
// With measured fonts (Aptos, the default these were measured on before DD-07b) a wrapped paragraph takes its reading measure, a box narrower than its column; its rule still spans the column, so
// the rules between the notes are all as long.
const wrapped = {design: {fontScheme: APTOS_FONT_SCHEME}, slides: [{title: 'Notes from the Tuesday site walk', composition: {mode: 'column'}, design: {title: {rule: {position: 'below', length: 64, thickness: 4}}}, blocks: [
  {text: 'The north span closed a week ahead of plan; the crane leaves on Friday.', rule: 'below'},
  {text: 'The south ramp waits on one drainage permit, expected by the 14th.', rule: 'below'},
  {text: 'Lighting fixtures arrive next week and go in before the deck is sealed.'},
]}]};
const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const measured = resolvePresentation(wrapped, {fonts}).slides[0].geometry, column = measured.contentBox;
assert.ok(measured.items.some(item => item.path === 'slides.0.blocks.0.text' && item.box.width < column.width - 1), 'the first note is narrower than its column');
const measuredRules = rects(toSvg(wrapped, {fonts, trace: true})[0], 'data-opf-block-rule');
assert.equal(measuredRules.length, 2);
for (const [index, rule] of measured.blockRules.entries()) {
  assert.ok(Math.abs(rule.box.x - column.x) < .01 && Math.abs(rule.box.width - column.width) < .01, `${rule.path} spans the column`);
  near(measuredRules[index], rule.box, `${rule.path} with fonts`);
}
// The rule below one block and the rule above the next fall in the same place: one rectangle, the later block's, in its own look.
const pairs = toSvg({design: {background: 'light1'}, slides: [
  {title: 'Same look', composition: {mode: 'column'}, blocks: [{text: 'First note.', rule: 'below'}, {text: 'Second note.', rule: 'above'}]},
  {title: 'Two looks', composition: {mode: 'column'}, blocks: [{text: 'First note.', rule: {position: 'below', thickness: 4, color: 'accent1'}}, {text: 'Second note.', rule: {position: 'above', color: 'accent2'}}]},
  {title: 'Wide gap', composition: {mode: 'column', distribute: 'between'}, blocks: [{text: 'First note.', rule: 'below'}, {text: 'Second note.', rule: 'above'}]},
]}, {trace: true});
const pairRoles = resolvePresentation({design: {background: 'light1'}, slides: [{title: 'x'}]}).slides[0].design.roles;
assert.deepEqual(rects(pairs[0], 'data-opf-block-rule').map(attrs => attr(attrs, 'data-opf-block-rule')), ['slides.0.blocks.1'], 'same look: one line');
const [mixedRule, ...extra] = rects(pairs[1], 'data-opf-block-rule');
assert.equal(extra.length, 0, 'two looks: one line');
assert.equal(attr(mixedRule, 'data-opf-block-rule'), 'slides.1.blocks.1');
assert.equal(attr(mixedRule, 'fill').toUpperCase(), pairRoles.accents[1].toUpperCase(), 'the later block\'s color');
assert.equal(Number(attr(mixedRule, 'height')), 1, 'the later block\'s thickness');
assert.equal(rects(pairs[2], 'data-opf-block-rule').length, 2, 'a wide gap keeps both');
console.log('fr-18-rules: ok');
