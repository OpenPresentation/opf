// E7: an arrowhead is sized in line widths (2, 3 or 5 for small, medium and large), measured on a line width of at least 0.7 mm, as
// PowerPoint draws the a:headEnd and a:tailEnd the export writes. A thin line's heads were drawn smaller than PowerPoint's: a 2 px
// (1.5 pt) line with large heads drew a 10 px head where PowerPoint draws one about 13 px wide.
import assert from 'node:assert/strict';
import {ARROWHEAD_MIN_LINE_WIDTH} from '../src/shapes.js';
import {toSvg} from '../dist/index.js';

assert.ok(Math.abs(ARROWHEAD_MIN_LINE_WIDTH - 2.6457) < 0.001, `0.7 mm at 96 px per inch: ${ARROWHEAD_MIN_LINE_WIDTH}`);
const triangle = (svg) => {
  const match = svg.match(/d="M0 0L(-[\d.]+) ([\d.]+)L(-[\d.]+) (-[\d.]+)Z"/);
  assert.ok(match, 'a triangle head');
  return {length: -Number(match[1]), width: 2 * Number(match[2])};
};
const deck = (width, end) => ({name: 'Heads', slides: [{title: 'Arrowheads', shapes: [{shape: { name: 'line', stroke: {color: '#101820', width, end} }, x: 0.1, y: 0.5, width: 0.6, height: 0}]}]});
const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 0.01, `${label}: ${actual} vs ${expected}`);

for (const [lineWidth, base] of [[1, ARROWHEAD_MIN_LINE_WIDTH], [2, ARROWHEAD_MIN_LINE_WIDTH], [4, 4]]) {
  const large = triangle(await toSvg(deck(lineWidth, {type: 'triangle', width: 'large', length: 'large'}), 1));
  close(large.width, 5 * base, `${lineWidth} px line, large width`);
  close(large.length, 5 * base, `${lineWidth} px line, large length`);
  const mixed = triangle(await toSvg(deck(lineWidth, {type: 'triangle', width: 'small', length: 'medium'}), 1));
  close(mixed.width, 2 * base, `${lineWidth} px line, small width`);
  close(mixed.length, 3 * base, `${lineWidth} px line, medium length`);
}
// The case that was reported: a 2 px line with large heads is about 13.2 px, not 10.
close(triangle(await toSvg(deck(2, {type: 'triangle', width: 'large', length: 'large'}), 1)).width, 13.23, 'a 1.5 pt line with large heads');
console.log('E7 arrowheads: ok');
