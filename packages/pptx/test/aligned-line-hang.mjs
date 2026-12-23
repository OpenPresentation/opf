// The whitespace that ends a soft-wrapped line hangs at the wrap (core's TextLineSource.hang). PowerPoint counts the whitespace at the end
// of a paragraph in its alignment, so a measured line (one paragraph, no wrap) that keeps its space is written that much further toward
// its end edge (half of it when centered): its glyphs then end on the box edge, as the preview draws them. A heading of fixed lines does
// it with each paragraph's margin. The text of every line is unchanged, and the deck reads back as authored.
import assert from 'node:assert/strict';
import {strFromU8, unzipSync} from 'fflate';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {resolvePresentation} from '@openpresentation/opf-render';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';
import {gallery} from '@openpresentation/gallery';

const fonts = await loadFonts();
const base = {seed: 1, timestamp: '2026-11-24T00:00:00Z', zipDate: '2026-11-24T00:00:00Z', fonts};
const heading = 'Scale the pilot to four teams in January.';
const body = 'A paragraph of body text that is long enough to wrap onto a second and a third line inside its text box, so that every wrapped line ends in a space that hangs at the wrap.';
const deck = {design: {fontScheme: 'roboto'}, slides: [
  {layout: 'statement', title: heading, design: {title: { align: 'end' }}},
  {layout: 'statement', title: heading, design: {title: { align: 'center' }}},
  {title: 'Right-aligned body', design: {title: { align: 'end' }, align: 'end'}, blocks: [{text: body}]},
  {title: 'Centered body', design: {title: { align: 'center' }, align: 'center'}, blocks: [{text: body}]},
  {title: 'Start-aligned body', blocks: [{text: body}]},
]};
const EMU = 9525;
const shapes = xml => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape);
const named = (xml, name) => shapes(xml).find(shape => shape.includes(`name="${name}"`));
const frame = shape => { const [, x, , cx] = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/.exec(shape).map(Number); return {x: x / EMU, width: cx / EMU}; };
const texts = shape => [...shape.matchAll(/<a:p>[\s\S]*?<\/a:p>/g)].map(([p]) => [...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(match => match[1]).join(''));
const margins = (shape, name) => [...shape.matchAll(/<a:pPr\b[^>]*>/g)].map(([pPr]) => Number(new RegExp(`\\b${name}="(-?\\d+)"`).exec(pPr)?.[1] ?? 0) / EMU);
const near = (a, b, message, tolerance = .02) => assert.ok(Math.abs(a - b) <= tolerance, `${message}: ${a} against ${b}`);

await fonts.ensure(deck);
const bound = resolvePresentation(deck, {fonts, catalogs: [gallery]}).slides;
const fit = (slide, path) => bound[slide].geometry.items.find(item => item.path === path);
const bytes = new Uint8Array(await toPptx(deck, base)), entries = unzipSync(bytes);
const slide = index => strFromU8(entries[`ppt/slides/slide${index + 1}.xml`]);
let cases = 0;

// Body text, one line box per line: the box of a line that ends in a hanging space is moved by it (end) or half of it (center).
for (const [index, factor] of [[2, 1], [3, .5], [4, 0]]) {
  const item = fit(index, `slides.${index}.blocks.0.text`), placed = item.text.placement.lines;
  assert.ok(placed.length >= 3);
  assert.ok(placed.slice(0, -1).every(line => line.hang > 0), 'every wrapped line ends in a hanging space');
  for (const [line, place] of placed.entries()) {
    const shape = named(slide(index), `OPF text slides.${index}.blocks.0.text line ${line}`), box = frame(shape);
    // opf#1493: a left-to-right line is written without the whitespace that hangs at its soft wrap (the whitespace belongs to the line
    // break; PowerPoint counts a trailing space in its alignment and Keynote does not), so its box is not shifted.
    assert.equal(texts(shape)[0], item.text.lines[line].replace(/\s+$/u, ''), 'the line is written without its hanging space');
    near(box.width, item.box.width, 'the box keeps its width');
    // The paragraph is its glyphs: they end (or are centered) on the box's own anchor, as the preview draws them.
    // (A start-aligned line starts where core placed it, its ink inside the box, as before.)
    if (factor) near(box.x + box.width * factor, item.box.x + item.box.width * factor, 'the glyphs are on the edge', .5);
    near(box.x + box.width * factor, place.x + (place.width - (place.hang ?? 0)) * factor, 'the paragraph is anchored where core placed the glyphs');
  }
  cases++;
}

// A heading of fixed lines (one Title shape, one paragraph per line): the shape reaches the hang past the edge and every other line's
// paragraph is that much in from it (marR when end-aligned; marL and marR when centered).
for (const [index, factor] of [[0, 1], [1, .5]]) {
  const item = fit(index, `slides.${index}.title`), [first, second] = item.text.placement.lines;
  assert.ok(first.hang > 10 && !second.hang);
  const shape = named(slide(index), `OPF heading slides.${index}.title line 0`), box = frame(shape);
  // opf#1493: the first paragraph is written without the space that hangs at its wrap (the tag keeps it as `trailing`), so no paragraph
  // needs a margin for it: every paragraph is its glyphs.
  assert.deepEqual(texts(shape), ['Scale the pilot to four', 'teams in January.']);
  if (factor === 1) {
    const [end1, end2] = margins(shape, 'marR');
    near(box.x + box.width, first.x + first.width - first.hang, 'the shape ends where the first line does', .5);
    near(end1, 0, 'the first paragraph has no margin', .5);
    near(box.x + box.width - end2, second.x + second.width, 'the second paragraph ends where its line does');
    near(end2, 0, 'no margin for the hang', .5);
  } else {
    const [left1, left2] = margins(shape, 'marL'), [right1, right2] = margins(shape, 'marR');
    near((box.x + left1 + box.x + box.width - right1) / 2, first.x + (first.width - first.hang) / 2, 'the first paragraph is centered where its line is');
    near((box.x + left2 + box.x + box.width - right2) / 2, second.x + second.width / 2, 'the second paragraph is centered where its line is');
  }
  cases++;
}

// Round trip: the deck reads back as authored, the hanging spaces included once.
{
  const value = await fromPptx(bytes);
  assert.equal(value.slides[0].title, heading);
  assert.equal(value.slides[1].title, heading);
  for (const index of [2, 3, 4]) assert.equal(value.slides[index].text ?? value.slides[index].blocks?.[0]?.text, body);
  // Exported again, the lines are the same, in the same places.
  const again = unzipSync(new Uint8Array(await toPptx(value, base)));
  for (const index of [0, 2]) {
    const before = shapes(slide(index)).map(shape => [frame(shape), texts(shape)]), after = shapes(strFromU8(again[`ppt/slides/slide${index + 1}.xml`])).map(shape => [frame(shape), texts(shape)]);
    assert.deepEqual(after, before, `slide ${index + 1} exports the same lines again`);
  }
  cases++;
}

// Right to left: the whitespace that hangs at a soft wrap is on the left of the line. A right-aligned paragraph (PowerPoint does not count
// whitespace at the edges of a right-aligned right-to-left line) has its box on the edge, also when the line's space did not fit in the box
// (it was a space short before). PowerPoint counts the whitespace at the left end of a centered or left-aligned one (2026-11-24): its box
// is anchored with the whitespace, half a hang (centered) or a whole hang (left) left of the glyphs' anchor, so the glyphs land where the
// preview draws them. Centered and left-aligned titles whose lines would need right-to-left paragraph margins keep their line boxes.
{
  const hebrew = 'פסקה של טקסט גוף שהיא ארוכה מספיק כדי לגלוש לשורה שנייה ושלישית בתוך תיבת הטקסט שלה, כך שכל שורה עוטפת מסתיימת ברווח.';
  const rtlDeck = {language: 'he', design: {fontScheme: 'roboto'}, slides: [
    {title: 'ימין', blocks: [{text: hebrew}]},
    {title: 'מרכז', design: {align: 'center'}, blocks: [{text: hebrew}]},
    {title: 'שמאל', design: {align: 'end'}, blocks: [{text: hebrew}]},
  ]};
  await fonts.ensure(rtlDeck);
  const rtlBound = resolvePresentation(rtlDeck, {fonts, catalogs: [gallery]}).slides;
  const rtlBytes = new Uint8Array(await toPptx(rtlDeck, base)), rtlEntries = unzipSync(rtlBytes);
  for (const [index, factor] of [[0, 1], [1, .5], [2, 0]]) {
    const path = `slides.${index}.blocks.0.text`, item = rtlBound[index].geometry.items.find(entry => entry.path === path), placed = item.text.placement.lines;
    if (!index) assert.ok(item.text.sourceLines.some(line => line.hang && line.width < line.advance - .01), 'a line whose space did not fit (RR-17)');
    const xml = strFromU8(rtlEntries[`ppt/slides/slide${index + 1}.xml`]);
    for (const [line, place] of placed.entries()) {
      const shape = named(xml, `OPF text ${path} line ${line}`), box = frame(shape);
      assert.equal(texts(shape)[0], item.text.lines[line], 'the line keeps its text');
      // The glyphs of every line share one anchor, the whitespace hanging on their left; the paragraph is anchored with the whitespace.
      const hang = place.hang ?? 0, glyphs = place.x + hang + (place.width - hang) * factor;
      near(box.x + box.width * factor, glyphs + hang * (factor - 1), 'the paragraph is anchored with its whitespace on the left');
      if (factor < 1 && line < placed.length - 1) assert.ok(hang > 10, 'a wrapped line hangs a space');
      near(glyphs, placed.at(-1).x + placed.at(-1).width * factor, 'glyphs aligned', .5);
      if (factor === 1) near(box.x + box.width, item.box.x + item.box.width, 'a right-aligned line box ends on the edge', .5);
    }
  }
  const value = await fromPptx(rtlBytes);
  for (const index of [0, 1, 2]) assert.equal(value.slides[index].text ?? value.slides[index].blocks?.[0]?.text, hebrew, 'reads back as authored');
  cases++;
}

// The side PowerPoint counts the whitespace on follows the line's own text (annotation-export.js paragraphHangShift): Hebrew in a left-to-right deck has it on the
// left as in a right-to-left deck; English in a right-to-left deck has it on the right after a letter and not at all after punctuation.
{
  const hebrew = 'פסקה של טקסט גוף שהיא ארוכה מספיק כדי לגלוש לשורה שנייה ושלישית בתוך תיבת הטקסט שלה, כך שכל שורה עוטפת מסתיימת ברווח.';
  const english = 'An English paragraph in a Hebrew deck, long enough to wrap onto a second and a third line inside its text box.';
  const decks = [
    {language: 'en', design: {fontScheme: 'roboto'}, slides: ['end', 'center', 'start'].map(align => ({title: 'Hebrew', design: {align}, blocks: [{text: hebrew}]}))},
    {language: 'he', design: {fontScheme: 'roboto'}, slides: [{title: 'אנגלית', design: {align: 'end'}, blocks: [{text: english}]}]},
  ];
  for (const [deckIndex, mixed] of decks.entries()) {
    await fonts.ensure(mixed);
    const bound = resolvePresentation(mixed, {fonts, catalogs: [gallery]}).slides, entries = unzipSync(new Uint8Array(await toPptx(mixed, base)));
    for (const [index] of mixed.slides.entries()) {
      const path = `slides.${index}.blocks.0.text`, item = bound[index].geometry.items.find(entry => entry.path === path), fit = item.text;
      const factor = {left: 0, center: .5, right: 1}[fit.placement.lines[0].alignment ?? fit.placement.alignment];
      const xml = strFromU8(entries[`ppt/slides/slide${index + 1}.xml`]);
      for (const [line, place] of fit.placement.lines.entries()) {
        const box = frame(named(xml, `OPF text ${path} line ${line}`)), hang = place.hang ?? 0;
        const coreRtl = fit.directions?.[line] === 'rtl', glyphs = place.x + (coreRtl ? hang : 0) + (place.width - hang) * factor;
        const text = fit.lines[line], shift = !hang ? 0 : !deckIndex ? hang * (factor - 1) : /\p{L}\s+$/u.test(text) ? hang * factor : 0;
        near(box.x + box.width * factor, glyphs + shift, `${deckIndex ? 'English in a Hebrew deck' : 'Hebrew in an English deck'}, line ${line} ${JSON.stringify(text.slice(-3))}`);
      }
    }
  }
  cases++;
}

// A left-to-right line of a right-to-left deck: PowerPoint counts the hanging space on the right after a letter, a digit and a closing
// bracket, and not after other punctuation (measured 2026-11-25, 18 slides: left, center and right, six line endings each).
{
  const {countsSpaceAfterLeftToRightText: counts} = await import('../src/annotation-export.js');
  for (const text of ['with planning ', 'with 2026 ', 'with (planning) ', 'by 40% ', 'with [planning] ']) assert.equal(counts(text), true, JSON.stringify(text));
  for (const text of ['with planning, ', 'with planning. ', 'with "planning" ', 'with planning: ', 'with planning']) assert.equal(counts(text), false, JSON.stringify(text));
  cases++;
}
// opf#1458: a wrapped header or footer of a right-to-left deck. PowerPoint counts the whitespace that ends a right-to-left line at the
// line's left: a left-aligned box starts that much before the glyphs, and a right-aligned one ends at them. Every line is flush.
for (const [language, words] of [
  ['he-IL', 'סקירה רבעונית של הכנסות החברה ושל תוצאות הפעילות בכל אזורי המכירה בישראל ובחוץ לארץ לשנת הכספים הנוכחית כולל תחזית מעודכנת לרבעון'],
  ['ar', 'نظرة عامة ربع سنوية على إيرادات الشركة ونتائج النشاط في جميع مناطق المبيعات في المنطقة وخارجها للسنة المالية الحالية مع توقعات محدثة'],
]) for (const zones of [['start', 'end'], ['center']]) {
  const rtlDeck = {language, design: {fontScheme: 'roboto', footer: Object.fromEntries(zones.map(zone => [zone, {text: zones.length > 1 ? words : `${words} ${words}`}]))}, slides: [{title: words.split(' ')[0]}]};
  const rtlFonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual', scripts: 'auto', presentation: rtlDeck, renderOptions: {catalogs: [gallery]}});
  const parts = resolvePresentation(rtlDeck, {fonts: rtlFonts, catalogs: [gallery]}).slides[0].geometry.furniture.parts;
  const xml = strFromU8(unzipSync(new Uint8Array(await toPptx(rtlDeck, {...base, fonts: rtlFonts})))['ppt/slides/slide1.xml']);
  assert.equal(parts.length, zones.length);
  for (const [index, part] of parts.entries()) {
    const placed = part.fit.placement.lines, factor = {left: 0, center: .5, right: 1}[part.alignment];
    assert.ok(placed.length >= 2 && placed[0].hang > 0, 'the footer wraps and its first line ends in a hanging space');
    for (const [line, place] of placed.entries()) {
      const box = frame(named(xml, `OPF furniture 0 part ${index} line ${line}`));
      near(box.x + box.width * factor + (place.hang ?? 0) * (1 - factor), part.box.x + part.box.width * factor, `${language} ${part.zone} line ${line}: the glyphs are on the zone's edge`, 2);
    }
  }
  cases++;
}

console.log(`aligned line hang (pptx): ${cases} cases`);
