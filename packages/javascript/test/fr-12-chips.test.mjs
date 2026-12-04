// FR-12: icon chips (`chip` on the slide, lists, groups, entries and metrics), the floor chip before an icon is dropped (E4), icons on
// shapes (`icon`, `iconColor`), the object form of design.listBullet, and numbering per level (`none` levels, `suffix: none`, `color`,
// `marker`). A deck without these keys composes as before (the goldens pin that).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ICON_CHIP_COMPACT, ICON_CHIP_FLOOR, composeSlide, formatListNumber, listNumbers } from '../dist/composition.js';
import { resolveSlideContext, validate } from '../dist/index.js';

const SET = { name: 'Brand', license: 'MIT', copyright: 'Copyright (c) 2026 Example', viewBox: [0, 0, 24, 24], style: 'stroke', strokeWidth: 2, icons: { star: 'M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z', dot: 'M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0' } };
const deckOf = (...slides) => ({ name: 'Chips', language: 'en', catalogs: { custom: { iconSets: { brand: SET } } }, slides });
const compose = (deck, index = 0) => { const context = resolveSlideContext(deck, index); return composeSlide(context.slide, context.options); };
const listOf = composition => composition.items.find(item => item.field === 'items');
const iconless = value => Array.isArray(value) ? value.map(iconless) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'icon').map(([key, entry]) => [key, iconless(entry)])) : value;
const sizes = composition => composition.items.filter(item => item.text).map(item => [item.path, item.text.fontSize]);

test('chip: the slide sets every chip, an entry overrides a field, the nearest level wins field by field', () => {
  const result = compose(deckOf({ title: 'New', chip: { shape: 'roundRect', fill: 'accent2', color: 'light1' }, items: [
    { text: 'Offline mode', description: 'Keep working.', icon: 'brand:star', chip: { fill: 'accent3' } },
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

test('chip: shape none draws the glyph alone, as large as the chip, at the author\'s size', () => {
  const result = compose(deckOf({ title: 'New', blocks: [{ chip: { shape: 'none', size: 56 }, items: [
    { text: 'Offline mode', icon: 'brand:star' }, { text: 'Search', icon: 'brand:dot' }, { text: 'Sync stays on in the background' },
  ] }] }));
  assert.equal(result.icons.length, 2);
  for (const icon of result.icons) {
    assert.equal(icon.chip.shape, 'none');
    assert.equal(icon.chip.radius, 28);
    assert.equal(icon.box.width, 56, 'the glyph fills the square a chip would take');
  }
});

test('E4: where the compact chips would set text smaller, the floor chips keep the icons; the text keeps its size', () => {
  assert.equal(ICON_CHIP_FLOOR, .9 * ICON_CHIP_COMPACT);
  // Seven entries under a lead paragraph: the compact chips would set the list smaller, so before FR-12 the slide dropped all seven icons.
  const items = Array.from({ length: 7 }, (_, index) => ({ text: `the team ships one small change every day ${index}`, icon: 'brand:star' }));
  const deck = deckOf({ title: 'Floor', blocks: [{ text: 'A lead paragraph that takes some of the room on this slide, so the list below it has less.' }, { items }] });
  const result = compose(deck), plain = compose(iconless(deck));
  assert.equal(result.icons.length, 7);
  const fontSize = listOf(result).text.fontSize;
  assert.ok(Math.abs(2 * result.icons[0].chip.radius - ICON_CHIP_FLOOR * fontSize) < .01, 'a floor chip');
  assert.deepEqual(sizes(result), sizes(plain), 'no block smaller');
  assert.equal(result.diagnostics.filter(diagnostic => diagnostic.code === 'icon-dropped').length, 0);
});

test('icon on a shape: before its text (which starts after it), or centered without text; vertical text drops it with a finding', () => {
  const result = compose(deckOf({ title: 'Shapes', shapes: [
    { shape: 'ellipse', icon: 'brand:star', iconColor: 'accent1', fill: 'light1', x: .8, y: .1, width: .1, height: .178 },
    { shape: 'roundRect', icon: 'brand:dot', text: 'Open daily', x: .06, y: .78, width: .32, height: .12 },
    { shape: 'rect', icon: 'brand:dot', text: 'Up', textDirection: 'vertical', x: .5, y: .5, width: .1, height: .3 },
  ] }));
  const [alone, beside, vertical] = result.overlayShapes;
  // Centered, 55% of the shorter side, no chip, in iconColor.
  assert.equal(alone.shapeIcon.chip.shape, 'none');
  assert.ok(Math.abs(alone.shapeIcon.chip.cx - (alone.box.x + alone.box.width / 2)) < .01);
  assert.ok(Math.abs(alone.shapeIcon.box.width - .55 * Math.min(alone.box.width, alone.box.height)) < .01);
  assert.equal(alone.shapeIcon.colors.glyph.ref, 'accent1');
  // At the start of the text, which starts after it.
  assert.ok(beside.shapeIcon.box.x + beside.shapeIcon.box.width <= beside.shape.textBox.x);
  assert.ok(beside.shapeIcon.box.x >= beside.box.x);
  assert.equal(vertical.shapeIcon, undefined);
  assert.deepEqual(result.diagnostics.filter(diagnostic => diagnostic.code === 'icon-dropped').map(diagnostic => diagnostic.path), ['slides.0.shapes.2.icon']);
});

test('listBullet object: the character, color and size of every bullet; the hanging indent holds it', () => {
  const styled = listOf(compose(deckOf({ title: 'Bullets', design: { listBullet: { character: '■', color: 'accent2', size: .8 } }, items: ['Plan', 'Write'] })));
  const plain = listOf(compose(deckOf({ title: 'Bullets', items: ['Plan', 'Write'] })));
  for (const entry of styled.text.listEntries) {
    assert.equal(entry.marker.text, '■');
    assert.equal(entry.marker.paint.ref, 'accent2');
    assert.ok(Math.abs(entry.marker.fontSize - .8 * entry.text.fontSize) < .01);
    assert.ok(entry.marker.indent >= 1.1 * entry.text.fontSize - .01);
  }
  for (const entry of plain.text.listEntries) {
    assert.equal(entry.marker.text, '•');
    assert.equal(entry.marker.paint, undefined);
    assert.equal(entry.marker.fontSize, entry.text.fontSize);
  }
});

test('numbering per level: none leaves a level unnumbered, suffix none, color, and a marker drawn behind the number', () => {
  assert.equal(formatListNumber(3, 'arabic', 'none'), '3');
  const items = ['Plan', { text: 'Draft', level: 1 }, 'Write'];
  const numbers = listNumbers(items, ['arabic', 'none']);
  assert.deepEqual(numbers.map(number => number?.value), [1, undefined, 2]);
  // PowerPoint has a plain auto-number for arabic only: another style keeps its period and says so.
  assert.equal(listNumbers(['a'], { style: 'roman-upper', suffix: 'none' })[0].adapted, 'plain-suffix');
  const marked = listOf(compose(deckOf({ title: 'Steps', items, numbering: [{ suffix: 'none', color: 'accent1', marker: { shape: 'roundRect' } }, 'none'] })));
  const [first, nested, second] = marked.text.listEntries;
  assert.deepEqual([first.marker.text, second.marker.text], ['1', '2']);
  assert.equal(nested.marker.text, '–', 'an unnumbered level draws the list\'s bullet');
  assert.equal(nested.numberChip, undefined);
  for (const entry of [first, second]) {
    assert.equal(entry.numberChip.shape, 'roundRect');
    assert.equal(entry.numberChip.colors.chip.role, 'primary');
    assert.equal(entry.marker.paint.hex, entry.numberChip.colors.glyph.hex, 'the number in the chip\'s digit color, not the level color');
    assert.ok(entry.numberChip.cx + entry.numberChip.diameter / 2 <= entry.textBox.x + .01, 'the hanging indent holds the chip');
  }
  const colored = listOf(compose(deckOf({ title: 'Steps', items: ['Plan', 'Write'], numbering: { color: 'accent2' } })));
  for (const entry of colored.text.listEntries) {
    assert.equal(entry.marker.paint.ref, 'accent2');
    assert.equal(entry.numberChip, undefined);
  }
});

test('validation: the new keys are valid; every level none, an unknown chip key and a two-character bullet are not', () => {
  const valid = validate(deckOf({ title: 'All', chip: { shape: 'hexagon', size: 48 }, design: { listBullet: { character: '→', color: 'accent1' } },
    items: ['One', { text: 'Two', level: 1 }], numbering: ['arabic', 'none'],
    shapes: [{ shape: 'ellipse', icon: 'brand:star', iconColor: 'accent1', x: .8, y: .1, width: .1, height: .1 }] }));
  assert.equal(valid.counts.error, 0, JSON.stringify(valid.findings.filter(finding => finding.severity === 'error')));
  for (const slide of [
    { title: 'x', items: ['a', { text: 'b', level: 1 }], numbering: ['none', 'none'] },
    { title: 'x', chip: { radius: 4 }, items: ['a'] },
    { title: 'x', design: { listBullet: { character: 'ab' } }, items: ['a'] },
  ]) assert.ok(validate(deckOf(slide)).counts.error > 0, JSON.stringify(slide));
});

test('Markdown and YAML: the example deck with every FR-12 key reads back deep-equal', async () => {
  const { readFileSync } = await import('node:fs');
  const { fromMarkdown, toMarkdown } = await import('../dist/markdown.js');
  const { fromYaml, toYaml } = await import('../dist/yaml.js');
  const { gallery } = await import('./support/catalog.mjs');
  const deck = JSON.parse(readFileSync(new URL('../../../examples/technical/icon-chips-and-markers.opf.json', import.meta.url), 'utf8'));
  const { markdown } = toMarkdown(deck);
  assert.deepEqual(fromMarkdown(markdown, { catalogs: [gallery] }).presentation, deck);
  assert.deepEqual(fromYaml(toYaml(deck).yaml).presentation, deck);
});
