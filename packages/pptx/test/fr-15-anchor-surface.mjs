// FR-15 with FR-14 (review Q7): a block's own surface takes the box its anchor (or its FR-21 size) gives it, and the PowerPoint export
// draws the surface's frame at core's box: a text on an authored surface at anchor y top, middle, bottom and stretch, and a sized
// picture on one at anchor x and y.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {composeSlide} from '@openpresentation/opf/composition';
import {toPptx} from '../dist/index.js';

const dec = new TextDecoder();
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const emu = px => Math.round(px * 9525);
const neighbor = {text: 'A longer neighbor that takes more room than the short one beside it, over several lines of text in its cell.'};
const anchors = [{y: 'top'}, {y: 'middle'}, {y: 'bottom'}, {x: 'stretch', y: 'stretch'}];
const sized = [{x: 'start', y: 'top'}, {x: 'center', y: 'middle'}, {x: 'end', y: 'bottom'}];
const deck = {
  $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Anchor and surface', language: 'en-US', design: {surface: 'none'},
  slides: [
    ...anchors.map(anchor => ({title: 'Text', composition: {mode: 'row'}, blocks: [neighbor, {text: 'Two seats.', surface: {fill: 'accent1', padding: 16}, anchor}]})),
    ...sized.map(anchor => ({title: 'Picture', composition: {mode: 'row'}, blocks: [neighbor, {image: {src: png, alt: 'A picture'}, size: {widthPx: 200, heightPx: 150}, surface: {fill: 'accent1', padding: 10}, anchor}, {text: 'Third.'}]})),
  ],
};
assert.deepEqual(validate(deck, {only: ['format']}).findings.filter(finding => finding.severity === 'error'), []);
const frameOf = (xml, name) => {
  const at = xml.indexOf(`name="${name}"`);
  assert.ok(at > 0, `${name} is exported`);
  const [, x, y, w, h] = /<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(xml.slice(at));
  return {x: Number(x), y: Number(y), w: Number(w), h: Number(h)};
};
const entries = unzipSync(await toPptx(structuredClone(deck)));
const heights = [];
deck.slides.forEach((slide, index) => {
  const composed = composeSlide(slide, {presentation: deck, slideIndex: index});
  const box = composed.blockSurfaces?.find(entry => entry.path === `slides.${index}.blocks.1`)?.box;
  assert.ok(box, `slide ${index + 1}: core composes the block's surface`);
  const frame = frameOf(dec.decode(entries[`ppt/slides/slide${index + 1}.xml`]), `OPF shape slides.${index}.blocks.1.surface`);
  for (const [key, px] of [['x', box.x], ['y', box.y], ['w', box.width], ['h', box.height]]) assert.ok(Math.abs(frame[key] - emu(px)) <= 9525, `slide ${index + 1}: the surface's ${key} is core's (${frame[key]} EMU, ${emu(px)} expected)`);
  heights.push(box.height);
});
assert.ok(heights[0] < heights[3] / 2 && heights[1] < heights[3] / 2 && heights[2] < heights[3] / 2, 'top, middle and bottom: the surface hugs its block; stretch: it takes the cell');
console.log('fr-15 anchor and surface: the export draws each surface at core\'s anchored box');
