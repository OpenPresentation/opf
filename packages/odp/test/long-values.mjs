// A length is read in time proportional to its own length. A 6,000-character value that did not match used to take about ten seconds.
import assert from 'node:assert/strict';
import { lengthToPt } from '../src/read.js';

const long = '7'.repeat(3000) + ' '.repeat(3000) + '?';
const start = performance.now();
assert.equal(lengthToPt(long), undefined);
assert.ok(performance.now() - start < 3000);
for (const [value, points] of [['72pt', 72], [' 1in ', 72], ['-.5pt', -0.5], ['12', 12], ['1.pt', undefined], ['50%', undefined]]) assert.equal(lengthToPt(value), points, value);
console.log('ODP lengths: read in one pass.');
