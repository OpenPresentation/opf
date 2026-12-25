// A category label of very many words is split in two near its middle: it used to be measured at every split.
import assert from 'node:assert/strict';
import {toSvg} from '../dist/svg.js';

const draw = label => toSvg({slides: [{chart: {type: 'bar', data: {columns: ['Name', 'Value'], rows: [[label, 1], ['b', 2]]}}}]})[0];
const start = performance.now();
draw('| '.repeat(8000));
const took = performance.now() - start;
assert.ok(took < 3000, `took ${Math.round(took)} ms`);
console.log('A chart label of many words is drawn at once.');
