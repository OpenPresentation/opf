// DD-45: a lone list on a slide with its own dark background grows as it does on a light slide unless check tiles (LH-137) draw it. The
// growth guard of LH-102 asks the same question checkTiles does (checkTileList) and whether the tiles fit (tileGrid), so a list the tiles
// refuse keeps no size for them.
import { gallery } from '@openpresentation/gallery';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { resolveSlideContext } from '../dist/index.js';

const THEMES = ['studio', 'night', 'gazette'];
const compose = (theme, slide) => {
  const document = { $schema: 'https://openpresentation.org/schema/opf/v1', language: 'en-US', design: { theme }, slides: [slide] };
  const context = resolveSlideContext(document, 0, { catalogs: [gallery] });
  return composeSlide(context.slide, context.options);
};
const list = (result) => result.items.find((item) => item.field === 'items' || item.field === 'bullets');
const three = ['Collect the seed orders', 'Draft the planting plan', 'Start the first beds'];
const slideOn = (background, block, extra = {}) => ({ title: 'Spring beds', design: { background, ...extra }, blocks: [block] });
const sizeOn = (theme, background, block, extra) => list(compose(theme, slideOn(background, block, extra))).text.fontSize;

test('a numbered list on a slide with its own dark1 draws at the size it has on light1', () => {
  for (const theme of THEMES) {
    const block = { items: three, numbering: 'arabic' };
    const light = sizeOn(theme, 'light1', block), dark = sizeOn(theme, 'dark1', block);
    assert.equal(light, 56, `${theme} light1`);
    assert.equal(dark, light, `${theme} dark1 grows as light1 does`);
  }
});

test('the lists check tiles refuse grow on dark1 as on light1', () => {
  const long = 'Collect the seed orders from every plot holder before the first frost, and send the list to the garden club treasurer';
  assert.ok([...long].length > 90);
  const cases = {
    '1 entry': { items: ['Collect the seed orders'] },
    '7 entries': { items: ['Collect orders', 'Draft the plan', 'Start the beds', 'Water the rows', 'Thin the seedlings', 'Pick the first crop', 'Share the harvest'] },
    'an entry over 90 characters': { items: ['Collect the seed orders', long, 'Start the first beds'] },
    'a second level': { items: ['Collect the seed orders', { text: 'Draft the planting plan', level: 0 }, { text: 'Mark the rows', level: 1 }] },
    'a description': { items: ['Collect the seed orders', { text: 'Draft the planting plan', description: 'Beds, rows and dates.' }, 'Start the first beds'] },
    'a listBullet': { items: three },
  };
  for (const theme of THEMES) {
    for (const [name, block] of Object.entries(cases)) {
      const extra = name === 'a listBullet' ? { listBullet: 'character' } : {};
      const light = sizeOn(theme, 'light1', block, extra), dark = sizeOn(theme, 'dark1', block, extra);
      assert.equal(dark, light, `${theme}, ${name}: dark1 ${dark}, light1 ${light}`);
    }
  }
});

test('a surface on the slide: the list the tiles may not draw grows on dark1 as on light1', () => {
  for (const theme of THEMES) {
    const block = { items: three, surface: 'emphasis' };
    const light = sizeOn(theme, 'light1', block), dark = sizeOn(theme, 'dark1', block);
    assert.equal(dark, light, `${theme}: dark1 ${dark}, light1 ${light}`);
  }
});

// The tiles may draw this list (three short entries of one level) but not in a region this narrow (201 px: the tiles need 283 px): they are
// refused at the fit test, with no second composition, and the list grows as it does on a light slide.
test('a list check tiles refuse at the fit test grows too', () => {
  const layout = { name: 'Narrow', direction: 'row', regions: [{ name: 'title', size: 14, anchor: { y: 'middle' } }, { name: 'body', size: 3, accepts: ['list'], flow: 'column', anchor: { y: 'middle' } }] };
  const slide = (dark) => ({ layout: 'narrow', title: 'Spring beds', design: dark ? { variant: 'dark1' } : {}, blocks: [{ region: 'body', items: ['Seeds', 'Plan', 'Beds'] }] });
  const dark = composeSlide(slide(true), { layout, darkBackground: true }), light = composeSlide(slide(false), { layout });
  assert.equal(dark.steps?.length ?? 0, 0, 'no tiles');
  assert.equal(list(dark).text.fontSize, 49);
  assert.equal(list(dark).text.fontSize, list(light).text.fontSize);
  assert.ok(list(dark).box.width < 283);
});

// The numbers of origin/main (5ba65e8fb): a three-entry bullets list on its own dark1 is drawn as check tiles at the list's size, one
// tile a row, and DD-45 changes none of it.
test('a slide that check tiles draw keeps its tiles and their size', () => {
  const chips = [[57.6, 147.48, 1164.8, 155.64], [57.6, 327.12, 1164.8, 155.64], [57.6, 506.76, 1164.8, 155.64]];
  for (const theme of THEMES) {
    const result = compose(theme, slideOn('dark1', { bullets: ['Plant the beds in April', 'Share the tool shed', 'Meet on the first Sunday'] }));
    const item = list(result), [tiles] = result.steps;
    assert.equal(result.steps.length, 1, theme);
    assert.equal(tiles.form, 'tiles');
    assert.equal(tiles.badges.length, 3);
    assert.ok(tiles.badges.every((badge) => badge.check));
    assert.equal(item.text.fontSize, 37, `${theme} size`);
    assert.deepEqual(item.listColumns.map((column) => column.text.fontSize), [37, 37, 37]);
    assert.deepEqual(tiles.chips.map((chip) => [chip.box.x, chip.box.y, chip.box.width, chip.box.height].map((value) => Math.round(value * 100) / 100)), chips);
  }
});
