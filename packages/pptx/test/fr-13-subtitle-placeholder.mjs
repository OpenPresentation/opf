// FR-13 C: a cover's subtitle is PowerPoint's Subtitle placeholder (`<p:ph type="subTitle" idx="1"/>`), as its title is the Title
// placeholder: on a slide whose layout declares one (an opener: cover, section), at its measured position and size, by the title's three
// tiers (a one-line subtitle is its measured line; a wrapped one is one native wrapped box or one box of core's lines), with no autofit
// and no space before its first paragraph (the master's body style, which the placeholder follows, has some). A content slide's
// subtitle stays a text box: its layout has no Subtitle placeholder. Import reads the bound subtitle back as the subtitle.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {XMLValidator} from 'fast-xml-parser';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';

const fonts = await loadFonts({pack: 'office'});
const long = 'Results for every region, the plan for the year ahead, the risks we see and what we ask of the board at this meeting today';
const deck = {design: {fontScheme: 'figtree'}, slides: [
  {layout: 'cover', title: 'Quarterly review', subtitle: 'Results and plan for the year'},
  {layout: 'cover', title: 'Quarterly review', subtitle: `${long} and a few more words so that it needs a second line`},
  {layout: 'cover', language: 'ar', title: 'المراجعة الفصلية', subtitle: 'النتائج والخطة للعام المقبل'},
  {layout: 'section', title: 'Growth', subtitle: 'The part about growth'},
  {title: 'A content slide', subtitle: 'Its subtitle stays a text box', items: ['One', 'Two']},
]};
await fonts.ensure(deck);
const shapes = xml => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape);
const offset = shape => shape.match(/<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/).slice(1).map(Number);

async function exported(options = {}) {
  const diagnostics = [];
  const bytes = new Uint8Array(await toPptx(deck, {fonts, seed: 13, timestamp: '2026-12-18T00:00:00Z', zipDate: '2026-12-18T00:00:00Z', ...options, onDiagnostic: value => diagnostics.push(value)}));
  const entries = unzipSync(bytes);
  for (const [path, data] of Object.entries(entries)) if (/\.(xml|rels)$/.test(path)) assert.equal(XMLValidator.validate(strFromU8(data)), true, path);
  const slide = index => strFromU8(entries[`ppt/slides/slide${index + 1}.xml`]);
  const layout = index => strFromU8(entries[`ppt/slideLayouts/${strFromU8(entries[`ppt/slides/_rels/slide${index + 1}.xml.rels`]).match(/slideLayouts\/(slideLayout\d+\.xml)/)[1]}`]);
  const subtitles = index => shapes(slide(index)).filter(shape => shape.includes(`name="OPF heading slides.${index}.subtitle line `));
  return {bytes, diagnostics, slide, layout, subtitles};
}

for (const options of [{}, {bodyText: 'native'}]) {
  const out = await exported(options);
  assert.deepEqual(out.diagnostics.filter(diagnostic => diagnostic.code === 'native-body-fallback'), []);
  for (const index of [0, 1, 2, 3]) {
    const [subtitle, ...rest] = out.subtitles(index);
    assert.equal(rest.length, 0, `slide ${index + 1}: one subtitle shape`);
    // The layout declares the Subtitle placeholder; the slide's subtitle is bound to it.
    assert.match(out.layout(index), /<p:ph type="subTitle" idx="1"\/>/, `slide ${index + 1}: layout`);
    assert.match(subtitle, /<p:nvPr><p:ph type="subTitle" idx="1"\/>/, `slide ${index + 1}: bound`);
    assert.doesNotMatch(subtitle, /txBox="1"/, 'a placeholder is not a text box');
    assert.match(subtitle, /<a:spLocks noGrp="1"\/>/);
    // Its own frame stays (the measured position and size) with no autofit, and no paragraph takes the body style's space before.
    assert.match(subtitle, /<p:spPr><a:xfrm><a:off x="\d+" y="\d+"\/><a:ext cx="\d+" cy="\d+"\/><\/a:xfrm>/);
    assert.match(subtitle, /<a:noAutofit\/><\/a:bodyPr>/);
    const paragraphs = [...subtitle.matchAll(/<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/g)].map(([pPr]) => pPr);
    assert.ok(paragraphs.length >= 1);
    assert.match(paragraphs[0], /<a:spcBef><a:spcPts val="0"\/><\/a:spcBef><a:spcAft><a:spcPts val="0"\/><\/a:spcAft>/);
    for (const pPr of paragraphs) assert.match(pPr, /<a:spcBef>[\s\S]*<a:spcAft>[\s\S]*<a:buNone\/>/, 'every paragraph states its spacing, no bullet');
    for (const [, attributes] of subtitle.matchAll(/<a:rPr\b([^>]*)>/g)) assert.match(attributes, / b="0" i="0"/, 'each run states its weight and slant');
  }
  // One line: the measured line. Two lines: one box, one paragraph per line of core's (no wrap), each later one with core's pitch.
  assert.equal(out.subtitles(0)[0].match(/<a:p>/g).length, 1);
  const wrapped = out.subtitles(1)[0];
  assert.equal(wrapped.match(/<a:p>/g).length, 2);
  assert.match(wrapped, /<a:bodyPr wrap="none"/);
  assert.match(wrapped.match(/<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/g)[1], /<a:spcBef><a:spcPts val="[1-9]\d*"\/><\/a:spcBef>/);
  // Right to left: the paragraph and the body say so.
  const rtl = out.subtitles(2)[0];
  assert.match(rtl, /rtlCol="1"/);
  assert.match(rtl, /<a:pPr rtl="1"/);
  assert.match(rtl, /lang="ar-SA"/);
  // A content slide's layout has no Subtitle placeholder; its subtitle is the text box it was.
  assert.doesNotMatch(out.layout(4), /type="subTitle"/);
  const [content] = out.subtitles(4);
  assert.doesNotMatch(content, /<p:ph\b/);
  assert.match(content, /txBox="1"/);
  // Import reads every subtitle back, the bound ones included.
  const back = await fromPptx(out.bytes);
  assert.deepEqual(back.slides.map(slide => slide.subtitle), deck.slides.map(slide => slide.subtitle));
  assert.deepEqual(back.slides.map(slide => slide.title), deck.slides.map(slide => slide.title));
}

// The bound subtitle keeps the frame of the line box it was: the default export's one-line subtitle is where its measured line is.
{
  const out = await exported();
  const [subtitle] = out.subtitles(0), [title] = shapes(out.slide(0)).filter(shape => shape.includes('name="OPF heading slides.0.title line 0"'));
  const [x, y, cx, cy] = offset(subtitle), [, titleY, , titleHeight] = offset(title);
  assert.ok(cx > 0 && cy > 0 && x > 0);
  assert.ok(y > titleY + titleHeight, 'below the title');
}
console.log('fr-13-subtitle-placeholder: cover, two-line, right-to-left and section subtitles bound to subTitle; a content slide unchanged');
