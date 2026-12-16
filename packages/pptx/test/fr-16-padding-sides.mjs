// FR-16 in the PPTX export: composition padding sides are logical. In a right-to-left deck `start` is the right side, so the title
// placeholder's a:off and a:ext leave 0.15 of the short side on the right and 0.02 on the left; the left-to-right deck mirrors it.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {toPptx} from '../dist/index.js';

const composition = {padding: {start: 0.15, end: 0.02}};
const decks = {
  rtl: {language: 'ar', slides: [{title: 'نتائج الربع', composition, blocks: [{text: 'نص'}, {text: 'نص آخر'}]}]},
  ltr: {language: 'en-US', slides: [{title: 'Quarter results', composition, blocks: [{text: 'One'}, {text: 'Two'}]}]},
};
// 12,700 EMU make a point: the composed box rounded to whole EMUs stays within a hundredth of a point (127 EMU).
const near = (a, b, message) => assert.ok(Math.abs(a - b) <= 127, `${message}: ${a} is not ${b}`);
let checks = 0;
for (const [direction, deck] of Object.entries(decks)) {
  const files = unzipSync(await toPptx(deck));
  const size = /<p:sldSz cx="(\d+)" cy="(\d+)"/.exec(strFromU8(files['ppt/presentation.xml']));
  const width = Number(size[1]), shortSide = Math.min(width, Number(size[2]));
  const title = [...strFromU8(files['ppt/slides/slide1.xml']).matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape).find(shape => /<p:ph type="title"\/>/.test(shape));
  assert.ok(title, `${direction}: the title placeholder is exported`);
  const [, x, , cx] = /<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(title).map(Number);
  const right = width - x - cx;
  const [startSide, endSide] = direction === 'rtl' ? [right, x] : [x, right];
  near(startSide, 0.15 * shortSide, `${direction}: start (0.15) is the ${direction === 'rtl' ? 'right' : 'left'} inset`);
  near(endSide, 0.02 * shortSide, `${direction}: end (0.02) is the ${direction === 'rtl' ? 'left' : 'right'} inset`);
  checks += 3;
}
console.log(`fr-16 padding sides (pptx) passed: ${checks} checks (start and end mirror in a right-to-left deck).`);
