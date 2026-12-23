// opf#1828: the bands an imported arrangement leaves to the header and footer are as tall as its layout record draws them, so an object
// close to one of them, such as a thin rule, keeps its place.
import assert from 'node:assert/strict';
import {resolveSlideContext} from '@openpresentation/opf';
import {layoutFurniture} from '@openpresentation/opf/composition';
import {arrangeSlide} from '../dist/source-arrangement.js';

const size = {width: 1280, height: 720};
const deck = {design: {header: {start: {text: 'Report'}}, footer: {start: {text: 'Example'}, end: {text: '{{slide.number}}'}}}, slides: [{title: 'Heading', blocks: [{type: 'image', image: {src: 'data:image/png;base64,AA=='}}]}]};
const core = resolveSlideContext(deck, 0);
/** The slide's title and one picture at `box`, which reaches a margin of zero on the edge it is near. */
const arrange = box => arrangeSlide(deck.slides[0], {
  sources: {title: ['title'], blocks: [{sources: ['rule']}]}, size, core,
  boxes: new Map([['title', {x: 100, y: 300, w: 900, h: 80, anchor: 'top'}], ['rule', box]]),
});
const bandsOf = record => layoutFurniture(core.slide, {...core.options, layout: record});

for (const edge of ['header', 'footer']) {
  // The bands as they are when the slide's margin on that edge is zero, with the text floor of an imported arrangement and with the engine's.
  const bands = minFontSizePx => bandsOf({composition: {gap: 0, padding: {top: 0, bottom: 0, start: 0.08, end: 0.08}, ...(minFontSizePx ? {minFontSizePx} : {})}});
  const drawn = bands(8), usual = bands();
  const [near, far] = edge === 'header' ? [drawn.headerBottom, usual.headerBottom] : [usual.footerTop, drawn.footerTop];
  assert.ok(far - near > 2, `${edge}: the band follows the text floor (${near}, ${far})`);
  // A rule in the strip between the two is outside the band that is drawn.
  const rule = {x: 100, y: edge === 'header' ? near + 0.2 : far - 2.2, w: 1000, h: 2, anchor: 'top'};
  const result = arrange(rule);
  assert.equal(result.reason, undefined, edge);
  assert.deepEqual(result.regions, ['block-1']);
  const kept = bandsOf(result.record);
  assert.ok(edge === 'header' ? rule.y >= kept.headerBottom - 0.5 : rule.y + rule.h <= kept.footerTop + 0.5, `${edge}: the rule does not touch the band of the record`);
}

// A rule that a band really covers still sends the slide to a standard layout, and so does a label large enough to reach a rule that was clear.
const covered = 'an object covers the header or footer';
const reasonFor = (y, fontSize) => {
  const labelled = structuredClone(deck);
  if (fontSize) for (const band of [labelled.design.header, labelled.design.footer]) band.fontSize = fontSize;
  return arrangeSlide(labelled.slides[0], {
    sources: {title: ['title'], blocks: [{sources: ['rule']}]}, size, core: resolveSlideContext(labelled, 0),
    boxes: new Map([['title', {x: 100, y: 300, w: 900, h: 80, anchor: 'top'}], ['rule', {x: 100, y, w: 1000, h: 3, anchor: 'top'}]]),
  }).reason;
};
for (const [edge, clear, collides] of [['header', 16, 9], ['footer', 701, 708]]) {
  assert.equal(reasonFor(clear), undefined, `${edge}: a clear rule is kept`);
  assert.equal(reasonFor(collides), covered, `${edge}: a covered rule falls back`);
  assert.equal(reasonFor(clear, 18), covered, `${edge}: a larger label reaches the rule`);
}
