// opf#1479: Keynote writes a picture's object name (with its title in front) as the description. OPF's own object name is no alt text.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../dist/index.js';

const src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const files = unzipSync(await toPptx({slides: [{title: 'Harbor', blocks: [{type: 'image', image: {src, alt: 'Harbor at dusk'}}]}]}, {provenance: false}));
const slide = 'ppt/slides/slide1.xml', xml = strFromU8(files[slide]);
const picture = /<p:cNvPr\b[^>]*name="OPF image 1"[^>]*>/.exec(xml)?.[0];
assert.ok(picture, 'the export names the picture');
const read = async (name, descr) => {
  const codes = [];
  const next = xml.replace(picture, picture.replace(/name="[^"]*"/, `name="${name}"`).replace(/descr="[^"]*"/, `descr="${descr}"`));
  const deck = await fromPptx(zipSync({...files, [slide]: strToU8(next)}), {onDiagnostic: ({code}) => codes.push(code)});
  return [deck.slides[0].blocks.find(block => block.image).image.alt, codes.includes('generated-alt-dropped')];
};
for (const name of ['OPF image 1', 'HarborOPF image 1', 'OPF smartart slides.15.blocks.0.items', 'OPF smartart fallback slides.0.blocks.0.items']) assert.deepEqual(await read(name, name), [undefined, true], name);
// Written descriptions stay: the authored one, one that mentions the name, and one that equals a name OPF did not give.
assert.deepEqual(await read('OPF image 1', 'Harbor at dusk'), ['Harbor at dusk', false]);
assert.deepEqual(await read('Picture 4', 'OPF image 1'), ['OPF image 1', false]);
assert.deepEqual(await read('Harbor', 'Harbor'), ['Harbor', false]);
console.log('import-keynote-picture-name passed: an object name is not alt text.');
