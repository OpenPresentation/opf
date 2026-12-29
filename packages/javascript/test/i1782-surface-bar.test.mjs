import assert from 'node:assert/strict';
import test from 'node:test';
import {composeSlide, resolveCardStyle} from '../dist/composition.js';
import {validate} from '../dist/index.js';

// #1782: `bar` on a surface object and on design.card, a strip of the frame's outline along one edge.
const compose = (slide, presentation = {}) => composeSlide(slide, {width: 1280, height: 720, presentation: {...presentation, slides: [slide]}, slideIndex: 0});
const cards = ['One', 'Two', 'Three'].map(text => ({text: `${text} is a sentence on a card of its own.`}));
const bars = composed => composed.blockSurfaces.map(entry => entry.items.find(item => item.path.endsWith('.surface.bar')));
const near = (a, b, message) => assert.ok(Math.abs(a - b) < .01, `${message ?? ''} ${a} is not ${b}`);

test('a surface bar runs along its edge, inside the frame and over its border', () => {
  for (const edge of ['start', 'end', 'top', 'bottom']) for (const language of ['en', 'ar']) {
    const slide = {title: 'Bars', blocks: [{text: 'A callout.', surface: {preset: 'card', bar: {edge, width: 10, color: 'accent2'}}}, {text: 'Beside it.'}]};
    const composed = compose(slide, {language}), [bar] = bars(composed), {box} = composed.blockSurfaces[0], item = composed.items.find(entry => entry.blockSurface === 0);
    const side = edge === 'top' || edge === 'bottom' ? edge : (edge === 'end') !== (language === 'ar') ? 'right' : 'left';
    assert.equal(bar.payload.fill, 'accent2');
    // Half of the 1 px border is outside the frame, and the bar covers it.
    const reach = 10.5, upright = side === 'left' || side === 'right';
    near(upright ? bar.box.width : bar.box.height, reach, `${edge} ${language}`);
    near(upright ? bar.box.height : bar.box.width, (upright ? box.height : box.width) + 1);
    near(side === 'right' ? bar.box.x + bar.box.width : side === 'left' ? bar.box.x : side === 'top' ? bar.box.y : bar.box.y + bar.box.height, side === 'right' ? box.x + box.width + .5 : side === 'left' ? box.x - .5 : side === 'top' ? box.y - .5 : box.y + box.height + .5);
    // The content keeps its padding from the bar.
    const inset = {left: item.box.x - box.x, right: box.x + box.width - item.box.x - item.box.width, top: item.box.y - box.y, bottom: box.y + box.height - item.box.y - item.box.height};
    assert.ok(inset[side] >= 10 + 12, `${edge} ${language}: ${JSON.stringify(inset)}`);
  }
});

test('design.card gives every card a bar, and a card takes it off or changes a field', () => {
  const design = {surface: 'card', card: {bar: {width: 8, color: 'accent3'}}};
  const slide = {title: 'Cards', design, blocks: [cards[0], {...cards[1], surface: {preset: 'card', bar: 'none'}}, {...cards[2], surface: {preset: 'card', bar: {color: 'accent4'}}}]};
  const composed = compose(slide), drawn = Object.fromEntries(composed.blockSurfaces.map(entry => [entry.path, entry.items.find(item => item.path.endsWith('.surface.bar'))]));
  assert.equal(drawn['slides.0.blocks.0'].payload.fill, 'accent3');
  assert.equal(drawn['slides.0.blocks.1'], undefined);
  assert.equal(drawn['slides.0.blocks.2'].payload.fill, 'accent4');
  near(drawn['slides.0.blocks.2'].box.width, 8.5);
  const at = index => { const item = composed.items.find(entry => entry.path === `slides.0.blocks.${index}.text`), {box} = composed.blockSurfaces[item.blockSurface]; return item.box.x - box.x; };
  near(at(0) - at(1), 8, 'the room of the bar');
  near(at(2), at(0));
  assert.deepEqual(resolveCardStyle([{bar: {color: 'accent2'}}, {bar: {edge: 'top', width: 4}}]), {bar: {edge: 'top', width: 4, color: 'accent2'}});
  assert.deepEqual(resolveCardStyle([{bar: 'none'}, {bar: {edge: 'top'}}]), {bar: 'none'});
});

test('a bar takes at most a quarter of its surface, and a card of another shape draws none', () => {
  const deck = card => compose({title: 'Cards', design: {surface: 'card', card}, blocks: cards});
  assert.equal(bars(deck({shape: 'ellipse', bar: {color: 'accent1'}})).filter(Boolean).length, 0);
  for (const bar of bars(deck({shape: { name: 'rectangle', stroke: 'none' }, bar: {width: 40}}))) near(bar.box.width, 40);
  const small = compose({title: 'Small', blocks: [{text: 'x', size: {widthPx: 60, heightPx: 60}, surface: {preset: 'card', stroke: 'none', padding: 0, bar: {width: 40}}}, {text: 'y'}]});
  for (const [index, bar] of bars(small).entries()) if (bar) assert.ok(bar.box.width <= small.blockSurfaces[index].box.width / 4 + .01);
});

test('the format check takes the bar on a box and refuses it with another shape', () => {
  const check = surface => validate({slides: [{blocks: [{text: 'A', surface}]}]}).valid;
  for (const bar of ['none', {edge: 'start'}, {width: 6}, {color: 'accent1'}, {edge: 'bottom', width: 12, color: '#112233'}]) assert.equal(check({preset: 'card', bar}), true, JSON.stringify(bar));
  for (const bar of [{}, 'left', {edge: 'left'}, {width: 0}, {size: 4}]) assert.equal(check({preset: 'card', bar}), false, JSON.stringify(bar));
  assert.equal(check({shape: 'ellipse', bar: {width: 6}}), false);
  assert.equal(check({shape: 'rectangle', bar: {width: 6}}), true);
});
