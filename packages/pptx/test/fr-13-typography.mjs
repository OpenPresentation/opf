// FR-13: the typography keys in PowerPoint. Export writes caps as cap="all" or cap="small", tracking as spc (hundredths of a point), a
// weight of 600 and up as b="1" and a weight the font policy names a face for as that face (Segoe UI Light, Arial Black) with b="0",
// and a shape's paragraphSpacing as a:spcBef. Import reads them back, with the block and overlay defaults, the run weights and
// design.tag restored from the export's own records.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {toPptx, fromPptx} from './helpers/default-catalog.mjs';

const fonts = await loadFonts({pack: 'office', substitutionPolicy: 'visual'});
const slideXml = (bytes, number = 1) => new TextDecoder().decode(unzipSync(bytes)[`ppt/slides/slide${number}.xml`]);
// A plain run of a styled text comes back as {text} (as before FR-13); compare the runs, not that spelling.
const runsOf = value => typeof value === 'string' ? value : value.map(run => typeof run === 'string' ? {text: run} : run);
const blocksOf = blocks => blocks.map(block => block.text === undefined ? block : {...block, text: runsOf(block.text)});
const runProperties = (xml, typeface) => [...xml.matchAll(/<a:rPr\b[^>]*>(?:(?!<\/a:rPr>)[^])*?<\/a:rPr>/g)].map(([all]) => all).filter(all => all.includes(`typeface="${typeface}"`));

const deck = {
  name: 'Typography', language: 'en-US',
  design: {fontScheme: 'aptos', tag: {size: 20, weight: 500, color: 'textSecondary', tracking: 0, caps: 'none'}},
  slides: [
    {tag: 'Quarterly review', title: 'A quiet title', blocks: [
      {text: ['Plain then ', {text: 'Section label', caps: 'all', tracking: 0.12}, ' and ', {text: 'Small Caps', caps: 'small'}, ' and ',
        {text: 'light', fontFamily: 'Segoe UI', weight: 300}, ' and ', {text: 'black', fontFamily: 'Arial', weight: 900}, ' and ',
        {text: 'semibold', weight: 600}, ' and ', {text: 'thin', weight: 300}]},
      {text: 'Orders held steady.\nMargins rose.', lineSpacing: 1.3, paragraphSpacing: 0.6, weight: 300, caps: 'small'},
      {items: ['North region', ['South ', {text: 'region', weight: 600}]], caps: 'small', tracking: 0.06},
    ],
    shapes: [{shape: 'rect', x: 0.1, y: 0.8, width: 0.3, height: 0.12, text: 'Draft one\nDraft two', weight: 500, tracking: 0.1, paragraphSpacing: 0.5}]},
    {title: ['A ', {text: 'tagged', caps: 'small'}, ' title'], tag: [{text: 'Draft', caps: 'small'}, ' notes'], text: 'Body'},
  ],
};
assert.equal(validate(deck).valid, true);
const diagnostics = [];
const bytes = await toPptx(structuredClone(deck), {fonts, onDiagnostic: item => diagnostics.push(item)});
const xml = slideXml(bytes);

// 1. Export: caps, tracking, weight faces, bold from 600 and the shape's paragraph spacing.
{
  const tracked = [...xml.matchAll(/<a:rPr\b[^>]*\bsz="(\d+)"[^>]*\bspc="(\d+)"[^>]*\bcap="all"/g)];
  assert.ok(tracked.some(([, size, spc]) => Number(spc) === Math.round(0.12 * Number(size))), 'tracking 0.12 em is spc of 0.12 of the size');
  assert.match(xml, /<a:rPr\b[^>]*\bcap="small"/);
  for (const face of ['Segoe UI Light', 'Arial Black']) {
    const [properties] = runProperties(xml, face);
    assert.ok(properties, `${face} is written`);
    assert.doesNotMatch(properties, /\bb="1"/, `${face} carries its weight itself`);
  }
  const ownProperties = text => xml.match(new RegExp(`<a:rPr\\b([^>]*)>(?:(?!<\\/a:rPr>)[^])*?<\\/a:rPr><a:t>${text}<\\/a:t>`))?.[1];
  assert.match(ownProperties('semibold'), /\bb="1"/, 'weight 600 is bold');
  assert.doesNotMatch(ownProperties('thin'), /\bb="1"/, 'weight 300 without a named face is not bold');
  assert.match(xml, /<a:spcBef><a:spcPts val="\d+"\/><\/a:spcBef>/, "the shape's paragraph spacing is space before");
  // design.tag: no capitals and no tracking on the tag; its color is the text's secondary color, not the primary one.
  const tag = slideXml(bytes).match(/<a:rPr\b[^>]*>(?:(?!<\/a:rPr>)[^])*?<\/a:rPr><a:t>Quarterly review<\/a:t>/);
  assert.ok(tag, 'the tag is written as authored (no capitals)');
  assert.doesNotMatch(tag[0], /\bcap=|\bspc=/);
}

// 2. Import: every key comes back.
{
  const notes = [];
  const back = await fromPptx(bytes, {onDiagnostic: item => notes.push(item)});
  assert.equal(validate(back, {only: ['format']}).valid, true);
  assert.deepEqual(back.design.tag, deck.design.tag);
  const [first, second] = back.slides;
  assert.deepEqual(blocksOf(first.blocks.slice(0, 2)), blocksOf(deck.slides[0].blocks.slice(0, 2)));
  // A list keeps its block keys (not repeated on its runs); a list run's weight without a named face is a documented loss: 600 reads as bold.
  assert.deepEqual(first.blocks[2], {items: ['North region', ['South ', {text: 'region', bold: true}]], caps: 'small', tracking: 0.06});
  assert.deepEqual(first.shapes.map(({shape, text, weight, tracking, paragraphSpacing}) => ({shape, text, weight, tracking, paragraphSpacing})),
    deck.slides[0].shapes.map(({shape, text, weight, tracking, paragraphSpacing}) => ({shape, text, weight, tracking, paragraphSpacing})));
  assert.deepEqual([second.title, second.tag], [deck.slides[1].title, deck.slides[1].tag]);
  assert.deepEqual(notes.filter(item => /font-weight|text-style/.test(item.code ?? '')), []);
}

// 3. A native file: cap, spc and a policy weight face on a plain text box read as run caps, tracking and family.
{
  const PptxGenJS = (await import('../vendor/pptxgenjs/pptxgen.es.js')).default;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.addSlide().addText([
    {text: 'Label', options: {fontSize: 20, caps: 'all', charSpacing: 3}},
    {text: ' small', options: {fontSize: 20, caps: 'small'}},
    {text: ' plain', options: {fontSize: 20}},
  ], {x: 1, y: 1, w: 8, h: 1});
  const back = await fromPptx(await pptx.write({outputType: 'uint8array'}));
  // The only text box of the slide is read as its title.
  const runs = [back.slides[0].title].flat().filter(run => typeof run === 'object');
  assert.deepEqual(runs.map(({caps, tracking}) => [caps, tracking]), [['all', 0.15], ['small', undefined]]);
}

// 4. A run weight with no named face keeps its weight in body text through the export's style record; a title run without one is
// a documented loss (docs/document-roundtrip.md): it comes back unbolded.
{
  const plain = {name: 'Weights', language: 'en-US', design: {fontScheme: 'aptos'}, slides: [{title: ['A ', {text: 'light', weight: 300}, ' title'], text: [{text: 'Thin', weight: 200}, ' body']}]};
  const back = await fromPptx(await toPptx(structuredClone(plain), {fonts}));
  assert.deepEqual(runsOf(back.slides[0].text), runsOf(plain.slides[0].text));
  assert.deepEqual(back.slides[0].title, ['A ', {text: 'light', bold: false}, ' title']);
}

console.log(JSON.stringify({test: 'fr-13-typography', passed: true}));
