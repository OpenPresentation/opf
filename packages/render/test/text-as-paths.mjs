// RR-64: `text: "paths"` draws every <text> as glyph outlines (<use> of outlines kept once per slide in <defs>), so the SVG
// needs no font. Checked here: the option contract, the markup (no <text>, no @font-face, content-addressed glyph ids, byte
// stability), the trace and labels an editor and assistive technology read, links, decorations, empty text, right-to-left text,
// the color-font fallback, and that resvg draws the outlined SVG like the <text> SVG on a set of core example decks.
import assert from 'node:assert/strict';
import sharp from 'sharp';
// DD-13: the generated gallery decks in their frozen 0.37 form (packages/integration/fixtures/corpus-0.37).
import { regressionExamples as examples } from '../../integration/fixtures/corpus-0.37/index.mjs';
import { loadFonts } from '../dist/fonts-node.js';
import { OPFRenderError, toSvg, toPdf, toPng } from './catalog-harness.mjs'; // FA-23: registers the gallery snapshot (the examples name gallery records)

const fonts = await loadFonts({ pack: 'office', substitutionPolicy: 'visual', scripts: 'all' });
const count = (svg, pattern) => (svg.match(pattern) ?? []).length;
// RR-64 phase 3: the only <text> left is the invisible readable layer (fill none, the generic family) and runs kept as text.
const painted = (svg) => [...svg.matchAll(/<text\b[^>]*>/g)].filter(([tag]) => !/ fill="none"/.test(tag)).length;
const readable = (svg) => [...svg.matchAll(/<text [^>]*fill="none"[^>]*>([^<]*)<\/text>/g)].map((match) => match[1]);

// The option contract: it needs a handle that can outline, and `text` is one of three modes (RR-74).
const plain = { name: 'Paths', design: { fontScheme: 'roboto' }, slides: [{ title: 'Quarterly review', text: 'Revenue grew in every region.' }] };
assert.throws(() => toSvg(plain, 1, { text: "paths" }), (error) => error instanceof OPFRenderError && error.code === 'text-as-paths-needs-fonts');
assert.throws(() => toSvg(plain, 1, { fonts: { textMeasurement: fonts.textMeasurement }, text: "paths" }), { code: 'text-as-paths-needs-fonts' });
assert.throws(() => toSvg(plain, 1, { fonts, text: 'outlines' }), { code: 'invalid-render-options' });
assert.throws(() => toSvg(plain, 1, { fonts, textAsPaths: true }), (error) => error.code === 'invalid-render-options' && /text: "paths"/.test(error.message), 'the 0.17 option names its replacement');
assert.equal(toSvg(plain, 1, { fonts, text: 'fonts' }), toSvg(plain, 1, { fonts }), '"fonts" is the default');
assert.equal(typeof fonts.outlines.outlineSlideText, 'function', 'the Node handle carries the outline engine');

// The markup: no text and no face, every glyph a <use> of an outline defined once, byte-stable, the same from both entry points.
const rich = { name: 'Rich', design: { fontScheme: 'roboto' }, slides: [{ title: 'Quarterly review', text: [{ text: 'Revenue grew in ' }, { text: 'every', bold: true }, { text: ' region, ' }, { text: 'see link', link: 'https://example.com' }, { text: ' and ' }, { text: 'italic', italic: true }, { text: ' and ' }, { text: 'struck', strikethrough: true }] }] };
const text = toSvg(rich, 1, { fonts });
const paths = toSvg(rich, 1, { fonts, text: "paths" });
assert.equal(painted(paths), 0, 'no painted <text> is left: only the invisible readable layer');
assert.doesNotMatch(paths, /@font-face/, 'nothing is embedded');
assert.match(paths, /^<svg[^>]*>\n<defs><path id="opf-g-[0-9A-F]{12}-\d+" d="m/, 'the outlines come first, in <defs>, under content-addressed ids');
const ids = [...paths.matchAll(/<path id="([^"]+)"/g)].map((match) => match[1]);
assert.equal(new Set(ids).size, ids.length, 'each outline is defined once');
for (const [, id] of paths.matchAll(/<use href="#([^"]+)"/g)) assert.ok(ids.includes(id), `${id} is defined`);
assert.equal(toSvg(rich, 1, { fonts, text: "paths" }), paths, 'byte-stable');
assert.equal(toSvg(rich, { fonts, text: "paths" })[0], paths, 'toSvg draws the same slide');
const whole = toSvg(rich, 1, { fonts, subsetFonts: false });
assert.ok(paths.length < 40_000 && paths.length * 10 < whole.length && paths.length < text.length, `outlined ${paths.length} bytes against ${whole.length} with whole embedded faces and ${text.length} with RR-65 subsets`);
// Everything outside the <text> elements is the renderer's own markup, byte for byte; ancestors' attributes style the text.
{
  const rect = '<rect x="0" y="0" width="10" height="10" fill="#123456"/>';
  const before = '<g data-x="1" font-family="Roboto" font-size="20" fill="#FF0000"><circle r="2"/>', after = '<path d="M0 0L1 1"/></g>';
  const { content, defs } = fonts.outlines.outlineSlideText([rect, `${before}<text x="5" y="30">Hi</text>${after}`], { fail: (code, message) => new Error(message) });
  assert.equal(content[0], rect, 'markup without text is untouched');
  assert.ok(content[1].startsWith(before) && content[1].endsWith(after), 'only the <text> element is replaced');
  assert.match(content[1], /<g><g fill="#FF0000" aria-hidden="true"><g transform="matrix\(0\.00976563 0 0 -0\.00976563 5 30\)"><use href="#opf-g-[0-9A-F]{12}-\d+"\/><use href="#opf-g-[0-9A-F]{12}-\d+" x="[\d.]+"\/><\/g><\/g><text x="5" y="30" font-family="sans-serif" font-size="20" fill="none" xml:space="preserve" textLength="[\d.]+" lengthAdjust="spacingAndGlyphs">Hi<\/text><\/g>/, 'Roboto 20 px (2048 units) inherited from the group, in its fill, hidden, then the readable word');
  assert.equal(count(defs, /<path id=/g), 2);
}

// The invisible readable layer draws no ink and adds nothing to a PDF: the PNG is the same without it, and a vector PDF of the
// outlined slide embeds no font and has no text (the PDF of a slide is made from its <text> SVG).
{
  const bare = paths.replace(/<text [^>]*fill="none"[^>]*>[^<]*<\/text>/g, '');
  assert.ok(Buffer.from(await toPng(paths, { fonts })).equals(Buffer.from(await toPng(bare, { fonts }))), 'the readable layer paints nothing in resvg');
  const embedded = [];
  await toPdf([paths], { fonts, onDiagnostic: (diagnostic) => { if (diagnostic.code === 'pdf-font-embedded') embedded.push(diagnostic.family); } });
  assert.deepEqual(embedded, [], 'the vector PDF embeds no font for the readable layer');
}

// Links stay links around their glyphs; underline and line-through are rectangles in the text colour.
// DD-07b: the link draws in the text color of this slide, studio's light1 (#F8F5EF; the former default drew white).
assert.match(paths, /<a href="https:\/\/example\.com"[^>]*><g [^>]*><g fill="#F8F5EF" aria-hidden="true"><g transform="matrix\([^)]*\)">(<use [^>]*>)+<\/g><rect [^>]*stroke="none"\/><\/g><text [^>]*fill="none"[^>]*>see link<\/text><\/g><\/a>/);
assert.equal(count(paths, /<rect x="[\d.]+" y="[\d.]+" width="[\d.]+" height="[\d.]+" stroke="none"\/>/g), 2, 'the link underline and the line-through');

// The trace an editor reads stays on the groups, and each outlined element is labelled with its text; aria-hidden text stays hidden.
const traced = { name: 'Traced', design: { fontScheme: 'roboto' }, slides: [{ title: 'Review', text: 'Plain words', items: ['One', 'Two'] }] };
const tracedText = toSvg(traced, 1, { fonts, trace: true }), tracedPaths = toSvg(traced, 1, { fonts, trace: true, text: "paths" });
const traceOf = (svg) => [...svg.matchAll(/data-opf-(?:text-start|text-end|source-start|source-end|path)="[^"]*"/g)].map((match) => match[0]);
assert.deepEqual(traceOf(tracedPaths), traceOf(tracedText), 'every data-opf trace attribute is kept, in order');
assert.deepEqual(readable(tracedPaths), ['Review', 'Plain words', 'One', 'Two'], 'one readable line per outlined line, in reading order');
// Any bullet color (DD-07b: studio's bullets are not the former white); the subject is that they stay hidden.
assert.equal(count(tracedPaths, /<g aria-hidden="true" fill="(#[0-9A-F]{6})"><g fill="\1" aria-hidden="true">/g), 2, 'the two bullets stay hidden, with no readable line');

// An empty <text/> (an empty table cell) becomes an empty group.
const table = examples.find((example) => example.file.endsWith('table-cell-types.opf.json')).deck;
const tableSvg = toSvg(table, 1, { fonts, text: "paths" });
assert.equal(painted(tableSvg), 0, 'empty table cells leave no painted <text>');

// Right-to-left text: the label is the source text in logical order.
const arabic = { name: 'ar', language: 'ar', design: { fontScheme: 'roboto' }, slides: [{ title: 'التقرير الفصلي', text: 'نما الإيراد في كل منطقة.' }] };
const arabicPaths = toSvg(arabic, 1, { fonts, text: "paths" });
assert.equal(painted(arabicPaths), 0);
assert.deepEqual(readable(arabicPaths), ['التقرير الفصلي', 'نما الإيراد في كل منطقة.'], 'readable lines in logical order');
assert.equal(count(arabicPaths, /<text [^>]*direction="rtl"[^>]*fill="none"|<text [^>]*fill="none"[^>]*direction="rtl"/g), 2, 'right-to-left readable lines');

// A colour font has no plain outlines: only its run stays text (RR-64 phase 2), placed and pinned where the layout put it, and is reported.
const emoji = { name: 'Emoji', design: { fontScheme: 'roboto' }, slides: [{ title: 'Launch 🚀 day', text: 'Plain text only' }] };
const diagnostics = [];
const emojiPaths = toSvg(emoji, 1, { fonts, text: "paths", onDiagnostic: (diagnostic) => diagnostics.push(diagnostic) });
assert.deepEqual([...emojiPaths.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].filter(([tag]) => !/ fill="none"/.test(tag)).map((match) => match[1]), ['🚀'], 'only the emoji run stays painted text');
assert.match(emojiPaths, /<text [^>]*font-family="Noto Color Emoji, sans-serif"[^>]*textLength="[\d.]+" lengthAdjust="spacingAndGlyphs">🚀<\/text>/);
assert.deepEqual(readable(emojiPaths), ['Launch ', ' day', 'Plain text only'], 'the outlined parts of the title and the body are readable; the emoji is text already');
assert.deepEqual(diagnostics.filter((diagnostic) => diagnostic.code === 'text-as-paths-fallback').map((diagnostic) => [diagnostic.reason, diagnostic.fontFamily]), [['color-font', 'noto color emoji']]);

// A fixed set of decks (every 12th of the corpus when it was chosen), so adding an example never changes which decks are checked.
const sampledDecks = new Set([
  'gallery/business-functions/compliance-readiness-review.opf.json',
  'gallery/business-functions/model-governance-review.opf.json',
  'gallery/business-functions/workplace-occupancy-reset.opf.json',
  'gallery/education/district-literacy-acceleration-plan.opf.json',
  'gallery/government/grant-equity-review.opf.json',
  'gallery/industries/airline-disruption-recovery-review.opf.json',
  'gallery/industries/grid-resilience-capital-plan.opf.json',
  'gallery/industries/water-stewardship-grower-brief.opf.json',
  'gallery/presentation-types/policy-briefing-for-advisors.opf.json',
  'technical/columns.opf.json',
  'technical/metrics-quotes-timeline.opf.json',
]);
const sampled = (file) => sampledDecks.has(file.replace(/^examples\//, ''));

// resvg draws the outlined SVG like the <text> SVG: core example decks, every slide.
const decks = examples.filter((example) => sampled(example.file) || example.file.endsWith('table-cell-types.opf.json'));
let slides = 0, worst = 0, worstKey = '';
for (const { file, deck } of decks) {
  const asText = toSvg(deck, { fonts }), asPaths = toSvg(deck, { fonts, text: "paths" });
  for (const [index, svg] of asPaths.entries()) {
    assert.equal(painted(svg), 0, `${file}#${index}: no painted <text> is left`);
    const [a, b] = await Promise.all([asText[index], svg].map(async (source) => sharp(await toPng(source, { fonts, scale: 0.5 })).raw().toBuffer()));
    let sum = 0, strong = 0;
    for (let byte = 0; byte < a.length; byte++) { const delta = Math.abs(a[byte] - b[byte]); sum += delta; if (delta > 64) strong++; }
    const mean = sum / a.length;
    if (mean > worst) { worst = mean; worstKey = `${file}#${index}`; }
    assert.ok(mean < 0.02 && strong === 0, `${file}#${index}: outlined PNG differs from the text PNG (mean ${mean.toFixed(4)}, ${strong} channel values over 64)`);
    slides++;
  }
}
console.log(`Text as paths passed: options, markup, trace, labels, links, decorations, empty text, right-to-left, colour fallback; ${slides} example slides draw like their text (worst mean ${worst.toFixed(4)} at ${worstKey}).`);
