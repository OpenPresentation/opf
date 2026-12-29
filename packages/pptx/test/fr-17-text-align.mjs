// FR-17: horizontal text alignment leaves as a:pPr algn (l, ctr, r; a right-to-left paragraph start-aligned is algn="r" with rtl="1") on text
// blocks, shape blocks and overlay shapes, a run's align is its own paragraph's algn, and a native shape's paragraph alignment comes back
// as `align` (the first paragraph's, and a run's for each paragraph that differs). A group's and a text, quote or metric block's own
// `align` come back from the slide's stored record (its `content` topology), and design.align from the stored design, which stores the
// current form (`align`; the owner's rule of 2026-11-25: no compatibility layer). A 0.37 file's stored contentAlignment is renamed on read.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {fromPptx, toPptx} from '../dist/index.js';
import {recordHash} from '../src/template-layouts.js';

const dec = new TextDecoder();
const source = (extra = {}) => ({
  $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Align', language: 'en-US',
  slides: [{
    title: 'Plan',
    blocks: [
      {text: 'Short note at the end', align: 'end'},
      {text: 'Centered note here', align: 'center'},
      {shape: { name: 'roundedRectangle', padding: {start: 24} }, text: [{text: 'A quote worth keeping\n', align: 'center'}, {text: 'Ada Lovelace', align: 'end'}], align: 'start'},
    ],
    shapes: [
      {shape: { name: 'rightArrow', padding: {start: 24} }, x: 0.04, y: 0.55, width: 0.47, height: 0.12, align: 'start', text: 'Plan the rollout'},
      {shape: 'rectangle', x: 0.55, y: 0.75, width: 0.3, height: 0.1, text: 'Default'},
    ],
    ...extra,
  }],
});
assert.equal(validate(source(), {only: ['format']}).valid, true);

const bytes = await toPptx(source());
const xml = dec.decode(unzipSync(bytes)['ppt/slides/slide1.xml']);
const shape = name => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(match => match[0]).find(part => part.includes(`name="${name}`));
const paragraphs = part => [...part.matchAll(/<a:pPr\b[^>]*>/g)].map(match => /algn="(\w+)"/.exec(match[0])?.[1]);

assert.deepEqual(paragraphs(shape('OPF text slides.0.blocks.0.text')), ['r'], 'a text block aligned at the end');
assert.deepEqual(paragraphs(shape('OPF text slides.0.blocks.1.text')), ['ctr']);
assert.deepEqual(paragraphs(shape('OPF shape slides.0.blocks.2')), ['ctr', 'r'], 'a quote centered over an attribution at the end edge in one shape');
assert.deepEqual(paragraphs(shape('OPF shape slides.0.shapes.0')), ['l'], 'a start-aligned overlay shape');
assert.deepEqual(paragraphs(shape('OPF shape slides.0.shapes.1')), ['ctr'], 'an overlay shape without align is centered, as before');
assert.match(shape('OPF shape slides.0.shapes.0'), /lIns="228600"/, 'the left inset (24 reference pixels) keeps the text off the edge');

// Right-to-left: logical start is the right edge and the paragraph says so (rtl="1").
{
  const arabic = {
    $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Align', language: 'ar-SA',
    slides: [{title: 'الخطة', shapes: [{shape: 'rectangle', x: 0.1, y: 0.5, width: 0.8, height: 0.2, align: 'start', text: 'نص عربي قصير'}, {shape: 'rectangle', x: 0.1, y: 0.75, width: 0.8, height: 0.2, align: 'end', text: 'نهاية السطر'}]}],
  };
  const rtlXml = dec.decode(unzipSync(await toPptx(arabic))['ppt/slides/slide1.xml']);
  const part = name => [...rtlXml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(match => match[0]).find(text => text.includes(`name="${name}`));
  const pPr = name => /<a:pPr\b[^>]*>/.exec(part(name))[0];
  assert.match(pPr('OPF shape slides.0.shapes.0'), /algn="r"/);
  assert.match(pPr('OPF shape slides.0.shapes.0'), /rtl="1"/);
  assert.match(pPr('OPF shape slides.0.shapes.1'), /algn="l"/);
}

// Import: an overlay shape and a shape block come back with their alignment, a mixed shape with the run that differs.
{
  const back = await fromPptx(bytes);
  const slide = back.slides[0];
  const arrow = slide.shapes.find(entry => entry.shape.name === 'rightArrow');
  assert.equal(arrow.align, 'start');
  assert.equal(slide.shapes.find(entry => entry.shape === 'rectangle').align, undefined, 'a centered shape has no align');
  const quote = slide.blocks.find(block => Array.isArray(block.text));
  assert.ok(quote, JSON.stringify(slide.blocks));
  assert.equal(quote.align, undefined, 'the first paragraph is centered, the shape default');
  assert.deepEqual(quote.text.filter(run => typeof run === 'object').map(run => [run.text, run.align]), [['Ada Lovelace', 'end']]);
}

// A document without align is written exactly as before: its shape text paragraphs are centered and carry no rtl.
{
  const plain = source();
  for (const block of plain.slides[0].blocks) delete block.align;
  for (const entry of plain.slides[0].shapes) delete entry.align;
  plain.slides[0].blocks[2].text = 'One paragraph';
  const plainXml = dec.decode(unzipSync(await toPptx(plain))['ppt/slides/slide1.xml']);
  const part = [...plainXml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(match => match[0]).find(text => text.includes('name="OPF shape slides.0.blocks.2'));
  assert.deepEqual(paragraphs(part), ['ctr']);
  assert.ok(!/rtl="1"/.test(part));
}
// Round trip: design.align, a group's align and a text, quote or metric block's own align come back; a block that only inherits its
// alignment gets no align of its own.
{
  const deck = {
    $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Align', language: 'en-US', design: {align: 'center'},
    slides: [{
      id: 'aligned', title: 'Plan',
      blocks: [
        {text: 'A note at the end', align: 'end'},
        {metric: {value: '42%', label: 'Margin'}, align: 'start'},
        {quote: {text: 'One page for the whole plan.', attribution: 'Pilot team'}, align: 'end'},
        {align: 'start', blocks: [{text: 'From the group'}, {text: 'Its own', align: 'center'}]},
      ],
    }],
  };
  assert.equal(validate(deck, {only: ['format']}).valid, true, JSON.stringify(validate(deck, {only: ['format']}).findings));
  const exported = await toPptx(deck);
  const files = unzipSync(exported);
  // Tag values are hex-encoded JSON.
  const tags = Object.keys(files).filter(name => /^ppt\/tags\//.test(name)).flatMap(name => [...dec.decode(files[name]).matchAll(/val="([0-9A-F]+)"/g)].map(match => dec.decode(Uint8Array.from(match[1].match(/../g), byte => parseInt(byte, 16))))).join('\n');
  assert.match(tags, /"align":"center"/, 'the stored design holds the current form');
  assert.doesNotMatch(tags, /contentAlignment/);
  const back = await fromPptx(exported);
  assert.equal(back.design.align, 'center');
  assert.equal(back.design.contentAlignment, undefined);
  const blocks = back.slides[0].blocks;
  assert.deepEqual(blocks.slice(0, 3).map(block => block.align), ['end', 'start', 'end'], JSON.stringify(blocks));
  assert.equal(blocks[3].align, 'start');
  assert.deepEqual(blocks[3].blocks.map(block => block.align), [undefined, 'center']);
  assert.equal(validate(back, {only: ['format']}).valid, true, JSON.stringify(validate(back, {only: ['format']}).findings));
}
// A list keeps its bullets at the start edge under a centered design and an end-aligned group; the text beside it follows the group.
{
  const deck = {$schema: 'https://openpresentation.org/schema/opf/v1', name: 'Align', language: 'en-US', design: {align: 'center'}, slides: [{title: 'Plan', blocks: [{align: 'end', blocks: [{list: ['Scope', 'Budget']}, {text: 'Grouped'}]}]}]};
  const listXml = dec.decode(unzipSync(await toPptx(deck))['ppt/slides/slide1.xml']);
  const parts = [...listXml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(match => match[0]);
  const lists = parts.filter(part => part.includes('name="OPF list slides.0.blocks.0.blocks.0.list'));
  assert.equal(lists.length, 2);
  assert.deepEqual(lists.flatMap(paragraphs), ['l', 'l']);
  assert.deepEqual(paragraphs(parts.find(part => part.includes('name="OPF text slides.0.blocks.0.blocks.1.text'))), ['r']);
}
// A layout tag's record hash reads the record as it is written (the current form): a renamed record hashes anew.
{
  assert.notEqual(recordHash({design: {align: 'start', titleAlignment: 'start'}, regions: {body: {}}}), recordHash({design: {contentAlignment: 'start', titleAlignment: 'start'}, regions: {body: {}}}));
  assert.notEqual(recordHash({design: {align: 'start'}}), recordHash({design: {align: 'center'}}));
  assert.notEqual(recordHash({blocks: [{align: 'start'}]}), recordHash({blocks: [{contentAlignment: 'start'}]}));
}
console.log('fr-17-text-align ok');
