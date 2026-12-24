// FR-13 B (the owner's choice for 0.38): with the native body on (bodyText 'native'), a paragraph or simple list that uses one of FR-13's type
// settings goes into PowerPoint's Body placeholder carrying them, instead of falling back to one text box per line:
//   lineHeight        core's line pitch as exact line spacing (a:lnSpc a:spcPts), as before for every native body
//   paragraphSpacing   core's gap before each later paragraph as space before (a:spcBef a:spcPts)
//   fontWeight         the weight's face and bold flag, as the line boxes write them (nativeFontOptions)
//   letterSpacing      spc in hundredths of a point at the run's size, on a block or on one run
//   caps               cap="all" or cap="small"
// The native wrap guard measures core's lines with the same settings (nativeRunStyle), so a break too close to call still falls back with
// `native-body-fallback` `tight-wrap`. The default export (line boxes) is unaffected.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {resolveSlideContext} from '@openpresentation/opf';
import {composeSlide, resolveTextStyle, textWidthMeasurer} from '@openpresentation/opf/composition';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {catalogs, toPptx} from './helpers/default-catalog.mjs';
import {nativeWrapWidths, paragraphGaps, planNativeBody} from '../src/native-body.js';

const fonts = await loadFonts({pack: 'office'});
const measurement = fonts.textMeasurement;
// One sentence cut at a word count; the counts below were chosen so each body wraps with room to spare (native) or nearly fills a line
// at a soft break (tight) in the studio theme's Figtree with the office font pack.
const words = 'Orders rose twelve percent on the year while the coastal stores led the growth and the online desk that opened in March now takes one order in five across every region we serve today'.split(' ');
const sentence = count => `${words.slice(0, count).join(' ')}.`;
const cases = [
  {name: 'lineHeight', look: {lineHeight: 1.4}, native: 30, tight: 20},
  {name: 'paragraphSpacing', look: {paragraphSpacing: 0.8}, native: 30, tight: 17, lead: 'A short opening paragraph.\n'},
  {name: 'fontWeight', look: {fontWeight: 600}, native: 30, tight: 20},
  {name: 'letterSpacing', look: {letterSpacing: 0.05}, native: 30, tight: 16},
  {name: 'small caps', look: {caps: 'small'}, native: 18, tight: 15},
  {name: 'all caps', look: {caps: 'all'}, native: 30, tight: 16},
];
const block = (spec, count) => ({text: `${spec.lead ?? ''}${sentence(count)}`, ...spec.look});
const slides = [
  ...cases.map(spec => ({title: spec.name, blocks: [block(spec, spec.native)]})),
  {title: 'One semibold run', text: ['Orders rose ', {text: 'twelve percent', fontWeight: 600}, ' on the year while the coastal stores led the growth and the online desk that opened in March now takes one order in five.']},
  {title: 'One spaced word', text: ['Orders rose ', {text: 'sharply', letterSpacing: 0.05}, ' on the year. The coastal stores led the growth.']},
  {title: 'One word in capitals', text: ['Orders rose sharply ', {text: 'this year', caps: 'all'}, ' while the coastal stores led the growth and the online desk that opened in March now takes one order in five.']},
  {title: 'A list with two settings', blocks: [{items: ['North grew twelve percent', 'South grew nine percent', 'Online grew by a fifth'], caps: 'small', fontWeight: 600}]},
  ...cases.map(spec => ({title: `${spec.name}, tight`, blocks: [block(spec, spec.tight)]})),
];
const deck = {name: 'Native body type settings', language: 'en-US', design: {theme: 'studio', background: 'light1'}, slides};
const tightAt = cases.length + 4;

const shapesOf = xml => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape);
const slideXml = (entries, index) => strFromU8(entries[`ppt/slides/slide${index + 1}.xml`]);
const nativeBodies = (entries, index) => shapesOf(slideXml(entries, index)).filter(shape => /name="OPF native body /.test(shape));
const lineBoxes = (entries, index) => shapesOf(slideXml(entries, index)).filter(shape => /name="OPF (?:text|list) slides\.\d+\.(?:blocks\.\d+\.)?(?:text|items)/.test(shape));
const runProps = shape => [...shape.matchAll(/<a:r>\s*<a:rPr\b([^>]*)>([\s\S]*?)<\/a:rPr>\s*<a:t>([^<]*)<\/a:t>/g)].map(([, attributes, inner, text]) =>
  ({attributes, text, size: Number(/\bsz="(\d+)"/.exec(attributes)?.[1]), face: /<a:latin typeface="([^"]*)"/.exec(inner)?.[1],
    bold: /\bb="1"/.test(attributes), cap: /\bcap="(\w+)"/.exec(attributes)?.[1], spc: /\bspc="(-?\d+)"/.exec(attributes)?.[1]}));
const paragraphProps = shape => [...shape.matchAll(/<a:pPr\b[^>]*>([\s\S]*?)<\/a:pPr>/g)].map(([, inner]) =>
  ({lnSpc: Number(/<a:lnSpc><a:spcPts val="(\d+)"/.exec(inner)?.[1]), spcBef: Number(/<a:spcBef><a:spcPts val="(\d+)"/.exec(inner)?.[1] ?? 0)}));
// The look of a run as both exports write it: face, bold, capitals and letter spacing.
const look = run => `${run.face}|${run.bold}|${run.cap ?? ''}|${run.spc ?? ''}`;

// An explicit reset is a DrawingML value even when the surrounding text already uses sentence case.
{
  const reset = {...deck, slides: [undefined, 'all', 'small'].map(caps => ({
    blocks: [{...(caps ? {caps} : {}), text: ['Before ', {text: 'As Written', caps: 'none'}, ' after']}],
  }))};
  const entries = unzipSync(await toPptx(reset, {fonts, bodyText: 'native'}));
  for (const [index, expected] of [undefined, 'all', 'small'].entries()) {
    const bodies = nativeBodies(entries, index);
    assert.equal(bodies.length, 1);
    assert.deepEqual(runProps(bodies[0]).map(run => [run.text.trim(), run.cap]), [
      ['Before', expected], ['As Written', 'none'], ['after', expected],
    ]);
  }
}

const diagnostics = [];
const native = unzipSync(await toPptx(deck, {fonts, bodyText: 'native', onDiagnostic: diagnostic => diagnostics.push(diagnostic)}));
const measuredDiagnostics = [];
const measured = unzipSync(await toPptx(deck, {fonts, onDiagnostic: diagnostic => measuredDiagnostics.push(diagnostic)}));
const fallbacks = diagnostics.filter(diagnostic => diagnostic.code === 'native-body-fallback');

// 1. Every body with a type setting is the slide's Body placeholder, and the native export reports no fallback for it.
for (let index = 0; index < tightAt; index++) {
  assert.deepEqual(fallbacks.filter(diagnostic => diagnostic.path.startsWith(`slides.${index}.`)), [], `${slides[index].title}: no fallback`);
  const bodies = nativeBodies(native, index);
  assert.equal(bodies.length, 1, `${slides[index].title}: one native body`);
  assert.match(bodies[0], /<p:ph type="body"[\s/>]/, `${slides[index].title}: bound to the Body placeholder`);
  assert.equal(lineBoxes(native, index).length, 0, `${slides[index].title}: no line boxes`);
}
const body = index => nativeBodies(native, index)[0];

// lineHeight: every paragraph's exact spacing is 1.4 times the size (core's pitch), in hundredths of a point.
{
  const runs = runProps(body(0)), size = runs[0].size;
  for (const paragraph of paragraphProps(body(0))) assert.ok(Math.abs(paragraph.lnSpc - 1.4 * size) <= 1, `lineHeight: lnSpc ${paragraph.lnSpc} at sz ${size}`);
}
// paragraphSpacing: the second paragraph has 0.8 em of space before, the first none.
{
  const size = runProps(body(1))[0].size, paragraphs = paragraphProps(body(1));
  assert.equal(paragraphs.length, 2);
  assert.equal(paragraphs[0].spcBef, 0);
  assert.ok(Math.abs(paragraphs[1].spcBef - 0.8 * size) <= 1, `paragraphSpacing: spcBef ${paragraphs[1].spcBef} at sz ${size}`);
}
// fontWeight 600: the weight's face, on every run.
for (const run of runProps(body(2))) assert.equal(run.face, 'Figtree SemiBold');
// letterSpacing 0.05 on the block: spc on every run at its size.
for (const run of runProps(body(3))) assert.equal(Number(run.spc), Math.round(0.05 * run.size));
// caps: cap="small" and cap="all" on every run, the text as authored.
for (const [index, cap] of [[4, 'small'], [5, 'all']]) {
  const runs = runProps(body(index));
  assert.ok(runs.every(run => run.cap === cap), `caps ${cap}`);
  assert.ok(runs.some(run => /[a-z]/.test(run.text)), 'the authored lower case stays in the text');
}
// A run's own weight, letterSpacing and capitals stay on that run.
{
  const own = (index, text) => runProps(body(index)).find(run => run.text === text), others = (index, text) => runProps(body(index)).filter(run => run.text !== text);
  assert.equal(own(6, 'twelve percent').face, 'Figtree SemiBold');
  assert.ok(others(6, 'twelve percent').every(run => run.face !== 'Figtree SemiBold'));
  assert.equal(Number(own(7, 'sharply').spc), Math.round(0.05 * own(7, 'sharply').size));
  assert.ok(others(7, 'sharply').every(run => run.spc === undefined));
  assert.equal(own(8, 'this year').cap, 'all');
  assert.ok(others(8, 'this year').every(run => run.cap === undefined));
}
// The list: one paragraph per entry, each run in small capitals and the semibold face.
{
  assert.equal((body(9).match(/<a:p>/g) ?? []).length, 3);
  assert.ok(runProps(body(9)).every(run => run.cap === 'small' && run.face === 'Figtree SemiBold'));
}
// The placeholder's default run keeps the block's capitals and letter spacing for text typed in PowerPoint.
assert.match(body(4), /<a:defRPr\b[^>]*\bcap="small"/);
assert.match(body(3), /<a:defRPr\b[^>]*\bspc="\d+"/);

// 2. The native runs look as the line boxes of the default export do: one face, bold flag, cap and spc for one run.
for (let index = 0; index < tightAt; index++) {
  const nativeLooks = new Set(runProps(body(index)).filter(run => run.text.trim()).map(look));
  const measuredLooks = new Set(lineBoxes(measured, index).flatMap(runProps).filter(run => run.text.trim()).map(look));
  assert.deepEqual([...nativeLooks].sort(), [...measuredLooks].sort(), `${slides[index].title}: the native runs and the line boxes write one look`);
}

// 3. The default export is the line boxes: no native body and no native-body diagnostic on any slide.
for (let index = 0; index < slides.length; index++) {
  assert.equal(nativeBodies(measured, index).length, 0, `${slides[index].title}: no native body by default`);
  assert.ok(lineBoxes(measured, index).length > 0, `${slides[index].title}: line boxes by default`);
}
assert.equal(measuredDiagnostics.filter(diagnostic => diagnostic.code === 'native-body-fallback').length, 0);

// 4. A paragraph whose break is too close to call keeps its line boxes, for every setting.
for (const [offset, spec] of cases.entries()) {
  const index = tightAt + offset;
  assert.deepEqual(fallbacks.filter(diagnostic => diagnostic.path.startsWith(`slides.${index}.`)).map(diagnostic => diagnostic.reason), ['tight-wrap'], `${spec.name}: tight-wrap`);
  assert.equal(nativeBodies(native, index).length, 0, `${spec.name}: no native body`);
  assert.ok(lineBoxes(native, index).length > 1, `${spec.name}: the line boxes`);
}
assert.equal(fallbacks.length, cases.length, 'only the tight paragraphs fall back');

// 5. The guard measures with the settings: its widest line is core's line drawn in capitals, small capitals or spaced letters, which is
// wider (or, for small capitals, other) than the same line without them.
const compose = index => {
  const context = resolveSlideContext(deck, index, {catalogs, fonts});
  return composeSlide(context.slide, context.options);
};
for (const index of [3, 4, 5]) {
  const geometry = compose(index), item = geometry.items.find(entry => entry.field === 'text');
  const widths = nativeWrapWidths(item, [item.value], false, measurement, [item.text]);
  const drawn = textWidthMeasurer(resolveTextStyle(item.textStyle, measurement), measurement);
  const {caps: _caps, smallCaps: _smallCaps, letterSpacing: _letterSpacing, ...plainStyle} = item.textStyle;
  const plain = textWidthMeasurer(resolveTextStyle(plainStyle, measurement), measurement);
  const widest = measure => Math.max(...item.text.lines.map(line => measure(line.trimEnd(), item.text.fontSize)));
  assert.ok(Math.abs(widths.widest - widest(drawn)) < 1e-6, `${slides[index].title}: the guard measures as drawn`);
  assert.ok(Math.abs(widest(drawn) - widest(plain)) > 1, `${slides[index].title}: the setting changes the measure`);
  assert.ok(planNativeBody(slides[index], geometry, {automatic: true, textMeasurement: measurement}), `${slides[index].title}: planned`);
}
// paragraphSpacing: the gap before the second paragraph is the one core drew.
{
  const item = compose(1).items.find(entry => entry.field === 'text');
  const gaps = paragraphGaps(item.text, item.value);
  assert.equal(gaps.length, 2);
  assert.ok(Math.abs(gaps[1] - 0.8 * item.text.fontSize) < 0.01, `paragraph gap ${gaps[1]}`);
}
// #1590: each paragraph has the pitch of its own largest run: a large first line does not spread the paragraph after it.
{
  const mixed = {...deck, slides: [{title: 'Numbers', text: [{text: '42', fontSize: 60}, {text: '\nOrders rose on the year while the coastal stores led the growth and the online desk opened in March.', fontSize: 20}]}]};
  const [shape] = nativeBodies(unzipSync(await toPptx(mixed, {fonts, bodyText: 'native'})), 0), paragraphs = paragraphProps(shape);
  assert.equal(paragraphs.length, 2);
  assert.deepEqual(paragraphs.map(paragraph => Math.round(paragraph.lnSpc / 122)), [60, 20], JSON.stringify(paragraphs));
}
console.log(`native-body-type-settings: ${tightAt} native bodies with type settings, ${cases.length} tight-wrap fallbacks`);
