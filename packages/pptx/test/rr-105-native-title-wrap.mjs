// RR-105 (opf#1127): native wrapped titles need the same two-sided 1% safety margin as native bodies. Core balances titles, so
// their native box may need narrowing to keep PowerPoint from taking up a word. No font size, source text or alignment changes.
import {bare} from './helpers/bare-theme.mjs';
import assert from 'node:assert/strict';
import {unzipSync, strFromU8} from 'fflate';
import {resolveSlideContext} from '@openpresentation/opf';
import {composeSlide} from '@openpresentation/opf/composition';
// DD-13: the generated gallery decks in their frozen 0.37 form (packages/integration/fixtures/corpus-0.37).
import { regressionExamples as examples } from '../../integration/fixtures/corpus-0.37/index.mjs';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {catalogs, fromPptx, toPptx} from './helpers/default-catalog.mjs';
import {slideTemplate} from '../src/template-layouts.js';
import {withThemeFamilies} from './helpers/theme-fonts.mjs';
import {resolvePresentation} from '@openpresentation/opf-render/svg';
import {nativeTitleWrapBox, nativeWrapWidths, WRAP_MARGIN} from '../src/native-body.js';
import {onAptos} from './helpers/former-default.mjs';

const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const measurement = fonts.textMeasurement, EMU = 9525;
const needsScripts = value => /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(JSON.stringify(value));
const compose = (deck, index) => {
  const context = resolveSlideContext(deck, index, {catalogs, fonts});
  const geometry = needsScripts(context.slide) ? resolvePresentation(deck, {fonts, catalogs, validate: false}, {slides: [index]}).slides[index].geometry : composeSlide(context.slide, context.options);
  return {context, geometry};
};
const eligible = item => item.field === 'title' && typeof item.value === 'string' && item.value.trim() && !/[\r\n]/.test(item.value)
  && item.text?.lines?.length > 1 && !item.text.overflow && !item.text.richLines && !item.text.directions?.includes('rtl')
  && !item.text.sourceLines?.some(line => line.boundary === 'hard' || line.segments?.some(segment => segment.kind === 'tab'));
const checked = [], fallbacks = [];
let unsafeBefore = 0;
// DD-07b: the example decks that name no font scheme are composed on the Aptos scheme (onAptos), the default the PowerPoint witnesses
// below were measured on; studio's Figtree, the default now, breaks their lines differently.
for (const {file, deck: example} of examples) {
  // The layout sampler's cover title keeps the size its breaks were measured at: the default theme sets cover titles smaller (opf#1960).
  const deck = file.endsWith('layout-sampler.opf.json') ? bare(onAptos(example)) : onAptos(example);
  if (needsScripts(deck.slides)) await fonts.ensure(deck);
  for (const index of deck.slides.keys()) {
    const {context, geometry} = compose(deck, index);
    if (!(slideTemplate(context) || context.slide.layout === undefined || geometry.recomposed !== undefined)) continue;
    for (const item of geometry.items.filter(eligible)) {
      const nativeFamily = resolveSlideContext(deck, index, {catalogs}).options.fontFamilies.heading, reasons = [];
      const widths = nativeWrapWidths(item, [item.value], false, measurement), wrap = nativeTitleWrapBox(item, geometry, measurement, {nativeStyle: {fontFamily: nativeFamily, fontWeight: 700, italic: false}, report: reason => reasons.push(reason)});
      const where = `${file} slide ${index + 1}`, entry = {file, deck, index, item, geometry, widths, wrap, reasons, nativeFamily};
      assert.ok(widths, `${where}: title lines retain the source words`);
      if (!wrap) { fallbacks.push(entry); continue; }
      const need = WRAP_MARGIN * item.box.width;
      assert.ok(wrap.width - widths.widest >= need - 1e-6, `${where}: widest line keeps 1% free`);
      assert.ok(widths.unbroken - wrap.width >= need - 1e-6, `${where}: a next word still overruns by 1%`);
      // OPF 0.35: a title beside the body on an automatic slide (titlePosition start) lies outside the content box; its own box bounds it, as in nativeTitleWrapBox.
      const found = geometry.headingAreas?.find(area => area.name === 'title' && !area.collapsed)?.box ?? geometry.contentBox;
      const area = found && item.box.x >= found.x - 1e-6 && item.box.x + item.box.width <= found.x + found.width + 1e-6 ? found : item.box;
      assert.ok(wrap.x >= Math.max(0, area?.x ?? item.box.x) - 1e-6, `${where}: inside title area's left edge`);
      assert.ok(wrap.x + wrap.width <= Math.min(geometry.width, (area?.x ?? item.box.x) + (area?.width ?? item.box.width)) + 1e-6, `${where}: inside right edge`);
      const factor = item.alignment === 'center' ? .5 : item.alignment === 'right' ? 1 : 0;
      assert.ok(Math.abs(wrap.x + wrap.width * factor - (item.box.x + item.box.width * factor)) < 1e-6, `${where}: alignment anchor retained`);
      if (item.box.width - widths.widest < need || widths.unbroken - item.box.width < need) unsafeBefore++;
      checked.push(entry);
    }
  }
}
assert.ok(checked.length >= 38, `${checked.length} native titles checked`);
assert.ok(unsafeBefore >= 26, `${unsafeBefore} exact-width titles violated the margin before`);
assert.ok(fallbacks.some(entry => entry.file.endsWith('layout-sampler.opf.json') && entry.index === 0), 'balanced pilot title cannot retain its line breaks at any native width');

// Actual XML for all three alignments and a tight fallback. Retain each example's design, canvas and catalog references.
const picks = ['engineering-capacity-planning', 'pricing-and-packaging-decision', 'product-roadmap-decision-review']
  .map(name => checked.find(entry => entry.file.endsWith(`${name}.opf.json`) && entry.index === 0));
assert.deepEqual(picks.map(entry => entry.item.alignment), ['center', 'right', 'left']);
const fontFallback = fallbacks.find(entry => entry.file.endsWith('onboarding-experience-redesign.opf.json') && entry.index === 0);
assert.deepEqual(fontFallback.reasons, ['font-metrics']);
assert.equal(fontFallback.nativeFamily, 'Bookman Old Style');
assert.ok(fallbacks.filter(entry => entry.reasons[0] === 'font-metrics').length >= 11, 'known visual substitutions stay measured');
assert.deepEqual(fallbacks.find(entry => entry.file.endsWith('managed-detection-market-update.opf.json') && entry.index === 0).reasons, ['font-metrics']);
for (const entry of [...picks, fallbacks.find(entry => entry.file.endsWith('layout-sampler.opf.json') && entry.index === 0), fontFallback]) {
  const deck = {...entry.deck, slides: [entry.deck.slides[entry.index]]}, diagnostics = [];
  const bytes = new Uint8Array(await toPptx(deck, {fonts, bodyText: 'native', onDiagnostic: value => diagnostics.push(value)}));
  // RR-105 (opf#1293): theme font references read as their theme's families.
  const xml = withThemeFamilies(unzipSync(bytes), 'ppt/slides/slide1.xml');
  const titles = [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape).filter(shape => shape.includes('name="OPF heading slides.0.title line '));
  // RR-105 (opf#1291): where no native wrap keeps the lines, or PowerPoint's single-spaced pitch for the face is not known to keep them
  // (a face not measured, or more than 1 px off on the last line), the title is one Title placeholder holding the measured lines, one
  // paragraph each (no wrap), not one box per line, and nothing falls back.
  const fixedLines = titles.length === 1 && !/<a:bodyPr\b[^>]*\bwrap="square"/.test(titles[0]);
  if (!entry.wrap) assert.ok(fixedLines, 'tight wrap keeps the measured title lines in one title');
  if (fixedLines) {
    assert.equal(titles.length, 1, 'the measured title lines in one title');
    const [shape] = titles;
    assert.match(shape, /<p:ph type="(?:ctrTitle|title)"\/>/);
    assert.match(shape, /<a:bodyPr\b[^>]*\bwrap="none"[^>]*><a:noAutofit\/>/);
    assert.equal((shape.match(/<a:p>/g) ?? []).length, entry.item.text.lines.length, 'one paragraph per measured line');
    assert.equal([...shape.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(match => match[1]).join(''), entry.item.text.lines.map(line => line.replace(/ +$/u, '')).join(''), 'the measured lines, each without its hanging space (opf#1493)');
    if (entry === fontFallback) assert.match(shape, /<a:latin typeface="Bookman Old Style"/);
    // The first paragraph is at single spacing; a later one at a pitch under the single line (LH-189's 1.0 em display pitch, the
    // layout-sampler cover) takes its own spacing under 100% instead of space before (probe 3, variant K).
    const spacings = [...shape.matchAll(/<a:lnSpc><a:spcPct val="(\d+)"\/><\/a:lnSpc>/g)].map(match => Number(match[1]));
    assert.equal(spacings[0], 100000, 'line 1 at single spacing');
    assert.ok(spacings.every(value => value > 0 && value <= 100000));
    if (entry.file.endsWith('layout-sampler.opf.json')) {
      assert.ok(spacings.slice(1).every(value => value < 100000), 'the display pitch is under the single line');
      assert.doesNotMatch(shape, /<a:spcBef>/, 'no space before at a pitch under the single line');
    }
    assert.ok(!diagnostics.some(value => value.code === 'native-body-fallback' && value.path === 'slides.0.title'));
  } else {
    assert.equal(titles.length, 1, 'one coherent native title');
    const [shape] = titles, [, x, , width] = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(shape).map(Number);
    assert.ok(Math.abs(x / EMU - entry.wrap.x) < .001 && Math.abs(width / EMU - entry.wrap.width) < .001, 'written frame uses the safe wrap width');
    assert.match(shape, /<p:ph type="(?:ctrTitle|title)"\/>/);
    assert.match(shape, /<a:noAutofit\/>/);
    assert.ok(!/normAutofit|spAutoFit/.test(shape));
    assert.ok([...shape.matchAll(/<a:rPr\b[^>]*\bsz="(\d+)"/g)].every(match => Number(match[1]) === Math.round(entry.item.text.fontSize * 75)), 'font size retained');
    const align = {left: 'l', center: 'ctr', right: 'r'}[entry.item.alignment];
    assert.match(shape, new RegExp(`<a:pPr\\b[^>]*algn="${align}"`));
    assert.ok(!diagnostics.some(value => value.code === 'native-body-fallback' && value.path === 'slides.0.title'));
  }
  const imported = await fromPptx(bytes);
  assert.equal(imported.slides[0].title, entry.item.value, 'source title survives import');
}
console.log(`RR-105: ${checked.length} native titles keep a 1% margin on both sides (${unsafeBefore} unsafe at the exact width); ${fallbacks.length} keep measured lines. Written XML preserves all three alignment anchors, size and source text.`);
