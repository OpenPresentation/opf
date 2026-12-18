// FR-18: design.title.rule exports as the title's native rectangle (OPF_TITLE_RULE_V1) at core's box in the rule's own color, and a block's
// `rule` as one native line (OPF_BLOCK_RULE_V1) at the middle of core's box, as thick as the box, in the rule's color or the scheme's border
// neutral. Import consumes both shapes (they are drawing, not content) and restores design.title.rule and each block's and group's `rule`
// from the provenance record.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {XMLParser} from 'fast-xml-parser';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {fromPptx, resolvePresentation, toPptx} from './helpers/default-catalog.mjs';
import {APTOS_FONT_SCHEME} from './helpers/former-default.mjs';

const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false}), list = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const deck = {design: {background: 'light1', title: {rule: {position: 'below', length: 64, color: 'accent2'}}}, slides: [
  {title: 'Three notes from the field', blocks: [
    {text: 'First note: the crews finished the north span a week early.', rule: 'below'},
    {text: 'Second note: the south ramp waits on one permit.', rule: {position: 'below', color: 'accent1', thickness: 2}},
    {text: 'Third note: the lighting arrives next week.'},
  ]},
  {title: 'Two groups', design: {title: {rule: 'none'}}, blocks: [
    {blocks: [{text: 'Budget holds at the March figure.'}, {text: 'Hiring stays on plan.'}], rule: 'above'},
    {text: 'Risks are listed on the next slide.'},
  ]},
]};
const geometry = resolvePresentation(deck).slides.map(slide => slide.geometry);
const bytes = await toPptx(deck), zip = unzipSync(bytes), emu = value => Number(value) / 9525;
const shapesOf = index => list(parser.parse(new TextDecoder().decode(zip[`ppt/slides/slide${index + 1}.xml`]))['p:sld']['p:cSld']['p:spTree']['p:sp']);
const named = (shapes, prefix) => shapes.filter(shape => shape['p:nvSpPr']['p:cNvPr'].name.startsWith(prefix));

// The title rule: one rectangle on the first slide in accent2, none on the second (the slide's 'none').
const [title] = named(shapesOf(0), 'OPF title rule ');
const position = title['p:spPr']['a:xfrm'], {box} = geometry[0].titleRule;
for (const [actual, expected] of [[position['a:off'].x, box.x], [position['a:off'].y, box.y], [position['a:ext'].cx, box.width], [position['a:ext'].cy, box.height]]) assert.ok(Math.abs(emu(actual) - expected) < .02, `${actual} vs ${expected}`);
assert.equal(title['p:spPr']['a:solidFill']['a:schemeClr']?.val, 'accent2');
assert.equal(named(shapesOf(1), 'OPF title rule ').length, 0);

// The block rules: a native line per rule at the middle of core's box, as wide as the block's cell.
for (const [index, slide] of geometry.entries()) {
  const lines = named(shapesOf(index), 'OPF block rule ');
  assert.deepEqual(lines.map(line => line['p:nvSpPr']['p:cNvPr'].name), slide.blockRules.map(rule => `OPF block rule ${rule.path}`));
  for (const [at, line] of lines.entries()) {
    const rule = slide.blockRules[at], frame = line['p:spPr']['a:xfrm'];
    assert.equal(line['p:spPr']['a:prstGeom'].prst, 'line');
    assert.ok(Math.abs(emu(frame['a:off'].x) - rule.box.x) < .02 && Math.abs(emu(frame['a:ext'].cx) - rule.box.width) < .02, `${rule.path} x and width`);
    assert.ok(Math.abs(emu(frame['a:off'].y) - (rule.box.y + rule.box.height / 2)) < .02, `${rule.path} at the middle of its box`);
    assert.ok(Math.abs(Number(line['p:spPr']['a:ln'].w) / 12700 - rule.box.height * .75) < .01, `${rule.path} as thick as its box`);
    assert.ok(line['p:nvSpPr']['p:nvPr']['p:custDataLst'], 'tagged');
  }
}
const [, accentLine] = named(shapesOf(0), 'OPF block rule ');
assert.equal(accentLine['p:spPr']['a:ln']['a:solidFill']['a:schemeClr']?.val, 'accent1');
assert.deepEqual(geometry[1].blockRules.map(rule => [rule.path, rule.position]), [['slides.1.blocks.0', 'above']], 'the group\'s rule spans the group');

// With measured fonts (Aptos, the default this was measured on before DD-07b) a wrapped paragraph takes its reading measure, narrower than its column; the exported line still spans the column.
const wrapped = {design: {fontScheme: APTOS_FONT_SCHEME}, slides: [{title: 'Notes from the Tuesday site walk', composition: {mode: 'column'}, design: {title: {rule: {position: 'below', length: 64, thickness: 4}}}, blocks: [
  {text: 'The north span closed a week ahead of plan; the crane leaves on Friday.', rule: 'below'},
  {text: 'The south ramp waits on one drainage permit, expected by the 14th.', rule: 'below'},
  {text: 'Lighting fixtures arrive next week and go in before the deck is sealed.'},
]}]};
const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const measured = resolvePresentation(wrapped, {fonts}).slides[0].geometry, column = measured.contentBox;
assert.ok(measured.items.some(item => item.path === 'slides.0.blocks.0.text' && item.box.width < column.width - 1), 'the first note is narrower than its column');
const measuredZip = unzipSync(await toPptx(wrapped, {fonts}));
const measuredLines = list(parser.parse(new TextDecoder().decode(measuredZip['ppt/slides/slide1.xml']))['p:sld']['p:cSld']['p:spTree']['p:sp']).filter(shape => shape['p:nvSpPr']['p:cNvPr'].name.startsWith('OPF block rule '));
assert.equal(measuredLines.length, 2);
for (const line of measuredLines) {
  const frame = line['p:spPr']['a:xfrm'];
  assert.ok(Math.abs(emu(frame['a:off'].x) - column.x) < .02 && Math.abs(emu(frame['a:ext'].cx) - column.width) < .02, `${line['p:nvSpPr']['p:cNvPr'].name} spans the column`);
}

// Import: no rule comes back as content, and the authored keys return.
const imported = await fromPptx(bytes);
assert.deepEqual(imported.design.title?.rule, deck.design.title.rule);
assert.deepEqual(imported.slides[1].design?.title?.rule, 'none');
assert.deepEqual(imported.slides[0].blocks, deck.slides[0].blocks);
assert.deepEqual(imported.slides[1].blocks, deck.slides[1].blocks);
// Without the full record the tagged line is still the drawing, never a block; the key itself needs the record.
for (const provenance of [false, 'references-only']) {
  const back = await fromPptx(await toPptx({slides: [{title: 'Notes', blocks: [{text: 'One note.', rule: 'below'}, {text: 'Another note.'}]}]}, {provenance}));
  assert.deepEqual(back.slides[0].blocks.map(block => block.text), ['One note.', 'Another note.'], String(provenance));
}
// The rule below one block and the rule above the next fall in the same place: one native line, the later block's, and import returns
// both blocks' keys from the content record.
const pairDeck = {design: {background: 'light1'}, slides: [
  {title: 'Same look', composition: {mode: 'column'}, blocks: [{text: 'First note.', rule: 'below'}, {text: 'Second note.', rule: 'above'}]},
  {title: 'Two looks', composition: {mode: 'column'}, blocks: [{text: 'First note.', rule: {position: 'below', thickness: 4, color: 'accent1'}}, {text: 'Second note.', rule: {position: 'above', color: 'accent2'}}]},
  {title: 'Wide gap', composition: {mode: 'column', distribute: 'between'}, blocks: [{text: 'First note.', rule: 'below'}, {text: 'Second note.', rule: 'above'}]},
]};
const pairBytes = await toPptx(pairDeck), pairZip = unzipSync(pairBytes);
const pairLines = index => list(parser.parse(new TextDecoder().decode(pairZip[`ppt/slides/slide${index + 1}.xml`]))['p:sld']['p:cSld']['p:spTree']['p:sp']).filter(shape => shape['p:nvSpPr']['p:cNvPr'].name.startsWith('OPF block rule '));
assert.deepEqual(pairLines(0).map(line => line['p:nvSpPr']['p:cNvPr'].name), ['OPF block rule slides.0.blocks.1'], 'same look: one shape');
const [mixedLine, ...more] = pairLines(1);
assert.equal(more.length, 0, 'two looks: one shape');
assert.equal(mixedLine['p:spPr']['a:ln']['a:solidFill']['a:schemeClr']?.val, 'accent2', 'the later block\'s color');
assert.ok(Math.abs(Number(mixedLine['p:spPr']['a:ln'].w) / 12700 - .75) < .01, 'the later block\'s thickness');
assert.equal(pairLines(2).length, 2, 'a wide gap keeps both');
const pairBack = await fromPptx(pairBytes);
for (const [index, slide] of pairDeck.slides.entries()) assert.deepEqual(pairBack.slides[index].blocks, slide.blocks, `slide ${index + 1}: both keys return`);
console.log('fr-18-rules: ok');
