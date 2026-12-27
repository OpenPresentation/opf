// LH-191: every line of body text in the PowerPoint file carries the size that composition chose, in both body-text modes, so nothing
// depends on a size inherited from the master or on PowerPoint's own autofit.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {composeSlide} from '@openpresentation/opf/composition';
import {toPptx} from '../dist/index.js';

const sentence = 'Enterprise renewals slipped by three weeks in the northern region after the pricing change';
const deck = {slides: [
  {title: 'Roomy', blocks: [{text: 'A short paragraph'}, {list: ['First entry', 'Second entry', 'Third entry']}]},
  {title: 'Dense', blocks: [{text: Array(5).fill(sentence).join('. ')}, {list: Array.from({length: 6}, (_, index) => `${index + 1}: ${sentence}`)}]},
]};
let runs = 0;
const sizes = new Set();
for (const bodyText of ['measured', 'native']) {
  const entries = unzipSync(await toPptx(deck, {bodyText}));
  for (const [index, slide] of deck.slides.entries()) {
    const shapes = new TextDecoder().decode(entries[`ppt/slides/slide${index + 1}.xml`]).split('<p:sp>').slice(1);
    for (const item of composeSlide(slide, {presentation: deck, slideIndex: index}).items.filter(entry => entry.path.includes('.blocks.'))) {
      const own = shapes.filter(shape => /name="([^"]*)"/.exec(shape)[1].split(' ').includes(item.path));
      assert.ok(own.length, `${bodyText}: ${item.path} is exported`);
      for (const shape of own) for (const [run] of shape.matchAll(/<a:r>[\s\S]*?<\/a:r>/g)) {
        assert.equal(Number(/<a:rPr[^>]*? sz="(\d+)"/.exec(run)?.[1]), Math.round(item.text.fontSize * 75), `${bodyText}: ${item.path}`);
        runs++;
      }
      sizes.add(item.text.fontSize);
    }
  }
}
assert.ok(runs >= 20 && sizes.size > 1, `${runs} runs at ${sizes.size} sizes`);
console.log(`Body run sizes: ${runs} runs carry the composed size in both body-text modes`);
