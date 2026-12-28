// E7: a quote in a middle-anchored region sat high on the slide when the auto row under it held an authored row (a small picture
// beside a name, composition.mode "row"): the row was measured as the stack of its blocks, and a picture as 1/1.6 of its width
// whatever its aspectRatio, so the auto row took far more height than it drew and the quote's region shrank. An authored row is
// now as tall as its tallest block in its share of the width, and a picture with its own proportions is as tall as its frame.
import assert from 'node:assert/strict';
import test from 'node:test';
import {composeSlide} from '../dist/composition.js';
import {resolveSlideContext} from '../dist/index.js';

const picture = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPQiOrRiOphgFAAHAYEOXYctK0AAAAASUVORK5CYII=';
const layout = {name: 'Quote over a byline', direction: 'column', regions: [
  {name: 'body', size: 1, anchor: {y: 'middle'}, accepts: ['quote']},
  {direction: 'row', size: 'auto', regions: [{name: 'spacer', size: 3, empty: 'keep'}, {name: 'byline', size: 1, anchor: {y: 'middle'}}]},
]};
const quote = {region: 'body', quote: {text: 'Good tools disappear into the work they make possible.'}};
const compose = (byline) => {
  const deck = {name: 'Bylines', catalogs: {custom: {layouts: {'quote-byline': layout}}}, slides: [{layout: 'quote-byline', blocks: [quote, {region: 'byline', ...byline}]}]};
  const context = resolveSlideContext(deck, 0, {});
  const result = composeSlide(context.slide, context.options);
  const region = (name) => result.regions.find((entry) => entry.name === name).box;
  return {result, body: region('body'), byline: region('byline'), item: (path) => result.items.find((entry) => entry.path === `slides.0.blocks.1.${path}`)};
};

test('an authored row is as tall as its tallest block, not the stack of its blocks', () => {
  const words = compose({composition: {mode: 'row', weights: [1, 3]}, blocks: [{text: 'A'}, {text: 'A workshop note'}]});
  const name = words.item('blocks.1.text');
  assert.ok(words.byline.height < 100, `the byline row is one block tall: ${words.byline.height}`);
  assert.ok(name.box.height >= name.text.lines.length * name.text.lineHeight && !name.text.overflow, 'the name still fits its row');
  const stacked = compose({blocks: [{text: 'A'}, {text: 'A workshop note'}]});
  assert.ok(stacked.byline.height > words.byline.height + 5, `a column of the same blocks is taller: ${stacked.byline.height} vs ${words.byline.height}`);
});

test('a picture beside a name leaves the quote in the middle of the slide', () => {
  const {body, byline, item, result} = compose({composition: {mode: 'row', weights: [1, 3]}, blocks: [{image: { src: picture, alt: 'A portrait', fit: 'cover', aspectRatio: 1 }}, {text: 'A workshop note'}]});
  const image = item('blocks.0.image');
  // The row holds the picture as a square as wide as its share, and is no taller than that square or the name (with the raster padding).
  const name = item('blocks.1.text').text, tallest = Math.max(image.box.width, name.lines.length * name.lineHeight);
  assert.ok(byline.height >= image.box.width - 0.5 && byline.height <= tallest + 16, `byline ${byline.height}, picture share ${image.box.width}, name ${name.lines.length * name.lineHeight}`);
  assert.ok(body.height > 480, `the quote keeps most of the slide: ${body.height}`);
  const quoteItem = result.items.find((entry) => entry.field === 'quote');
  const middle = quoteItem.box.y + quoteItem.box.height / 2;
  assert.ok(Math.abs(middle - (body.y + body.height / 2)) < 1, 'the quote is in the middle of its region');
  assert.ok(middle > 290, `the quote is not pushed up the slide: its middle is at ${middle}`);
});

test('a picture with an aspectRatio asks for the height of its frame', () => {
  for (const [aspectRatio, shape] of [[2, undefined], [1, 'ellipse'], [1.5, undefined]]) {
    const {byline} = compose({blocks: [{image: { src: picture, alt: 'A portrait', fit: 'cover', ...(shape ? {shape} : {aspectRatio}) }}]});
    const expected = byline.width / (shape === 'ellipse' ? 1 : aspectRatio);
    assert.ok(Math.abs(byline.height - expected) < 2, `aspect ${shape ?? aspectRatio}: ${byline.height} vs ${expected}`);
  }
});
