// OPF 0.41: which parts of two slides a morph moves: the same content, then the same name, then the only one of its kind.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { slideMorph, slideTransition } from '../dist/index.js';

const growth = (value) => ({ metric: { value, label: 'Growth' } }), words = { text: 'Three new stores opened.' };
const deck = (slides, design = { transition: 'morph' }) => ({ name: 'M', design, slides });
const pairs = (presentation, a, b) => {
  const [one, two] = [a, b].map((index) => new Map(slideMorph(presentation, index).map(({ path, key }) => [key, path])));
  return [...one].filter(([key]) => two.has(key)).map(([key, path]) => [path, two.get(key)]).sort();
};

test('parts pair by content, by name, and as the only one of their kind', () => {
  const shown = deck([{ title: 'Plan', blocks: [growth('42%'), words] }, { title: 'Detail', blocks: [words, { list: ['Lisbon'] }, growth('48%')] }]);
  assert.deepEqual(pairs(shown, 0, 1), [['slides.0.blocks.0', 'slides.1.blocks.2'], ['slides.0.blocks.1', 'slides.1.blocks.0'], ['slides.0.title', 'slides.1.title']]);
  const keys = slideMorph(shown, 1).map((part) => part.key);
  assert.equal(new Set(keys).size, keys.length);
});

test('hidden slides are skipped, and a part keeps its key over several slides', () => {
  const shown = deck([{ title: 'A', blocks: [words] }, { title: 'B', hidden: true, blocks: [words] }, { title: 'C', blocks: [words] }, { title: 'D', blocks: [words] }]);
  assert.deepEqual(slideMorph(shown, 1), []);
  const keys = [0, 2, 3].map((index) => slideMorph(shown, index).find((part) => part.path.endsWith('blocks.0')).key);
  assert.equal(new Set(keys).size, 1);
});

test('without a morph there is nothing to pair; a morph lasts a second', () => {
  const slides = [{ title: 'A' }, { title: 'A' }];
  assert.deepEqual(slideMorph(deck(slides, { transition: 'fade' }), 1), []);
  assert.deepEqual([slideTransition(deck(slides), 1).duration, slideTransition(deck(slides, { transition: 'fade' }), 1).duration], [1, 0.5]);
});
