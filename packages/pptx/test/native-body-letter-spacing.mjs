// FR-13 in the native body (bodyText: 'native'): a block's letterSpacing is written as spc on every run of the Body placeholder, in
// hundredths of a point at the run's size, as the measured line boxes write it, so PowerPoint draws (and wraps) the spaced text the preview
// measured. Until 2026-12-18 the native body dropped it with no diagnostic and PowerPoint moved a line break (fr13-typography Q5).
import assert from 'node:assert/strict';
import {unzipSync, strFromU8} from 'fflate';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';

const text = 'Orders rose 12% on the year. The coastal stores led the growth, and the online desk that opened in March now takes one order in five.';
const deck = {name: 'Spaced body', language: 'en-US', design: {theme: 'studio'}, slides: [
  {title: 'Spaced', blocks: [{text, letterSpacing: 0.02}], design: {background: 'light1'}},
  {title: 'Plain', blocks: [{text}], design: {background: 'light1'}},
  {title: 'Spaced list', blocks: [{items: ['North grew twelve percent', 'South grew nine percent'], letterSpacing: 0.05}]},
]};
const fonts = await loadFonts({pack: 'office'});
const shapes = (entries, index) => [...strFromU8(entries[`ppt/slides/slide${index + 1}.xml`]).matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape);
const named = (entries, index, prefix) => shapes(entries, index).filter(shape => new RegExp(`name="${prefix}`).test(shape));
const runProps = shape => [...shape.matchAll(/<a:r>\s*<a:rPr\b([^>]*)>/g)].map(([, attributes]) => attributes);

const diagnostics = [];
const bytes = await toPptx(deck, {fonts, bodyText: 'native', onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
const entries = unzipSync(bytes);
assert.deepEqual(diagnostics.filter(diagnostic => diagnostic.code === 'native-body-fallback').map(diagnostic => diagnostic.path), [], 'every body is native');
for (const [index, em] of [[0, 0.02], [2, 0.05]]) {
  const [body] = named(entries, index, 'OPF native body ');
  assert.ok(body, `slide ${index + 1}: a native body`);
  const runs = runProps(body);
  assert.ok(runs.length > 0);
  for (const attributes of runs) {
    const size = Number(/\bsz="(\d+)"/.exec(attributes)[1]) / 100;
    assert.equal(Number(/\bspc="(-?\d+)"/.exec(attributes)?.[1]), Math.round(em * size * 100), `slide ${index + 1}: spc at ${size} pt`);
  }
}
// The same text without letterSpacing writes no spc.
const [plain] = named(entries, 1, 'OPF native body ');
assert.ok(runProps(plain).every(attributes => !/\bspc=/.test(attributes)), 'no spc without letterSpacing');
// The measured export writes the same spc for the same block, so both modes describe one preview.
const measured = unzipSync(await toPptx(deck, {fonts}));
const measuredSpc = new Set(shapes(measured, 0).filter(shape => /name="OPF text /.test(shape)).flatMap(runProps).map(attributes => /\bspc="(-?\d+)"/.exec(attributes)?.[1]));
const nativeSpc = new Set(runProps(named(entries, 0, 'OPF native body ')[0]).map(attributes => /\bspc="(-?\d+)"/.exec(attributes)?.[1]));
assert.deepEqual([...nativeSpc], [...measuredSpc], 'the native body and the line boxes write one spc');
// Import keeps the block's letterSpacing.
const imported = await fromPptx(bytes);
assert.equal(imported.slides[0].blocks[0].letterSpacing, 0.02);
assert.equal(imported.slides[2].blocks[0].letterSpacing, 0.05);
console.log('native-body-letter-spacing: ok');
