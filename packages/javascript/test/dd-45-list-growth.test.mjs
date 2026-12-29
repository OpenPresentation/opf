// DD-45: a lone list on a slide with its own dark background grows as it does on a light slide unless check tiles (LH-137) draw it. The
// growth guard of LH-102 asks the same question checkTiles does (checkTileList) and whether the tiles fit (tileGrid), so a list the tiles
// refuse keeps no size for them.
import { gallery } from '@openpresentation/gallery';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { resolveSlideContext } from '../dist/index.js';

// gazette writes its lists as rows (design.list.style), which take the body whatever the ground.
const THEMES = ['studio', 'night'];
const compose = (theme, slide) => {
  const document = { $schema: 'https://openpresentation.org/schema/opf/v1', language: 'en-US', design: { theme }, slides: [slide] };
  const context = resolveSlideContext(document, 0, { catalogs: [gallery] });
  return composeSlide(context.slide, context.options);
};
const list = (result) => result.items.find((item) => item.field === 'list' || item.field === 'bullets');
const three = ['Collect the seed orders', 'Draft the planting plan', 'Start the first beds'];
const slideOn = (background, block, extra = {}) => ({ title: 'Spring beds', design: { background, ...extra }, blocks: [block] });
const sizeOn = (theme, background, block, extra) => list(compose(theme, slideOn(background, block, extra))).text.fontSize;

test('a numbered list on a slide with its own dark1 draws at the size it has on light1', () => {
  for (const theme of THEMES) {
    const block = { list: three, numbering: 'numbers' };
    const light = sizeOn(theme, 'light1', block), dark = sizeOn(theme, 'dark1', block);
    assert.equal(light, 56, `${theme} light1`);
    assert.equal(dark, light, `${theme} dark1 grows as light1 does`);
  }
});

test('the lists check tiles refuse grow on dark1 as on light1', () => {
  const long = 'Collect the seed orders from every plot holder before the first frost, and send the list to the garden club treasurer';
  assert.ok([...long].length > 90);
  const cases = {
    '1 entry': { list: ['Collect the seed orders'] },
    '7 entries': { list: ['Collect orders', 'Draft the plan', 'Start the beds', 'Water the rows', 'Thin the seedlings', 'Pick the first crop', 'Share the harvest'] },
    'an entry over 90 characters': { list: ['Collect the seed orders', long, 'Start the first beds'] },
    'a second level': { list: ['Collect the seed orders', { text: 'Draft the planting plan', level: 0 }, { text: 'Mark the rows', level: 1 }] },
    'a description': { list: ['Collect the seed orders', { text: 'Draft the planting plan', description: 'Beds, rows and dates.' }, 'Start the first beds'] },
    'a listBullet': { list: three },
  };
  for (const theme of THEMES) {
    for (const [name, block] of Object.entries(cases)) {
      const extra = name === 'a listBullet' ? { list: { bullet: 'character' } } : {};
      const light = sizeOn(theme, 'light1', block, extra), dark = sizeOn(theme, 'dark1', block, extra);
      assert.equal(dark, light, `${theme}, ${name}: dark1 ${dark}, light1 ${light}`);
    }
  }
});

test('a surface on the slide: the list the tiles may not draw grows on dark1 as on light1', () => {
  for (const theme of THEMES) {
    const block = { list: three, surface: 'emphasis' };
    const light = sizeOn(theme, 'light1', block), dark = sizeOn(theme, 'dark1', block);
    assert.equal(dark, light, `${theme}: dark1 ${dark}, light1 ${light}`);
  }
});

// The tiles may draw this list (three short entries of one level) but not in a region this narrow (201 px: the tiles need 283 px): they are
// refused at the fit test, with no second composition, and the list grows as it does on a light slide.
test('a list check tiles refuse at the fit test grows too', () => {
  const layout = { name: 'Narrow', direction: 'row', regions: [{ name: 'title', size: 14, anchor: { y: 'middle' } }, { name: 'body', size: 3, accepts: ['list'], flow: 'column', anchor: { y: 'middle' } }] };
  const slide = (dark) => ({ layout: 'narrow', title: 'Spring beds', design: dark ? { variant: 'dark1' } : {}, blocks: [{ region: 'body', list: ['Seeds', 'Plan', 'Beds'] }] });
  const dark = composeSlide(slide(true), { layout, darkBackground: true }), light = composeSlide(slide(false), { layout });
  assert.equal(dark.steps?.length ?? 0, 0, 'no tiles');
  assert.equal(list(dark).text.fontSize, 49);
  assert.equal(list(dark).text.fontSize, list(light).text.fontSize);
  assert.ok(list(dark).box.width < 283);
});

// DD-45 (tiles): check tiles grow with the list while their text takes no more lines in total than at the list display size (37 px); the
// numbers of origin/main (5ba65e8fb) are 37 px for every case here, tiles in the same arrangement.
const chipsOf = (result) => result.steps[0].chips.map((chip) => [chip.box.x, chip.box.y, chip.box.width, chip.box.height].map((value) => Math.round(value * 100) / 100));
const tileSize = (result) => result.steps[0].badges[0].fontSize;
const bulletsOn = (theme, bullets) => compose(theme, slideOn('dark1', { bullets }));
const medium = ['Plant the beds in April', 'Share the tool shed', 'Meet on the first Sunday'];

test('three medium entries: the tiles grow to the list size and stack, in fewer lines', () => {
  for (const theme of THEMES) {
    const result = bulletsOn(theme, medium);
    assert.equal(result.steps.length, 1);
    assert.equal(tileSize(result), 56, theme);
    assert.deepEqual(chipsOf(result), [[57.6, 147.48, 1164.8, 155.64], [57.6, 327.12, 1164.8, 155.64], [57.6, 506.76, 1164.8, 155.64]]);
    assert.equal(list(result).listColumns.length, 3);
    assert.deepEqual(list(result).listColumns.map((column) => column.text.listEntries[0].text.richLines.length), [1, 1, 1], 'one line each (two each at 37 px)');
  }
});

test('three very short entries grow with the list', () => {
  for (const theme of THEMES) assert.equal(tileSize(bulletsOn(theme, ['Plan', 'Build', 'Ship'])), 56, theme);
});

test('growing would add lines: the tiles keep the list display size and their grid', () => {
  const near90 = ['Collect every seed order from the plot holders before the first frost arrives this year', 'Draft the planting plan for the north and south beds together with the garden club', 'Start the first beds together once the soil has warmed up enough to be worked by hand'];
  const four = ['Plant the north beds with early peas and spinach in April', 'Share the tool shed key with every new plot holder', 'Meet on the first Sunday of each month at the gate', 'Pick the first harvest together and give half away'];
  for (const theme of THEMES) {
    assert.equal(tileSize(bulletsOn(theme, near90)), 37, `${theme} near 90 characters`);
    const result = bulletsOn(theme, four);
    assert.equal(tileSize(result), 37, `${theme} four long entries`);
    assert.deepEqual(chipsOf(result), [[57.6, 147.48, 570.4, 245.46], [652, 147.48, 570.4, 245.46], [57.6, 416.94, 570.4, 245.46], [652, 416.94, 570.4, 245.46]]);
  }
});

test('two entries keep their two columns', () => {
  for (const theme of THEMES) {
    const result = bulletsOn(theme, medium.slice(0, 2));
    assert.deepEqual(chipsOf(result), [[57.6, 147.48, 570.4, 514.92], [652, 147.48, 570.4, 514.92]]);
    assert.ok(tileSize(result) >= 37 && tileSize(result) <= 56, `${tileSize(result)}`);
  }
});

test('the list and its tiles are one size: the slide without the tiles draws no larger a list', () => {
    const DARK_ACCENT = { studio: 'accent1', night: 'accent6', gazette: 'accent1' };
  for (const theme of THEMES) for (const background of ['dark1', DARK_ACCENT[theme]]) {
    const result = compose(theme, slideOn(background, { bullets: medium }));
    assert.equal(result.steps.length, 1, `${theme}: the tiles are kept`);
    assert.equal(list(result).text.fontSize, 56);
  }
});
