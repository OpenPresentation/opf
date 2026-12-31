// `convert` and `open` of the main package with this package given as a module (`engines.keyx`), as a browser or a worker gives it.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { convert, open } from '@openpresentation/opf';
import { fromKeyx, toKeyx } from '../dist/index.js';

const calls = [];
const keyx = {
  toKeyx: (...values) => (calls.push('toKeyx'), toKeyx(...values)),
  fromKeyx: (...values) => (calls.push('fromKeyx'), fromKeyx(...values)),
};
const deck = { name: 'Harbor', slides: [{ title: 'Ships', list: ['One', 'Two'] }] };
const { files } = await convert(deck, { format: 'keyx', engines: { keyx }, catalogs: [gallery] });
assert.equal(files.length, 1);
assert.match(files[0].name, /\.keyx$/);
for (const from of [undefined, 'keyx']) {
  const back = await open(files[0].bytes, { ...(from ? { from } : {}), engines: { keyx }, catalogs: [gallery] });
  assert.equal(back.slides[0].title, 'Ships');
}
assert.deepEqual(calls, ['toKeyx', 'fromKeyx', 'fromKeyx']);
await assert.rejects(convert(deck, { format: 'keyx', engines: { keyx: {} }, catalogs: [gallery] }), /engines\.keyx does not provide toKeyx, fromKeyx/);
console.log('keyx-given-engine: ok');
