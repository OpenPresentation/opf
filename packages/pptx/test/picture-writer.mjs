// OPF's own picture writer (src/picture-writer.js) against the vendored fork: every deck below is exported with both and the two files
// are byte-identical. scripts/compare-writers.mjs does the same over the example decks.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {toPptx} from '../dist/index.js';
import {PICTURE_WRITER, attachOwnPictures, pictureWriterPlan, pictureXml, standInPictureName} from '../dist/picture-writer.js';
import {compareWriters} from '../scripts/compare-writers.mjs';

const file = (name, type) => `data:image/${type};base64,${readFileSync(new URL(`fixtures/images/${name}`, import.meta.url)).toString('base64')}`;
const png = file('square.png', 'png'), tall = file('tall.png', 'png'), jpeg = file('wide-progressive.jpg', 'jpeg');
const svg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="40" height="20" fill="#336699"/></svg>').toString('base64')}`;
const deck = (slide, extra = {}) => ({name: 'Picture writer', ...extra, slides: [{title: 'Picture', ...slide}]});

const covered = {
  'PNG': deck({image: {src: png, alt: 'A "square" & <more>'}}),
  'JPEG, cropped': deck({blocks: [{image: {src: jpeg, alt: 'Wide'}, fit: 'cover'}, {text: 'Beside'}]}),
  'decorative': deck({image: {src: png, alt: ''}}),
  'SVG': deck({image: {src: svg, alt: 'Vector'}}),
  'the same picture twice, and another': deck({blocks: [{image: {src: png, alt: 'One'}}, {image: {src: png, alt: 'Two'}}, {image: {src: tall, alt: 'Three'}}]}),
  'shape, outline and recolor': deck({blocks: [{type: 'image', image: {src: png, alt: 'Styled'}, shape: 'roundRect', adjust: {adj: 0.1}, stroke: {color: 'accent1', width: 2}}, {text: 'Beside'}]}),
  'quote photo': deck({quote: {text: 'Said so', attribution: 'Someone', photo: {src: png}}}),
};

for (const [name, presentation] of Object.entries(covered)) {
  const {objects, differences} = await compareWriters(presentation, {}, 'picture');
  const pictures = objects.filter(({kind}) => kind === 'picture');
  assert.ok(pictures.length, `${name}: there is a picture`);
  assert.deepEqual(pictures.filter(picture => !picture.covered), [], `${name}: OPF writes every picture`);
  assert.deepEqual(differences, [], `${name}: the file is the fork's, byte for byte`);
}

// What is not covered stays with the fork, whole, and says why.
const options = {objectName: 'P', data: png, x: 1, y: 1, w: 2, h: 1, altText: ''};
const reason = changed => pictureWriterPlan({...options, ...changed}).reason;
assert.equal(reason({}), undefined);
assert.equal(reason({sizing: undefined}), undefined, 'an option that is not set does not count');
assert.equal(reason({sizing: {type: 'cover'}}), 'option sizing');
assert.equal(reason({w: 0}), 'value of option w', 'the fork draws a picture without a width one inch wide');
assert.equal(reason({data: svg}), 'value of option data', 'an SVG takes two relationships');
assert.equal(reason({data: undefined}), 'no option data');
assert.equal(reason({objectName: undefined}), 'no option objectName');

// A link's number is the slide's, and a picture replaces the stand-in of its own name only.
const {plan} = pictureWriterPlan({...options, hyperlink: {url: 'https://example.com/'}});
assert.match(pictureXml(plan, 7, 3, 4), /<p:cNvPr id="7" name="P" descr="preencoded.png"><a:hlinkClick r:id="rId4"[^>]*\/><\/p:cNvPr>[\s\S]*<a:blip r:embed="rId3">/);
const standIn = (id, name, image) => `<p:pic>  <p:nvPicPr><p:cNvPr id="${id}" name="${name}"/></p:nvPicPr><p:blipFill><a:blip r:embed="rId${image}"></a:blip></p:blipFill></p:pic>`;
const waiting = new Map([[standInPictureName(1), (id, image) => `[${id} ${image} $&]`], [standInPictureName(11), () => '']]);
assert.equal(attachOwnPictures(standIn(4, 'Logo', 1) + standIn(5, standInPictureName(1), 2), waiting), `${standIn(4, 'Logo', 1)}[5 2 $&]`);
assert.deepEqual([...waiting.keys()], [standInPictureName(11)], 'a picture without its stand-in is left over, which fails the export');

const events = [];
await toPptx(covered.PNG, {[PICTURE_WRITER]: {mode: 'own', report: event => events.push(event)}});
assert.ok(events.length && events.every(({picture, covered: own}) => typeof picture === 'string' && own));
console.log(`PASS ${Object.keys(covered).length} decks with pictures are byte-identical to the fork's; the others are reported.`);
