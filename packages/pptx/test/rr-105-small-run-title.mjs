// RR-105 (opf#1091): a rich line whose runs are all smaller than its fit size (an eyebrow-like title of 20 pt runs under a 40.5 pt title
// role) has core's baseline one fit size below its top. Written at single spacing, PowerPoint 16.0.20527 took the first baseline from the
// small runs and drew the line about 22 pt above the preview. The line is now written with exact spacing whose pitch puts PowerPoint's first
// baseline (three quarters of the pitch below the top, SH-07's measurement) on core's baseline. Lines whose largest run is the fit size keep
// single spacing. The PowerPoint position is checked through COM by the qualification session (see the PR).
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {resolveSlideContext} from '@openpresentation/opf';
import {composeSlide} from '@openpresentation/opf/composition';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {catalogs, fromPptx, toPptx} from './helpers/default-catalog.mjs';

const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const EMU = 12700; // per point
const options = {fonts, timestamp: '2026-11-07T00:00:00Z', zipDate: '2026-11-07T00:00:00Z'};
const deck = {$schema: 'https://openpresentation.org/schema/opf/v1', name: 'Small title run', language: 'en-US', slides: [
  {title: [{text: 'Where AI fits', fontSize: 20}], text: 'A short body.'},
  {title: 'A plain title', text: 'A short body.'},
  {title: [{text: 'Mixed '}, {text: 'title', fontSize: 20}], text: 'A short body.'},
  {title: [{text: 'Two small runs, ', fontSize: 17}, {text: 'one italic', fontSize: 17, italic: true}], text: 'A short body.'},
  {title: [{text: 'Lead ', fontSize: 30}, {text: 'and then a long line of much smaller words that wraps, so the last of its lines holds only small runs, which is the case that this check is about here', fontSize: 14}], text: 'A short body.'}
]};
const bytes = new Uint8Array(await toPptx(deck, options)), entries = unzipSync(bytes);
const heading = slide => [...strFromU8(entries[`ppt/slides/slide${slide + 1}.xml`]).matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape)
  .filter(shape => shape.includes(`name="OPF heading slides.${slide}.title line `));
const title = slide => {
  const context = resolveSlideContext(deck, slide, {catalogs, fonts});
  return composeSlide(context.slide, context.options).items.find(item => item.field === 'title');
};

// 1. A line of small runs in a paragraph with a larger one (#1590: the paragraph's pitch): exact spacing whose three quarters put the first
// baseline on core's.
{
  const slide = 4, shape = heading(slide).at(-1), item = title(slide), placed = item.text.placement.lines.at(-1);
  assert.ok(heading(slide).length >= 2, 'the title wraps');
  const top = Number(/<a:off x="-?\d+" y="(\d+)"\/>/.exec(shape)[1]) / EMU;
  const pitch = Number(/<a:lnSpc><a:spcPts val="(\d+)"\/><\/a:lnSpc>/.exec(shape)?.[1]) / 100;
  assert.ok(pitch > 0, `slide ${slide + 1}: exact line spacing`);
  assert.ok(!/spcPct/.test(shape), `slide ${slide + 1}: no single spacing`);
  assert.ok(Math.abs(top + .75 * pitch - placed.baseline * .75) < .02, `slide ${slide + 1}: PowerPoint's baseline ${top + .75 * pitch} pt, core's ${placed.baseline * .75} pt`);
  const largest = Math.max(...item.text.richLines.at(-1).fragments.map(fragment => fragment.fontSize)) * .75;
  assert.ok(pitch >= 1.35 * largest, 'the pitch is in the range the three-quarters rule was measured for');
}
// #1590: a title of small runs only is spaced for its own size: its baseline is one run size below its top, where single spacing puts it.
for (const [slide, points] of [[0, 20], [3, 17]]) {
  const item = title(slide), placed = item.text.placement.lines[0], top = Number(/<a:off x="-?\d+" y="(\d+)"\/>/.exec(heading(slide)[0])[1]) / EMU;
  assert.ok(Math.abs(placed.baseline * .75 - top - points) < .1, `slide ${slide + 1}: baseline ${placed.baseline * .75} pt, top ${top} pt`);
}
assert.match(heading(0)[0], /<a:rPr\b[^>]*\bsz="2000"/);

// 2. A plain title and a rich title with a run at the title size keep single spacing.
for (const slide of [0, 1, 2, 3]) for (const shape of heading(slide)) {
  assert.match(shape, /<a:lnSpc><a:spcPct val="100000"\/><\/a:lnSpc>/, `slide ${slide + 1} keeps single spacing`);
}

// 3. Import still reads the authored runs.
const back = await fromPptx(bytes);
assert.deepEqual(back.slides[0].title, [{text: 'Where AI fits', fontSize: 20}]);
assert.deepEqual(back.slides[3].title, [{text: 'Two small runs, ', fontSize: 17}, {text: 'one italic', fontSize: 17, italic: true}]);

console.log('RR-105: a title of runs smaller than its role size is written with the exact pitch that puts PowerPoint\'s baseline on the preview\'s.');
