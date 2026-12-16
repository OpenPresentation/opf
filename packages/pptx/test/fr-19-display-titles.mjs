// FR-19: a heading that requests a size (a run fontSize on the title, subtitle or tag, or design.title.fontSize) is exported at the size
// it is drawn: the title's runs carry that sz (the measured line boxes of a rich title, the title placeholder of a plain one) and no autofit shrinks them, and an OPF-tagged file reads the
// run sizes and design.title.fontSize back.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const decoder = new TextDecoder();
const deck = {
  name: 'Display titles', language: 'en-US',
  slides: [
    {layout: 'cover', title: [{text: 'Annual\nReview', fontSize: 96}], subtitle: 'What we shipped this year'},
    {title: 'Revenue grew in every region', design: {title: { fontSize: 40 }}, items: ['North up twelve percent', 'South up nine percent']},
    {title: [{text: 'Revenue grew in every region this year and will grow again in the next one', fontSize: 120}], items: ['North', 'South']},
  ],
};
const bytes = await toPptx(deck, {seed: 1, timestamp: '2026-01-01T00:00:00Z'});
const entries = unzipSync(bytes);
const slideXml = index => decoder.decode(entries[`ppt/slides/slide${index + 1}.xml`]);
// The shapes that draw a slide's title (one per line for a rich title, the title placeholder for a plain one).
const titleShapes = (xml, index) => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape).filter(shape => shape.includes(`name="OPF heading slides.${index}.title line`));
const runSizes = shapes => shapes.flatMap(shape => [...shape.matchAll(/<a:rPr\b[^>]*\bsz="(\d+)"/g)].map(([, sz]) => Number(sz) / 100));

for (const [index, size] of [[0, 96], [1, 40]]) {
  const shapes = titleShapes(slideXml(index), index);
  assert.ok(shapes.length > 0, `slide ${index + 1} has its title`);
  const sizes = runSizes(shapes);
  assert.ok(sizes.length > 0, `slide ${index + 1}: sized runs`);
  for (const sz of sizes) assert.equal(sz, size, `slide ${index + 1}: ${sizes}`);
  for (const shape of shapes) assert.doesNotMatch(shape, /<a:normAutofit\b/, `slide ${index + 1}: no autofit shrinks the title`);
}
// A title the slide cannot hold is written at the size it is drawn, smaller than it requests.
const shrunk = runSizes(titleShapes(slideXml(2), 2));
assert.ok(shrunk.length > 0 && shrunk.every(sz => sz < 120), `slide 3: ${shrunk}`);

const presentation = await fromPptx(bytes);
// The title comes back as the same text at the same size (a line break between its runs, as the import writes one).
const runs = presentation.slides[0].title;
assert.equal(runs.map(run => (typeof run === 'string' ? run : run.text)).join(''), 'Annual\nReview');
for (const run of runs.filter(run => typeof run !== 'string')) assert.equal(run.fontSize, 96, JSON.stringify(runs));
assert.equal(presentation.slides[1].design?.title?.fontSize, 40);
assert.equal(presentation.slides[1].title, 'Revenue grew in every region');
console.log('fr-19 display titles: export and import ok');
