// FR-16 in the preview: a slide's heading mark is core's icon without a chip. A one-color mark is SVG paths in core's glyph color (the
// primary, or the text color where the primary is under 3:1 on the background) with no circle; a multicolor mark is an <image>; the
// mark stands at core's box above the heading group.
import assert from 'node:assert/strict';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets as gallerySets} from '@openpresentation/gallery/icon-sets';
import {composeSlide, ensureIcons} from '@openpresentation/opf/composition';
import {resolveSlideContext} from '@openpresentation/opf';
import {toSvg} from '../dist/index.js';

const galleryIconSets = gallerySets();
const WIDE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><rect x="2" y="6" width="20" height="20" fill="#0F766E"/><rect x="42" y="6" width="20" height="20" fill="#F59E0B"/></svg>';
const deck = {
  name: 'Heading marks', language: 'en-US', design: {background: 'light1'}, icons: {wide: WIDE},
  slides: [
    {icon: 'lucide:compass', tag: 'Field study', title: 'Mapping the commute'},
    {icon: 'wide', title: 'Three agencies shared their data', blocks: [{text: 'Transit'}, {text: 'Parking'}]},
  ],
};
await ensureIcons(deck, {catalogs: [gallery, galleryIconSets]});
const [first, second] = toSvg(deck, {catalogs: [gallery], trace: true});
let checks = 0;
const context = resolveSlideContext(deck, 0, {catalogs: [gallery]}), composed = composeSlide(context.slide, context.options);
const mark = composed.icons.find(icon => icon.mark);
assert.ok(mark, 'core composes the mark');
const group = /<g data-opf-icon="icon"[^>]*>([\s\S]*?)<\/g>/.exec(first)?.[1] ?? new RegExp(`<g data-opf-icon="${mark.path.replaceAll('.', '\\.')}"[^>]*>([\\s\\S]*?)</g>`).exec(first)?.[1];
assert.ok(group, 'the mark is drawn');
assert.doesNotMatch(group, /<circle/, 'no chip');
assert.match(group, new RegExp(`<path[^>]*stroke="${mark.colors.glyph.hex}"`, 'i'), 'the glyph in core\'s glyph color');
checks += 4;
const picture = /<g data-opf-icon="[^"]*icon"[^>]*>([\s\S]*?)<\/g>/.exec(second)?.[1];
assert.ok(picture, 'the multicolor mark is drawn');
assert.match(picture, /<image /, 'as an image');
assert.doesNotMatch(picture, /<circle/, 'with no chip');
checks += 3;
console.log(`fr-16 heading mark passed: ${checks} checks (no chip, glyph color, picture).`);
