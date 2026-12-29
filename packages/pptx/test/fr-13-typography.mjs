// FR-13: the typography keys in PowerPoint. Export writes caps as cap="all" or cap="small", letterSpacing as spc (hundredths of a point), a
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
  design: {fontScheme: 'aptos', tag: {fontSize: 15, fontWeight: 500, color: 'textSecondary', letterSpacing: 0, caps: 'none'}},
  slides: [
    {tag: 'Quarterly review', title: 'A quiet title', blocks: [
      {text: ['Plain then ', {text: 'Section label', caps: 'all', letterSpacing: 0.12}, ' and ', {text: 'Small Caps', caps: 'small'}, ' and ',
        {text: 'light', fontFamily: 'Segoe UI', fontWeight: 300}, ' and ', {text: 'black', fontFamily: 'Arial', fontWeight: 900}, ' and ',
        {text: 'semibold', fontWeight: 600}, ' and ', {text: 'thin', fontWeight: 300}]},
      {text: 'Orders held steady.\nMargins rose.', lineHeight: 1.3, paragraphSpacing: 0.6, fontWeight: 300, caps: 'small'},
      {list: ['North region', ['South ', {text: 'region', fontWeight: 600}]], caps: 'small', letterSpacing: 0.06},
    ],
    shapes: [{shape: 'rectangle', x: 0.1, y: 0.8, width: 0.3, height: 0.12, text: 'Draft one\nDraft two', fontWeight: 500, letterSpacing: 0.1, paragraphSpacing: 0.5}]},
    {title: ['A ', {text: 'tagged', caps: 'small'}, ' title'], tag: [{text: 'Draft', caps: 'small'}, ' notes'], text: 'Body'},
  ],
};
assert.equal(validate(deck).valid, true);
const diagnostics = [];
const bytes = await toPptx(structuredClone(deck), {fonts, onDiagnostic: item => diagnostics.push(item)});
const xml = slideXml(bytes);

// 1. Export: caps, letterSpacing, weight faces, bold from 600 and the shape's paragraph spacing.
{
  // A weight with no named face in the font policy is written regular or bold, reported once per family and weight; a named face is not.
  const lost = diagnostics.filter(item => item.code === 'export-lossy' && item.feature === 'font-weight').map(item => `${item.fontFamily} ${item.weight}>${item.drawnWeight}`).sort();
  assert.deepEqual(lost, ['Aptos 300>400', 'Aptos 500>400', 'Aptos 600>700']);
  const tracked = [...xml.matchAll(/<a:rPr\b[^>]*\bsz="(\d+)"[^>]*\bspc="(\d+)"[^>]*\bcap="all"/g)];
  assert.ok(tracked.some(([, size, spc]) => Number(spc) === Math.round(0.12 * Number(size))), 'letterSpacing 0.12 em is spc of 0.12 of the size');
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
  // design.tag: no capitals and no letterSpacing on the tag; its color is the text's secondary color, not the primary one.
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
  assert.deepEqual(first.blocks[2], {list: ['North region', ['South ', {text: 'region', bold: true}]], caps: 'small', letterSpacing: 0.06});
  assert.deepEqual(first.shapes.map(({shape, text, fontWeight, letterSpacing, paragraphSpacing}) => ({shape, text, fontWeight, letterSpacing, paragraphSpacing})),
    deck.slides[0].shapes.map(({shape, text, fontWeight, letterSpacing, paragraphSpacing}) => ({shape, text, fontWeight, letterSpacing, paragraphSpacing})));
  assert.deepEqual([second.title, second.tag], [deck.slides[1].title, deck.slides[1].tag]);
  assert.deepEqual(notes.filter(item => /font-weight|text-style/.test(item.code ?? '')), []);
}

// 3. A native file: cap, spc and a policy weight face on a plain text box read as run caps, letterSpacing and family.
{
  const PptxGenJS = (await import('pptxgenjs-plus')).default;
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.addSlide().addText([
    {text: 'Label', options: {fontSize: 20, caps: 'all', charSpacing: 3}},
    {text: ' small', options: {fontSize: 20, caps: 'small'}},
    {text: ' plain', options: {fontSize: 20}},
  ], {x: 1, y: 1, w: 8, h: 1});
  const back = await fromPptx(await pptx.write({outputType: 'uint8array'}));
  // The only text box of the slide is read as its title. The plain run at its end takes neither setting; all three are in the box's own font and size.
  assert.deepEqual(back.slides[0].title, [
    {text: 'Label', caps: 'all', letterSpacing: 0.15, fontFamily: 'Calibri'},
    {text: ' small', caps: 'small', fontFamily: 'Calibri'},
    {text: ' plain', fontFamily: 'Calibri'},
  ]);
  assert.equal(back.slides[0].design.title.fontSize, 20);
}

// 4. A run weight with no named face keeps its weight in body text through the export's style record; a title run without one is
// a documented loss (docs/document-roundtrip.md): it comes back unbolded.
{
  const plain = {name: 'Weights', language: 'en-US', design: {fontScheme: 'aptos'}, slides: [{title: ['A ', {text: 'light', fontWeight: 300}, ' title'], text: [{text: 'Thin', fontWeight: 200}, ' body']}]};
  const back = await fromPptx(await toPptx(structuredClone(plain), {fonts}));
  assert.deepEqual(runsOf(back.slides[0].text), runsOf(plain.slides[0].text));
  assert.deepEqual(back.slides[0].title, ['A ', {text: 'light', bold: false}, ' title']);
}

// 5. A light title bound to the layout's Title placeholder (whose level style is bold) writes b="0", so PowerPoint draws it regular; a
// shape block's paragraphSpacing is space before its own later paragraphs, as an overlay's is.
{
  const light = {name: 'Light', language: 'en-US', design: {fontScheme: 'aptos'}, slides: [
    {title: [{text: 'A light title', fontWeight: 300}], blocks: [{shape: 'roundedRectangle', text: 'First paragraph in a shape.\nSecond paragraph after space.', paragraphSpacing: 0.6}]},
  ]};
  assert.equal(validate(light).valid, true);
  const out = slideXml(await toPptx(structuredClone(light), {fonts}));
  const shapes = [...out.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape);
  const title = shapes.find(shape => /<p:ph type="title"/.test(shape));
  assert.ok(title, 'the one-line title is bound to the Title placeholder');
  const titleRuns = [...title.matchAll(/<a:r><a:rPr\b([^>]*)>/g)].map(([, attributes]) => attributes);
  assert.ok(titleRuns.length > 0 && titleRuns.every(attributes => /\bb="0"/.test(attributes)), `a weight 300 title writes b="0": ${titleRuns.join(' | ')}`);
  const block = shapes.find(shape => shape.includes('Second paragraph after space.'));
  assert.ok(block, 'the shape block is written');
  assert.match(block, /<a:spcBef><a:spcPts val="[1-9]\d*"\/><\/a:spcBef>/, "the shape block's own later paragraph has space before");
}

// 6. A bundled family's own weight faces (Raleway Light, Source Sans 3 Medium and Semibold) are written by name and are not reported
// as export-lossy: the PPTX keeps the weight the preview draws.
{
  const open = {name: 'Open faces', language: 'en-US', design: {fontScheme: 'raleway-source', tag: {fontWeight: 500, caps: 'none', letterSpacing: 0}}, slides: [
    {tag: 'Quarterly review', title: [{text: 'A light title', fontWeight: 300}], text: ['Body and ', {text: 'semibold', fontWeight: 600}]},
  ]};
  assert.equal(validate(open).valid, true);
  const found = [];
  const out = slideXml(await toPptx(structuredClone(open), {fonts, onDiagnostic: item => found.push(item)}));
  for (const face of ['Raleway Light', 'Source Sans 3 Medium', 'Source Sans 3 Semibold']) assert.match(out, new RegExp(`typeface="${face}"`), face);
  assert.deepEqual(found.filter(item => item.code === 'export-lossy'), [], 'a named face of a bundled family keeps its weight');
}

// 7. Author letterSpacing survives a line break and an arrow (only a joining script drops it): every run of both texts writes spc.
{
  const spaced = {name: 'Spaced', language: 'en-US', design: {fontScheme: 'aptos'}, slides: [
    {title: 'T', blocks: [{text: 'OVERVIEW\nSecond paragraph', letterSpacing: 0.12}, {text: 'PLAN → BUILD', letterSpacing: 0.12}]},
  ]};
  const out = slideXml(await toPptx(structuredClone(spaced), {fonts}));
  for (const line of ['OVERVIEW', 'Second paragraph', 'PLAN → BUILD']) {
    const runs = [...out.matchAll(/<a:r><a:rPr\b([^>]*)>(?:(?!<\/a:r>)[^])*?<a:t>([^<]*)<\/a:t><\/a:r>/g)].filter(([, , text]) => text.length && line.includes(text.trim()) && text.trim());
    assert.ok(runs.length > 0, `${line} is written`);
    for (const [, attributes, text] of runs) assert.match(attributes, /\bspc="[1-9]\d*"/, `${JSON.stringify(text)} writes spc`);
  }
}

console.log(JSON.stringify({test: 'fr-13-typography', passed: true}));
