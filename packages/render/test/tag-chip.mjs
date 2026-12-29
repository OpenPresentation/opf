// OPF 0.38 (F5): the preview draws core's tag chip (geometry.tagChip) as core's preset outline under the tag's text, in the chip's fill (the
// primary by default), and the tag's text in the color that reads on it, as the PPTX export does.
import assert from 'node:assert/strict';
import {readableSchemeColor} from '@openpresentation/opf/composition';
import {resolvePresentation, toSvg} from './catalog-harness.mjs';

const deck = {design: {background: 'light1', tag: {chip: {}}}, slides: [
  {tag: 'Quarterly review', title: 'Revenue grew in every region', list: ['North', 'South']},
  {tag: 'Part 2', title: 'How we deliver', list: ['Teams'], design: {tag: {chip: {shape: 'rectangle', fill: 'light2', color: 'accent2'}}}},
  {title: 'No tag, no chip', list: ['One']},
]};
const resolved = resolvePresentation(deck), svgs = toSvg(deck, {trace: true});
const attr = (attrs, name) => new RegExp(String.raw`(?:^|\s)${name}="([^"]*)"`).exec(attrs)?.[1];
for (const [index, svg] of svgs.entries()) {
  const {geometry, design} = resolved.slides[index];
  const chips = [...svg.matchAll(/<path\b([^>]*)>/g)].map(([, attrs]) => attrs).filter(attrs => attrs.includes('data-opf-tag-chip='));
  if (!geometry.tagChip) { assert.equal(chips.length, 0); continue; }
  assert.equal(chips.length, 1);
  assert.equal(attr(chips[0], 'd'), geometry.tagChip.outline);
  assert.equal(attr(chips[0], 'data-opf-tag-chip'), `slides.${index}.tag`);
  const fill = index === 0 ? design.colors.primary : design.colorScheme.light2 ?? design.colors.light2;
  if (index === 0) assert.equal(attr(chips[0], 'fill').toUpperCase(), fill.toUpperCase());
  // The chip is drawn before (under) the tag's text, whose fill is the light or dark scheme color that reads on the primary.
  const tagAt = svg.indexOf(`data-opf-path="slides.${index}.tag"`);
  assert.ok(tagAt > 0 && svg.indexOf('data-opf-tag-chip=') < tagAt);
  if (index === 0) {
    const ink = readableSchemeColor(design.colors.primary, design.roles).hex.toUpperCase();
    assert.ok(svg.toUpperCase().includes(`FILL="${ink}"`), 'the tag reads on the chip');
  }
}
console.log('tag-chip: ok');
