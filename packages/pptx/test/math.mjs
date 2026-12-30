import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';
import {mathRoundTrip} from '../src/math.js';
import {mathRegionSvg} from '../src/preview-region.js';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';

// opf#509: `math` as PowerPoint's own equations with a picture for programs without them, and back.
const FORMULA = 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}';
const deck = {name: 'Math', slides: [
  {title: 'Alone', math: FORMULA},
  {title: ['The rate ', {math: 'c'}], text: ['At a loss of ', {math: 'c = 0.02', color: '#B42318'}, ' a customer stays ', {math: '\\frac{1}{c}', fontSize: 30}, ' months.']},
  {title: 'List', list: ['Plain', ['With ', {math: 'x^2'}], {text: ['Half ', {math: '\\frac{1}{2}'}], description: ['since ', {math: 'a < b'}]}]},
  {title: 'Table', table: {columns: ['Name', 'Value'], rows: [['Sum', [{math: '\\sum_{i=1}^{n} i'}]], ['Price', '$5'], ['Lines', {paragraphs: [{math: 'a^2'}, {text: 'under it', fontSize: 12}]}]]}},
  {title: 'Blocks', blocks: [{math: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'}, {text: 'beside'}]},
  {title: 'None', text: 'Only words'},
]};
const write = async (document, options) => new Uint8Array(await toPptx(document, options));
const read = async bytes => { const diagnostics = []; return {deck: await fromPptx(bytes, {onDiagnostic: item => diagnostics.push(item)}), codes: diagnostics.map(item => item.code)}; };
const part = (parts, index) => strFromU8(parts[`ppt/slides/slide${index + 1}.xml`]);
const PRIVATE = /[\ufffc\u{108000}-\u{10fffd}]/u;
/** Every equation of a value, in order. */
const found = value => value === null || typeof value !== 'object' ? [] : Array.isArray(value) ? value.flatMap(found) : Object.entries(value).flatMap(([key, entry]) => key === 'math' && typeof entry === 'string' ? [entry] : found(entry));

// LaTeX survives PowerPoint's own form.
for (const tex of ['\\frac{a}{b}', '\\sqrt[3]{x}', 'x_i^2', '\\sum_{i=1}^{n}i', '\\int_0^1f(x)', '\\hat{x}', '\\overline{ab}', '\\underbrace{a+b}_{n}', '\\left(\\frac{a}{b}\\right)', '\\binom{n}{k}', '\\mathbb{R}', '\\mathbf{v}', '\\text{if }x>0', '\\sin x', '\\lim_{x\\to 0}x', '\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}', '\\begin{cases}1&\\text{if }x\\\\0&y\\end{cases}', '\\alpha\\le\\Omega']) {
  const once = mathRoundTrip(tex);
  assert.match(once.omml, /<m:oMath\b/, tex);
  assert.ok(once.tex, tex);
  const twice = mathRoundTrip(once.tex);
  assert.equal(twice.tex, once.tex, `${tex}: the LaTeX that comes back is stable`);
  assert.equal(twice.omml, once.omml, `${tex}: and is the same equation`);
}

// PowerPoint centers the columns of a matrix, so `cases` are lines with marks at the start of both parts and a gap between them. They come back
// without the marks and the gap, also when PowerPoint has joined the gap with the words after it.
for (const tex of ['\\begin{cases} x^2 & \\text{if }x\\ge0 \\\\ -x & \\text{otherwise} \\end{cases}', '\\begin{cases} \\frac{a}{b} & \\alpha \\\\ 0 \\end{cases}', '\\begin{cases} \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix} & x \\\\ 0 & \\text{else} \\end{cases}']) {
  const {omml, tex: back} = mathRoundTrip(tex);
  assert.equal(back, tex);
  assert.match(omml, /<m:begChr m:val="\{"\/>[\s\S]*?<m:eqArr>/);
}
{
  const [tex] = ['\\begin{cases} x^2 & \\text{if }x\\ge0 \\\\ -x & \\text{otherwise} \\end{cases}'], all = unzipSync(await write({name: 'Cases', slides: [{title: 'T', math: tex}]})), name = 'ppt/slides/slide1.xml';
  const xml = strFromU8(all[name]), joined = xml.replace(/\u2003<\/m:t><\/m:r><m:r><m:rPr><m:nor\/><\/m:rPr>[\s\S]*?<m:t>/g, '\u2003');
  assert.notEqual(joined, xml);
  assert.deepEqual(found((await fromPptx(zipSync({...all, [name]: strToU8(joined)}))).slides), [tex]);
}

const bytes = await write(deck), parts = unzipSync(bytes);
for (const [name, data] of Object.entries(parts)) if (/\.(xml|rels)$/.test(name)) assert.ok(!PRIVATE.test(strFromU8(data)), `${name} holds no private character`);
// A block stands alone (m:oMathPara), an equation in a line does not; a program without them has a picture.
assert.match(part(parts, 0), /<mc:Choice\b[^>]*Requires="a14"[\s\S]*<m:oMathPara\b[\s\S]*<m:f>[\s\S]*<mc:Fallback\b/);
assert.match(part(parts, 1), /<a14:m\b/);
assert.match(part(parts, 1), /<a14:m\b[^>]*><m:oMath\b/);
assert.ok(Object.keys(parts).some(name => /^ppt\/media\/opf-math-picture-1-\d+\.png$/.test(name)));
assert.doesNotMatch(part(parts, 5), /oMath|a14:m/, 'a slide without an equation is written as before');
// Every picture is related to its slide, and every relationship has its picture.
for (const index of deck.slides.keys()) {
  const ids = [...part(parts, index).matchAll(/r:embed="([^"]+)"/g)].map(match => match[1]), relationships = strFromU8(parts[`ppt/slides/_rels/slide${index + 1}.xml.rels`]);
  for (const id of ids) { const target = new RegExp(`Id="${id}"[^>]*Target="\\.\\./([^"]+)"`).exec(relationships)?.[1]; assert.ok(target && parts[`ppt/${target}`], `slide ${index + 1}: ${id}`); }
}
// An entry of a list is one picture too, with its bullet or number; in a table the equation is there in words.
const fallbacks = index => [...part(parts, index).matchAll(/<mc:Fallback>([\s\S]*?)<\/mc:Fallback>/g)].map(match => match[1]);
assert.equal(fallbacks(2).length, 3);
for (const fallback of fallbacks(2)) assert.match(fallback, /^<p:pic>/);
for (const fallback of fallbacks(3)) assert.doesNotMatch(fallback, /<p:pic>/);
{
  const entry = marker => `<g data-opf-path="slides.0.list">${marker}<g data-opf-path="slides.0.list.0" data-opf-rich-text="true"><g data-opf-segment="math" transform="translate(60 40)"/></g></g>`;
  const cut = marker => mathRegionSvg(`<svg xmlns="http://www.w3.org/2000/svg"><rect id="other"/>${entry(marker)}</svg>`, {x: 20, y: 20, width: 200, height: 40});
  assert.match(cut('<text aria-hidden="true" x="30" y="40">1.</text>'), /viewBox="20 20 200 40">[\s\S]*>1\.<\/text>/, 'the number is in the picture');
  assert.doesNotMatch(cut(''), /other/);
}
// The deck in memory is not touched.
assert.equal(deck.slides[0].math, FORMULA);

// Back: the same deck with OPF's own record, and the equations without it.
// Spaces in LaTeX draw nothing and a text run may come back as an object: compared without either.
const canonical = tex => mathRoundTrip(mathRoundTrip(tex).tex).tex;
const same = value => Array.isArray(value) ? value.map(same) : value === null || typeof value !== 'object' ? value : typeof value.text === 'string' && Object.keys(value).length === 1 ? value.text : Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, key === 'math' && typeof entry === 'string' ? canonical(entry) : same(entry)]));
const kept = await read(bytes);
for (const [index, slide] of deck.slides.entries()) for (const key of ['title', 'math', 'text', 'list', 'table', 'blocks']) assert.deepEqual(same({[key]: kept.deck.slides[index][key]}), same({[key]: slide[key]}), `slide ${index + 1} ${key}`);
for (const options of [{provenance: false}, {provenance: false, bodyText: 'native'}]) {
  const label = JSON.stringify(options), plain = await read(await write(deck, options));
  for (const index of [0, 1, 2, 3, 4, 5]) assert.deepEqual(found(plain.deck.slides[index]).map(canonical).sort(), found(deck.slides[index]).map(canonical).sort(), `${label} slide ${index + 1}`);
  assert.ok(!PRIVATE.test(JSON.stringify(plain.deck)), label);
  assert.ok(!plain.codes.includes('math-equation-flattened'), label);
}

// With a fonts handle that measures more while it writes: a title that wraps is measured after the equations became characters.
const mixed = {name: 'Mixed', slides: [{title: 'A metric computed from the last row of the table, against the row before that one', text: 'Words'}, ...deck.slides]};
assert.ok(/a14:m/.test(part(unzipSync(await write(mixed, {fonts: await loadFonts({pack: 'office', scripts: 'auto', presentation: mixed})})), 2)));

// An equation changed in PowerPoint is what comes back.
const edited = {...parts, 'ppt/slides/slide5.xml': strToU8(part(parts, 4).replace(/<m:t>a<\/m:t>/g, '<m:t>z</m:t>'))};
assert.match(found((await read(zipSync(edited))).deck.slides[4]).join(), /z/);
// opf#2042: Keynote draws a fraction inside a line at full size, over the next line. A file for Keynote asks for more than Keynote knows there, so it
// shows the preview's picture; PowerPoint and the import read the live equation. Other equations stay as they are.
{
  const {loadFonts} = await import('@openpresentation/opf-render/fonts-node');
  const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
  const document = {name: 'Fractions', slides: [{title: 'List', list: [['Half ', {math: '\\frac{1}{2}'}], ['Square ', {math: 'x^2'}], 'Words']}, {title: 'Alone', math: '\\frac{1}{2}'}]};
  const needs = files => [0, 1].map(index => [...part(files, index).matchAll(/<mc:Choice\b([^>]*)>([\s\S]*?)<\/mc:Choice>/g)].map(([, attributes, live]) => [live.includes('<m:f>'), /Requires="([^"]*)"/.exec(attributes)[1]]));
  const plain = await write(document, {fonts}), keynote = await write(document, {fonts, reader: 'keynote'});
  assert.deepEqual(needs(unzipSync(plain)), [[[true, 'a14'], [false, 'a14']], [[true, 'a14']]]);
  assert.deepEqual(needs(unzipSync(keynote)), [[[true, 'a14 cx1'], [false, 'a14']], [[true, 'a14']]]);
  assert.match(part(unzipSync(keynote), 0), /Requires="a14 cx1">(?:(?!<\/mc:AlternateContent>)[\s\S])*<mc:Fallback><p:pic>/, 'with a picture to show');
  assert.deepEqual(found((await read(keynote)).deck.slides), ['\\frac{1}{2}', 'x^2', '\\frac{1}{2}']);
}

console.log('Equations: LaTeX to PowerPoint equations and back, with pictures for other programs, with and without the OPF record.');

// A slide of short words takes the accent surface, and the slides after it alternate. An equation is no word there, in the preview and in the file.
{
  const {toSvg} = await import('@openpresentation/opf-render');
  const words = {title: 'Words', text: 'Start small.'};
  const slides = [[{title: 'Alone', math: 'x = 1'}, words], [{title: 'In a text', text: [{math: 'x = 1'}]}, words], [{title: 'A block', blocks: [{math: 'x = 1'}]}, words],
    [{title: ['Months ', {math: '\\frac{1}{c}'}], text: ['Stay ', {math: 'c'}]}, words], [{title: 'Both', text: 'Start small.', math: 'x = 1'}, words]];
  for (const pair of slides) {
    const document = {name: 'Surfaces', slides: [...pair, {title: 'Plain', list: ['One', 'Two']}]}, files = unzipSync(await write(document));
    const drawn = toSvg(document), papers = drawn.map(svg => /<rect\b[^>]*\bfill="([^"]+)"/.exec(svg)[1]);
    const inFile = papers.map((_, index) => /<p:bg>.*?val="accent1"/.test(part(files, index)));
    assert.deepEqual(inFile, papers.map(paper => paper !== papers.at(-1)), JSON.stringify(pair[0]));
    assert.ok(inFile[0] || inFile[1], 'one of the two is on the accent');
    for (const svg of drawn) assert.doesNotMatch(svg, /aria-label="[^"]*(?:&quot;|\{)/, 'the name of a slide says its equation in words');
  }
}

