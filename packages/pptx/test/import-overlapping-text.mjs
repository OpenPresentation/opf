// opf#1828, part 3: text that lies over other content keeps its place as an overlay shape, so the slide keeps its arrangement; a picture over the
// whole slide is its background; and the export keeps what such shapes say.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {fromPptx, toPptx} from '../dist/index.js';

const EMU = 9525, NO_INSETS = 'lIns="0" tIns="0" rIns="0" bIns="0"';
const off = ([x, y, w, h], extra = '') => `<a:xfrm${extra}><a:off x="${x * EMU}" y="${y * EMU}"/><a:ext cx="${w * EMU}" cy="${h * EMU}"/></a:xfrm>`;
let id = 100;
const text = (words, box, {ph = '', body = NO_INSETS, turn = '', rtl = false} = {}) => `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Box ${id}"/><p:cNvSpPr${ph ? '' : ' txBox="1"'}/><p:nvPr>${ph}</p:nvPr></p:nvSpPr>
  <p:spPr>${box ? off(box, turn) : ''}${ph ? '' : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/>'}</p:spPr>
  <p:txBody><a:bodyPr wrap="square" ${body}/><a:lstStyle/>${[words].flat().map(line => `<a:p>${rtl ? '<a:pPr rtl="1"/>' : ''}<a:r><a:rPr lang="${rtl ? 'ar-SA' : 'en-US'}" sz="1200"/><a:t>${line}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`;
const list = (lines, box, size) => text(lines, box).replaceAll('<a:p>', '<a:p><a:pPr marL="285750" indent="-285750"><a:buChar char="•"/></a:pPr>').replaceAll('sz="1200"', `sz="${size}"`);
const title = (words, box, options) => text(words, box, {...options, ph: '<p:ph type="title"/>'});
const group = (box, child, inner) => `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${++id}" name="Group ${id}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr>${off(box)
  .replace('</a:xfrm>', `<a:chOff x="${child[0] * EMU}" y="${child[1] * EMU}"/><a:chExt cx="${child[2] * EMU}" cy="${child[3] * EMU}"/></a:xfrm>`)}</p:grpSpPr>${inner}</p:grpSp>`;

/** A PowerPoint-made deck: a plain export with every OPF tag removed and its slides' shapes replaced. */
async function deckOf(slides, {dimensions, layoutEdit = xml => xml} = {}) {
  const entries = unzipSync(await toPptx({...(dimensions ? {design: {dimensions}} : {}), slides: slides.map(() => ({title: 'x', text: 'y'}))}, {provenance: false}));
  for (const path of Object.keys(entries)) {
    if (!/^ppt\/.*\.(xml|rels)$/.test(path)) continue;
    let xml = strFromU8(entries[path]).replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g, '').replace(/<Relationship [^>]*\/tags"[^>]*\/>/g, '');
    if (/^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(path)) xml = layoutEdit(xml.replace(/<p:cSld name="[^"]*"/, '<p:cSld name="Office"'));
    const slide = /^ppt\/slides\/slide(\d+)\.xml$/.exec(path);
    if (slide) xml = xml.replace(/(<p:spTree>[\s\S]*?<\/p:grpSpPr>|<p:spTree>[\s\S]*?<p:grpSpPr\/>)[\s\S]*<\/p:spTree>/, (_, head) => `${head}${slides[slide[1] - 1]}</p:spTree>`);
    entries[path] = strToU8(xml);
  }
  return zipSync(entries);
}
const open = async (bytes, options = {}) => {
  const diagnostics = [];
  const deck = await fromPptx(bytes, {...options, onDiagnostic: item => diagnostics.push(item)});
  assert.equal(validate(deck).valid, true, JSON.stringify(validate(deck).errors));
  return {deck, notKept: diagnostics.filter(item => item.code === 'arrangement-not-kept')};
};

const words = value => (typeof value === 'string' ? value : value.map(run => run.text ?? run).join(''));
const near = (shape, [x, y, w, h], label) => {
  for (const [key, wanted, full] of [['x', x, 1280], ['y', y, 720], ['width', w, 1280]]) assert.ok(Math.abs(shape[key] * full - wanted) < 1, `${label} ${key}`);
  assert.ok(shape.height * 720 >= h - 1, `${label} height`);
};
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
const picture = (name, box) => `<p:pic><p:nvPicPr><p:cNvPr id="${++id}" name="${name}" descr="${name}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rIdPic"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${off(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
const withPicture = bytes => {
  const entries = unzipSync(bytes);
  entries['ppt/media/photo.png'] = PNG;
  for (const path of Object.keys(entries)) if (/^ppt\/slides\/_rels\//.test(path)) entries[path] = strToU8(strFromU8(entries[path]).replace('</Relationships>', '<Relationship Id="rIdPic" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/photo.png"/></Relationships>'));
  const types = strFromU8(entries['[Content_Types].xml']);
  if (!types.includes('Extension="png"')) entries['[Content_Types].xml'] = strToU8(types.replace(/<Default /, '<Default Extension="png" ContentType="image/png"/><Default '));
  return zipSync(entries);
};
const heading = title('Heading', [100, 40, 900, 80]);

// The smaller of two texts that overlap becomes a shape at its place, with its size; what was the larger one's place stays a region.
{
  const {deck, notKept} = await open(await deckOf([heading + text(Array.from({length: 12}, (_, index) => `Under ${index} and a line of words that runs across the whole width of its frame from side to side`), [100, 200, 600, 300]) + text(['Over', 'two'], [200, 250, 200, 100])]));
  assert.deepEqual(notKept, []);
  const [slide] = deck.slides;
  assert.match(slide.layout, /^custom:arrangement-/);
  assert.equal(slide.blocks.length, 1);
  assert.match(words(slide.blocks[0].text), /^Under 0/);
  assert.equal(slide.shapes.length, 1);
  assert.equal(words(slide.shapes[0].text), 'Over\ntwo');
  near(slide.shapes[0], [200, 250, 200, 100], 'the label');
  assert.deepEqual([slide.shapes[0].align, slide.shapes[0].verticalAlign, slide.shapes[0].padding, slide.shapes[0].layer], ['start', 'top', 0, undefined]);
  assert.ok(slide.shapes[0].text.every(run => run.fontSize === 12));
  // Its own export imports as itself: the size stays, and nothing is taken for the composition's.
  const again = await fromPptx(await toPptx(deck));
  assert.deepEqual(again.slides[0].shapes[0].text.map(run => run.fontSize).filter(Boolean).every(size => size === 12), true);
  assert.equal(again.slides[0].layout, slide.layout);
  assert.equal(again.slides[0].blocks.length, 1);
}

// Text under a picture is behind it, text on a picture before it; a label the grid has no room for floats, and the others stay blocks.
{
  const under = heading + text('Hidden', [220, 260, 100, 40]) + picture('Photo', [200, 200, 500, 400]) + text('Caption', [220, 500, 300, 60]);
  const row = heading + Array.from({length: 14}, (_, index) => text(`Cell${index + 1}`, [20 + index * 88, 300, 60 + index, 60])).join('');
  const {deck, notKept} = await open(withPicture(await deckOf([under, row])));
  assert.deepEqual(notKept, []);
  assert.deepEqual(deck.slides[0].shapes.map(shape => [words(shape.text), shape.layer]), [['Hidden', 'back'], ['Caption', undefined]]);
  assert.deepEqual(deck.slides[0].blocks.map(block => block.type), ['image']);
  const floating = deck.slides[1].shapes.map(shape => words(shape.text));
  assert.ok(floating.length > 0 && floating.length < 12, floating.join());
  assert.equal(floating.length + deck.slides[1].blocks.length, 14);
}

// A picture over the whole slide, behind everything, is the slide's background; a panel on it stays under the text and over the picture.
{
  const panel = `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Panel"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${off([80, 180, 800, 400])}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></p:spPr></p:sp>`;
  const {deck, notKept} = await open(withPicture(await deckOf([picture('Sea', [0, 0, 1280, 720]) + panel + heading + picture('Logo', [100, 200, 400, 300])])));
  assert.deepEqual(notKept, []);
  const [slide] = deck.slides;
  assert.equal(slide.design.background.type, 'image');
  assert.equal(slide.design.background.alt, 'Sea');
  assert.equal(slide.blocks.length, 1);
  assert.deepEqual(slide.shapes.map(shape => shape.layer), ['back']);
}

// A picture in the empty part of a text frame leaves the text where it is; of two pictures that overlap, the smaller is an overlay shape.
{
  const {deck, notKept} = await open(withPicture(await deckOf([
    heading + text('Short', [100, 200, 1000, 400]) + picture('Photo', [400, 450, 200, 100]),
    heading + picture('A', [100, 200, 400, 300]) + picture('B', [300, 300, 300, 300])
  ])));
  assert.deepEqual(notKept, []);
  assert.equal(deck.slides[0].shapes, undefined);
  assert.deepEqual(deck.slides[0].blocks.map(block => block.type).sort(), ['image', 'text']);
  const {blocks, shapes} = deck.slides[1], {image, ...frame} = shapes[0];
  assert.deepEqual([blocks.length, blocks[0].image.alt, shapes.length, image.alt], [1, 'A', 1, 'B']);
  assert.deepEqual(frame, {x: 0.234375, y: 0.416667, width: 0.234375, height: 0.416667});
}

// A long list keeps its size: it is not squeezed under a picture, and its gaps and blank entries follow the size of its entries.
{
  const entries = Array.from({length: 12}, (_, index) => (index % 4 === 3 ? '' : `Entry ${index + 1} with words that reach under the picture`));
  const {deck, notKept} = await open(withPicture(await deckOf([list(entries, [100, 180, 1000, 480], 2000) + picture('Photo', [500, 60, 200, 240])])));
  assert.deepEqual(notKept, []);
  const [slide] = deck.slides;
  assert.deepEqual([slide.blocks.length, slide.blocks[0].items.length, slide.shapes[0].image.alt], [1, 12, 'Photo']);
  assert.equal(slide.composition.maxFontSizePx, 26.67);
}

// Raised and lowered text in a shape exports, and comes back.
{
  const text = [{text: 'x', fontSize: 14}, {text: '2', fontSize: 14, superscript: true}, {text: ' H', fontSize: 14}, {text: '2', fontSize: 14, subscript: true}];
  const deck = {slides: [{title: 'Formula', shapes: [{shape: 'rect', x: 0.2, y: 0.4, width: 0.3, height: 0.2, text}]}]};
  const bytes = await toPptx(deck), xml = strFromU8(unzipSync(bytes)['ppt/slides/slide1.xml']);
  assert.match(xml, /baseline="30000"/);
  assert.match(xml, /baseline="-25000"/);
  const said = (await fromPptx(bytes)).slides[0].shapes[0].text.map(run => Object.fromEntries(Object.entries(run).filter(([, value]) => value !== false)));
  assert.deepEqual(said, text);
}
console.log('Overlapping text keeps its place: floating text, picture backgrounds, empty frame parts and raised text passed.');
