import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unzipSync} from 'fflate';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {toPptx} from './helpers/default-catalog.mjs';

// DD-47 (opf#1702): a slide of one text and one picture with no layout bleeds the picture to the slide edge (LH-80's track). A picture
// on a surface of its own (FR-14) keeps the track's half unbled: the export draws its card or surface shape in the end half, hugging the
// picture, and the text beside it as on the bled slide. A size of its own (FR-21) keeps the picture out of the track.
const fonts = await loadFonts();
const photo = `data:image/png;base64,${readFileSync(new URL('../../../examples/technical/assets/context-photo.png', import.meta.url)).toString('base64')}`;
const picture = (own) => ({image: {src: photo, alt: 'A lighthouse on a rocky point'}, ...own});
const owns = [{}, {surface: 'card'}, {surface: {fill: 'light2', padding: 20}}, {size: {width: 0.3}}, {size: {width: 0.3}, surface: 'card'}];
const deck = {
  name: 'Lighthouse', design: {theme: 'gazette', fontScheme: 'roboto'},
  slides: owns.map((own) => ({title: 'The lighthouse', blocks: [{text: 'The lamp was first lit in the spring of its third year.'}, picture(own)]})),
};
const zip = unzipSync(await toPptx(deck, {fonts}));
const SLIDE_WIDTH = 12192000, SLIDE_HEIGHT = 6858000;
// Each named shape's frame (a:off and a:ext of its first xfrm) in EMU, in drawing order.
const frames = (index) => {
  const xml = new TextDecoder().decode(zip[`ppt/slides/slide${index}.xml`]);
  return new Map([...xml.matchAll(/<p:cNvPr\b[^>]*\bname="([^"]*)"[\s\S]*?<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/g)].map(([, name, x, y, cx, cy]) => [name, {x: +x, y: +y, cx: +cx, cy: +cy}]));
};
const isPicture = (name) => /^OPF image \d+$/.test(name);
const pictureFrame = (index) => [...frames(index)].find(([name]) => isPicture(name))?.[1];
const inside = (inner, outer) => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.cx <= outer.x + outer.cx && inner.y + inner.cy <= outer.y + outer.cy;
const bled = (frame) => frame.y === 0 && frame.cy === SLIDE_HEIGHT && frame.x + frame.cx === SLIDE_WIDTH;

// Slide 1: no size and no surface, the picture takes the track: full height at the end edge.
assert.ok(bled(pictureFrame(1)), JSON.stringify(pictureFrame(1)));

// FR-14 (owner, 2026-12-19, surface q1): the word `card` is the card preset's object, so it draws the shape named surface, not the old plain card.
// Slides 2, 3 and 5: the picture's card or surface shape is exported behind it, and the picture is inside it, off the slide edge.
for (const [index, name] of [[2, 'OPF shape slides.1.blocks.1.surface'], [3, 'OPF shape slides.2.blocks.1.surface'], [5, 'OPF shape slides.4.blocks.1.surface']]) {
  const all = frames(index), names = [...all.keys()], surface = all.get(name), image = pictureFrame(index);
  assert.ok(surface, `${name} in ${names.join(', ')}`);
  assert.ok(image && !bled(image) && inside(image, surface), JSON.stringify({image, surface}));
  assert.ok(names.indexOf(name) < names.findIndex(isPicture), 'the surface is behind the picture');
}
// Slides 2 and 3 keep the track's half: the surface is in the end half, hugs the picture (the same inset on both sides) and the text has
// the width it has beside the bled picture of slide 1.
const textWidth = (index) => [...frames(index)].find(([name]) => /^OPF text slides\.\d+\.blocks\.0\.text line 0$/.test(name))[1].cx;
for (const [index, name] of [[2, 'OPF shape slides.1.blocks.1.surface'], [3, 'OPF shape slides.2.blocks.1.surface']]) {
  const surface = frames(index).get(name), image = pictureFrame(index);
  assert.ok(surface.x >= SLIDE_WIDTH / 2 && surface.x + surface.cx < SLIDE_WIDTH, JSON.stringify(surface));
  assert.ok(Math.abs(image.x - surface.x - (surface.x + surface.cx - image.x - image.cx)) <= 9525, JSON.stringify({image, surface}));
  assert.equal(textWidth(index), textWidth(1), 'the text beside the half is set as beside the bled picture');
}

// Slides 4 and 5: the picture keeps its size, 0.3 of the body's width (on slide 5 within its card's inset).
const body = frames(4).get('OPF heading slides.3.title line 0').cx;
assert.ok(!bled(pictureFrame(4)) && Math.abs(pictureFrame(4).cx - 0.3 * body) <= 9525, `${pictureFrame(4).cx} is 0.3 of ${body}`);
assert.ok(pictureFrame(5).cx <= 0.3 * body + 9525, `${pictureFrame(5).cx} is at most 0.3 of ${body}`);
