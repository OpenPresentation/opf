// Keynote review of 0.36 (opf#1493): each wrapped line of a text block, a heading or a caption is its own text box. 0.36.0 kept the
// whitespace that hangs at the soft wrap in the line's run and shifted the line's box by the width of that whitespace, because PowerPoint
// counts a trailing space when it aligns a paragraph. Keynote does not count it, so right-aligned and centered lines overhang by a space
// there. A left-to-right line is now written without the whitespace (it belongs to the line break, not to the line), in the unshifted box;
// PowerPoint measured the same ink edges (2026-11-25). The tag of the line keeps the whitespace as its soft boundary's separator, so import
// joins the lines as they were authored. Every line of a right-to-left deck is exported exactly as before (pinned below by hashes of the
// 0.36.0 export of the same deck); a line with Hebrew or Arabic phrases in a left-to-right deck is written like any other since opf#1672.
import {bare} from './helpers/bare-theme.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {unzipSync, strFromU8} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const decoder = new TextDecoder();
const TEXT = 'The northern hubs cut the average wait at the gates from 31 to 24 minutes in the pilot, and the same scheduling rules can be rolled out to the four remaining terminals before the January peak without new hardware.';
const TITLE = 'Every line of this long title ends flush on the right edge, whichever way the title is aligned on its slide';
const HYPHENS = 'A state-of-the-art, long-term, cross-border, well-known, ever-changing, high-level, so-called, first-class, three-quarter, up-to-date, one-on-one, run-of-the-mill and made-to-order plan for the north-east terminals.';
const NO_BREAK = 'The gate\u00a0staff read the forecast at five and again at nine in the pilot, and the same scheduling rules can be rolled out to the four remaining terminals before\u00a0the January peak without\u00a0new hardware.';
const slide = (title, text, alignment, extra = {}) => ({title, blocks: [{text}], design: {title: { align: alignment }, align: alignment}, ...extra});
const deck = {language: 'en-US', slides: [
  slide('Left-aligned body', TEXT, 'start'),
  slide('Right-aligned body', TEXT, 'end'),
  slide('Centered body', TEXT, 'center'),
  slide(TITLE, TEXT, 'end'),
  slide(TITLE, TEXT, 'center'),
  slide('A hard line break', `${TEXT}\n${TEXT.split(' ').reverse().join(' ')}`, 'end'),
  slide('Lines that end at a hyphen', HYPHENS, 'end'),
  slide('Lines with no-break spaces', NO_BREAK, 'center'),
  {title: 'A bulleted list', blocks: [{list: [TEXT, 'A second entry that is long enough to wrap onto a second line of its own in the list']}], design: {align: 'end'}},
  {title: 'A caption under a picture', image: {src: './assets/terminal.png', alt: 'Drawing of a container terminal'}, caption: {text: 'The North terminal at dusk in the sixth pilot week: the orange gate building on the left is where the dock scheduler forecast is shown to the gate staff, and the gray warehouse on the right holds the handheld screens.', position: 'below', align: 'center'}},
  {title: 'Emphasis across a wrap', blocks: [{text: [{text: 'The northern hubs cut the average wait '}, {text: 'at the gates from 31 to 24 minutes in the pilot, and the same scheduling rules', bold: true}, {text: ' can be rolled out to the four remaining terminals before the January peak without new hardware.'}]}], design: {align: 'end'}},
]};
const diagnostics = [];
const bytes = await toPptx(bare(deck), {onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
const parts = unzipSync(bytes);
assert.deepEqual(diagnostics.filter(diagnostic => /native-latin-slot-unavailable|provenance/.test(diagnostic.code)), [], 'no line loses its font slots or its provenance');

// The native lines of slide n, by shape name: their text, box and alignment.
function lines(n) {
  const xml = strFromU8(parts[`ppt/slides/slide${n}.xml`]);
  return [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => ({
    name: /name="([^"]*)"/.exec(shape)?.[1] ?? '', text: [...shape.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(match => match[1]).join(''),
    off: /<a:off x="(-?\d+)" y="(-?\d+)"\/>/.exec(shape)?.slice(1).map(Number), ext: /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(shape)?.slice(1).map(Number),
    align: /<a:pPr[^>]* algn="(\w+)"/.exec(shape)?.[1] ?? 'l'})).filter(shape => /^OPF (text|heading|caption) .* line \d+$/.test(shape.name));
}
const groups = n => Object.groupBy(lines(n), shape => shape.name.replace(/ line \d+$/, ''));

// 1. No wrapped line of a text block, a heading or a caption ends in whitespace, and the lines of a group share one box (none is shifted).
const wrapped = [1, 2, 3, 4, 5, 6, 7, 8, 10];
let checked = 0;
for (const n of wrapped) {
  for (const [group, members] of Object.entries(groups(n))) {
    if (members.length < 2) continue;
    for (const [index, line] of members.entries()) {
      assert.ok(!/\s$/u.test(line.text.replace(/&#160;|&nbsp;| /g, 'x')), `slide ${n}, ${group} line ${index}: written without its trailing whitespace ("${line.text.slice(-12)}")`);
      assert.deepEqual([line.off[0], line.ext], [members[0].off[0], members[0].ext], `slide ${n}, ${group} line ${index}: the box is not shifted`);
      checked++;
    }
  }
}
assert.ok(checked >= 40, `the deck wraps many lines (${checked})`);
// The right-aligned body, the centered body and the left-aligned body keep one x for every line (the unshifted box).
for (const n of [1, 2, 3]) assert.equal(new Set(lines(n).filter(line => /text/.test(line.name)).map(line => line.off[0])).size, 1, `slide ${n}: one left edge`);

// 2. The tags keep the whitespace: a soft boundary's separator is the whitespace the line was written without.
const tagsOf = () => Object.entries(parts).filter(([name]) => name.startsWith('ppt/tags/')).flatMap(([, bytes]) => [...strFromU8(bytes).matchAll(/<p:tag name="OPF_(?:TEXT|HEADING|CAPTION)_V1" val="([0-9A-F]+)"/g)]
  .map(match => JSON.parse(decoder.decode(Uint8Array.from(match[1].match(/../g).map(pair => parseInt(pair, 16)))))));
const tags = tagsOf();
const soft = tags.filter(tag => tag.boundary === 'soft');
assert.ok(soft.length >= 30, `soft boundaries are tagged (${soft.length})`);
assert.ok(soft.every(tag => /^[ ]+$/.test(tag.separator)), 'a soft boundary of a line written without its whitespace records it (a space)');
assert.ok(tags.filter(tag => tag.boundary === 'end').every(tag => (tag.separator ?? '') === ''), 'the last line of a paragraph has no separator');

// 3. Import joins the lines again: every authored text comes back exactly, whatever the alignment.
const importDiagnostics = [];
const imported = await fromPptx(bytes, {onDiagnostic: diagnostic => importDiagnostics.push(diagnostic)});
assert.deepEqual(importDiagnostics.filter(diagnostic => /reflow|invalid-.*provenance/.test(diagnostic.code)), [], 'every line group is read as an unchanged export');
const textOf = value => typeof value === 'string' ? value : Array.isArray(value) ? value.map(run => typeof run === 'string' ? run : run.text).join('') : value;
assert.equal(imported.slides.length, deck.slides.length);
deck.slides.forEach((authored, index) => {
  const back = imported.slides[index];
  assert.equal(textOf(back.title), authored.title, `slide ${index + 1}: the title is rejoined with a single space between lines`);
  if (authored.blocks?.[0]?.text !== undefined) assert.equal(textOf(back.blocks?.[0]?.text), textOf(authored.blocks[0].text), `slide ${index + 1} (${authored.title}): the paragraph is exactly the authored text`);
  if (authored.caption) assert.equal(textOf(back.caption?.text), authored.caption.text, 'the caption is exactly the authored text');
});
// A list keeps its own form (its lines are not written without their whitespace) and round-trips.
assert.deepEqual(imported.slides[8].blocks[0].list.map(textOf), deck.slides[8].blocks[0].list);
// The emphasis that crosses a wrap is one run again, not split at the whitespace.
assert.deepEqual(imported.slides[10].blocks[0].text, deck.slides[10].blocks[0].text, 'the bold run is one run with its whitespace');
// The hyphen case wraps (more than one line) and imports exactly; no line is left with trailing whitespace.
assert.ok(lines(7).length >= 3, 'the hyphenated paragraph wraps');
assert.ok(lines(7).every(line => !/\s$/.test(line.text)));

// 4. Right-to-left lines are exported exactly as 0.36.0 exported them
// (hashes of every slide part and of all the tag parts of the 0.36.0 export of this deck: Arabic and Hebrew paragraphs, headings and a
// caption, start-aligned, centered and end-aligned, and a left-to-right paragraph that holds Hebrew and Arabic phrases).
// DD-07b re-pinned every digest to the measured export: the deck names no theme, so it draws on the engine defaults, studio's now (Figtree
// and studio's scheme in every part, and the message slide's surface). With the former Aptos scheme named inline, six of the seven slide
// parts equal their 0.36.0 digests; the seventh is the message slide, whose surface follows the default theme.
const rtlDeck = JSON.parse(fs.readFileSync(new URL('./fixtures/flush-lines-rtl.opf.json', import.meta.url), 'utf8'));
const rtlParts = unzipSync(await toPptx(bare(rtlDeck)));
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16);
// Title keys re-pinned slides 6 and 7 and the tags (opf#1690, 2026-12-16, the standing 0.38.0 reseal yes, lead, vetoable by the owner). FR-19
// (f544e9535, carried by opf#1690) sizes a title written with fixed line breaks to its lines: each of these two-line 40.5 pt titles keeps its
// position, lines and size, and its box is one first-line ascent shorter (cy 1,759,077 to 1,244,727 EMU; top-anchored, no wrap, so no glyph
// moves). Compared part by part with the export of origin/main a743b20b7: only slide6.xml and slide7.xml (that a:ext cy), and four tags differ,
// opfHeading9 and opfHeading10 in their sig and opfSlide6 and opfSlide7 in their native structure hash; previous '8bd60313c7ce2af3',
// '5e6a86dee9a9e6d6' and tags '34ef614681c71eb0'.
// opf#1873 re-pinned slides 1 to 5: their English lines (the headings, and one body line of slides 1, 2 and 5) are written lang="en-US" beside
// the deck's language (altLang), because PowerPoint drew them from right to left. Nothing else differs, and the tags are the same bytes.
// opf#1672 re-pinned slides 6 and 7, the mixed paragraphs of the left-to-right deck: each states rtl="0", each Hebrew or Arabic phrase is a run
// of its own language, and the lines leave out the space at their soft wrap and stand in the unshifted box. In PowerPoint every line has the
// preview's word order and lies within 3 px of it at 1920 wide (2026-12-23). Eight tags moved with them (the separators of six lines and the
// two slide records); every other part is the same bytes. Previous '54f415ef1054cb7c', '05dcca8e4e017450' and tags '7d2629ab40e1645a'.
// opf#1672 re-pinned slides 6 and 7 once more: a line that starts with a Hebrew or Arabic phrase and goes on after it begins with a left-to-right mark (U+200E),
// without which Keynote turned the line around. Neither app shows the mark or moves a line (2026-12-24); every other part is the same
// bytes. Previous '2b8f144ec4cac3d0', '85501d959661ab0a'.
// OPF 0.39 re-pinned slides 2 and 3 and the tags: a list's `items` is `list`, so their line shapes are named slides.N.list. With the name put
// back the two slides are the same bytes. Previous '07cbb282c1fabbda', '8197247f4ad50a7c' and tags '8dc70d0d8150de50'.
// The colors that follow PowerPoint's background styles (color-map-follow.mjs, 2026-12-28) re-pinned every slide and the tags: grays, rules and tints are theme colors with
// transforms, a slide leaves a background that repeats the deck's to the master, and a metric's value is in the text color. As opened they draw the
// same colors, but for that value (92 example decks compared color by color and in PowerPoint with the previous export).
// The left-to-right slides 6 and 7 of this deck, which opens right-to-left, state rtl="0" on every paragraph (test/ltr-slide-after-rtl.mjs).
// Without that step the export gives the previous hashes: '1656082cd06ee17e', '69d273460428a27b'.
// opf#1960: the default theme draws cards and bullets of its own now, so the deck is exported in a bare theme. The export before that change
// gives the same hashes for it; only slide 6 (its surface is the default theme's) and the tags (the theme's name) differ from the deck
// without one. Previous '708da9b9e9819b72' and tags 'c02eb76a23dcd3d4'.
// opf#1317 re-pinned every slide and the tags: the end-of-paragraph mark of a heading's line names the heading face; no other byte of a slide
// differs, and the tags of slides 6 and 7 hold the hash of their slide's structure. Previous 'a7a178c303cafe4e' to '012d53534b293e15' and tags 'f86323426364fa42'.
const SLIDES = ['22b87b11f53d68ed', '82fc258dc267f828', '65f2c43d99000b72', '114c7e1a6c8d64c1', '6d9bf6e69c50fc04', '0ea1bf509379445c', '01a9eaeb86125ce5'];
SLIDES.forEach((expected, index) => assert.equal(hash(rtlParts[`ppt/slides/slide${index + 1}.xml`]), expected, `slide ${index + 1} of the right-to-left deck is unchanged from 0.36.0 (as re-pinned in DD-07b)`));
const tagNames = Object.keys(rtlParts).filter(name => name.startsWith('ppt/tags/')).sort();
const all = crypto.createHash('sha256');
for (const name of tagNames) { all.update(name); all.update(rtlParts[name]); }
assert.equal(tagNames.length, 40);
// FR-17 re-pinned the tags (2026-12-16): the document and slide tags store the record's current key form, so opfSlide4 to opfSlide7 write design.align where they wrote design.contentAlignment (compared tag by tag with the export of origin/main bf894c8a7: 40 tags, only those four differ, each only in that key, 22 bytes shorter); previous '77327cc093adfb30'.
assert.equal(all.digest('hex').slice(0, 16), '3df385172edf4db9', 'the tags of the right-to-left deck are unchanged from 0.36.0 (as re-pinned in DD-07b), except the key rename of FR-17 (contentAlignment to align) the title boxes of FR-19 and the mixed lines of opf#1672 (slides 6 and 7)');
// Their import is unchanged as well: the lines rejoin with their whitespace in the runs.
const rtlBack = await fromPptx(await toPptx(bare(rtlDeck)));
rtlDeck.slides.forEach((authored, index) => { if (authored.blocks?.[0]?.text) assert.equal(textOf(rtlBack.slides[index].blocks[0].text), authored.blocks[0].text, `right-to-left slide ${index + 1} imports as authored`); });
console.log(`Keynote flush lines: ${checked} left-to-right lines written without their trailing whitespace in unshifted boxes; ${soft.length} soft boundaries keep it in their tags; every paragraph imports as authored; the right-to-left deck's ${SLIDES.length} slides and tags are unchanged from 0.36.0.`);
