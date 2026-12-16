// FR-16 in the preview: composition padding sides are logical. In a right-to-left deck `start` is the right side, so a wide start
// inset of 0.15 of the short side puts the title's box (and its end-anchored text) that far from the right edge, and the narrow end
// inset sits on the left; the left-to-right deck with the same padding mirrors it.
import assert from 'node:assert/strict';
import {toSvg} from '../dist/index.js';

const composition = {padding: {start: 0.15, end: 0.02}};
const decks = {
  rtl: {language: 'ar', slides: [{title: 'نتائج الربع', composition, blocks: [{text: 'نص'}, {text: 'نص آخر'}]}]},
  ltr: {language: 'en-US', slides: [{title: 'Quarter results', composition, blocks: [{text: 'One'}, {text: 'Two'}]}]},
};
const near = (a, b, message) => assert.ok(Math.abs(a - b) < 0.05, `${message}: ${a} is not ${b}`);
let checks = 0;
for (const [direction, deck] of Object.entries(decks)) {
  const [svg] = toSvg(deck, {trace: true});
  const width = Number(/viewBox="0 0 (\d+(?:\.\d+)?) /.exec(svg)[1]), height = Number(/viewBox="0 0 \d+(?:\.\d+)? (\d+(?:\.\d+)?)"/.exec(svg)[1]);
  const shortSide = Math.min(width, height);
  const group = /<g ([^>]*data-opf-path="slides\.0\.title"[^>]*)>/.exec(svg)?.[1];
  assert.ok(group, `${direction}: the title is drawn`);
  const attribute = name => Number(new RegExp(`data-opf-box-${name}="([^"]+)"`).exec(group)[1]);
  const left = attribute('x'), right = width - left - attribute('width');
  if (direction === 'rtl') {
    near(right, 0.15 * shortSide, 'rtl: start (0.15) is the right inset');
    near(left, 0.02 * shortSide, 'rtl: end (0.02) is the left inset');
    const text = /<text [^>]*data-opf-path="slides\.0\.title"[^>]*>/.exec(svg)[0];
    assert.match(text, /text-anchor="end"/);
    near(Number(/ x="([^"]+)"/.exec(text)[1]), width - 0.15 * shortSide, 'rtl: the title text starts at the start inset');
    checks += 4;
  } else {
    near(left, 0.15 * shortSide, 'ltr: start (0.15) is the left inset');
    near(right, 0.02 * shortSide, 'ltr: end (0.02) is the right inset');
    checks += 2;
  }
}
console.log(`fr-16 padding sides passed: ${checks} checks (start and end mirror in a right-to-left deck).`);
