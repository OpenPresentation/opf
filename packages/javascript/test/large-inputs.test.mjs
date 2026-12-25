import assert from 'node:assert/strict';
import {test} from 'node:test';
import {validate} from '../dist/index.js';
import {fromYaml} from '../dist/yaml.js';
import {composeSlide, fitText} from '../dist/composition.js';

// Checking a deck takes time in proportion to its size: each of these used to take from several seconds to hours.
const quick = (label, run, limit = 3000) => {
  const start = performance.now(), result = run(), took = performance.now() - start;
  assert.ok(took < limit, `${label} took ${Math.round(took)} ms`);
  return result;
};

test('a very large list level is drawn like the deepest one a box holds', () => {
  for (const level of [1e6, 1e9, 1e308]) quick(`level ${level}`, () => validate({slides: [{title: 'One', bullets: [{text: 'a', level}, 'b']}]}));
});
test('a rich text of very many characters or runs', () => {
  quick('one long word', () => validate({slides: [{bullets: ['#'.repeat(8000)]}]}));
  // Eight times the runs take about ten times as long on any machine; they used to take 28 times as long.
  // Each deck has its own words, because a text that was laid out is remembered.
  const runs = (length, word) => {
    const deck = {slides: [{bullets: [Array.from({length}, (_, index) => ({text: `${word}${index} `, bold: index % 2 > 0}))]}]}, start = performance.now();
    validate(deck);
    return performance.now() - start;
  };
  runs(500, 'a');
  const few = Math.min(runs(500, 'b'), runs(500, 'c')), many = runs(4000, 'd');
  assert.ok(many < few * 20, `500 runs took ${Math.round(few)} ms, 4000 took ${Math.round(many)} ms`);
});
test('a long line in a wide box is measured a few times, not at every word', () => {
  const words = 4000;
  let characters = 0;
  const textMeasurement = {measure: (text, size) => { characters += text.length; return text.length * size * 1e-6; }};
  composeSlide({title: 'a '.repeat(words)}, {textMeasurement});
  assert.ok(characters < words * 2 * 500, `${characters} characters measured`);
});
test('looking ahead changes no line break', () => {
  // Lines far longer than where the look-ahead starts, against a wrap that adds one word at a time.
  const text = Array.from({length: 4000}, (_, index) => 'x'.repeat(index % 7 + 1)).join(' ');
  const size = 20, advance = 0.02, measure = (value, fontSize) => value.length * fontSize * advance;
  for (const width of [150, 250.3, 700, 2000]) {
    const room = Math.floor((width + 0.01) / (size * advance) + 1e-9), starts = [0];
    for (const {index, 0: word} of text.matchAll(/\S+/g)) if (index + word.length - starts.at(-1) > room) starts.push(index);
    assert.ok(starts.length > 1 && room > 370);
    const box = {x: 0, y: 0, width, height: 1e6};
    assert.deepEqual(fitText(text, box, size, size, measure).sourceLines.map(line => line.start), starts, `plain text ${width} wide`);
  }
});
test('YAML and JSON with very many mistakes', () => {
  quick('YAML', () => fromYaml('a: b: c\n'.repeat(4000), {validate: false}));
  quick('JSON', () => validate(`{"slides":[${'"a" '.repeat(8000)}`));
});
