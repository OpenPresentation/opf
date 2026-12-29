// OPF's own picture writer (src/picture-writer.js) against PptxGenJS: every deck below is exported with both and the two files
// are byte-identical. scripts/compare-writers.mjs does the same over the example decks.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pictureWriterPlan, pictureXml} from '../dist/picture-writer.js';
import {readImageFile} from '../dist/image-fallback-browser.js';
import {compareWriters} from '../scripts/compare-writers.mjs';

const file = (name, type) => `data:image/${type};base64,${readFileSync(new URL(`fixtures/images/${name}`, import.meta.url)).toString('base64')}`;
const png = file('square.png', 'png'), tall = file('tall.png', 'png'), jpeg = file('wide-progressive.jpg', 'jpeg');
const svg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="40" height="20" fill="#336699"/></svg>').toString('base64')}`;
const deck = (slide, extra = {}) => ({name: 'Picture writer', ...extra, slides: [{title: 'Picture', ...slide}]});

const covered = {
  'PNG': deck({image: {src: png, alt: 'A "square" & <more>'}}),
  'JPEG, cropped': deck({blocks: [{image: { src: jpeg, alt: 'Wide', fit: 'cover' }}, {text: 'Beside'}]}),
  'decorative': deck({image: {src: png, alt: ''}}),
  'SVG': deck({image: {src: svg, alt: 'Vector'}}),
  'the same picture twice, and another': deck({blocks: [{image: {src: png, alt: 'One'}}, {image: {src: png, alt: 'Two'}}, {image: {src: tall, alt: 'Three'}}]}),
  'shape, outline and recolor': deck({blocks: [{type: 'image', image: { src: png, alt: 'Styled', shape: { name: 'roundedRectangle', adjust: {adj: 0.1} }, stroke: {color: 'accent1', width: 2} }}, {text: 'Beside'}]}),
  'quote photo': deck({quote: {text: 'Said so', attribution: 'Someone', photo: {src: png}}}),
};

for (const [name, presentation] of Object.entries(covered)) assert.deepEqual(await compareWriters(presentation), [], `${name}: the file is PptxGenJS's, byte for byte`);

// An option or value that the writer does not know has a reason, and toPptx refuses it (test/package-writer.mjs).
const options = {objectName: 'P', data: png, x: 1, y: 1, w: 2, h: 1, altText: ''};
const reason = changed => pictureWriterPlan({...options, ...changed}).reason;
assert.equal(reason({}), undefined);
assert.equal(reason({sizing: undefined}), undefined, 'an option that is not set does not count');
assert.equal(reason({sizing: {type: 'cover'}}), 'option sizing');
assert.equal(reason({w: 0}), 'value of option w');
assert.equal(reason({data: svg}), 'value of option data', 'index.js adds an SVG itself');
assert.equal(reason({data: undefined}), 'no option data');
assert.equal(reason({objectName: undefined}), 'no option objectName');

// The image's and the link's relationship numbers are the slide's.
const {plan} = pictureWriterPlan({...options, hyperlink: {url: 'https://example.com/'}});
assert.match(pictureXml(plan, 7, 3, 4), /<p:cNvPr id="7" name="P" descr="preencoded.png"><a:hlinkClick r:id="rId4"[^>]*\/><\/p:cNvPr>[\s\S]*<a:blip r:embed="rId3">/);

// In a browser a picture by path is a file of the page's own site.
{
  const {fetch} = globalThis;
  try {
    globalThis.fetch = async path => path === '/logo.png' ? new Response(new Uint8Array([1, 2, 3])) : new Response('', {status: 404});
    assert.deepEqual([...await readImageFile('/logo.png')], [1, 2, 3]);
    await assert.rejects(readImageFile('/missing.png'), /could not be loaded \(404\)/);
  } finally { globalThis.fetch = fetch; }
}

console.log(`PASS ${Object.keys(covered).length} decks with pictures are byte-identical to PptxGenJS's; what the writer does not know has a reason.`);
