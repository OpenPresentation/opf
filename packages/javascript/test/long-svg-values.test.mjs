import assert from 'node:assert/strict';
import {test} from 'node:test';
import {composeSlide, intrinsicImageSize, stopDeclarationList} from '../dist/composition.js';
import {validate} from '../dist/index.js';

// Reading a value takes time in proportion to its length: a 6,000-character value that is no length used to take about ten seconds.
const quick = (label, run) => {
  const start = performance.now(), result = run(), took = performance.now() - start;
  assert.ok(took < 2000, `${label} took ${Math.round(took)} ms`);
  return result;
};
const long = '7'.repeat(3000) + ' '.repeat(3000) + '?';
const svg = (width, note = '') => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="10"><desc>${note}</desc></svg>`);

test('a long width that is no length is refused at once', () => {
  assert.equal(quick('intrinsicImageSize', () => intrinsicImageSize(svg(long, 1))), undefined);
  quick('composeSlide', () => composeSlide({image: svg(long, 2)}));
  quick('validate', () => validate({name: 'Long width', slides: [{title: 'One', image: svg(long, 3)}]}));
});
test('the lengths a picture may have still read', () => {
  for (const [width, expected] of [['12', 12], ['.5', 0.5], ['1.5px', 1.5], [' 2IN ', 192], ['007', 7], ['72pt', 96]]) assert.equal(intrinsicImageSize(svg(width)).width, expected, width);
  for (const width of ['1.', '1.5.2', '-3', '1e2', '1 2', 'px', '2em']) assert.equal(intrinsicImageSize(svg(width)), undefined, width);
});
test('a long style value keeps its bytes and is read at once', () => {
  const css = `fill:a${' '.repeat(6000)}b;stop-color:hsl(0,100%,50%) !important `;
  assert.equal(quick('stopDeclarationList', () => stopDeclarationList(css, () => {})), css.replace('hsl(0,100%,50%)', '#ff0000'));
});
test('a style list whose color has an alpha ends with one stop-opacity', () => {
  assert.equal(stopDeclarationList('stop-color: hsla(0,100%,50%,.5) ; ', () => {}), 'stop-color: #ff0000;stop-opacity:0.5');
  assert.equal(stopDeclarationList('stop-color:hsla(0,100%,50%,.5);stop-opacity:.5 !important', () => {}), 'stop-color:#ff0000;stop-opacity:0.25 !important');
});
