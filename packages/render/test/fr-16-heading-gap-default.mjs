// FR-16: the automatic space between the heading group and the body (no composition.headingGap) prefers 36 px of the 1280 x 720
// frame and gives the 12 px back before any text steps down or the body changes its arrangement: a dense grid at its limit keeps its
// type and the 24 px gap, a row of shapes stays centered and a 2 x 2 card grid stays 2 x 2. An explicit headingGap is kept exactly,
// even when the body then steps down; a cover and a slide without headings are unchanged. Composed with the office fonts, as the
// preview draws them.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { galleryIconSets } from '@openpresentation/gallery/icon-sets';
import { ensureIcons } from '@openpresentation/opf/composition';
import { loadFonts } from '../dist/fonts-node.js';
import { resolvePresentation } from './catalog-harness.mjs';

const words = ['Tires', 'Chain', 'Gears', 'Seats', 'Bells', 'Racks', 'Locks', 'Hubs', 'Forks', 'Pumps', 'Grips', 'Lamps'];
const grid = (count, note) => ({ title: 'How the bike workshop runs', design: { contentBox: true }, composition: { mode: 'grid', columns: 3 },
  blocks: words.slice(0, count).map((word) => ({ blocks: [{ text: word }, { text: note(word) }] })) });
const steps = ['front door', 'tool wall', 'parts cage', 'stand rack', 'pump shelf', 'till drawer', 'wash bay'].map((place) => `Unlock the ${place}, check every hook and shelf against the sheet and note what is missing`);
const slides = {
  titled: { title: 'Repair night', blocks: [{ text: 'Bring the bike and the part that broke, and sign in at the desk.' }, { items: steps }] },
  layout: { layout: 'text', title: 'Repair night', blocks: [{ text: 'Bring the bike and the part that broke, and sign in at the desk.' }, { items: steps }] },
  nine: grid(9, (word) => `${word} notes are pinned on the wall by the door.`),
  twelve: grid(12, (word) => `${word} jobs are logged on the bench sheet.`),
  cover: { title: 'Repair night', subtitle: 'Thursday, six to nine' },
  bare: { blocks: [{ text: 'Bring the bike and the part that broke, and sign in at the desk.' }, { items: steps }] },
  // LH-52: a row of three shapes fills 54.9 % of the body at the 24 px gap, under SPLIT_FILL (55 %), so it sits in the middle of the
  // body with the rectangles centered on the circle; at 36 px the body is 12 px shorter, the row fills 55.2 % and would sit at the top.
  shapes: { title: 'Three marker shapes', composition: { mode: 'grid', columns: 3 },
    blocks: [{ shape: 'rect', fill: 'light2', text: 'Gate' }, { shape: 'ellipse', fill: 'light2', text: 'Pond' }, { shape: 'rect', fill: 'light2', text: 'Shed' }] },
};
const variants = { auto: {}, gap24: { headingGap: 1 / 30 }, gap36: { headingGap: 0.05 } };
const deck = { slides: Object.values(variants).flatMap((composition) => Object.values(slides).map((slide) => ({ ...slide, composition: { ...slide.composition, ...composition } }))) };
const fonts = await loadFonts({ pack: 'office', substitutionPolicy: 'visual' });
await fonts.ensure(deck);
const resolved = resolvePresentation(deck, { fonts });
// The `list` layout's gallery sample on the studio theme: four icon cards are 2 x 2 at the 24 px gap and would be four narrow columns at 36 px.
const cards = { layout: 'list', title: 'What a warden checks each month', blocks: [{ region: 'body', items: [
    { text: 'Waymarks', description: 'Posts standing, arrows readable.', icon: 'lucide:signpost' },
    { text: 'Gates and stiles', description: 'Latches close; steps hold.', icon: 'lucide:fence' },
    { text: 'The tread', description: 'Water runs off, not down.', icon: 'lucide:footprints' },
    { text: 'The edges', description: "Bramble cut back an arm's length.", icon: 'lucide:leaf' },
  ] }] };
const cardsDeck = { language: 'en-US', design: { theme: 'studio' }, slides: Object.values(variants).map((composition) => ({ ...cards, composition })) };
await ensureIcons(cardsDeck, { catalogs: [gallery, galleryIconSets()] });
await fonts.ensure(cardsDeck);
const cardSlides = resolvePresentation(cardsDeck, { fonts }).slides;
const composedCards = (variant) => cardSlides[Object.keys(variants).indexOf(variant)].geometry;
const names = Object.keys(slides);
const composed = (variant, name) => resolved.slides[Object.keys(variants).indexOf(variant) * names.length + names.indexOf(name)].geometry;
const headings = new Set(['tag', 'title', 'subtitle']);
const measure = (geometry) => {
  const heads = geometry.items.filter((item) => headings.has(item.field)), body = geometry.items.filter((item) => !headings.has(item.field));
  const foot = heads.length ? Math.max(...heads.map((item) => item.box.y + item.box.height)) : undefined;
  const top = body.length ? Math.min(...body.map((item) => (item.frameBox ?? item.box).y)) : undefined;
  return { gap: foot === undefined || top === undefined ? undefined : Math.round(top - foot), sizes: body.filter((item) => item.text).map((item) => item.text.fontSize) };
};
const boxes = (geometry) => geometry.items.map((item) => [item.path.replace(/^slides\.\d+\./, ''), item.box]);
let checks = 0;

// The default is 36 px on a titled slide, automatic or on a layout record, with the type it has at 24 px.
for (const name of ['titled', 'layout', 'nine']) {
  const auto = measure(composed('auto', name)), narrow = measure(composed('gap24', name));
  assert.equal(auto.gap, 36, `${name}: the automatic heading gap is 36 px`);
  assert.equal(narrow.gap, 24, `${name}: an explicit 1/30 is 24 px`);
  assert.deepEqual(auto.sizes, narrow.sizes, `${name}: 36 px costs no type size`);
  assert.deepEqual(boxes(composed('auto', name)), boxes(composed('gap36', name)), `${name}: the default composes as an explicit 0.05`);
  checks += 4;
}
// The 12-card grid at its limit: 36 px would take its cards a step down, so the automatic gap gives the 12 px back.
const twelve = measure(composed('auto', 'twelve')), twelve24 = measure(composed('gap24', 'twelve')), twelve36 = measure(composed('gap36', 'twelve'));
assert.equal(twelve.gap, 24, 'twelve cards: the automatic gap falls back to 24 px');
assert.deepEqual(twelve.sizes, twelve24.sizes, 'twelve cards: the type is the type at 24 px');
assert.ok(twelve.sizes.every((size) => size >= 24), `twelve cards keep 24 px type (${[...new Set(twelve.sizes)]})`);
assert.deepEqual(boxes(composed('auto', 'twelve')), boxes(composed('gap24', 'twelve')), 'twelve cards: the fallback composes as an explicit 1/30');
checks += 4;
// An explicit headingGap is kept exactly, even when the body then steps down.
assert.equal(twelve36.gap, 36, 'an explicit 0.05 is 36 px on the twelve cards');
assert.ok(Math.min(...twelve36.sizes) < Math.min(...twelve.sizes), `and its cards step down (${Math.min(...twelve36.sizes)} < ${Math.min(...twelve.sizes)})`);
checks += 2;
// A cover and a slide without headings: nothing stands under a heading group, so the default changes nothing and reports nothing.
for (const name of ['cover', 'bare']) {
  assert.deepEqual(boxes(composed('auto', name)), boxes(composed('gap24', name)), `${name}: unchanged`);
  assert.equal(composed('auto', name).diagnostics.some((finding) => finding.code === 'heading-gap-ignored'), false, `${name}: the default reports no ignored gap`);
  assert.equal(composed('gap24', name).diagnostics.some((finding) => finding.code === 'heading-gap-ignored'), true, `${name}: an explicit gap is reported as ignored`);
  checks += 3;
}
// The body keeps its arrangement: where 36 px would move a row of shapes from the middle to the top, or turn 2 x 2 cards into four
// columns, the automatic gap gives the 12 px back and the slide composes as at 24 px.
const shapeRows = (variant) => composed(variant, 'shapes').items.filter((item) => item.field === 'shape').map((item) => item.box);
assert.ok(shapeRows('gap36').every((box) => Math.abs(box.y - shapeRows('gap36')[0].y) < 0.5), 'an explicit 0.05 sets the row of shapes at the top');
const centers = shapeRows('auto').map((box) => box.y + box.height / 2);
assert.ok(centers.every((center) => Math.abs(center - centers[0]) < 0.5), `the automatic gap keeps the rectangles centered on the circle (${centers.map(Math.round)})`);
assert.deepEqual(boxes(composed('auto', 'shapes')), boxes(composed('gap24', 'shapes')), 'shapes: the fallback composes as an explicit 1/30');
const columns = (variant) => composedCards(variant).items.find((item) => item.listColumns).listColumns.map((column) => Math.round(column.box.x));
assert.equal(new Set(columns('gap36')).size, 4, `an explicit 0.05 sets the cards in four columns (${columns('gap36')})`);
assert.equal(new Set(columns('auto')).size, 2, `the automatic gap keeps the cards 2 x 2 (${columns('auto')})`);
assert.deepEqual(boxes(composedCards('auto')), boxes(composedCards('gap24')), 'cards: the fallback composes as an explicit 1/30');
checks += 6;
console.log(`fr-16 heading gap default passed: ${checks} checks (36 px preferred, 24 px before a type step or another arrangement, explicit gaps exact).`);
