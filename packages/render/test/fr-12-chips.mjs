// FR-12 in the preview: a chip of another preset is its outline (core's chip.path) in core's chip color, a chip of shape none draws only
// the glyph, a shape's icon is drawn over its shape, a styled bullet takes core's paint and size, and a number's chip is drawn under the
// number, which takes core's paint.
import assert from 'node:assert/strict';
import {gallery} from '@openpresentation/gallery';
import {galleryIconSets as gallerySets} from '@openpresentation/gallery/icon-sets';
import {composeSlide, ensureIcons} from '@openpresentation/opf/composition';
import {resolveSlideContext} from '@openpresentation/opf';
import {toSvg} from '../dist/index.js';

const galleryIconSets = gallerySets();
const deck = {
  name: 'Chips', language: 'en', design: {background: 'light1'},
  slides: [
    {title: 'What members share', design: {icon: {chip: {shape: 'roundedRectangle', fill: 'accent2', color: 'light1'}}}, list: [
      {text: 'Tool library', description: 'Borrow a tiller for the weekend.', icon: 'lucide:wrench'},
      {text: 'Seed swap', description: 'Trade the varieties that thrived.', icon: 'lucide:sprout'},
      {text: 'Repair nights', description: 'Sharpen, oil and fix together.'},
    ]},
    {title: 'Why it works', blocks: [{icon: {chip: 'none'}, list: [{text: 'One small fee.', icon: 'lucide:wallet'}, {text: 'Checked tools.', icon: 'lucide:shield-check'}, {text: 'Open on weekends.'}]}]},
    {title: 'Before spring', design: {list: {bullet: {character: '▪', color: 'accent2', size: 1.5}}}, list: ['Replace the blades', 'Label the shelves']},
    {title: 'How a loan works', list: ['Reserve the tool', 'Collect it'], numbering: {suffix: 'none', chip: {shape: 'roundedRectangle'}}},
    {title: 'Open every Saturday', shapes: [{shape: { name: 'ellipse', fill: 'light1' }, icon: {name: 'lucide:calendar', color: 'accent1'}, x: .8, y: .1, width: .1, height: .178}]},
  ],
};
await ensureIcons(deck, {catalogs: [gallery, galleryIconSets]});
const svgs = toSvg(deck, {catalogs: [gallery], trace: true});
const composed = index => { const context = resolveSlideContext(deck, index, {catalogs: [gallery]}); return composeSlide(context.slide, context.options); };
const iconGroup = (svg, path) => new RegExp(`<g data-opf-icon="${path.replaceAll('.', '\\.')}"[^>]*>([\\s\\S]*?)</g>`).exec(svg)?.[1];
let checks = 0;

for (const icon of composed(0).icons) {
  const group = iconGroup(svgs[0], icon.path);
  assert.ok(group, icon.path);
  assert.ok(group.includes(`d="${icon.chip.path}"`), 'the roundRect chip is core\'s outline');
  assert.match(group, new RegExp(`<path[^>]*d="${icon.chip.path.slice(0, 12)}[^"]*"[^>]*fill="${icon.colors.chip.hex}"`, 'i'));
  assert.doesNotMatch(group, /<circle/);
  checks += 3;
}
for (const icon of composed(1).icons) {
  const group = iconGroup(svgs[1], icon.path);
  assert.ok(group, icon.path);
  assert.doesNotMatch(group, /<circle|<rect/, 'no chip under the glyph');
  checks += 2;
}
const bullets = composed(2).items.find(item => item.field === 'list').text.listEntries;
assert.equal(bullets[0].marker.text, '▪');
const drawnBullets = [...svgs[2].matchAll(/<text\b([^>]*)>▪<\/text>/g)].map(([, attributes]) => attributes);
assert.equal(drawnBullets.length, 2);
assert.ok(drawnBullets.every(attributes => attributes.toLowerCase().includes(`fill="${bullets[0].marker.paint.hex.toLowerCase()}"`)), 'the bullet in its color');
checks += 3;
const numbers = composed(3).items.find(item => item.field === 'list').text.listEntries;
for (const entry of numbers) {
  assert.ok(entry.numberChip, 'each number has its chip');
  assert.ok(svgs[3].includes(`d="${entry.numberChip.path}"`), 'the number chip is drawn');
  assert.ok(svgs[3].indexOf(`d="${entry.numberChip.path}"`) < svgs[3].indexOf(`>${entry.marker.text}<`, svgs[3].indexOf(`d="${entry.numberChip.path}"`)), 'under its number');
  checks += 3;
}
const shape = composed(4).overlayShapes[0];
assert.ok(shape.shapeIcon);
const shapeGroup = iconGroup(svgs[4], shape.shapeIcon.path);
assert.ok(shapeGroup, 'the shape\'s icon is drawn');
assert.match(shapeGroup, new RegExp(`stroke="${shape.shapeIcon.colors.glyph.hex}"`, 'i'), 'in its icon.color');
assert.doesNotMatch(shapeGroup, /<circle|<rect/, 'without a chip');
checks += 4;
console.log(`fr-12-chips passed: ${checks} checks (preset and absent chips, styled bullets, number chips and shape icons in the preview).`);
