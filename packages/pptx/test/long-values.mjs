// The export and the import read a picture's lengths, a footer's tokens and an ODP length in time proportional to their length. A
// 6,000-character value that did not match used to take about ten seconds.
import assert from 'node:assert/strict';
import {toPptx} from '../dist/index.js';
import {isBuiltinTemplate} from '../dist/furniture-fields.js';
import {lengthToPt} from '../dist/odp-read.js';
import {svgIntrinsicSize} from '../dist/svg-image.js';

const quick = async (label, run) => {
  const start = performance.now(), result = await run(), took = performance.now() - start;
  assert.ok(took < 3000, `${label} took ${Math.round(took)} ms`);
  return result;
};
const long = '7'.repeat(3000) + ' '.repeat(3000) + '?';
const picture = width => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="10"><rect width="1" height="1"/></svg>`).toString('base64')}`;
const deck = width => ({name: 'Long values', slides: [{title: 'One', image: picture(width)}]});

await toPptx(deck('10'));
await quick('toPptx', () => toPptx(deck(long)));
assert.equal(await quick('svgIntrinsicSize', () => svgIntrinsicSize({width: long, height: '10'})), null);
assert.equal(await quick('lengthToPt', () => lengthToPt(long)), undefined);
await quick('isBuiltinTemplate', () => isBuiltinTemplate(`{{${' '.repeat(6000)}{{}}`));

assert.deepEqual(svgIntrinsicSize({width: '1in', height: ' 48PX '}), {width: 96, height: 48});
assert.deepEqual(svgIntrinsicSize({width: '1.', height: '1e2'}), {width: 1, height: 100});
for (const [value, points] of [['72pt', 72], [' 1in ', 72], ['-.5pt', -0.5], ['12', 12], ['1.pt', undefined], ['50%', undefined]]) assert.equal(lengthToPt(value), points, value);
assert.equal(isBuiltinTemplate('{{ deck.name }} {{slide.number|1}}'), true);
assert.equal(isBuiltinTemplate('{{ customer }}'), false);
console.log('Long values: read in one pass.');
