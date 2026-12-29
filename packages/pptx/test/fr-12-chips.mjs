// FR-12 in the PPTX export and import: an icon chip is the preset its `chip` names (a:prstGeom), none for `shape: none`; a shape's icon
// is grouped with its shape (p:grpSp) in its icon's color; design.listBullet's object form writes the bullet's character, color (a:buClr)
// and size (a:buSzPts); numbering per level writes arabicPlain for suffix none, a:buClr for a level's color, a bullet for a level left
// unnumbered and a tagged preset shape behind each number for a number chip. Import gives every key back from the tags and the provenance.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets as gallerySets} from '@openpresentation/gallery/icon-sets';
import {fromPptx, toPptx} from '../dist/index.js';

const galleryIconSets = gallerySets();
const deck = {
  name: 'Chips', language: 'en', design: {background: 'light1'},
  slides: [
    {title: 'What members share', design: {icon: {chip: {shape: 'roundedRectangle', fill: {color: 'accent1', lighten: .8}, color: 'accent1'}}}, list: [
      {text: 'Tool library', description: 'Borrow a tiller for the weekend.', icon: 'lucide:wrench'},
      {text: 'Seed swap', description: 'Trade the varieties that thrived.', icon: {name: 'lucide:sprout', chip: {fill: 'accent2', color: 'light1'}}},
      {text: 'Repair nights', description: 'Sharpen, oil and fix together.', icon: 'lucide:hammer'},
    ]},
    {title: 'Why it works', blocks: [{icon: {size: 56, chip: 'none'}, list: [
      {text: 'Members pay one small yearly fee.', icon: 'lucide:wallet'},
      {text: 'Every tool is checked after each loan.', icon: 'lucide:shield-check'},
      {text: 'Volunteers keep the shed open on weekends.', icon: 'lucide:clock'},
    ]}]},
    {title: 'Before spring', design: {list: { bullet: {character: '▪', color: 'accent2', size: 1.5} }}, list: ['Replace the mower blades', 'Label every shelf', 'Post the loan calendar']},
    {title: 'How a loan works', list: ['Reserve the tool', {text: 'Pick a date', level: 1}, 'Collect it', 'Return it clean'],
      numbering: [{style: 'numbers', suffix: 'none', chip: {shape: 'ellipse'}}, 'none']},
    {title: 'Order of work', list: ['Measure', 'Cut', 'Sand'], numbering: {color: 'accent2'}},
    {title: 'Open every Saturday', text: 'The shed opens at nine and closes at one.', shapes: [
      {shape: { name: 'ellipse', fill: 'light1', stroke: 'none', alt: 'Calendar' }, icon: {name: 'lucide:calendar', color: 'accent1'}, x: .82, y: .08, width: .1, height: .178},
      {shape: { name: 'roundedRectangle', style: 'subtle' }, icon: 'lucide:sun', text: 'Open in all weather', x: .06, y: .78, width: .32, height: .12},
    ]},
    {title: 'Find the shed', icon: {name: 'lucide:map-pin', color: 'accent2', size: 56}, text: 'Behind the library, past the community garden.'},
    {title: 'Join the club', icon: {name: 'lucide:users', size: 64, chip: {shape: 'ellipse', fill: 'accent2', color: 'light1'}}, text: 'Sign up at the front desk.'},
  ],
};
const bytes = await toPptx(deck, {catalogs: [gallery, galleryIconSets]});
const files = unzipSync(bytes);
const slide = index => strFromU8(files[`ppt/slides/slide${index}.xml`]);
const named = (xml, pattern) => [...xml.matchAll(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?<\/p:sp>/g)].map(([shape]) => shape).filter(shape => pattern.test(shape));
let checks = 0;

// Chips: the slide's roundRect in a tint of accent1 (its lighten as the theme's lumMod and lumOff); the entry's own fill.
const chips = named(slide(1), /name="OPF (?:icon|steps) [^"]*chip[^"]*"/);
assert.ok(chips.length >= 3, `${chips.length} chips`);
assert.ok(chips.every(chip => /<a:prstGeom prst="roundRect">/.test(chip)), 'every chip is the roundRect');
assert.ok(chips.some(chip => /<a:schemeClr val="accent2"\/>/.test(chip)), 'the entry\'s own fill');
checks += 3;
// shape: none writes no chip, only the glyphs.
assert.equal(named(slide(2), /name="OPF icon [^"]* chip"/).length, 0);
assert.equal(named(slide(2), /name="OPF icon [^"]* glyph 0"/).length, 3);
checks += 2;
// The bullet: its character, color and size, written on every paragraph.
const bullets = [...slide(3).matchAll(/<a:buClr><a:schemeClr val="accent2"\/><\/a:buClr><a:buSzPts val="(\d+)"\/><a:buFont typeface="[^"]*"\/><a:buChar char="&#x25aa;"\/>/g)];
assert.equal(bullets.length, 3, 'three styled bullets');
checks += 1;
// Numbering: arabicPlain for suffix none, a bullet for the unnumbered level, and a number chip behind each number.
const steps = slide(4);
assert.equal([...steps.matchAll(/<a:buAutoNum type="arabicPlain"/g)].length, 3);
assert.match(steps, /<a:buChar char="&#x2013;"\/>/, 'the unnumbered level keeps its bullet');
assert.equal(named(steps, /name="OPF number chip slides\.3\.list \d+"/).length, 3);
assert.ok(named(steps, /name="OPF number chip/).every(chip => /<a:prstGeom prst="ellipse">/.test(chip)));
checks += 4;
// A level's color on its numbers.
assert.equal([...slide(5).matchAll(/<a:buClr><a:schemeClr val="accent2"\/><\/a:buClr><a:buSzPts val="\d+"\/><a:buFont typeface="[^"]*"\/><a:buAutoNum/g)].length, 3);
checks += 1;
// A shape and its glyph in one group; the glyph in its icon's color.
const groups = [...slide(6).matchAll(/<p:grpSp>(?:(?!<\/p:grpSp>)[\s\S])*<\/p:grpSp>/g)].map(([group]) => group);
const calendar = groups.find(group => group.includes('name="OPF shape slides.5.shapes.0 icon group"'));
assert.ok(calendar, 'the calendar shape is grouped with its glyph');
assert.match(calendar, /name="OPF icon slides\.5\.shapes\.0\.icon glyph 0"[\s\S]*<a:schemeClr val="accent1"\/>/);
assert.ok(groups.some(group => group.includes('name="OPF shape slides.5.shapes.1 icon group"')));
checks += 3;
// The slide's mark (FR-16): without a chip only its glyph; with its icon's `chip` on that preset in its fill.
assert.equal(named(slide(7), /name="OPF icon slides\.6\.icon [^"]*chip"/).length, 0, 'a chipless mark writes no chip');
assert.ok(named(slide(7), /name="OPF icon slides\.6\.icon glyph 0"/).length === 1, 'the chipless mark\'s glyph');
const markChips = named(slide(8), /name="OPF icon slides\.7\.icon [^"]*chip"/);
assert.equal(markChips.length, 1, 'the mark\'s chip');
assert.match(markChips[0], /<a:prstGeom prst="ellipse">[\s\S]*<a:schemeClr val="accent2"\/>/);
checks += 4;

// Import: every key back where it was written.
const imported = await fromPptx(bytes, {catalogs: [gallery]});
const presentation = imported.presentation ?? imported;
const [features, glyphs, accent, loan, order, open] = presentation.slides;
assert.deepEqual(features.design.icon, deck.slides[0].design.icon);
assert.deepEqual(features.list[1].icon, deck.slides[0].list[1].icon);
assert.deepEqual(glyphs.blocks[0].icon, {size: 56, chip: 'none'});
assert.deepEqual(accent.design.list?.bullet, {character: '▪', color: 'accent2', size: 1.5});
assert.deepEqual(loan.numbering, [{chip: {shape: 'ellipse'}}, 'none']);
assert.deepEqual(order.numbering, {color: 'accent2'});
assert.deepEqual(open.shapes.map(shape => [shape.icon, shape.iconColor, shape.padding]), [[{name: 'lucide:calendar', color: 'accent1'}, undefined, undefined], ['lucide:sun', undefined, undefined]]);
assert.doesNotMatch(JSON.stringify(presentation), /OPF (?:icon|number chip)/, 'no icon or number chip comes back as content');
const [found, join] = presentation.slides.slice(6);
assert.deepEqual([found.icon, found.chip], [{name: 'lucide:map-pin', color: 'accent2', size: 56}, undefined], 'the chipless mark comes back with its own color and size (A2), without a chip');
assert.deepEqual([join.icon, join.chip], [deck.slides[7].icon, undefined], 'the mark comes back with its chip');
checks += 10;
// #1698: a number badge's soft default (core numberBadgeColors) is the primary's theme slot with its luminance and saturation transforms,
// never a literal, and its number has no period. The import gives the chip back as written: no default color and no default suffix; a
// period the author asked for stays.
const grounds = {name: 'Grounds', language: 'en', design: {theme: 'studio'}, slides: ['accent1', 'accent2', 'light1', 'dark1'].map((color, index) => ({title: `On ${color}`, design: {background: color}, list: ['Plan', 'Write'], numbering: {...(index === 3 ? {suffix: 'period'} : {}), chip: {shape: 'roundedRectangle'}}}))};
const groundBytes = await toPptx(grounds, {catalogs: [gallery]});
const groundFiles = unzipSync(groundBytes), groundSlide = index => strFromU8(groundFiles[`ppt/slides/slide${index}.xml`]);
for (const index of [1, 2, 3, 4]) {
  const numberChips = named(groundSlide(index), /name="OPF number chip/);
  assert.equal(numberChips.length, 2);
  for (const chip of numberChips) {
    assert.match(chip, /<a:solidFill><a:schemeClr val="accent1"><a:satMod val="\d+"\/>(?:<a:lumMod val="\d+"\/>)?(?:<a:lumOff val="\d+"\/>)?<\/a:schemeClr><\/a:solidFill>/, `slide ${index}: the chip a soft accent1`);
    assert.doesNotMatch(chip, /<a:srgbClr/, `slide ${index}: no literal color`);
  }
  assert.equal([...groundSlide(index).matchAll(new RegExp(`<a:buAutoNum type="${index === 4 ? 'arabicPeriod' : 'arabicPlain'}"`, 'g'))].length, 2, `slide ${index}: the numbers`);
  assert.doesNotMatch(groundSlide(index), /<a:buClr><a:srgbClr/, `slide ${index}: the digits in a scheme color`);
  checks += 5;
}
const groundImport = await fromPptx(groundBytes, {catalogs: [gallery]}), groundBack = groundImport.presentation ?? groundImport;
groundBack.slides.forEach((slide, index) => assert.deepEqual(slide.numbering, grounds.slides[index].numbering, 'the chip comes back as written, without its defaults'));
checks += 4;
console.log(`fr-12-chips passed: ${checks} checks (preset chips, no chip, styled bullets, numbering per level with number chips, grouped shape icons, slide marks with and without a chip, the round trip, and ground-aware number chips).`);
