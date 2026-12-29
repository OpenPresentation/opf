// NT-09: `reader` names the application a PPTX is written for and stands for a set of toPptx's own options (src/reader-options.js).
// "keynote" gives the same bytes as its option set written out, "powerpoint" and no reader give the default export, an option set
// beside the reader wins, and an unknown reader or a reader with `as: 'images'` is an error.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {toPptx} from './helpers/default-catalog.mjs';
import {strFromU8, unzipSync} from 'fflate';
import {OPFPptxError, READERS, fromPptx, readerOptions} from '../dist/index.js';

let checks = 0;
const KEYNOTE = {typefaces: 'safe', slideNumberFields: 'static', smartArt: 'shapes', backgroundOpacity: 'mixed', mixedCharts: 'picture'};

// The documented sets, each a new object.
{
  assert.deepEqual([...READERS], ['powerpoint', 'keynote']);
  assert.deepEqual(readerOptions('powerpoint'), {});
  assert.deepEqual(readerOptions('keynote'), KEYNOTE);
  const set = readerOptions('keynote');
  set.typefaces = 'selected';
  assert.equal(readerOptions('keynote').typefaces, 'safe', 'a caller cannot change the set');
  for (const reader of ['impress', 'Keynote', '', null, 1]) assert.throws(() => readerOptions(reader), error => error instanceof OPFPptxError && error.code === 'invalid-reader-option', String(reader));
  checks++;
}

// An unknown reader and a reader of a pictures-only PPTX throw before anything is drawn.
{
  const deck = {name: 'Reader', slides: [{title: 'One'}]};
  await assert.rejects(toPptx(deck, {reader: 'impress'}), error => error instanceof OPFPptxError && error.code === 'invalid-reader-option' && /reader must be 'powerpoint' or 'keynote'/.test(error.message));
  for (const reader of READERS) await assert.rejects(toPptx(deck, {reader, as: 'images'}), error => error instanceof OPFPptxError && error.code === 'invalid-reader-option' && /as: 'images'/.test(error.message), reader);
  checks++;
}

// Three example decks: live slide numbers with words around them in a footer, a pyramid, matrix and cycle, and body text.
const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const read = async file => JSON.parse(await readFile(new URL(`../../../examples/${file}`, import.meta.url), 'utf8'));
const decks = [
  'gallery/design-and-media/data-story-academy-corporate-programs.opf.json',
  'technical/icons-and-arrangements.opf.json',
  'technical/minimal.opf.json',
];
const same = (a, b, message) => assert.ok(Buffer.from(a).equals(Buffer.from(b)), message);
for (const file of decks) {
  const deck = await read(file);
  const exported = options => toPptx(structuredClone(deck), {fonts, date: '2026-11-25', ...options});
  const plain = await exported({});
  same(await exported({}), plain, `${file}: the default export is deterministic`);
  same(await exported({reader: 'powerpoint'}), plain, `${file}: reader powerpoint is the default export`);
  same(await exported({reader: undefined}), plain, `${file}: an undefined reader is the default export`);
  const keynote = await exported({reader: 'keynote'});
  same(keynote, await exported(KEYNOTE), `${file}: reader keynote is its option set`);
  assert.ok(!Buffer.from(keynote).equals(Buffer.from(plain)), `${file}: reader keynote changes the file`);
  // An option set beside the reader wins over the reader's set.
  same(await exported({reader: 'keynote', typefaces: 'selected'}), await exported({...KEYNOTE, typefaces: 'selected'}), `${file}: typefaces selected wins`);
  checks++;
}
// Native body text is not in the set (NT-09, measured in Keynote 16.0): a caller adds it beside the reader, and an option set beside it wins.
{
  const deck = await read('technical/icons-and-arrangements.opf.json');
  const exported = options => toPptx(structuredClone(deck), {fonts, ...options});
  assert.equal(readerOptions('keynote').bodyText, undefined);
  same(await exported({reader: 'keynote', bodyText: 'native'}), await exported({...KEYNOTE, bodyText: 'native'}), 'bodyText added beside the reader');
  same(await exported({reader: 'keynote', smartArt: 'live'}), await exported({...KEYNOTE, smartArt: 'live'}), 'smartArt live beside the reader wins');
  checks++;
}

// opf#1418: Keynote lays a see-through slide background on black. Its file holds the color the background shows on white, without
// transparency; the default file keeps the transparency, and both import as the author wrote them.
{
  const deck = {name: 'Backgrounds', slides: [
    {title: 'Color', design: {background: {color: '#1D4E6E', opacity: 0.85}}},
    {title: 'Theme color', design: {background: {color: 'accent1', opacity: 0.5}}},
    {title: 'Gradient', design: {background: {opacity: 0.5, gradient: {angle: 0, stops: [{position: 0, color: '#0000FF'}, {position: 1, color: '#FF0000'}]}}}},
    {title: 'Opaque', design: {background: 'accent1'}},
  ]};
  const background = (bytes, slide) => /<p:bg>[\s\S]*?<\/p:bg>/.exec(strFromU8(unzipSync(new Uint8Array(bytes))[`ppt/slides/slide${slide}.xml`]))?.[0] ?? '';
  const plain = await toPptx(structuredClone(deck), {fonts}), keynote = await toPptx(structuredClone(deck), {fonts, backgroundOpacity: 'mixed'});
  for (const slide of [1, 2, 3]) {
    assert.match(background(plain, slide), /<a:alpha /, `slide ${slide} keeps its transparency by default`);
    assert.doesNotMatch(background(keynote, slide), /<a:alpha /, `slide ${slide} has none for Keynote`);
  }
  assert.match(background(keynote, 1), /srgbClr val="3F6984"/, 'the color of 85% on white');
  assert.match(background(keynote, 3), /srgbClr val="8080FF"[\s\S]*srgbClr val="FF8080"/, 'each gradient stop is mixed');
  assert.equal(background(keynote, 4), background(plain, 4), 'an opaque background is written as before');
  const read = async bytes => (await fromPptx(bytes)).slides.map(slide => slide.design?.background);
  assert.deepEqual(await read(keynote), await read(plain), 'both files import with the authored backgrounds');
  await assert.rejects(toPptx(deck, {fonts, backgroundOpacity: 'black'}), error => error instanceof OPFPptxError && error.code === 'invalid-background-opacity');
  checks++;
}
// opf#1416: Keynote draws a tiled background picture as one tile, and drops the opacity and the recolor of a background fill. Its file holds
// one finished picture instead; the default file keeps the live settings, and both import as the author wrote them.
{
  const canvas = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  const src = `data:image/png;base64,${Buffer.from(canvas).toString('base64')}`, image = (fields, slide = {}) => ({title: 'Background', design: {background: {image: {src, ...fields}}}, ...slide});
  const deck = {name: 'Background pictures', slides: [
    image({opacity: 0.3}), image({recolor: 'grayscale'}), image({fit: 'tile', opacity: 0.4}), image({fit: 'tile', alt: 'Tiles'}),
    image({fit: 'cover'}), image({fit: 'cover', alt: 'A picture', opacity: 0.3}),
  ]};
  const slideOf = (bytes, number) => strFromU8(unzipSync(new Uint8Array(bytes))[`ppt/slides/slide${number}.xml`]);
  const live = /<a:alphaModFix |<a:grayscl\/>|<a:tile /;
  const plain = await toPptx(structuredClone(deck), {fonts}), keynote = await toPptx(structuredClone(deck), {fonts, backgroundOpacity: 'mixed'});
  for (const number of [1, 2, 3, 4]) {
    assert.match(slideOf(plain, number), live, `slide ${number} keeps its live settings by default`);
    assert.doesNotMatch(slideOf(keynote, number), live, `slide ${number} is one finished picture for Keynote`);
    assert.match(slideOf(keynote, number), /<a:blip\b/, `slide ${number} still has a picture`);
  }
  for (const number of [5, 6]) assert.equal(slideOf(keynote, number), slideOf(plain, number), `slide ${number}, which Keynote draws right, is written as before`);
  const read = async bytes => { const {slides} = await fromPptx(bytes); return slides.map(slide => slide.design?.background); };
  assert.deepEqual(await read(keynote), await read(plain), 'both files import with the authored backgrounds');
  const notes = [], without = await toPptx(structuredClone(deck), {fonts, backgroundOpacity: 'mixed', svgRasterizer: () => { throw new Error('no canvas'); }, onDiagnostic: note => notes.push(note.code)});
  assert.equal(notes.filter(code => code === 'background-picture-unavailable').length, 4);
  for (const number of [1, 2, 3, 4]) assert.match(slideOf(without, number), live, `slide ${number} keeps its live settings without a rasterizer`);
  checks++;
}
console.log(`reader options: ${checks} checks passed`);
