// A theme whose cards have no frame (fill, line and padding none) gives its cards no padding: their text stands on the slide. A surface that is drawn
// (an emphasis tile, block or group, or a fill of its own) keeps the standard margin; a padding the author writes on it still counts.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {composeSlide} from '../dist/composition.js';
import {resolveSlideContext} from '../dist/index.js';

const card = {fill: 'none', stroke: 'none', padding: 0, radius: 0}, words = ['Sales grew 12 percent this year.', 'Two new regions opened.', 'Costs fell for the third quarter.'];
const compose = (slide, own = card) => { const context = resolveSlideContext({name: 'Cards', design: {card: own}, slides: [slide]}, 0); return composeSlide(context.slide, context.options); };
const itemOf = (result, path) => result.items.find(item => item.path.startsWith(path));
const room = (outer, inner) => ({left: inner.x - outer.x, top: inner.y - outer.y});

test('a block on the emphasis surface keeps its margin beside frameless cards', () => {
  const result = compose({title: 'T', blocks: words.map((text, index) => ({text, ...(index ? {} : {surface: 'emphasis'})}))});
  const {left, top} = room(result.emphasis.box, itemOf(result, 'slides.0.blocks.0').box);
  assert.ok(left >= 20 && top >= 8, `${left} by ${top}`);
});

test('so does a block with a fill of its own, and its own padding still counts', () => {
  for (const [surface, least, most] of [[{fill: '#1F2937'}, 20, 40], [{fill: '#1F2937', padding: 4}, 4, 4], [{fill: '#1F2937', padding: 0}, 0, 0]]) {
    const result = compose({title: 'T', blocks: [{text: words[0], surface}, {text: words[1]}]});
    const {left} = room(result.blockSurfaces[0].box, itemOf(result, 'slides.0.blocks.0').box);
    assert.ok(left >= least && left <= most, `${JSON.stringify(surface)}: ${left}`);
  }
});

test('a frameless card itself has none, and a framed card with no padding stays as written', () => {
  const plain = compose({title: 'T', blocks: [{text: words[0], surface: 'card'}, {text: words[1]}]});
  assert.equal(room(plain.blockSurfaces[0].box, itemOf(plain, 'slides.0.blocks.0').box).left, 0);
  const framed = compose({title: 'T', blocks: [{text: words[0], surface: 'emphasis'}, {text: words[1]}]}, {padding: 0});
  assert.equal(room(framed.emphasis.box, itemOf(framed, 'slides.0.blocks.0').box).left, 0);
});
