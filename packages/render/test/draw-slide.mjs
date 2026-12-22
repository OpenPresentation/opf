// `drawSlide(deck, slide, options)` gives an editor a slide's SVG and its geometry from one composition: the same bytes as `toSvg` and the
// same geometry as `resolvePresentation`, for a third of the technical examples, with the same slide numbers and errors.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gallery } from '@openpresentation/gallery';
import { drawSlide, resolvePresentation, toSvg } from '../dist/index.js';
import { loadFonts } from '../dist/fonts-node.js';

const examples = new URL('../../../examples/technical/', import.meta.url);
const fonts = await loadFonts({ pack: 'office', substitutionPolicy: 'visual' });
// As the canvas draws: the authored tokens, no embedded faces, traced.
const options = { catalogs: [gallery], fonts, text: 'system', trace: true, variables: false };
let slides = 0;
for (const name of readdirSync(examples).filter((file) => file.endsWith('.opf.json')).sort().filter((_, index) => index % 3 === 0)) {
  const deck = JSON.parse(readFileSync(new URL(name, examples), 'utf8'));
  for (let index = 0; index < Math.min(deck.slides.length, 2); index += 1) {
    const at = `${name} slide ${index + 1}`;
    let svg;
    // A deck in a script whose font the office pack does not hold is refused by both alike.
    try { svg = toSvg(deck, index + 1, options); } catch (error) { assert.throws(() => drawSlide(deck, index + 1, options), { code: error.code }, at); continue; }
    const drawn = drawSlide(deck, index + 1, options);
    assert.ok(drawn.svg === svg, `${at}: the SVG toSvg writes`);
    assert.deepEqual(drawn.geometry, resolvePresentation(deck, options, { slides: [index] }).slides[index].geometry, `${at}: the resolved geometry`);
    slides += 1;
  }
}
assert.ok(slides > 25, `the examples were drawn: ${slides} slides`);

const deck = { name: 'Arguments', slides: [{ title: 'One' }, { title: 'Two', hidden: true }] };
assert.equal(drawSlide(deck, 2).svg, toSvg(deck, 2), 'options are optional; a hidden slide is drawn when it is named');
for (const slide of [0, 3, 1.5, undefined]) assert.throws(() => drawSlide(deck, slide), (error) => error.code === 'slide-out-of-range' && error.details.slideCount === 2, String(slide));
assert.throws(() => drawSlide({ slides: [{ title: 4 }] }, 1), { code: 'invalid-opf' });
console.log(`drawSlide: ${slides} example slides equal toSvg and resolvePresentation`);
