// #1779: a row of three icon cards whose bodies grow (LH-48) to a shorter measure kept its icons off, although each card had about 300 px
// empty under its text: the growth step's fallback (composeVariant) starts from the slide without the rules, and an author's icons fire
// no rule, so they were never tried on top of it, and icon-dropped said the slide had no room. A card that really is full still drops
// its icon with the same finding, and the text never reads smaller for an icon.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { galleryIconSets } from '@openpresentation/gallery/icon-sets';
import { composeSlide, embedIcons, ensureIcons } from '../dist/composition.js';
import { resolveSlideContext } from '../dist/index.js';

const catalogs = [gallery, galleryIconSets()];
const NO_ROOM = 'The icon is not drawn: the slide has no room for its chip, even on the floor chip with its text one step smaller. The text keeps its size.';
const card = (icon, heading, body) => ({ surface: 'card', icon, blocks: [{ text: [{ text: heading, bold: true }] }, { text: body }] });
const deck = cards => ({ language: 'en-US', design: { theme: 'studio' }, slides: [{ title: 'Three trails, light', composition: { mode: 'row' }, blocks: cards }] });
const compose = async presentation => {
  await ensureIcons(presentation, { catalogs });
  const document = embedIcons(presentation, { catalogs }).document, context = resolveSlideContext(document, 0, { catalogs });
  return composeSlide(context.slide, context.options);
};
const iconless = presentation => ({ ...presentation, slides: presentation.slides.map(slide => ({ ...slide, blocks: slide.blocks.map(({ icon: _icon, ...block }) => block) })) });
const sizes = composition => composition.items.filter(item => item.text).map(item => [item.path, item.text.fontSize]);
const dropped = composition => composition.diagnostics.filter(entry => entry.code === 'icon-dropped');

// The issue's deck: two of the bodies wrap to two lines or more in their cards.
const light = deck([
  card('lucide:mountain', 'Ridge', 'Seven kilometers with one steep climb at the start.'),
  card('lucide:waves-horizontal', 'River and the old mill path', 'Flat and shaded.'),
  card('lucide:trees', 'Forest', 'A loop of four kilometers. Muddy after rain, so bring boots.'),
]);

test('#1779: three icon cards with room under their text draw every icon, at the text sizes the cards have without them', async () => {
  const result = await compose(light), plain = await compose(iconless(light));
  assert.deepEqual(dropped(result), []);
  assert.deepEqual(result.icons?.map(icon => icon.owner), ['slides.0.blocks.0', 'slides.0.blocks.1', 'slides.0.blocks.2']);
  assert.deepEqual(sizes(result), sizes(plain), 'no text is set smaller for an icon');
  for (const icon of result.icons) {
    const group = result.groups.find(entry => entry.path === icon.owner);
    const top = Math.min(...result.items.filter(item => item.path.startsWith(`${icon.owner}.`)).map(item => item.box.y));
    const { cx, cy, radius } = icon.chip;
    // The chip is on its card, above the card's first line of text.
    assert.ok(cx - radius >= group.box.x - .5 && cx + radius <= group.box.x + group.box.width + .5, `${icon.owner}: the chip is inside its card across`);
    assert.ok(cy - radius >= group.box.y - .5 && cy + radius <= top + .5, `${icon.owner}: the chip is in the card, above its text`);
  }
});

test('#1779: the bisect\'s neighbors still draw their icons (one-line bodies, two cards)', async () => {
  const oneLine = deck([
    card('lucide:mountain', 'Ridge', 'Seven kilometers.'),
    card('lucide:waves-horizontal', 'River and the old mill path', 'Flat and shaded.'),
    card('lucide:trees', 'Forest', 'A loop of four.'),
  ]);
  const two = deck(light.slides[0].blocks.slice(0, 2));
  for (const [name, presentation] of [['one-line bodies', oneLine], ['two cards', two]]) {
    const result = await compose(presentation);
    assert.deepEqual(dropped(result), [], name);
    assert.equal(result.icons?.length, presentation.slides[0].blocks.length, name);
    assert.deepEqual(sizes(result), sizes(await compose(iconless(presentation))), name);
  }
});

test('#1779: cards whose text fills them to the bottom still drop their icons, with the same finding, the text at its size', async () => {
  const full = deck([
    card('lucide:mountain', 'Ridge', 'Seven kilometers with one steep climb at the start, then a long rocky ridge with views over the valley on both sides. Bring water and a jacket, because the wind picks up after noon, and plan four hours for the round trip with the descent. The last bus leaves the trailhead at six.'),
    card('lucide:waves-horizontal', 'River and the old mill path', 'Flat and shaded along the water for most of the way, past the old mill and the weir, with benches every kilometer and a cafe at the turning point that opens at ten. Good for families and in the heat of summer. Dogs on a leash.'),
    card('lucide:trees', 'Forest', 'A loop of four kilometers through old beech forest. Muddy after rain, so bring boots, and watch for roots on the steeper northern part, where the trail narrows above the stream and the markers are far apart. The top is closed in winter.'),
  ]);
  const result = await compose(full), plain = await compose(iconless(full));
  assert.equal(result.icons, undefined);
  assert.deepEqual(dropped(result).map(entry => [entry.path, entry.message]), [0, 1, 2].map(index => [`slides.0.blocks.${index}.icon`, NO_ROOM]));
  assert.deepEqual(sizes(result), sizes(plain));
  // The cards are full: every body's text reaches the bottom of its card's content box.
  for (const index of [0, 1, 2]) {
    const group = result.groups.find(entry => entry.path === `slides.0.blocks.${index}`), body = result.items.find(item => item.path === `slides.0.blocks.${index}.blocks.1.text`);
    const bottom = body.box.y + Math.min(body.box.height, body.text.lines.length * body.text.lineHeight);
    assert.ok(group.contentBox.y + group.contentBox.height - bottom < body.text.lineHeight, `card ${index} has less than a line free`);
  }
});
