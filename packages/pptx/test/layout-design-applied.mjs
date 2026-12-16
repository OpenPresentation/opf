import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {unzipSync} from 'fflate';
import {toSvg as renderToSvg} from '@openpresentation/opf-render';
import {resolvePresentation as resolveForPreview} from '@openpresentation/opf-render/svg';
import {toPptx as exportPptx, fromPptx as importPptx} from '../dist/index.js';
import {gallery as defaultCatalog} from '@openpresentation/gallery';

// OPF 0.15: the deck's font scheme (roboto) is the gallery snapshot's, which the host registers for preview, export and
// import alike; the layout under test is embedded in catalogs.custom.
const catalogs = [defaultCatalog];
const toSvg = (deck, slide, options = {}) => renderToSvg(deck, slide, {catalogs, ...options});
const resolvePresentation = (deck, options = {}) => resolveForPreview(deck, {catalogs, ...options});
const toPptx = (deck, options = {}) => exportPptx(deck, {catalogs, ...options});
const fromPptx = (bytes, options = {}) => importPptx(bytes, {catalogs, ...options});
const embedLayout = record => ({custom: {layouts: {'design-layout': record}}});

// FA-17: a layout record's `design` is one level of one merge that core resolves once (SlideComposition.design); since OPF 0.38 the
// order is slide design, layout design, deck design, theme design, engine default, for every key. The preview and the export
// read that result, so a layout that sets titleAlignment, contentAlignment, contentBox or imageFit is drawn the
// same way in both, with no copy of the layout design in the deck or the slide.
const decoder = new TextDecoder();
const native = {left: 'l', center: 'ctr', right: 'r'}, anchor = {start: 'l', middle: 'ctr', end: 'r'};
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const layout = design => ({name: 'Design layout', design, direction: 'column', regions: [{name: 'title', size: 1}, {name: 'body', accepts: ['text']}]});
const deckOf = (design, slide, deckDesign = {}) => ({design: {fontScheme: 'roboto', ...deckDesign}, catalogs: embedLayout(layout(design)), slides: [{layout: 'design-layout', title: 'Layout title', subtitle: 'Layout subtitle', text: 'Layout body text', ...slide}]});
const slideXml = async deck => decoder.decode(unzipSync(await toPptx(deck, {seed: 1, timestamp: '2026-01-01T00:00:00Z', zipDate: '2026-01-01T00:00:00Z'}))['ppt/slides/slide1.xml']);

// The effective alignment per field, stated independently of core. WI-2: the subtitle sits in the title area, so it follows
// titleAlignment unless the slide's own design sets contentAlignment (the third case).
const cases = [
  ['layout only', deckOf({title: { align: 'end' }, contentAlignment: 'center'}), {title: 'right', subtitle: 'right', text: 'center'}],
  // OPF 0.38: a heading style field (title.align) resolves slide, layout record, deck, theme, so the record beats the deck.
  ['layout over deck for title.align', deckOf({title: { align: 'end' }, contentAlignment: 'center'}, {}, {title: { align: 'start' }}), {title: 'right', subtitle: 'right', text: 'center'}],
  // OPF 0.38: the record's contentAlignment beats the deck's (it was the other way until 0.37).
  ['layout over deck (contentAlignment)', deckOf({title: { align: 'end' }, contentAlignment: 'center'}, {}, {contentAlignment: 'start'}), {title: 'right', subtitle: 'right', text: 'center'}],
  ['deck where the layout sets nothing (contentAlignment)', deckOf({title: { align: 'end' }}, {}, {contentAlignment: 'end'}), {title: 'right', subtitle: 'right', text: 'right'}],
  ['slide over layout over deck', deckOf({title: { align: 'end' }, contentAlignment: 'center'}, {design: {contentAlignment: 'end', title: {align: 'start'}}}, {title: { align: 'center' }, contentAlignment: 'start'}), {title: 'left', subtitle: 'right', text: 'right'}],
];
let compared = 0;
for (const [name, deck, expected] of cases) {
  const bound = resolvePresentation(deck, {}).slides[0];
  for (const item of bound.geometry.items) assert.equal(item.alignment, expected[item.field], `${name}: core ${item.field}`);
  const svg = toSvg(deck, 1, {trace: true}), xml = await slideXml(deck);
  const shapes = [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(match => match[0]);
  for (const field of ['title', 'subtitle', 'text']) {
    const path = `slides.0.${field}`;
    const previews = [...svg.matchAll(/<text\b[^>]*>/g)].map(match => match[0]).filter(tag => attr(tag, 'data-opf-path') === path);
    assert.ok(previews.length, `${name}: ${field} preview text`);
    for (const [index, preview] of previews.entries()) {
      assert.equal(anchor[attr(preview, 'data-opf-anchor') ?? attr(preview, 'text-anchor') ?? 'start'], native[expected[field]], `${name}: ${field} preview anchor`);
      const shape = shapes.find(value => value.includes(`name="OPF ${field === 'text' ? 'text' : 'heading'} ${path} line ${index}"`));
      assert.ok(shape, `${name}: ${field} native line ${index}`);
      assert.equal(shape.match(/<a:pPr\b[^>]*\salgn="([^"]+)"/)?.[1] ?? 'l', native[expected[field]], `${name}: ${field} native alignment`);
      compared++;
    }
  }
}
// Without a layout value, deck value or slide value the engine default is left in both engines.
const plain = deckOf({}, {});
assert.ok((await slideXml(plain)).match(/<a:pPr\b[^>]*\salgn="/g) === null || [...(await slideXml(plain)).matchAll(/\balgn="(\w+)"/g)].every(match => match[1] === 'l'));

// contentBox: the layout asks for cards; both engines draw one card per body item. Since OPF 0.38 the deck's false does not remove
// them (the layout record beats the deck); the slide's does.
const cards = async deck => ({svg: [...toSvg(deck, 1, {trace: true}).matchAll(/<rect\b[^>]*data-opf-path="slides\.0\.text"/g)].length, native: (await slideXml(deck)).includes('name="OPF card slides.0.text"')});
assert.deepEqual(await cards(deckOf({contentBox: true}, {})), {svg: 1, native: true}, 'layout contentBox draws a card in both engines');
assert.deepEqual(await cards(deckOf({contentBox: true}, {}, {contentBox: false})), {svg: 1, native: true}, 'layout contentBox true beats the deck false');
assert.deepEqual(await cards(deckOf({contentBox: true}, {design: {contentBox: false}}, {contentBox: false})), {svg: 0, native: false}, 'slide contentBox false removes it');
assert.deepEqual(await cards(deckOf({}, {}, {contentBox: true})), {svg: 1, native: true}, 'deck contentBox true where the layout sets nothing');
assert.deepEqual(await cards(deckOf({contentBox: false}, {design: {contentBox: true}})), {svg: 1, native: true}, 'slide contentBox true adds it');

// imageFit: cover covers the region (a slice in the preview, a srcRect in the export); contain shows the whole image.
const wide = await readFile(new URL('fixtures/images/wide.png', import.meta.url));
const image = {src: `data:image/png;base64,${wide.toString('base64')}`, alt: 'Wide image'};
const fill = async deck => {
  const svg = toSvg(deck, 1, {trace: true});
  const preview = [...svg.matchAll(/<image\b[^>]*>/g)].map(match => match[0]).find(tag => attr(tag, 'data-opf-path') === 'slides.0.image');
  const output = unzipSync(await toPptx(deck, {imageFormat: 'preserve', strictAssets: true}));
  return {preview: attr(preview, 'preserveAspectRatio'), cropped: /<a:srcRect\b/.test(decoder.decode(output['ppt/slides/slide1.xml']))};
};
const imageDeck = (design, slide = {}, deckDesign = {}) => ({design: {fontScheme: 'roboto', ...deckDesign}, catalogs: embedLayout({...layout(design), regions: [{name: 'title', size: 1}, {name: 'media', accepts: ['image'], max: 1}]}), slides: [{layout: 'design-layout', title: 'Image', image, ...slide}]});
assert.deepEqual(await fill(imageDeck({imageFit: 'cover'})), {preview: 'xMidYMid slice', cropped: true}, 'layout cover');
assert.deepEqual(await fill(imageDeck({imageFit: 'cover'}, {}, {imageFit: 'contain'})), {preview: 'xMidYMid slice', cropped: true}, 'layout cover over deck contain');
assert.deepEqual(await fill(imageDeck({}, {}, {imageFit: 'contain'})), {preview: 'xMidYMid meet', cropped: false}, 'deck contain where the layout sets nothing');
assert.deepEqual(await fill(imageDeck({imageFit: 'contain'}, {design: {imageFit: 'cover'}})), {preview: 'xMidYMid slice', cropped: true}, 'slide cover over layout contain');
// 0.15: cover is the engine default fit.
assert.deepEqual(await fill(imageDeck({})), {preview: 'xMidYMid slice', cropped: true}, 'engine default cover');

// Re-import keeps the layout record and writes no design the deck never had: the layout default still applies.
const reimported = await fromPptx(await toPptx(deckOf({title: { align: 'end' }, contentAlignment: 'center'}, {}), {seed: 1, timestamp: '2026-01-01T00:00:00Z', zipDate: '2026-01-01T00:00:00Z'}));
assert.equal(reimported.slides[0].layout, 'design-layout');
assert.equal(reimported.slides[0].design?.title?.align, undefined, 're-import does not copy the layout design into the slide');
assert.equal(reimported.design?.title?.align, undefined);
assert.deepEqual(reimported.catalogs?.custom?.layouts?.['design-layout']?.design, {title: { align: 'end' }, contentAlignment: 'center'});
assert.equal(resolvePresentation(reimported, {}).slides[0].geometry.items.find(item => item.field === 'title').alignment, 'right', 'the re-imported layout still aligns the title');

console.log(`Layout design applied: ${compared} text lines agree between preview and export for layout-only, layout-over-deck and slide-over-layout alignment; contentBox and imageFit follow the same merge; re-import keeps the layout record.`);
