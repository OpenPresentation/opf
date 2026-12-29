import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '../src/index.js';

const limits = [11906, 100000, 800000, 950000];
const shapes = limits.map((_, i) => ({shape: { name: 'rectangle', stroke: {color: 'accent1', width: 2, miterLimit: 2} }, x: 0.1 + 0.2 * i, y: 0.3, width: 0.1, height: 0.1}));
const entries = unzipSync(await toPptx({slides: [{title: 'Joins', shapes}]}, {provenance: false}));
const part = 'ppt/slides/slide1.xml';
let index = 0;
entries[part] = strToU8(strFromU8(entries[part]).replaceAll('<a:miter lim="200000"/>', () => `<a:miter lim="${limits[index++]}"/>`));
assert.equal(index, limits.length);
const {slides: [slide]} = await fromPptx(zipSync(entries));
assert.deepEqual(slide.shapes.map(shape => shape.shape.stroke.miterLimit), [1, 1, undefined, 9.5]);
