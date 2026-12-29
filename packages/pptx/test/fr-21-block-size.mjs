// FR-21: a sized picture or shape block exports its geometry only: the native picture and the native shape sit at core's sized frame,
// placed in its cell by its own anchor, its container's or its region's, else where the engine places the cell's other blocks. An unchanged picture reads back with its size from its OPF_IMAGE_V1 tag, and an unchanged shape block
// from the slide's content topology; a deck without a size exports and imports exactly as before.
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {composeSlide} from '@openpresentation/opf/composition';
import {fromPptx, toPptx} from '../dist/index.js';

const dec = new TextDecoder();
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const emu = px => Math.round(px * 9525);
const source = () => ({
  $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Sizes', language: 'en-US',
  slides: [
    {title: 'Our team lead', blocks: [{composition: {mode: 'column'}, blocks: [{image: { src: png, alt: 'A portrait of the team lead', shape: 'ellipse' }, size: {widthPx: 150}}, {text: 'Ada Park leads the field team and plans every route.'}]}, {text: 'She joined in the second year.'}]},
    {title: 'Steps', blocks: [{composition: {mode: 'column'}, blocks: [{shape: 'rightArrow', size: {width: 0.6}, text: 'Step three'}, {text: 'The third step ships the plan.'}]}, {text: 'Beside the steps.'}]},
  ],
});
assert.equal(validate(source(), {only: ['format']}).valid, true);
const errorsOf = deck => validate(deck, {only: ['format']}).findings.filter(finding => finding.severity === 'error');
const blockAt = (deck, slide, ...path) => path.reduce((block, index) => block.blocks[index], deck.slides[slide]);
const frameOf = (xml, name) => {
  const at = xml.indexOf(`name="${name}"`);
  assert.ok(at > 0, `${name} is exported`);
  const [, x, y, w, h] = /<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(xml.slice(at));
  return {x: Number(x), y: Number(y), w: Number(w), h: Number(h)};
};

const deck = source();
const diagnostics = [];
const bytes = await toPptx(deck, {onDiagnostic: entry => diagnostics.push(entry)});
assert.deepEqual(diagnostics.filter(entry => entry.severity === 'error'), []);
const entries = unzipSync(bytes);

// Geometry: the picture and the shape are at core's sized frames.
{
  const composed = composeSlide(deck.slides[0], {presentation: deck});
  const picture = composed.items.find(item => item.path === 'slides.0.blocks.0.blocks.0.image').image.box;
  assert.ok(Math.abs(picture.width - 150) < 0.6 && Math.abs(picture.height - 150) < 0.6, '150 px across');
  const frame = frameOf(dec.decode(entries['ppt/slides/slide1.xml']), 'OPF image 1');
  for (const [key, value] of Object.entries({x: picture.x, y: picture.y, w: picture.width, h: picture.height})) assert.ok(Math.abs(frame[key] - emu(value)) <= 9525, `picture ${key}`);
  assert.match(dec.decode(entries['ppt/slides/slide1.xml']), /prst="ellipse"/);
}
{
  const composed = composeSlide(deck.slides[1], {presentation: deck, slideIndex: 1});
  const shape = composed.items.find(item => item.path === 'slides.1.blocks.0.blocks.0.shape').shape.box;
  const frame = frameOf(dec.decode(entries['ppt/slides/slide2.xml']), 'OPF shape slides.1.blocks.0.blocks.0.shape');
  for (const [key, value] of Object.entries({x: shape.x, y: shape.y, w: shape.width, h: shape.height})) assert.ok(Math.abs(frame[key] - emu(value)) <= 9525, `shape ${key}`);
}

// A sized picture and a sized shape in a region anchored top, middle, bottom and with no anchor: the native frames are core's.
{
  const layout = anchor => ({name: 'Media beside text', direction: 'column', regions: [{name: 'title'}, {direction: 'row', regions: [{name: 'media', accepts: ['image', 'shape'], max: 1, ...(anchor ? {anchor: {y: anchor}} : {})}, {name: 'body', accepts: ['text'], max: 1}]}]});
  const anchors = ['top', 'middle', 'bottom', undefined];
  const words = {text: 'Surveyors count every nest from the boat in spring and autumn. The counts go into the site list the same evening.'};
  const anchored = {
    $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Anchored sizes', language: 'en-US',
    catalogs: {custom: {layouts: Object.fromEntries(anchors.map(anchor => [`media-${anchor ?? 'none'}`, layout(anchor)]))}},
    slides: anchors.flatMap(anchor => [
      {title: 'Survey site', layout: `media-${anchor ?? 'none'}`, blocks: [{image: { src: png, alt: 'Survey site', aspectRatio: 1.5 }, size: {width: 0.5}}, words]},
      {title: 'Next step', layout: `media-${anchor ?? 'none'}`, blocks: [{shape: 'rightArrow', size: {widthPx: 200}, text: 'Next'}, words]},
    ]),
  };
  assert.deepEqual(errorsOf(anchored), []);
  const files = unzipSync(await toPptx(anchored));
  const tops = [];
  for (const [index, slide] of anchored.slides.entries()) {
    const composed = composeSlide(slide, {presentation: anchored, slideIndex: index, layout: anchored.catalogs.custom.layouts[slide.layout]});
    const picture = slide.blocks[0].image !== undefined;
    const item = composed.items.find(entry => entry.path === `slides.${index}.blocks.0.${picture ? 'image' : 'shape'}`);
    const box = picture ? item.image.box : item.shape.box;
    const xml = dec.decode(files[`ppt/slides/slide${index + 1}.xml`]);
    const frame = frameOf(xml, picture ? /name="(OPF image \d+)"/.exec(xml)[1] : `OPF shape slides.${index}.blocks.0.shape`);
    for (const [key, value] of Object.entries({x: box.x, y: box.y, w: box.width, h: box.height})) assert.ok(Math.abs(frame[key] - emu(value)) <= 9525, `slide ${index + 1} ${key}`);
    if (picture) tops.push(frame.y);
  }
  // Top, middle, bottom: the picture moves down; with no anchor it is at the top.
  assert.ok(tops[0] < tops[1] && tops[1] < tops[2], `tops ${tops}`);
  assert.ok(Math.abs(tops[3] - tops[0]) <= 9525, 'no anchor: the top');
}

// A sized picture in a region anchored x start and x end: the native frames are core's, at that side of the region.
{
  const layout = x => ({name: 'Media beside text', direction: 'column', regions: [{name: 'title'}, {direction: 'row', regions: [{name: 'media', accepts: ['image', 'shape'], max: 1, anchor: {x}}, {name: 'body', accepts: ['text'], max: 1}]}]});
  const sides = ['start', 'end'];
  const across = {
    $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Region sides', language: 'en-US',
    catalogs: {custom: {layouts: Object.fromEntries(sides.map(x => [`media-${x}`, layout(x)]))}},
    slides: sides.map(x => ({title: 'Survey site', layout: `media-${x}`, blocks: [{image: { src: png, alt: 'Survey site', shape: 'ellipse' }, size: {widthPx: 150}}, {text: 'Surveyors count every nest from the boat in spring and autumn. The counts go into the site list the same evening.'}]})),
  };
  assert.deepEqual(errorsOf(across), []);
  const files = unzipSync(await toPptx(across));
  for (const [index, slide] of across.slides.entries()) {
    const composed = composeSlide(slide, {presentation: across, slideIndex: index, layout: across.catalogs.custom.layouts[slide.layout]});
    const box = composed.items.find(entry => entry.path === `slides.${index}.blocks.0.image`).image.box, region = composed.regions.find(entry => entry.name === 'media').box;
    const edge = sides[index] === 'start' ? box.x - region.x : region.x + region.width - box.x - box.width;
    assert.ok(Math.abs(edge) <= 1, `${sides[index]}: at the region's ${sides[index]}`);
    const xml = dec.decode(files[`ppt/slides/slide${index + 1}.xml`]);
    const frame = frameOf(xml, /name="(OPF image \d+)"/.exec(xml)[1]);
    for (const [key, value] of Object.entries({x: box.x, y: box.y, w: box.width, h: box.height})) assert.ok(Math.abs(frame[key] - emu(value)) <= 9525, `region ${sides[index]} ${key}`);
  }
}

// A row anchored y middle and an automatic row of a sized badge and a paragraph: the native frames are core's, in the middle of the
// row with the text beside them (the container's anchor, and with none the place the engine gives the row's short blocks).
{
  const rows = {
    $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Rows', language: 'en-US',
    slides: [
      {title: 'The south marsh site', composition: {mode: 'row', anchor: {y: 'middle'}}, blocks: [{text: 'Eight counting points on the boardwalk.'}, {image: { src: png, alt: 'Hills at the south marsh', shape: 'ellipse' }, size: {widthPx: 200}}]},
      {title: 'Certified sites', blocks: [{shape: 'star5', size: {widthPx: 140}, text: '42'}, {text: "Forty-two sites passed the season's audit, eight more than last year. Each one has a full set of spring and autumn counts."}]},
    ],
  };
  assert.deepEqual(errorsOf(rows), []);
  const files = unzipSync(await toPptx(rows));
  for (const [index, path, name] of [[0, 'slides.0.blocks.1.image', /name="(OPF image \d+)"/], [1, 'slides.1.blocks.0.shape', 'OPF shape slides.1.blocks.0.shape']]) {
    const composed = composeSlide(rows.slides[index], {presentation: rows, slideIndex: index});
    const entry = composed.items.find(item => item.path === path), box = entry.image?.box ?? entry.shape.box;
    const text = composed.items.find(item => item.path.endsWith('.text') && item.path !== path && item.path.includes('.blocks.')).box;
    assert.ok(Math.abs(box.y + box.height / 2 - (text.y + text.height / 2)) <= 1, `slide ${index + 1}: level with the text`);
    const xml = dec.decode(files[`ppt/slides/slide${index + 1}.xml`]);
    const frame = frameOf(xml, typeof name === 'string' ? name : name.exec(xml)[1]);
    for (const [key, value] of Object.entries({x: box.x, y: box.y, w: box.width, h: box.height})) assert.ok(Math.abs(frame[key] - emu(value)) <= 9525, `row slide ${index + 1} ${key}`);
  }
}

// Import: both blocks read back with their sizes.
{
  const found = [];
  const back = await fromPptx(bytes, {onDiagnostic: entry => found.push(entry)});
  assert.deepEqual(errorsOf(back), []);
  const picture = blockAt(back, 0, 0, 0);
  assert.equal(picture.image.shape, 'ellipse');
  assert.deepEqual(picture.size, {widthPx: 150});
  const arrow = blockAt(back, 1, 0, 0);
  assert.equal(arrow.shape, 'rightArrow');
  assert.deepEqual(arrow.size, {width: 0.6});
  assert.equal(arrow.aspectRatio, undefined, 'the frame kept the preset proportions, so no aspectRatio is invented');
}

// Without a size the same deck imports without one.
{
  const plain = source();
  delete blockAt(plain, 0, 0, 0).size;
  delete blockAt(plain, 1, 0, 0).size;
  const back = await fromPptx(await toPptx(plain));
  assert.equal(blockAt(back, 0, 0, 0).size, undefined);
  assert.equal(blockAt(back, 1, 0, 0).size, undefined);
}

console.log('fr-21-block-size: ok');
