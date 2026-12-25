// Reading a PowerPoint file takes time in proportion to its size. Each of these small packages used to take from seconds to hours.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {OPFPptxError, fromPptx, inventoryTypefaces, toPptx} from '../dist/index.js';
import {readInputZip} from '../dist/input-safety.js';
import {prepareSvg} from '../dist/svg-image.js';

const SLIDE = 'ppt/slides/slide1.xml';
const parts = unzipSync(await toPptx({name: 'Large inputs', slides: [{title: 'Hello', bullets: ['one', 'two']}]}));
const edited = edit => zipSync({...parts, [SLIDE]: strToU8(edit(strFromU8(parts[SLIDE])))}, {level: 1});
const beforeEnd = value => xml => xml.replace('</p:sld>', () => `${value}</p:sld>`);
const quick = async (label, run, limit = 3000) => {
  const start = performance.now(), result = await run(), took = performance.now() - start;
  assert.ok(took < limit, `${label} took ${Math.round(took)} ms`);
  return result;
};
const plain = await fromPptx(edited(xml => xml));

// Markup that never ends is refused in one pass.
for (const open of ['<!--', '<![CDATA[', '<?a ', '<a "', "<a b='", '<a '])
  await quick(open, () => assert.rejects(() => fromPptx(edited(beforeEnd(open.repeat(20000)))), error => error instanceof OPFPptxError && error.code === 'invalid-pptx'));
// Start tags inside a comment, a CDATA section or a quoted value are no tags, and are not searched as if they were.
for (const tag of ['<p:sp>', '<a:p>', '<p:pic>'])
  for (const [open, close] of [['<!-- ', ' -->'], ['<x><![CDATA[', ']]></x>'], ["<x y='", "'/>"]]) {
    const file = edited(beforeEnd(open + tag.repeat(20000) + close));
    assert.deepEqual((await quick(`${tag} in ${open}`, () => fromPptx(file))).slides, plain.slides);
  }
quick('inventoryTypefaces', () => inventoryTypefaces(unzipSync(edited(beforeEnd(`<!-- ${'<a:latin '.repeat(20000)} -->`)))));
// Very many elements of one name.
await quick('many elements', () => fromPptx(edited(beforeEnd('<x/>'.repeat(40000)))));
// A paragraph level past the nine PowerPoint has reads as the ninth.
const level = value => edited(xml => xml.replace(/<a:pPr\b(?![^>]*\blvl=)/g, `<a:pPr lvl="${value}"`));
assert.deepEqual((await quick('lvl', () => fromPptx(level(999999999)))).slides, (await fromPptx(level(8))).slides);

// What the reader keeps of such a part: the same text, with every `<` that starts no tag escaped or dropped. Other parts keep their bytes.
const read = xml => strFromU8(readInputZip(zipSync({'a.xml': strToU8(xml)}))['a.xml']);
assert.equal(read('<a>1<!-- <b> -->2<![CDATA[<c> & d]]><e f="<g>"/></a>'), '<a>12&lt;c&gt; &amp; d<e f="&lt;g>"/></a>');
// A `<` before a comment or CDATA section stays text: it forms no new tag with what comes after.
assert.equal(read('<a><<!-- < -->b></a>'), '<a>&lt;b></a>');
assert.equal(read('<a><<![CDATA[b <]]>></a>'), '<a>&lt;b &lt;></a>');
for (const same of ['<a><!-- note --><![CDATA[x & y]]><?p q?><b c=">"/></a>', '<a>é</a>']) assert.equal(read(same), same);

// SVG pictures: references, declarations and spaces that never close are read once.
const svg = (inside, before = '') => strToU8(`${before}<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9">${inside}</svg>`);
const MANY = 50000;
for (const [label, bytes] of [
  ['url(', svg(`<style>${'url('.repeat(MANY)}</style>`)], ['url(" in an attribute', svg(`<g style='${'url("'.repeat(MANY)}'/>`)],
  ['url( before a space', svg(`<style>${'url('.repeat(MANY)} x</style>`)], ['spaces in url(', svg(`<g fill="url(${' '.repeat(MANY * 2)}x"/>`)],
  ['@import before a block', svg(`<style>${'@import '.repeat(MANY)}{</style>`)], ['entities', svg('', `<!DOCTYPE svg [${'<!ENTITY '.repeat(MANY)}]>`)],
  ['spaces in a DOCTYPE', svg('', `<!DOCTYPE${' '.repeat(MANY * 2)}`)],
]) await quick(label, () => prepareSvg(bytes));
const cleaned = inside => /<style>(.*)<\/style>/.exec(prepareSvg(svg(`<style>${inside}</style>`)).text)[1];
for (const [css, expected] of [['a{fill:url(#b)}', 'a{fill:url(#b)}'], ['a{fill:url( "http://x/y" )}', 'a{fill:none}'], ['a{fill:URL(http://x)}b{fill:url(#c)}', 'a{fill:none}b{fill:url(#c)}'],
  ["a{fill:url('data:image/png;base64,AA')}", "a{fill:url('data:image/png;base64,AA')}"], ['url(url(x)', 'none'], ['url("a" b url(c)', 'url("a" b none'], ['@import "x";a{}', 'a{}'], ['@import x{}', '@import x{}']])
  assert.equal(cleaned(css), expected, css);
console.log('Large inputs: read in one pass.');
