// FR-21: a sized picture or shape block exports its geometry only: the native picture and the native shape sit at core's sized frame,
// centered in the block's cell. An unchanged picture reads back with its size from its OPF_IMAGE_V1 tag, and an unchanged shape block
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
    {title: 'Our team lead', blocks: [{composition: {mode: 'column'}, blocks: [{image: {src: png, alt: 'A portrait of the team lead'}, shape: 'ellipse', size: {widthPx: 150}}, {text: 'Ada Park leads the field team and plans every route.'}]}, {text: 'She joined in the second year.'}]},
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

// Import: both blocks read back with their sizes.
{
  const found = [];
  const back = await fromPptx(bytes, {onDiagnostic: entry => found.push(entry)});
  assert.deepEqual(errorsOf(back), []);
  const picture = blockAt(back, 0, 0, 0);
  assert.equal(picture.shape, 'ellipse');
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
