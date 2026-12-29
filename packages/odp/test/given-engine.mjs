// `convert` and `open` of the main package with this package given as a module (`engines.odp`), as a browser or a worker gives it.
import assert from 'node:assert/strict';
import { gallery } from '@openpresentation/gallery';
import { convert, open } from '@openpresentation/opf';
import { fromOdp, toOdp } from '../dist/index.js';

const calls = [];
const odp = {
  toOdp: (...values) => (calls.push('toOdp'), toOdp(...values)),
  fromOdp: (...values) => (calls.push('fromOdp'), fromOdp(...values)),
};
const deck = { name: 'Harbor', slides: [{ title: 'Ships', list: ['One', 'Two'] }] };
const { files } = await convert(deck, { format: 'odp', engines: { odp }, catalogs: [gallery] });
assert.equal(files.length, 1);
assert.match(files[0].name, /\.odp$/);
for (const from of [undefined, 'odp']) {
  const back = await open(files[0].bytes, { ...(from ? { from } : {}), engines: { odp }, catalogs: [gallery] });
  assert.equal(back.slides[0].title, 'Ships');
}
assert.deepEqual(calls, ['toOdp', 'fromOdp', 'fromOdp']);
await assert.rejects(convert(deck, { format: 'odp', engines: { odp: {} }, catalogs: [gallery] }), /engines\.odp does not provide toOdp, fromOdp/);
console.log('odp-given-engine: ok');
