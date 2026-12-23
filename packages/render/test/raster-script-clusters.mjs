// The raster path places Korean grapheme by grapheme (src/raster-text.js) and leaves every other script to resvg. Covers the rewrite of
// hand-written SVG text (text-anchor middle and end, textLength, nested and positioned tspans, whitespace collapsing, what is left
// alone), real toSvg output through toPng and toPdf with loadFonts({pack: 'office', scripts: 'auto', presentation}) for Hindi, Thai,
// Myanmar, Korean, Khmer and mixed Latin lines (ink width equal to the measured advance, deterministic bytes), and that other text
// reaches resvg unchanged.
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {validate} from '@openpresentation/opf';
import {toPng, toPdf, toSvg} from '../dist/index.js';
import {loadFonts} from '../dist/fonts-node.js';
import {dropScriptTextLength, pinScriptClusters} from '../dist/raster-text.js';

const KO = '분기 검토', FAMILY = 'Noto Sans KR';
const korean = {$schema: 'https://openpresentation.org/schema/opf/v1', name: 'Korean hand-written SVG', language: 'ko', slides: [{title: KO, text: '2026년 Q3 보고서'}]};
assert.equal(validate(korean, {only: ['format']}).valid, true);
const {fontFiles, registry} = await loadFonts({pack: 'office', scripts: 'auto', presentation: korean});
const measure = text => registry.textMeasurement.measure(text, 40, {fontFamily: FAMILY, fontWeight: 400, lang: 'ko'});
const svgOf = (body, lang = 'ko') => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="200" xml:lang="${lang}"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`;
const line = (attrs = '', text = KO) => `<text x="40" y="100" font-family="${FAMILY}, sans-serif" font-size="40" xml:space="preserve"${attrs}>${text}</text>`;
const starts = markup => [...markup.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"/g)].map(found => [Number(found[1]), Number(found[2])]);
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 0.5, `${message}: ${actual} vs ${expected}`);

// Only Korean in a Korean-language text is rewritten.
for (const svg of [
  svgOf('<text x="40" y="100" font-family="Roboto" font-size="40" textLength="300" lengthAdjust="spacingAndGlyphs" text-anchor="middle">Quarterly review</text>'),
  svgOf(line(), 'en'),
  svgOf('<text x="40" y="100" font-family="Noto Sans Devanagari" font-size="40">भाषा कामा</text>', 'hi'),
  svgOf('<text x="40" y="100" font-family="Noto Sans Thai" font-size="40">สำนักงาน คำสั่ง</text>', 'th'),
]) assert.equal(await pinScriptClusters(svg, {fontFiles}), svg);

// A group with the text's attributes minus its position, and one positioned text per grapheme.
{
  const pinned = await pinScriptClusters(svgOf(line(' fill="#123456" data-opf-path="slides.0.title"')), {fontFiles});
  assert.match(pinned, /<g font-family="Noto Sans KR, sans-serif" font-size="40" xml:space="preserve" fill="#123456" data-opf-path="slides.0.title">/);
  assert.deepEqual([...pinned.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(found => found[1]), [...KO]);
  assert.equal(starts(pinned)[0][0], 40);
  assert.ok(starts(pinned).every(([, y]) => y === 100));
  near(starts(pinned).at(-1)[0], 40 + measure(KO.slice(0, -1)), 'the last grapheme starts at the measured prefix');
  assert.match(pinned, /<\/g><\/svg>$/);
  const plain = await pinScriptClusters(svgOf(line()), {fontFiles, shape: () => { throw new Error('no shaper'); }});
  assert.equal(plain, await pinScriptClusters(svgOf(line()), {fontFiles}), 'a failing shaper leaves fontkit pens');
}

// text-anchor middle and end resolve into absolute starts; textLength scales the positions; nested and positioned tspans keep their place.
{
  const width = measure(KO);
  for (const [anchor, offset] of [['start', 0], ['middle', width / 2], ['end', width]]) {
    const pinned = await pinScriptClusters(svgOf(line(` text-anchor="${anchor}"`)), {fontFiles});
    near(starts(pinned)[0][0], 40 - offset, anchor);
    assert.doesNotMatch(pinned, /text-anchor="(middle|end)"/);
  }
  near(starts(await pinScriptClusters(svgOf(`<g text-anchor="end">${line()}</g>`), {fontFiles}))[0][0], 40 - width, 'an inherited anchor applies');
  const natural = starts(await pinScriptClusters(svgOf(line()), {fontFiles}));
  const stretched = await pinScriptClusters(svgOf(line(` textLength="${(width * 2).toFixed(3)}" lengthAdjust="spacingAndGlyphs"`)), {fontFiles});
  assert.doesNotMatch(stretched, /textLength|lengthAdjust/);
  assert.ok(natural.every(([x], index) => Math.abs((starts(stretched)[index][0] - 40) - 2 * (x - 40)) < 0.01), 'a doubled textLength doubles every advance');
  const nested = await pinScriptClusters(svgOf(`<text x="58.6" y="172" fill="#FFFFFF" font-family="${FAMILY}" font-size="25" xml:space="preserve"><tspan textLength="56" x="58.6">검토 </tspan><tspan fill="#ff0000" textLength="40" x="115">Q3</tspan><tspan x="210">분기</tspan></text>`), {fontFiles});
  assert.match(nested, /<text x="115" y="172" fill="#ff0000" text-anchor="start" xml:space="preserve">Q<\/text>/, 'a positioned tspan keeps its x and its own attributes');
  assert.match(nested, /<text x="210" y="172" text-anchor="start" xml:space="preserve">분<\/text>/, 'the next positioned run starts at its own x; its fill is the group\'s');
  assert.doesNotMatch(nested, /textLength/);
  // A span that carries xml:space itself: the piece writes the attribute once. Written twice, the SVG is not XML and resvg refuses the slide.
  const spaced = await pinScriptClusters(svgOf(`<text x="40" y="100" font-family="${FAMILY}" font-size="40"><tspan xml:space="preserve" style="white-space:pre">분기 Q3 </tspan><tspan xml:space="preserve">검토</tspan></text>`), {fontFiles});
  const doubled = [...spaced.matchAll(/<[a-zA-Z][^>]*>/g)].map(found => found[0]).filter(element => { const names = [...element.matchAll(/\s([a-zA-Z:-]+)="/g)].map(found => found[1]); return new Set(names).size !== names.length; });
  assert.deepEqual(doubled, [], 'no element repeats an attribute');
  assert.match(spaced, /style="white-space:pre" text-anchor="start" xml:space="preserve">Q<\/text>/, 'a piece keeps the span\'s other attributes');
  assert.ok((await toPng(spaced)).length > 1000, 'the rewritten slide rasterizes');
}

// Whitespace without xml:space="preserve" collapses as resvg collapses it; baseline-shift moves the pieces.
{
  const pinned = await pinScriptClusters(svgOf(`<text x="40" y="100" font-family="${FAMILY}" font-size="40">  분기 \n  검토  </text>`), {fontFiles});
  assert.equal(starts(pinned)[0][0], 40, 'leading spaces are trimmed');
  assert.deepEqual([...pinned.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(found => found[1]), [...KO], 'one collapsed space between the words');
  const shifted = await pinScriptClusters(svgOf(line('', '분기<tspan baseline-shift="-12" fill="#00ff00">검토</tspan>')), {fontFiles});
  assert.match(shifted, /<text x="[\d.]+" y="112" fill="#00ff00"/);
}

// A textLength is left out of the raster copy where the element holds a complex script, and stays on every other element.
{
  const mixed = '<text x="1" textLength="90"><tspan textLength="50" lengthAdjust="spacingAndGlyphs" x="1">भाषा </tspan><tspan textLength="40" x="51">Q3 2026</tspan></text><text textLength="30">Latin</text>';
  assert.equal(dropScriptTextLength(mixed), '<text x="1"><tspan x="1">भाषा </tspan><tspan textLength="40" x="51">Q3 2026</tspan></text><text textLength="30">Latin</text>');
  assert.equal(dropScriptTextLength('<text textLength="9">&#x0E2A;</text>'), '<text>&#x0E2A;</text>');
  const latin = '<text textLength="30">Latin</text><desc>भाषा</desc>';
  assert.equal(dropScriptTextLength(latin), latin);
}

// What the rewrite leaves to resvg: right-to-left content, letter-spacing, per-character x lists, dx/dy, textPath, relative units.
for (const body of [
  '<text x="40" y="100" font-family="Noto Sans KR" font-size="40" direction="rtl">분기</text>',
  '<text x="40" y="100" font-family="Noto Sans KR" font-size="40">⁧עברית⁩ 분기</text>',
  '<text x="40" y="100" font-family="Noto Sans KR" font-size="40" letter-spacing="2">분기</text>',
  '<text x="40 80 120" y="100" font-family="Noto Sans KR" font-size="40">분기</text>',
  '<text x="40" y="100" dx="5" font-family="Noto Sans KR" font-size="40">분기</text>',
  '<text x="40" y="100" font-family="Noto Sans KR" font-size="2em">분기</text>',
  '<text x="40" y="100" font-family="Noto Sans KR" font-size="40"><textPath href="#p">분기</textPath></text>',
  '<text x="40" y="100" font-family="No Such Family" font-size="40">분기</text>',
]) {
  const svg = svgOf(body);
  assert.equal(await pinScriptClusters(svg, {fontFiles}), svg, body);
}

// Real renderer output: Hindi, Thai, Myanmar, Korean and a mixed line through toPng, each title's ink as wide as its measured advance
// (the SVG's textLength), with byte-identical repeated rasters; and the raster PDF.
async function inkWidth(png, box) {
  const {data, info} = await sharp(png).extract(box).greyscale().raw().toBuffer({resolveWithObject: true});
  let x0 = info.width, x1 = -1;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (Math.abs(data[y * info.width + x] - data[0]) > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
  return x1 < 0 ? 0 : x1 - x0 + 1;
}
const decks = [
  ['hi', 'हिन्दी भाषा में तिमाही समीक्षा', 'सिद्धि और वृद्धि रिपोर्ट Q3 2026 और OPF'],
  ['th', 'สำนักงาน คำสั่ง น้ำใจ', 'รายงาน Q3 2026 ของ OPF'],
  ['my', 'မြန်မာဘာသာ မင်္ဂလာပါ', 'ပြည်ထောင်စု မြန်မာနိုင်ငံ'],
  ['ko', '분기별 검토: 매출이 전년 대비', '2026년 Q3 보고서 (OPF)'],
  ['km', 'ភាសាខ្មែរពិតជាស្រស់ស្អាត', 'ក្រុម ស្រី ខ្ញុំ'],
];
for (const [language, title, text] of decks) {
  const presentation = {$schema: 'https://openpresentation.org/schema/opf/v1', name: `Raster ${language}`, language, slides: [{title, text}]};
  const prepared = await loadFonts({pack: 'office', scripts: 'auto', presentation});
  const svg = toSvg(presentation, 1, {fonts: prepared, trace: true});
  const png = await toPng(svg, {fonts: prepared});
  assert.deepEqual(png, await toPng(svg, {fonts: prepared}), `${language}: deterministic raster`);
  for (const path of ['slides.0.title', 'slides.0.text']) {
    const group = new RegExp(`<g data-opf-box-height="([\\d.]+)" data-opf-box-width="([\\d.]+)" data-opf-box-x="([\\d.]+)" data-opf-box-y="([\\d.]+)" data-opf-path="${path.replace('.', '\\.')}"`).exec(svg);
    assert.ok(group, `${language}: ${path} box`);
    const [, height, width, x, y] = group.slice(0).map(Number);
    const line = new RegExp(`<text[^>]*data-opf-path="${path.replace('.', '\\.')}"[^>]*>([\\s\\S]*?)</text>`).exec(svg);
    const spans = [...line[0].matchAll(/<tspan[^>]*textLength="([\d.]+)"[^>]*x="([\d.]+)"/g)].map(found => ({length: Number(found[1]), x: Number(found[2])}));
    const own = /textLength="([\d.]+)"/.exec(line[0].slice(0, line[0].indexOf('>')));
    const measured = own ? Number(own[1]) : spans.at(-1).x + spans.at(-1).length - spans[0].x;
    const ink = await inkWidth(png, {left: Math.floor(x), top: Math.floor(y), width: Math.ceil(width), height: Math.ceil(height)});
    // Ink and advance differ by the side bearings of the first and last glyph (a few px at 25 px); resvg before 0.50 lost 15 to 40 percent without the rewrite.
    assert.ok(Math.abs(ink - measured) / measured < 0.05, `${language} ${path}: ink ${ink} px against the measured advance ${measured} px`);
  }
  const pdf = await toPdf(svg, {fonts: prepared});
  assert.ok(pdf.length > 1000 && Buffer.from(pdf.subarray(0, 5)).toString() === '%PDF-');
  assert.deepEqual(pdf, await toPdf(svg, {fonts: prepared}), `${language}: deterministic PDF`);
}

// A Latin deck's raster input is exactly the SVG resvg always drew.
{
  const presentation = {$schema: 'https://openpresentation.org/schema/opf/v1', name: 'Latin', language: 'en', slides: [{title: 'Quarterly review', text: 'Office affluent fi fl ffi ffl first flow'}]};
  const prepared = await loadFonts({pack: 'office', scripts: 'auto', presentation});
  const svg = toSvg(presentation, 1, {fonts: prepared});
  assert.equal(await pinScriptClusters(svg, {fontFiles: prepared.fontFiles}), svg);
  assert.deepEqual(await toPng(svg, {fonts: prepared, scale: 0.25}), await toPng(svg, {fonts: prepared, scale: 0.25}));
}
// A deck drawn without a fonts handle: Devanagari list items, and a Devanagari paragraph with an English line, rasterize.
for (const slide of [{title: 'नतीजे', bullets: [{text: 'बिक्री में वृद्धि', level: 0}, {text: 'नया उत्पाद', level: 0}]}, {title: 'नतीजे', text: 'आज हम।\nToday we review next year\'s plan.'}]) {
  const png = await toPng({name: 'No fonts handle', language: 'hi', slides: [slide]}, 1);
  assert.ok(png.length > 1000, 'a Hindi slide rasterizes without a fonts handle');
}
console.log('Raster script clusters: the Korean rewrite, five languages through toSvg + toPng + toPdf, other text untouched.');
