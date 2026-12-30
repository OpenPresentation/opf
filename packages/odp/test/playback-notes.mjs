// What the people around a deck use: clicks (`reveal`), `comments`, `locked` and equations, as LibreOffice's own features and back.
import assert from 'node:assert/strict';
import { parseXml } from '@rgrove/parse-xml';
import { gallery } from '@openpresentation/gallery';
import { validate } from '@openpresentation/opf';
import { mathToMathML, mathToText, parseMath } from '@openpresentation/opf/composition';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { fromOdp, toOdp } from '../src/index.js';
import { readFormula } from '../src/math.js';

const catalogs = [gallery];
async function save(deck, options = {}) {
  const diagnostics = [], fonts = await loadFonts({ pack: 'office', scripts: 'auto', presentation: deck, catalogs });
  const bytes = await toOdp(deck, { fonts, catalogs, onDiagnostic: (item) => diagnostics.push(item), ...options }), files = unzipSync(bytes), content = strFromU8(files['content.xml']);
  for (const name of Object.keys(files)) if (/\.xml$|^ObjectReplacements/.test(name)) parseXml(strFromU8(files[name]));
  return { bytes, files, content, diagnostics, codes: diagnostics.map(({ code }) => code) };
}
async function open(bytes) {
  const diagnostics = [], deck = await fromOdp(bytes, { onDiagnostic: (item) => diagnostics.push(item) });
  assert.ok(validate(deck, { catalogs }).valid);
  return { deck, codes: diagnostics.map(({ code }) => code) };
}
/** The file with its content changed as another program would write it. */
const changed = (files, change) => zipSync({ mimetype: [files.mimetype, { level: 0 }], ...Object.fromEntries(Object.entries(files).filter(([name]) => name !== 'mimetype')), 'content.xml': strToU8(change(strFromU8(files['content.xml']))) });
const count = (text, pattern) => (text.match(pattern) ?? []).length;
const page = (content, number) => content.split('<draw:page ')[number];

// ── Clicks ─────────────────────────────────────────────────────────────────────────────────────────────
const chart = { type: 'column', data: { columns: ['Quarter', 'North', 'South'], rows: [['Q1', 1, 2], ['Q2', 3, 4]] } };
const clicks = {
  name: 'Clicks',
  slides: [
    { title: 'Points', list: ['One', { text: 'under one', level: 1 }, 'Two'], reveal: 'items' },
    { title: 'Blocks', reveal: { by: 'blocks', effect: 'wipe' }, blocks: [{ list: ['a', 'b'] }, { table: { columns: ['A', 'B'], rows: [['1', '2']] } }] },
    { title: 'Parts of a chart', chart, reveal: 'series' },
    { title: 'By itself', list: ['One', 'Two', 'Three'], reveal: { by: 'items', effect: 'appear' }, design: { advance: { on: 'click-or-time', after: 8 } } },
    { title: 'All at once', list: ['One', 'Two'] },
  ],
};
{
  const { bytes, content, diagnostics, files } = await save(clicks);
  assert.deepEqual(diagnostics.map(({ code, path }) => [code, path]), [['chart-drawn-as-shapes', 'slides.2.chart']], 'only a chart that arrives in parts is drawn another way');
  assert.equal(count(content, /presentation:node-type="on-click"/g), 6);
  // The points stay one list: their paragraphs wait, not frames of their own.
  const points = page(content, 1), ids = [...points.matchAll(/<text:p [^>]*xml:id="([^"]+)"/g)].map(([, id]) => id);
  assert.equal(ids.length, 3);
  assert.equal(count(points, /<draw:frame /g), 2);
  for (const id of ids) assert.match(points, new RegExp(`<anim:set [^>]*smil:targetElement="${id}" anim:sub-item="text"`));
  assert.equal(count(points, /smil:begin="next"/g), 2, 'a point comes with what is nested under it');
  assert.match(page(content, 2), /ooo-entrance-wipe" presentation:preset-sub-type="from-left"/);
  // A slide that moves on by itself shows its points by itself, evenly spaced.
  assert.deepEqual([...page(content, 4).matchAll(/<anim:par smil:begin="([^"]+)" smil:fill="hold"><anim:par [^>]*after-previous/g)].map(([, begin]) => begin), ['2s', '4s', '6s']);
  assert.doesNotMatch(page(content, 5), /anim:/);
  // Every name an animation calls is an object or a paragraph of the file, once.
  const named = [...content.matchAll(/xml:id="([^"]+)"/g)].map(([, id]) => id);
  assert.equal(new Set(named).size, named.length);
  for (const [, id] of content.matchAll(/smil:targetElement="([^"]+)"/g)) assert.ok(named.includes(id), id);

  const { deck, codes } = await open(bytes);
  assert.equal(deck.slides[0].reveal, 'items');
  assert.deepEqual(deck.slides[1].reveal, { by: 'blocks', effect: 'wipe' });
  assert.deepEqual(deck.slides[3].reveal, { by: 'items', effect: 'appear' });
  assert.equal(deck.slides[4].reveal, undefined);
  assert.deepEqual(codes, ['odp-animation-adapted'], 'the loose parts of a chart have no reveal of their own');

  // Another program's animations: an effect OPF has none of becomes a fade, and a way out is left out.
  const other = await open(changed(files, (xml) => xml.replaceAll('ooo-entrance-wipe', 'ooo-entrance-spiral-in').replace('presentation:preset-class="entrance" presentation:preset-id="ooo-entrance-appear"', 'presentation:preset-class="exit" presentation:preset-id="ooo-exit-fade-out"')));
  assert.equal(other.deck.slides[1].reveal, 'blocks');
  assert.equal(other.codes.filter((code) => code === 'odp-animation-adapted').length, 3);
}
{
  // Kept as a chart with its data, it arrives as a whole.
  const { content, codes } = await save({ name: 'Chart', slides: [clicks.slides[2]] }, { chartMode: 'native' });
  assert.deepEqual(codes, ['odp-reveal-adapted']);
  assert.equal(count(content, /on-click/g), 1);
  assert.match(content, /<draw:g xml:id="([^"]+)" draw:id="\1"><.*<draw:object .*smil:targetElement="\1"/s);
}
{
  const { content } = await save({ name: 'Right to left', language: 'ar-SA', slides: [{ title: 'عنوان', list: ['واحد', 'اثنان'], reveal: { by: 'items', effect: 'wipe' } }] });
  assert.match(content, /from-right/);
  assert.match(content, /smil:subtype="leftToRight" smil:direction="reverse"/);
}

// ── Comments ───────────────────────────────────────────────────────────────────────────────────────────
const commented = {
  name: 'Comments',
  slides: [{ id: 'one', title: 'First', blocks: [{ id: 'claim', list: ['We grew', 'by <half>'] }, { id: 'proof', table: { columns: ['A', 'B'], rows: [['1', '2']] } }] }, { id: 'two', title: 'Second', text: 'Words' }],
  comments: [
    { block: 'proof', author: 'Dana Reyes', email: 'dana@example.com', created: '2026-12-21T09:00:00Z', text: 'Where from?\nPlease add it.', resolved: true, replies: [{ author: 'Sam', created: '2026-12-21T10:30:00Z', text: 'Page 4' }, { author: 'Dana Reyes', text: 'Thanks & bye' }] },
    { block: 'claim', author: 'Sam', text: 'Is it "half"?' },
    { slide: 'two', author: 'Dana Reyes', text: 'Shorter' },
    { author: 'Sam', text: 'Good deck' },
  ],
};
{
  const without = await save(commented);
  assert.doesNotMatch(without.content, /annotation/);
  assert.deepEqual(without.diagnostics.map(({ code, count: left }) => [code, left]), [['comments-omitted', 4]]);
  assert.deepEqual((await save({ ...commented, comments: undefined })).codes, []);

  const { bytes, content, codes, files } = await save(commented, { comments: true });
  assert.deepEqual(codes, []);
  assert.equal(count(content, /<office:annotation /g), 6);
  assert.match(content, /<dc:creator>Dana Reyes<\/dc:creator><dc:date>2026-12-21T09:00:00<\/dc:date><meta:creator-initials>DR<\/meta:creator-initials><text:p>Where from\?<\/text:p><text:p>Please add it\.<\/text:p><text:p>\[Resolved\]<\/text:p>/);
  assert.doesNotMatch(content, /dana@example\.com/, 'OpenDocument has no place for an address');
  const expected = [
    { block: 'table', author: 'Dana Reyes', created: '2026-12-21T09:00:00Z', text: 'Where from?\nPlease add it.', replies: [{ author: 'Sam', created: '2026-12-21T10:30:00Z', text: 'Page 4' }, { author: 'Dana Reyes', text: 'Thanks & bye' }], resolved: true },
    { block: 'list', author: 'Sam', text: 'Is it "half"?' }, { slide: 1, author: 'Sam', text: 'Good deck' }, { slide: 2, author: 'Dana Reyes', text: 'Shorter' },
  ];
  // As it is, and as LibreOffice saves it: with a prefix of its own and without what it has no place for.
  for (const file of [bytes, changed(files, (xml) => xml.replaceAll('office:annotation', 'officeooo:annotation').replace('<office:document-content ', '<office:document-content xmlns:officeooo="http://openoffice.org/2009/office" ').replace(/ (?:office:name|loext:resolved|loext:parent-name)="[^"]*"/g, ''))]) {
    const { deck } = await open(file), where = ({ block, slide, ...rest }) => ({ ...(block ? { block: deck.slides.flatMap(({ blocks }) => blocks).find(({ id }) => id === block).type } : { slide: deck.slides.findIndex(({ id }) => id === slide) + 1 }), ...rest });
    assert.deepEqual(deck.comments.map(where), expected);
  }
  await assert.rejects(toOdp(commented, { comments: 'yes' }), { code: 'invalid-options' });
}

// ── Locks ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const slides = [{ title: 'Slide', text: 'Words', locked: true }, { title: 'Block', blocks: [{ list: ['a'], locked: 'design' }, { table: { columns: ['A', 'B'], rows: [['1', '2']] } }] }, { title: 'Open', text: 'Words' }];
  const { bytes, content, files } = await save({ name: 'Locks', slides });
  assert.deepEqual([...new Set([...content.matchAll(/style:protect="([^"]+)"/g)].map(([, words]) => words))].sort(), ['content position size', 'position size']);
  const { deck } = await open(bytes);
  assert.deepEqual(deck.slides.map(({ locked, blocks }) => [locked, blocks.filter((block) => block.locked).map((block) => [block.type, block.locked])]), [[true, []], [undefined, [['list', 'design']]], [undefined, []]]);
  // LibreOffice keeps the place and the size.
  assert.equal((await open(changed(files, (xml) => xml.replaceAll('"content position size"', '"position size"')))).deck.slides[0].locked, 'design');
  const whole = await open((await save({ name: 'Locked', locked: true, slides })).bytes);
  assert.equal(whole.deck.locked, undefined, 'one block says otherwise');
  const all = await open((await save({ name: 'Locked', locked: 'design', slides: [slides[2], slides[2]] })).bytes);
  assert.deepEqual([all.deck.locked, all.deck.slides.map(({ locked }) => locked)], ['design', [undefined, undefined]]);
  assert.doesNotMatch((await save({ name: 'Open', slides: [slides[2]] })).content, /protect/);
}

// ── Equations ──────────────────────────────────────────────────────────────────────────────────────────
{
  const saved = await save({ name: 'Math', slides: [{ title: 'Alone', math: '\\frac{1}{c}' }, { title: 'In a line', text: ['At a loss of ', { math: 'c = 0.02' }, ', or ', { math: 'c^2' }, ' a month.'] }, { title: ['How ', { math: 'E = mc^2' }, ' works'], text: 'Words' }] });
  assert.equal(count(saved.content, /<draw:object xlink:href="\.\/Object \d"[^>]*\/><draw:image xlink:href="\.\/ObjectReplacements\/Object \d"/g), 4);
  const manifest = strFromU8(saved.files['META-INF/manifest.xml']);
  assert.equal(count(manifest, /application\/vnd\.oasis\.opendocument\.formula/g), 4);
  assert.match(strFromU8(saved.files['Object 1/content.xml']), /^<\?xml[^>]*>\s*<math xmlns="http:\/\/www\.w3\.org\/1998\/Math\/MathML" display="block"><semantics>.*<mfrac>.*<annotation encoding="application\/x-tex">\\frac\{1\}\{c\}<\/annotation>/s);
  // LibreOffice fills only closed outlines.
  for (const [, d] of strFromU8(saved.files['ObjectReplacements/Object 1']).matchAll(/ d="([^"]+)"/g)) assert.equal(count(d, /M/gi), count(d, /Z/gi));
  assert.match(saved.content, /<svg:title>1\/c<\/svg:title>/, 'an equation has its words for a screen reader');
  assert.doesNotMatch(saved.content, /[\ufffc\u{108000}-\u{10fffd}]/u);

  const { deck } = await open(saved.bytes), bare = (value) => value.map((run) => run.math ? { math: run.math } : run.text);
  assert.equal(deck.slides[0].blocks[0].math, '\\frac{1}{c}');
  assert.deepEqual(bare(deck.slides[1].blocks[0].text), ['At a loss of ', { math: 'c = 0.02' }, ', or ', { math: 'c^2' }, ' a month.']);
  assert.deepEqual(bare(deck.slides[2].title), ['How ', { math: 'E = mc^2' }, ' works']);

  // An equation edited in LibreOffice comes without its LaTeX: it is read from the MathML.
  for (const tex of ['x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', '\\sum_{i=1}^{n} x_i^2', '\\int_0^\\infty e^{-x^2} dx', '\\lim_{x \\to 0} \\sin x', '\\hat{x} + \\vec{v}', '\\sqrt[3]{x}', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', '\\alpha \\leq \\beta', '\\text{rate} = 5\\%', '\\left( \\frac{a}{b} \\right)^2', '\\mathbf{A} \\mathbb{R}', '\\binom{n}{k}', '\\overline{AB}', 'f(x) = \\begin{cases} 1 & x > 0 \\\\ 0 & x \\leq 0 \\end{cases}']) {
    const words = (source) => mathToText(parseMath(source).node).replace(/\s+/g, ''), read = readFormula(parseXml(mathToMathML(parseMath(tex).node)).root);
    assert.equal(words(read.tex), words(tex), `${tex} is read as ${read.tex}`);
  }
  const star = '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><semantics><mrow><mi>a</mi><mo stretchy="false">=</mo><mfenced open="(" close=")"><mrow><mi>b</mi><mo stretchy="false">⋅</mo><mn>2</mn></mrow></mfenced></mrow><annotation encoding="StarMath 5.0">a = (b cdot 2)</annotation></semantics></math>';
  assert.equal(mathToText(parseMath(readFormula(parseXml(star).root).tex).node), 'a = (b⋅2)');
  assert.equal(readFormula(parseXml('<office:document-content xmlns:office="x"/>').root), undefined);
}

console.log('odp-playback-notes: ok');
