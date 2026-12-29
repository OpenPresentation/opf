// opf#1960: a default theme colors its bullets and icon chips for every slide of a deck. Where that color would vanish into the slide's
// background, the engine's own readable color is drawn instead; a color the deck writes is kept, at any contrast.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { colorContrast, composeSlide } from '../dist/composition.js';
import { resolveSlideContext } from '../dist/index.js';

const icons = { mark: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 12l5 5L20 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>' };
const compose = (theme, background, slide, design = {}) => {
  const context = resolveSlideContext({ icons, design: { theme, ...design }, slides: [{ title: 'Gardens', ...(background ? { design: { background } } : {}), ...slide }] }, 0, { catalogs: [gallery] });
  return { composed: composeSlide(context.slide, context.options), ground: context.options.roles.background };
};
const text = { list: ['Plant the beans along the south fence once the last frost has passed', 'Water before nine in the morning, never in the heat of the afternoon', 'Meet at the shed on the first Sunday of every month'] };
const chips = { list: ['Gates', 'Posts', 'Tread'].map((label) => ({ text: label, description: 'Checked each spring.', icon: 'mark' })) };
const bullets = ({ composed }) => { const entries = composed.items.flatMap((item) => item.text?.listEntries ?? []); assert.ok(entries.length); return entries.map((entry) => entry.markers?.[0]?.paint ?? entry.marker?.paint); };

for (const theme of ['studio', 'night', 'classic']) test(`${theme}: bullets keep the theme's color on its own background and take the text color on the main color`, () => {
  assert.ok(bullets(compose(theme, undefined, text)).every((paint) => paint?.hex), 'colored');
  assert.ok(bullets(compose(theme, 'accent1', text)).every((paint) => paint === undefined), 'the text color');
  assert.ok(bullets(compose(theme, 'accent1', text, { list: { bullet: { color: 'accent1' } } })).every((paint) => paint?.hex), 'the deck\'s own color is kept');
});

for (const theme of Object.keys(gallery.themes)) test(`${theme}: an icon chip or its glyph reads on light, dark and main-color slides`, () => {
  for (const background of ['light1', 'dark2', 'accent1']) {
    const { composed } = compose(theme, background, chips);
    assert.equal(composed.icons.length, 3, background);
    for (const icon of composed.icons) {
      assert.ok(colorContrast(icon.colors.glyph.hex, icon.chip.shape === 'none' ? compose(theme, background, chips).ground : icon.colors.chip.hex) >= 3, `${background}: glyph ${JSON.stringify(icon.colors)}`);
    }
    assert.deepEqual(composed.diagnostics.filter((entry) => entry.code === 'icon-chip-adapted'), [], `${background}: no notice on the theme's own look`);
  }
});
