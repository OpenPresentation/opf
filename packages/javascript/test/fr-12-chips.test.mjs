// FR-12: icon chips (OPF 0.38: `design.icon` on the slide, deck and theme; the `icon` look { color, size, chip } on lists, groups, entries and metrics), the floor chip before an
// icon is dropped (E4: at most one step of the type scale), icons on shapes (`icon`, its `color`), the object form of design.listBullet,
// and numbering per level (`none` levels, `suffix: none`, `color`, `chip`). A deck without these keys composes as before (the goldens pin
// that).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ICON_CHIP_COMPACT, ICON_CHIP_FLOOR, colorContrast, composeSlide, formatListNumber, groundChipColors, listNumbers, numberBadgeColors } from '../dist/composition.js';
import { resolveSlideContext, validate } from '../dist/index.js';
import { gallery } from './support/catalog.mjs';

const SET = { name: 'Brand', license: 'MIT', copyright: 'Copyright (c) 2026 Example', viewBox: [0, 0, 24, 24], style: 'stroke', strokeWidth: 2, icons: { star: 'M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z', dot: 'M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0' } };
const deckOf = (...slides) => ({ name: 'Chips', language: 'en', catalogs: { custom: { iconSets: { brand: SET } } }, slides });
// Without the default theme's own icons and bullets (themeDesign): these tests write theirs.
const compose = (deck, index = 0, extra = {}) => { const context = resolveSlideContext(deck, index); return composeSlide(context.slide, { ...context.options, themeDesign: undefined, ...extra }); };
const listOf = composition => composition.items.find(item => item.field === 'list');
const iconless = value => Array.isArray(value) ? value.map(iconless) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'icon').map(([key, entry]) => [key, iconless(entry)])) : value;
const sizes = composition => composition.items.filter(item => item.text).map(item => [item.path, item.text.fontSize]);
const notices = (composition, code) => composition.diagnostics.filter(diagnostic => diagnostic.code === code);
// The type scale's half steps at the default 16 px floor on a 1280 x 720 canvas (16, 17, 18, 20, 21, 23, 24, 26, 28, 30, 32, 35, ...).
const SCALE = Array.from({ length: 24 }, (_, power) => Math.round(16 * (28 / 16) ** (power / 8)));
const stepBelow = size => Math.max(16, ...SCALE.filter(step => step < size - 1e-6));

test('design.icon: the slide sets every chip, an entry overrides a field, the nearest level wins field by field', () => {
  const result = compose(deckOf({ title: 'New', design: { icon: { chip: { shape: 'roundedRectangle', fill: 'accent2', color: 'light1' } } }, list: [
    { text: 'Offline mode', description: 'Keep working.', icon: { name: 'brand:star', chip: { fill: 'accent3' } } },
    { text: 'Search', description: 'Fast.', icon: 'brand:dot' },
    { text: 'Sync', description: 'Always.' },
  ] }));
  const [own, inherited] = result.icons;
  // The preset's outline in canvas pixels, which the preview fills and the export writes as a:prstGeom.
  for (const icon of [own, inherited]) {
    assert.equal(icon.chip.shape, 'roundRect');
    assert.match(icon.chip.path, /^M /);
    assert.equal(icon.colors.glyph.ref, 'light1');
    assert.equal(icon.colors.glyph.role, 'ref');
  }
  assert.equal(own.colors.chip.ref, 'accent3', 'the entry\'s fill');
  assert.equal(inherited.colors.chip.ref, 'accent2', 'the slide\'s fill');
});

test('design.icon resolves field by field: the slide, then the layout record, then the deck, then the theme (the one cascade, 2026-12-16)', () => {
  const items = [{ text: 'Offline mode', description: 'Keep working.', icon: 'brand:star' }, { text: 'Search', description: 'Fast.', icon: 'brand:dot' }];
  const deck = { ...deckOf({ title: 'Deck', list: items }, { title: 'Slide', design: { icon: { chip: { shape: 'rectangle' } } }, list: items }), design: { icon: { chip: { shape: 'hexagon', fill: 'accent2' } } } };
  const [fromDeck] = compose(deck, 0).icons, [fromSlide] = compose(deck, 1).icons;
  assert.equal(fromDeck.chip.shape, 'hexagon');
  assert.equal(fromDeck.colors.chip.ref, 'accent2');
  assert.equal(fromSlide.chip.shape, 'rect', 'the slide\'s shape');
  assert.equal(fromSlide.colors.chip.ref, 'accent2', 'the deck\'s fill fills the field the slide leaves out');
  const [fromTheme] = compose(deckOf({ title: 'Theme', list: items }), 0, { themeDesign: { icon: { chip: { shape: 'octagon', color: 'dark2' } } } }).icons;
  assert.equal(fromTheme.chip.shape, 'octagon');
  const [overTheme] = compose({ ...deckOf({ title: 'Theme', list: items }), design: { icon: { chip: { shape: 'rectangle' } } } }, 0, { themeDesign: { icon: { chip: { shape: 'octagon', color: 'light2' } } } }).icons;
  assert.equal(overTheme.chip.shape, 'rect');
  assert.equal(overTheme.colors.glyph.ref, 'light2', 'the theme\'s glyph color under the deck\'s shape');
  assert.equal(fromTheme.colors.glyph.ref, undefined, 'a theme\'s glyph color under 3:1 on its chip gives way to the default (opf#1961)');
  // A layout record's design.icon ranks under the slide's and above the deck's.
  const layered = { ...deckOf({ layout: 'list', title: 'Layout', list: items }, { layout: 'list', title: 'Slide', design: { icon: { chip: { fill: 'accent4' } } }, list: items }), design: { icon: { chip: { shape: 'hexagon', fill: 'accent2', color: 'light1' } } } };
  const withRecord = index => { const context = resolveSlideContext(layered, index, { catalogs: [gallery] }); const layout = { ...context.options.layout, design: { ...context.options.layout?.design, icon: { chip: { shape: 'roundedRectangle', fill: 'accent3' } } } }; return composeSlide(context.slide, { ...context.options, layout }); };
  const [fromLayout] = withRecord(0).icons, [overLayout] = withRecord(1).icons;
  assert.equal(fromLayout.chip.shape, 'roundRect', 'the record\'s shape over the deck\'s');
  assert.equal(fromLayout.colors.chip.ref, 'accent3', 'the record\'s fill over the deck\'s');
  assert.equal(fromLayout.colors.glyph.ref, 'light1', 'the deck\'s color, which the record leaves out');
  assert.equal(overLayout.chip.shape, 'roundRect');
  assert.equal(overLayout.colors.chip.ref, 'accent4', 'the slide\'s fill over the record\'s');
});

test('the mark draws no chip by default; an icon.chip with a shape draws it on that chip; icon.size sets the mark', () => {
  const plain = compose(deckOf({ title: 'Plan', icon: 'brand:star', design: { icon: { chip: { shape: 'roundedRectangle', fill: 'accent2' } } }, list: [{ text: 'One', icon: 'brand:dot' }] }));
  const mark = plain.icons.find(icon => icon.mark);
  assert.equal(mark.chip.shape, 'none', 'design.icon does not give the mark a chip');
  assert.equal(mark.chip.radius, 0);
  assert.equal(plain.icons.find(icon => !icon.mark).chip.shape, 'roundRect', 'the entry keeps design.icon');
  const chipped = compose(deckOf({ title: 'Plan', icon: { name: 'brand:star', size: 64, chip: { shape: 'ellipse' } }, design: { icon: { chip: { fill: 'accent2' } } } }));
  const onChip = chipped.icons.find(icon => icon.mark);
  assert.equal(onChip.chip.shape, undefined, 'the ellipse is the default chip');
  assert.ok(Math.abs(2 * onChip.chip.radius - 64) < 1, 'the chip is the size asked for (64 reference px at 720)');
  assert.equal(onChip.colors.chip.ref, 'accent2', 'design.icon\'s fill fills the field the slide leaves out');
  assert.ok(onChip.box.width < 2 * onChip.chip.radius, 'the glyph sits inside the chip');
  const colored = compose(deckOf({ title: 'Plan', icon: { name: 'brand:star', color: 'accent3' } })).icons.find(icon => icon.mark);
  assert.equal(colored.chip.shape, 'none');
  assert.equal(colored.colors.glyph.ref, 'accent3', 'the icon\'s color colors the chipless mark');
  // A2, A3 (OPF 0.38): the mark's own size is its height without a chip, and its color wins over its chip's.
  const sized = compose(deckOf({ title: 'Plan', icon: { name: 'brand:star', size: 64 } })).icons.find(icon => icon.mark);
  assert.equal(sized.chip.shape, 'none');
  assert.ok(Math.abs(sized.box.height - 64) < 1, `icon.size sets the chipless mark's height (${sized.box.height})`);
  const own = compose(deckOf({ title: 'Plan', icon: { name: 'brand:star', color: 'accent3', size: 80, chip: { shape: 'ellipse', color: 'accent2' } } })).icons.find(icon => icon.mark);
  assert.equal(own.colors.glyph.ref, 'accent3', 'icon.color over the chip\'s color');
  assert.ok(Math.abs(2 * own.chip.radius - 80) < 1, 'icon.size is the chip\'s side');
  for (const icon of [{ color: 'accent3' }, { name: 'brand:star', fill: 'accent1' }, { name: 'brand:star', size: 4 }]) {
    const found = validate(deckOf({ title: 'Plan', icon })).findings.filter(finding => finding.severity === 'error');
    assert.ok(found.length > 0, `the mark rejects ${JSON.stringify(icon)}`);
  }
  for (const slide of [{ title: 'Plan', chip: { shape: 'ellipse' } }, { title: 'Plan', icon: { chip: { shape: 'ellipse' } } }, { title: 'Plan', icon: { name: 'brand:star', chip: { shape: 'ellipse', size: 40 } } }]) {
    assert.ok(validate(deckOf(slide)).counts.error > 0, `rejected: ${JSON.stringify(slide)}`);
  }
});

test('a chipless mark keeps its own size and color under a deck-wide design.icon (final review, finding 1)', () => {
  // A white glyph on a solid accent chip, 96 px, the common chip style: it styles the list's chips, never the chipless mark.
  const styled = { title: 'Plan', icon: 'brand:star', list: [{ text: 'One', icon: 'brand:dot' }] };
  const bare = compose(deckOf(styled)), withDeck = compose({ ...deckOf(styled), design: { icon: { size: 96, chip: { fill: 'accent1', color: 'light1' } } } });
  const [mark, plainMark] = [withDeck, bare].map(result => result.icons.find(icon => icon.mark));
  assert.equal(mark.chip.shape, 'none');
  assert.deepEqual(mark.box, plainMark.box, 'the mark keeps its 48 px box');
  assert.deepEqual(mark.colors.glyph, plainMark.colors.glyph, 'the mark keeps its own glyph color');
  assert.notEqual(mark.colors.glyph.ref, 'light1');
  const entry = withDeck.icons.find(icon => !icon.mark);
  assert.equal(entry.colors.glyph.ref, 'light1', 'the list\'s chip takes design.icon');
  assert.equal(entry.colors.chip.ref, 'accent1');
  // A mark whose icon sets no chip shape: only its own color and size apply.
  const own = compose({ ...deckOf({ ...styled, icon: { name: 'brand:star', size: 64, chip: { color: 'accent3' } } }), design: { icon: { size: 96, chip: { fill: 'accent1', color: 'light1' } } } }).icons.find(icon => icon.mark);
  assert.equal(own.chip.shape, 'none');
  assert.equal(own.colors.glyph.ref, 'accent3');
  assert.ok(own.box.height > plainMark.box.height && own.box.height < 2 * plainMark.box.height, 'the slide\'s 64 px, not design.icon\'s 96');
});

test('A3: an icon look resolves field by field: entry, list, group, slide, layout record, deck, theme', () => {
  const items = [{ text: 'Offline mode', icon: { name: 'brand:star', chip: { fill: 'accent5' } } }, { text: 'Search', icon: 'brand:dot' }];
  const deck = { ...deckOf({ layout: 'list', title: 'Cascade', design: { icon: { chip: { color: 'accent4' } } }, blocks: [{ icon: { size: 56 }, blocks: [{ icon: { chip: { shape: 'rectangle' } }, list: items }] }] }),
    design: { icon: { color: 'dark2', size: 96, chip: { shape: 'hexagon', fill: 'accent2', color: 'light1' } } } };
  const context = resolveSlideContext(deck, 0, { catalogs: [gallery] });
  const layout = { ...context.options.layout, design: { ...context.options.layout?.design, icon: { chip: { fill: 'accent3' } } } };
  const [entry, other] = composeSlide(context.slide, { ...context.options, layout, themeDesign: { icon: { chip: { shape: 'octagon', fill: 'accent6' } } } }).icons;
  assert.equal(entry.colors.chip.ref, 'accent5', 'the entry\'s own fill');
  assert.equal(other.colors.chip.ref, 'accent3', 'the layout record\'s fill over the deck\'s and the theme\'s');
  for (const icon of [entry, other]) {
    assert.equal(icon.chip.shape, 'rect', 'the list\'s shape over the deck\'s and the theme\'s');
    assert.equal(icon.colors.glyph.ref, 'accent4', 'the slide\'s chip color over the deck\'s icon color');
  }
  assert.ok(2 * entry.chip.radius <= 56 + 1e-6, 'the group\'s size over the deck\'s 96');
});

test('listBullet object resolves field by field down to the first level that writes a type', () => {
  const deck = { ...deckOf({ title: 'Merged', design: { list: { bullet: { color: 'accent2' } } }, list: ['Plan', 'Write'] }, { title: 'Typed', design: { list: { bullet: 'character' } }, list: ['Plan', 'Write'] }), design: { list: { bullet: { character: '▪', size: 1.5 } } } };
  for (const entry of listOf(compose(deck, 0)).text.listEntries) {
    assert.equal(entry.marker.text, '▪', 'the deck\'s character');
    assert.equal(entry.marker.paint.ref, 'accent2', 'the slide\'s color');
    assert.ok(Math.abs(entry.marker.fontSize - 1.5 * entry.text.fontSize) < .01, 'the deck\'s size');
  }
  for (const entry of listOf(compose(deck, 1)).text.listEntries) {
    assert.equal(entry.marker.text, '•', 'a type at a nearer level sets the marker whole');
    assert.equal(entry.marker.paint, undefined);
  }
});

test('chip "none" is shape none: the glyph alone; a deck\'s "none" holds until a slide sets a chip', () => {
  const items = [{ text: 'Offline mode', icon: 'brand:star' }, { text: 'Search', icon: 'brand:dot' }];
  const deck = { ...deckOf({ title: 'Plain', list: items }, { title: 'Chips', design: { icon: { chip: { shape: 'roundedRectangle' } } }, list: items }), design: { icon: { chip: 'none' } } };
  for (const icon of compose(deck, 0).icons) assert.equal(icon.chip.shape, 'none');
  for (const icon of compose(deck, 1).icons) assert.equal(icon.chip.shape, 'roundRect');
  const [entry] = compose(deckOf({ title: 'Entry', design: { icon: { chip: { shape: 'roundedRectangle' } } }, list: [{ ...items[0], icon: { name: items[0].icon, chip: 'none' } }, items[1]] })).icons;
  assert.equal(entry.chip.shape, 'none');
});

test('chip "none": a nearer fill without `shape` is not drawn and a notice says so; a nearer `shape` draws the chip again', () => {
  const result = compose({ ...deckOf({ title: 'Plain', list: [
    { text: 'Offline mode', icon: { name: 'brand:star', chip: { fill: 'accent2' } } },
    { text: 'Search', icon: { name: 'brand:dot', chip: { shape: 'roundedRectangle', fill: 'accent2' } } },
  ] }), design: { icon: { chip: 'none' } } });
  assert.deepEqual(result.icons.map(icon => icon.chip.shape), ['none', 'roundRect']);
  assert.deepEqual(notices(result, 'icon-chip-adapted').map(notice => notice.path), ['slides.0.list.0.icon.chip.fill']);
  assert.match(notices(result, 'icon-chip-adapted')[0].message, /not drawn.*shape 'none'.*Set `shape` here/);
  const farther = compose(deckOf({ title: 'Plain', design: { icon: { chip: { fill: 'accent2' } } }, list: [{ text: 'Offline mode', icon: { name: 'brand:star', chip: 'none' } }] }));
  assert.equal(notices(farther, 'icon-chip-adapted').length, 0, 'a nearer none over a farther fill is what the author asked');
});

test('chip: shape none draws the glyph alone, as large as the chip, at the author\'s size', () => {
  const result = compose(deckOf({ title: 'New', blocks: [{ icon: { size: 56, chip: 'none' }, list: [
    { text: 'Offline mode', icon: 'brand:star' }, { text: 'Search', icon: 'brand:dot' }, { text: 'Sync stays on in the background' },
  ] }] }));
  assert.equal(result.icons.length, 2);
  for (const icon of result.icons) {
    assert.equal(icon.chip.shape, 'none');
    assert.equal(icon.chip.radius, 28);
    assert.equal(icon.box.width, 56, 'the glyph fills the square a chip would take');
  }
  assert.equal(notices(result, 'icon-chip-adapted').length, 0, 'drawn at the size written: no notice');
});

test('chip size drawn smaller than written: a notice at the size the author wrote, once', () => {
  const result = compose(deckOf({ title: 'Big chips', blocks: [{ icon: { size: 400 }, list: [
    { text: 'Offline mode', icon: 'brand:star' }, { text: 'Search', icon: 'brand:dot' }, { text: 'Sync', icon: 'brand:star' },
  ] }] }));
  assert.equal(result.icons.length, 3);
  assert.ok(2 * result.icons[0].chip.radius < 400);
  assert.deepEqual(notices(result, 'icon-chip-adapted').map(notice => notice.path), ['slides.0.blocks.0.icon.size']);
  assert.match(notices(result, 'icon-chip-adapted')[0].message, /not 400 px/);
});

test('E4: where the compact chips would set text smaller, the floor chips keep the icons at no more than one step of the type scale', () => {
  assert.equal(ICON_CHIP_FLOOR, .9 * ICON_CHIP_COMPACT);
  // Seven entries under a lead paragraph: the compact chips would set the list smaller, so before FR-12 the slide dropped all seven icons.
  const items = Array.from({ length: 7 }, (_, index) => ({ text: `the team ships one small change every day ${index}`, icon: 'brand:star' }));
  const deck = deckOf({ title: 'Floor', blocks: [{ text: 'A lead paragraph that takes some of the room on this slide, so the list below it has less.' }, { list: items }] });
  const result = compose(deck), plain = compose(iconless(deck));
  assert.equal(result.icons.length, 7);
  const fontSize = listOf(result).text.fontSize;
  assert.ok(Math.abs(2 * result.icons[0].chip.radius - ICON_CHIP_FLOOR * fontSize) < .01, 'a floor chip');
  const before = new Map(sizes(plain));
  for (const [path, size] of sizes(result)) {
    const was = before.get(path);
    if (was === undefined) continue;
    assert.ok(size <= was + 1e-6 && size >= stepBelow(was) - 1e-6, `${path}: ${size} px against ${was} px without icons, at most one step`);
  }
  assert.equal(notices(result, 'icon-dropped').length, 0);
});

test('icon on a shape: before its text, or centered without text; vertical text drops it with a finding', () => {
  const result = compose(deckOf({ title: 'Shapes', shapes: [
    { shape: { name: 'ellipse', fill: 'light1' }, icon: { name: 'brand:star', color: 'accent1' }, x: .8, y: .1, width: .1, height: .178 },
    { shape: 'roundedRectangle', icon: 'brand:dot', text: 'Open daily', x: .06, y: .78, width: .32, height: .12 },
    { shape: { name: 'rectangle', textDirection: 'vertical' }, icon: 'brand:dot', text: 'Up', x: .5, y: .5, width: .1, height: .3 },
  ] }));
  const [alone, beside, vertical] = result.overlayShapes;
  // Centered, 55% of the shorter side, no chip, in its icon.color.
  assert.equal(alone.shapeIcon.chip.shape, 'none');
  assert.ok(Math.abs(alone.shapeIcon.chip.cx - (alone.box.x + alone.box.width / 2)) < .01);
  assert.ok(Math.abs(alone.shapeIcon.box.width - .55 * Math.min(alone.box.width, alone.box.height)) < .01);
  assert.equal(alone.shapeIcon.colors.glyph.ref, 'accent1');
  // Before the text, inside the shape.
  assert.ok(beside.shapeIcon.box.x + beside.shapeIcon.box.width <= beside.shape.textBox.x + (beside.shape.textBox.width - beside.text.sourceLines[0].width) / 2 + .01);
  assert.ok(beside.shapeIcon.box.x >= beside.box.x);
  assert.equal(vertical.shapeIcon, undefined);
  assert.deepEqual(notices(result, 'icon-dropped').map(diagnostic => diagnostic.path), ['slides.0.shapes.2.icon']);
});

test('icon on a shape with centered text: glyph, gap and text are centered as one group, however wide the shape', () => {
  for (const width of [.3, .6]) {
    const [shape] = compose(deckOf({ title: 'Group', shapes: [{ shape: 'roundedRectangle', icon: 'brand:star', text: 'Book a slot', x: .06, y: .7, width, height: .12 }] })).overlayShapes;
    const icon = shape.shapeIcon.box, box = shape.shape.textBox, line = shape.text.sourceLines[0].width;
    const textLeft = box.x + (box.width - line) / 2, gap = textLeft - (icon.x + icon.width);
    assert.ok(gap > .3 * shape.text.fontSize && gap < .5 * shape.text.fontSize, `a gap of about .4 em, not ${gap} px`);
    // The group (glyph to the end of the text) is centered on the shape's text box, give or take half the gap it leaves at the start.
    const groupCenter = (icon.x + textLeft + line) / 2, center = box.x + box.width / 2;
    assert.ok(Math.abs(groupCenter - center) <= (icon.width + gap) / 2 + .01, `group center ${groupCenter} against ${center}`);
  }
});

test('listBullet object: the character, color and size of every bullet; the hanging indent holds it', () => {
  const styled = listOf(compose(deckOf({ title: 'Bullets', design: { list: { bullet: { character: '▪', color: 'accent2', size: 1.5 } } }, list: ['Plan', 'Write'] })));
  const plain = listOf(compose(deckOf({ title: 'Bullets', list: ['Plan', 'Write'] })));
  for (const entry of styled.text.listEntries) {
    assert.equal(entry.marker.text, '▪');
    assert.equal(entry.marker.paint.ref, 'accent2');
    assert.ok(Math.abs(entry.marker.fontSize - 1.5 * entry.text.fontSize) < .01);
    assert.ok(entry.marker.indent >= 1.1 * entry.text.fontSize - .01);
  }
  for (const entry of plain.text.listEntries) {
    assert.equal(entry.marker.text, '•');
    assert.equal(entry.marker.paint, undefined);
    assert.equal(entry.marker.fontSize, entry.text.fontSize);
  }
});

test('numbering per level: none leaves a level unnumbered, suffix none, color, and a chip drawn behind the number', () => {
  assert.equal(formatListNumber(3, 'numbers', 'none'), '3');
  const items = ['Plan', { text: 'Draft', level: 1 }, 'Write'];
  const numbers = listNumbers(items, ['numbers', 'none']);
  assert.deepEqual(numbers.map(number => number?.value), [1, undefined, 2]);
  // PowerPoint has a plain auto-number for arabic only: another style keeps its period and says so.
  assert.equal(listNumbers(['a'], { style: 'roman-upper', suffix: 'none' })[0].adapted, 'plain-suffix');
  // #1698: on a chip an arabic number has no period unless the level writes one; the other styles keep theirs, which is no adaptation.
  assert.equal(listNumbers(['a'], { chip: {} })[0].text, '1');
  assert.equal(listNumbers(['a'], { suffix: 'period', chip: {} })[0].text, '1.');
  assert.equal(listNumbers(['a'], { chip: 'none' })[0].text, '1.');
  const roman = listNumbers(['a'], { style: 'roman-upper', chip: {} })[0];
  assert.deepEqual([roman.text, roman.adapted], ['I.', undefined]);
  const chipped = listOf(compose(deckOf({ title: 'Steps', list: items, numbering: [{ suffix: 'none', chip: { shape: 'roundedRectangle' } }, 'none'] })));
  const [first, nested, second] = chipped.text.listEntries;
  assert.deepEqual([first.marker.text, second.marker.text], ['1', '2']);
  assert.equal(nested.marker.text, '–', 'an unnumbered level draws the list\'s bullet');
  assert.equal(nested.numberChip, undefined);
  for (const entry of [first, second]) {
    assert.equal(entry.numberChip.shape, 'roundRect');
    assert.equal(entry.numberChip.colors.chip.role, 'primary');
    assert.equal(entry.marker.paint.hex, entry.numberChip.colors.glyph.hex, 'the number in the chip\'s digit color');
    assert.ok(entry.numberChip.cx + entry.numberChip.diameter / 2 <= entry.textBox.x + .01, 'the hanging indent holds the chip');
  }
  const colored = listOf(compose(deckOf({ title: 'Steps', list: ['Plan', 'Write'], numbering: { color: 'accent2' } })));
  for (const entry of colored.text.listEntries) {
    assert.equal(entry.marker.paint.ref, 'accent2');
    assert.equal(entry.numberChip, undefined);
  }
});

test('numbering: the level\'s color is the default of its chip\'s color (the digits\'); the chip\'s own color wins', () => {
  const byLevel = listOf(compose(deckOf({ title: 'Steps', list: ['Plan', 'Write'], numbering: { color: 'accent2', chip: { shape: 'ellipse' } } })));
  for (const entry of byLevel.text.listEntries) {
    assert.equal(entry.numberChip.colors.glyph.ref, 'accent2');
    assert.equal(entry.marker.paint.ref, 'accent2');
  }
  const own = listOf(compose(deckOf({ title: 'Steps', list: ['Plan', 'Write'], numbering: { color: 'accent2', chip: { shape: 'ellipse', color: 'accent3' } } })));
  for (const entry of own.text.listEntries) assert.equal(entry.numberChip.colors.glyph.ref, 'accent3');
});

test('numbering: a level without a marker under a chip level keeps its own hanging indent', () => {
  const items = ['Plan the work', { text: 'Draft it', level: 1 }, 'Write the thing'];
  const [first, nested] = listOf(compose(deckOf({ title: 'Steps', list: items, numbering: [{ chip: { shape: 'ellipse' } }, 'none'] }))).text.listEntries;
  const [, plainNested] = listOf(compose(deckOf({ title: 'Steps', list: items }))).text.listEntries;
  assert.ok(Math.abs(nested.marker.x - first.textBox.x) < .01, 'the dash under the first level\'s text');
  assert.ok(Math.abs(nested.marker.indent - plainNested.marker.indent) < .01, 'the bullet list\'s hanging indent, not the chip\'s');
  assert.ok(first.marker.indent > nested.marker.indent, 'only the chip level takes the chip-wide step');
});

test('numbering in a region that draws its own step badges: chip and color are not drawn, and a notice says so', () => {
  for (const layout of ['process', 'agenda']) {
    const deck = { language: 'en', catalogs: [gallery], slides: [{ layout, title: 'Plan', list: ['Gather the facts', 'Decide on one plan', 'Ship it this week'], numbering: { chip: { shape: 'ellipse' }, color: 'accent2' } }] };
    const inRegion = value => { const context = resolveSlideContext(value, 0, { catalogs: [gallery] }); return composeSlide(context.slide, context.options); };
    const result = inRegion(deck);
    assert.deepEqual(notices(result, 'numbering-adapted').map(notice => notice.path), ['slides.0.numbering'], layout);
    assert.match(notices(result, 'numbering-adapted')[0].message, /`chip` or `color`/);
    const plain = inRegion({ ...deck, slides: [{ ...deck.slides[0], numbering: 'numbers' }] });
    assert.equal(notices(plain, 'numbering-adapted').length, 0, `${layout}: a plain numbering draws as written`);
  }
});

test('validation: the new keys are valid; every level none, an unknown chip key, a two-character bullet and a chip or color without an icon are not', () => {
  const valid = validate(deckOf({ title: 'All', design: { icon: { size: 48, chip: { shape: 'hexagon' } }, list: { bullet: { character: '→', color: 'accent1' } } },
    list: ['One', { text: 'Two', level: 1, icon: { name: 'brand:star', chip: 'none' } }], numbering: ['numbers', 'none'],
    shapes: [{ shape: 'ellipse', icon: { name: 'brand:star', color: 'accent1' }, x: .8, y: .1, width: .1, height: .1 }] }));
  assert.equal(valid.counts.error, 0, JSON.stringify(valid.findings.filter(finding => finding.severity === 'error')));
  for (const slide of [
    { title: 'x', list: ['a', { text: 'b', level: 1 }], numbering: ['none', 'none'] },
    { title: 'x', design: { icon: { chip: { radius: 4 } } }, list: ['a'] },
    { title: 'x', design: { chip: { shape: 'ellipse' } }, list: ['a'] },
    { title: 'x', design: { icon: { name: 'brand:star' } }, list: ['a'] },
    { title: 'x', design: { icon: { chip: { size: 48 } } }, list: ['a'] },
    { title: 'x', design: { list: { bullet: { character: 'ab' } } }, list: ['a'] },
    { title: 'x', list: [{ text: 'a', chip: { shape: 'ellipse' } }] },
    { title: 'x', list: [{ text: 'a', icon: 'brand:star', chip: { shape: 'ellipse' } }] },
    { title: 'x', list: [{ text: 'a', icon: { chip: { shape: 'ellipse' } } }] },
    { title: 'x', blocks: [{ metric: { value: '4', label: 'Teams', icon: { chip: { shape: 'ellipse' } } } }] },
    { title: 'x', blocks: [{ list: ['a'], chip: { shape: 'ellipse' } }] },
    { title: 'x', shapes: [{ shape: 'ellipse', icon: { name: 'brand:star', chip: 'none' }, x: .8, y: .1, width: .1, height: .1 }] },
    { title: 'x', shapes: [{ shape: 'ellipse', icon: { color: 'accent1' }, x: .8, y: .1, width: .1, height: .1 }] },
    { title: 'x', shapes: [{ shape: 'ellipse', icon: 'brand:star', iconColor: 'accent1', x: .8, y: .1, width: .1, height: .1 }] },
    { title: 'x', blocks: [{ shape: 'roundedRectangle', text: 'Book', icon: 'brand:star', iconColor: 'accent1' }] },
    { title: 'x', blocks: [{ text: 'Plain', icon: { chip: { shape: 'ellipse' } } }] },
    { title: 'x', blocks: [{ shape: 'roundedRectangle', text: 'Book', icon: { name: 'brand:star', size: 40 } }] },
  ]) assert.ok(validate(deckOf(slide)).counts.error > 0, JSON.stringify(slide));
  // An object with an unknown key fails the object form only: the 'none' branch is a string, so the key is what is reported.
  const typo = validate(deckOf({ title: 'x', design: { icon: { chip: { radius: 4 } } }, list: ['a'] })).findings.filter(finding => finding.severity === 'error');
  assert.ok(typo.length > 0);
  assert.doesNotMatch(JSON.stringify(typo), /equal to constant/);
  assert.match(JSON.stringify(typo), /radius/);
});

test('an icon look with no icon under it is reported (opf/chip-unused)', () => {
  const report = validate(deckOf({ title: 'x', blocks: [{ icon: { chip: { shape: 'ellipse' } }, list: ['Plan', 'Write'] }, { icon: { chip: { shape: 'ellipse' } }, list: [{ text: 'Ship', icon: 'brand:star' }] }] }));
  const unused = report.findings.filter(finding => finding.ruleId === 'opf/chip-unused');
  assert.deepEqual(unused.map(finding => finding.severity), ['warning']);
  assert.match(JSON.stringify(unused[0]), /blocks\D+0\D+icon/);
  // A shape block's icon takes no chip, so a group whose only icon is on a shape block has an unused look.
  const shaped = validate(deckOf({ title: 'x', blocks: [{ icon: { chip: { shape: 'ellipse' } }, blocks: [{ shape: 'roundedRectangle', icon: 'brand:star', text: 'Ship' }, { list: ['Plan'] }] }] }));
  assert.equal(shaped.findings.filter(finding => finding.ruleId === 'opf/chip-unused').length, 1);
});

test('Markdown and YAML: the example deck with every FR-12 key reads back deep-equal', async () => {
  const { readFileSync } = await import('node:fs');
  const { fromMarkdown, toMarkdown } = await import('../dist/markdown.js');
  const { fromYaml, toYaml } = await import('../dist/yaml.js');
  const deck = JSON.parse(readFileSync(new URL('../../../examples/technical/icon-chips-and-markers.opf.json', import.meta.url), 'utf8'));
  const { markdown } = toMarkdown(deck);
  assert.deepEqual(fromMarkdown(markdown, { catalogs: [gallery] }).presentation, deck);
  assert.deepEqual(fromYaml(toYaml(deck).yaml).presentation, deck);
});

// #1626: the default fill of a solid icon chip is measured against its ground (groundChipColors, core icons.ts).
const SCHEMES = {
  studio: { primary: '#046B56', light1: '#F8F5EF', dark1: '#29343C', accent2: '#579970' },
  night: { primary: '#D2C829', light1: '#F2EEE7', dark1: '#1D1B18', accent2: '#8F8F4A' },
};
const resolverOf = scheme => reference => ({ light1: scheme.light1, dark1: scheme.dark1, accent1: scheme.primary, accent2: scheme.accent2 })[reference] ?? (/^#/.test(reference) ? reference : undefined);

test('groundChipColors: the primary where it reads 3:1 on the ground, else the ground\'s text color; the digits at 4.5:1; never a literal', () => {
  const { primary, light1, dark1 } = SCHEMES.studio, resolve = resolverOf(SCHEMES.studio);
  // A slide on accent1 (light text): the primary would vanish; the chip takes the text color and the primary reads on it.
  const onAccent = groundChipColors({ primary, text: light1, background: primary }, primary, undefined, resolve);
  assert.deepEqual(onAccent.chip, { hex: light1, role: 'tx1' });
  assert.deepEqual(onAccent.glyph, { hex: primary, role: 'primary' });
  // light1: unchanged, the primary chip with the background's color on it.
  const onLight = groundChipColors({ primary, text: dark1, background: light1 }, light1, undefined, resolve);
  assert.deepEqual(onLight, { chip: { hex: primary, role: 'primary' }, glyph: { hex: light1, role: 'bg1' } });
  // A card surface ground: a light card on the accent1 slide keeps the primary chip; a dark card under 3:1 takes the text color.
  assert.equal(groundChipColors({ primary, text: light1, background: primary }, '#ECE6DA', undefined, resolve).chip.role, 'primary');
  const onDarkCard = groundChipColors({ primary, text: light1, background: primary }, '#1B3948', undefined, resolve);
  assert.equal(onDarkCard.chip.role, 'tx1');
  // An explicit fill or color is never changed, at any contrast.
  const own = groundChipColors({ primary, text: light1, background: primary }, primary, { fill: 'accent1', color: 'accent2' }, resolve);
  assert.deepEqual(own, { chip: { hex: primary, role: 'ref', ref: 'accent1' }, glyph: { hex: SCHEMES.studio.accent2, role: 'ref', ref: 'accent2' } });
  // On accent2 (dark text) the primary reads 1.9:1: a dark1 chip, and the scheme's light (no role on that slide) for the digits.
  const onAccent2 = groundChipColors({ primary, text: dark1, background: SCHEMES.studio.accent2 }, SCHEMES.studio.accent2, undefined, resolve);
  assert.deepEqual(onAccent2, { chip: { hex: dark1, role: 'tx1' }, glyph: { hex: light1, role: 'ref', ref: 'light1' } });
  for (const { chip, glyph } of [onAccent, onLight, onDarkCard, onAccent2]) for (const paint of [chip, glyph]) assert.ok(paint.role !== 'ref' || typeof paint.ref === 'string');
});

test('number badges are soft by default and stand off every ground of the studio, night and gazette themes', () => {
  const numbering = [{ style: 'numbers', suffix: 'none', chip: { shape: 'roundedRectangle' } }];
  const background = color => color.startsWith('accent') ? { color: color } : color;
  const chipOn = (theme, color, chip = numbering) => {
    const deck = { language: 'en', design: { theme }, slides: [{ title: 'Steps', design: { background: background(color) }, list: ['Plan', 'Write'], numbering: chip }] };
    const context = resolveSlideContext(deck, 0, { catalogs: [gallery] });
    const entry = listOf(composeSlide(context.slide, context.options)).text.listEntries[0];
    return { ...entry.numberChip.colors, ground: context.options.roles.background, paint: entry.marker.paint };
  };
  // Every ground: a tint or tone of the primary, never a literal, that stands off its ground and holds a readable number.
  for (const theme of ['studio', 'night', 'gazette']) for (const color of ['light1', 'light2', 'dark1', 'dark2', 'accent1', 'accent2']) {
    const { chip, glyph, ground, paint } = chipOn(theme, color), where = `${theme} ${color}`;
    assert.equal(chip.role, 'primary', `${where}: the badge is of the primary`);
    assert.ok(colorContrast(chip.hex, ground) >= (color.startsWith('dark') ? 1.9 : 1.2), `${where}: the badge stands off its ground`);
    assert.ok(colorContrast(glyph.hex, chip.hex) >= 4.5, `${where}: the number reads on its badge`);
    assert.equal(paint.hex, glyph.hex);
  }
  // A light ground takes the pale tint with the number in the primary; a dark one a tone with a light number.
  assert.deepEqual([chipOn('gazette', 'dark2').chip.lumMod, chipOn('studio', 'light1').chip.lumOff, chipOn('studio', 'light1').glyph.role], [undefined, 75000, 'primary']);
  assert.ok(colorContrast(chipOn('studio', 'dark1').glyph.hex, '#000000') > 12);
  // An explicit fill is drawn as written, on any ground.
  const own = chipOn('studio', 'accent1', [{ suffix: 'none', chip: { shape: 'roundedRectangle', fill: 'accent1' } }]);
  assert.equal(own.chip.ref, 'accent1');
});

// #1698: a number chip on a surface is measured against that surface, not the slide.
test('a number chip on a card, group or region surface reads on that surface', () => {
  const colorScheme = { name: 'Navy', light1: '#F8F5EF', dark1: '#1B2A41', light2: '#E9E4D8', dark2: '#0F1B2D', accent1: '#24507A', accent2: '#C8553D', accent3: '#588B8B', accent4: '#F2A541', accent5: '#7A5C8E', accent6: '#4F772D', hyperlink: '#24507A', followedHyperlink: '#7A5C8E' };
  const items = ['Check the forecast', 'Load the lifeboat', 'Call the harbor'], numbering = { chip: { shape: 'roundedRectangle' } };
  const slide = (background, blocks, extra = {}) => ({ title: 'Before you sail', design: { variant: { background } }, blocks, ...extra });
  const card = fill => ({ preset: 'card', fill });
  const deck = { name: 'Navy', variables: { ink: { type: 'color', value: 'dark1' } }, design: { colorScheme }, slides: [
    slide('dark1', [{ surface: card('light1'), list: items, numbering }]),
    slide('light1', [{ surface: card('dark1'), list: items, numbering }]),
    slide('light1', [{ surface: card('dark1'), blocks: [{ text: 'In this order' }, { list: items, numbering }] }]),
    slide('light1', [{ surface: card({ gradient: { type: 'linear', stops: [{ color: 'dark1', position: 0 }, { color: 'dark2', position: 1 }] } }), list: items, numbering }]),
    slide('light1', [{ surface: card('dark1'), list: items, numbering: { chip: { fill: 'accent1', color: 'accent2' } } }]),
    slide('light1', [{ list: items, numbering }]),
    slide('dark1', [{ list: items, numbering }]),
  ] };
  const chipsOf = index => listOf(compose(deck, index)).text.listEntries.map(entry => ({ chip: entry.numberChip.colors.chip.hex, glyph: entry.numberChip.colors.glyph.hex, paint: entry.marker.paint.hex }));
  const all = (index, chip, glyph) => assert.deepEqual(chipsOf(index), items.map(() => ({ chip, glyph, paint: glyph })), `slide ${index + 1}`);
  const tint = { chip: '#CCDCEC', glyph: colorScheme.accent1 }, tone = { chip: '#2C6295', glyph: colorScheme.light1 };
  all(0, tint.chip, tint.glyph); // was light on light: the slide's text color on the light card
  all(1, tone.chip, tone.glyph); // was the navy primary on the navy card
  all(2, tone.chip, tone.glyph);
  all(3, tone.chip, tone.glyph);
  all(4, colorScheme.accent1, colorScheme.accent2); // the author's own colors stay
  all(5, tint.chip, tint.glyph); // straight on the slide
  all(6, tone.chip, tone.glyph);
});

test('numberBadgeColors: an own fill or color stays; where the own color does not read on the soft fill, the badge is the solid one', () => {
  const { primary, light1, dark1 } = SCHEMES.studio, resolve = resolverOf(SCHEMES.studio), roles = { primary, text: dark1, background: light1 };
  assert.deepEqual(numberBadgeColors(roles, light1, { fill: 'accent2', color: 'accent1' }, resolve), groundChipColors(roles, light1, { fill: 'accent2', color: 'accent1' }, resolve));
  const light = numberBadgeColors(roles, light1, { color: 'light1' }, resolve);
  assert.deepEqual(light, { chip: { hex: primary, role: 'primary' }, glyph: { hex: light1, role: 'ref', ref: 'light1' } });
  const dark = numberBadgeColors(roles, light1, { color: 'dark1' }, resolve);
  assert.deepEqual([dark.chip.lumOff, dark.glyph.ref], [75000, 'dark1'], 'the soft tint, its number in the author\'s color');
});
