import assert from 'node:assert/strict';
import {blockSurfaceColors, colorContrast} from '@openpresentation/opf/composition';
import {resolveSlideContext} from '@openpresentation/opf';
import {defaultCatalog, toSvg} from './catalog-harness.mjs';

// FR-14 (OPF 0.38): the preview draws a block's, group's or layout region's `surface` behind its content (core blockSurfaces): a preset as
// the card or emphasis rectangle, a SurfaceStyle as its frame shape (and a picture under its scrim), and the text on it in the colors
// that read on its fill (core blockSurfaceColors). A deck without `surface` keys draws no surface element.
const attrs = (text) => Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
const surfaceGroup = (svg, path) => svg.split(`data-opf-surface="${path}"`)[1]?.split('</g>')[0];
const texts = (svg, prefix) => [...svg.matchAll(/<text\b([^>]*)>/g)].map(([, a]) => attrs(a)).filter((entry) => (entry['data-opf-path'] ?? '').startsWith(prefix) && entry.fill);
const slides = [
  {title: 'Three ways to start', composition: {mode: 'row'}, blocks: [
    {surface: {fill: 'dark1', padding: 20}, blocks: [{text: 'Shadow'}, {text: 'One team runs the new process beside the old one.'}]},
    {surface: 'card', text: 'Slice: one region moves first.'},
    {surface: {stroke: {color: 'accent2', width: 2}}, text: 'Switch: everyone moves on one date.'},
  ]},
  {title: 'First month', blocks: [{surface: {variant: 'accent1', padding: 24}, metric: {value: '38%', label: 'Fewer handoffs'}}, {metric: {value: '12', label: 'Days to first release'}}]},
  {title: 'What we decide', layout: 'with-panel', blocks: [{text: 'Keep the pilot running through the summer.'}, {region: 'aside', text: 'Owner: the operations lead.'}]},
];
const catalogs = {custom: {layouts: {'with-panel': {name: 'With a panel', direction: 'column', regions: [{name: 'title'}, {direction: 'row', regions: [{name: 'body', size: 3}, {name: 'aside', size: 2, surface: {fill: 'accent2', padding: 24}}]}]}}}};
let checked = 0;
for (const design of [{theme: 'gazette'}, {theme: 'gazette', variant: 'dark1'}]) for (const language of ['en-US', 'ar']) {
  const deck = {name: 'Surfaces', language, design, slides, catalogs};
  const svgs = toSvg(deck, {trace: true, catalogs: [defaultCatalog]});
  const label = (index) => `${JSON.stringify(design)} ${language} slide ${index + 1}`;
  const on = (index, surface) => {
    const {resolved} = resolveSlideContext(deck, index, {catalogs: [defaultCatalog]});
    return blockSurfaceColors(resolved.colorScheme, resolved.roles, surface);
  };
  // A dark fill: the frame shape in that fill, the text on it light.
  const dark = on(0, slides[0].blocks[0].surface);
  const frame = surfaceGroup(svgs[0], 'slides.0.blocks.0');
  assert.ok(frame, `${label(0)}: the group's surface is drawn`);
  assert.ok(frame.toUpperCase().includes(`FILL="${dark.fill.toUpperCase()}"`), `${label(0)}: in its fill ${dark.fill}`);
  const groupTexts = texts(svgs[0], 'slides.0.blocks.0.blocks.');
  assert.ok(groupTexts.length >= 2, `${label(0)}: text on the surface`);
  for (const text of groupTexts) assert.ok(colorContrast(text.fill.slice(0, 7), dark.fill) >= 4.5, `${label(0)}: ${text['data-opf-path']} ${text.fill} on ${dark.fill}`);
  // The word card is the card object (owner, 2026-12-19): a surface element of its own; a stroke-only surface draws its outline and no fill.
  assert.ok(surfaceGroup(svgs[0], 'slides.0.blocks.1'), `${label(0)}: the card is a surface`);
  const outline = surfaceGroup(svgs[0], 'slides.0.blocks.2');
  assert.ok(outline && /stroke="#[0-9A-Fa-f]{6}/.test(outline), `${label(0)}: the outline is drawn`);
  // The accent variant tile: its fill is the variant's background, its value reads on it.
  const tile = on(1, slides[1].blocks[0].surface);
  assert.ok(surfaceGroup(svgs[1], 'slides.1.blocks.0').toUpperCase().includes(tile.fill.toUpperCase()), `${label(1)}: the tile's fill`);
  for (const text of texts(svgs[1], 'slides.1.blocks.0.')) assert.ok(colorContrast(text.fill.slice(0, 7), tile.fill) >= 3, `${label(1)}: ${text['data-opf-path']} ${text.fill} on ${tile.fill}`);
  // The region's surface is drawn behind the region.
  const panel = on(2, catalogs.custom.layouts['with-panel'].regions[1].regions[1].surface);
  const region = surfaceGroup(svgs[2], 'slides.2.regions.aside');
  assert.ok(region && region.toUpperCase().includes(panel.fill.toUpperCase()), `${label(2)}: the region surface`);
  checked += 3;
}
// Without the new keys, in the theme too, nothing changes: no surface element is drawn.
for (const svg of toSvg({name: 'Plain', design: {theme: 'custom:plain', surface: 'card'}, catalogs: {custom: {themes: {plain: {name: 'Plain'}}}}, slides: [{title: 'Two', blocks: [{text: 'One'}, {text: 'Two'}]}]}, {trace: true, catalogs: [defaultCatalog]})) assert.equal(svg.includes('data-opf-surface'), false);
assert.equal(checked, 12);
console.log(`block surfaces: ${checked} slides`);
