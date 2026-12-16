// FR-16: the automatic space between the heading group and the body (no composition.headingGap) prefers 36 px of the 1280 x 720
// frame and gives the 12 px back before any text steps down: a dense grid at its limit keeps its type and the 24 px gap. An explicit
// headingGap is kept exactly, even when the body then steps down; a cover and a slide without headings are unchanged. Composed with
// the office fonts, as the preview draws them.
import assert from 'node:assert/strict';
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
};
const variants = { auto: {}, gap24: { headingGap: 1 / 30 }, gap36: { headingGap: 0.05 } };
const deck = { slides: Object.values(variants).flatMap((composition) => Object.values(slides).map((slide) => ({ ...slide, composition: { ...slide.composition, ...composition } }))) };
const fonts = await loadFonts({ pack: 'office', substitutionPolicy: 'visual' });
await fonts.ensure(deck);
const resolved = resolvePresentation(deck, { fonts });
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
console.log(`fr-16 heading gap default passed: ${checks} checks (36 px preferred, 24 px before a type step, explicit gaps exact).`);
