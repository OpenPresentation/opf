// P3: LH-136's display words. A set of one-word pillars draws each word at display size over an accent rule, with or without a
// description under it, so three one-word headings no longer draw as thin pills in an empty body beside words with a short line.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';

const record = { id: 'pillars', name: 'Pillars', design: { surface: 'card', list: { bullet: 'none' } }, direction: 'column', anchor: { y: 'middle' }, regions: [{ name: 'title' }, { name: 'body', accepts: ['text', 'list', 'metric', 'image', 'group'], flow: 'grid' }] };
const compose = (entries) => composeSlide({ title: 'Three conditions', blocks: entries.map((entry) => ({ items: [entry] })) }, { width: 1280, height: 720, layout: record });

test('P3: one-word headings without descriptions are display words, as one-word headings with descriptions are', () => {
  const words = compose([{ text: 'Scope' }, { text: 'Measures' }, { text: 'Decision' }]);
  const described = compose([{ text: 'Scope', description: 'Two teams.' }, { text: 'Measures', description: 'Weekly.' }, { text: 'Decision', description: 'One.' }]);
  for (const result of [words, described]) {
    const lists = result.items.filter((item) => item.field === 'items');
    assert.equal(lists.length, 3);
    for (const item of lists) {
      assert.equal(item.frameBox, undefined, `${item.path}: no card`);
      assert.ok(item.text.rules?.some((rule) => rule.accent), `${item.path}: an accent rule over the word`);
    }
  }
  const size = (result) => result.items.find((item) => item.field === 'items').text.listEntries[0].text.fontSize;
  assert.ok(size(words) >= 48, `the word is at display size (${size(words)})`);
});

test('P3 with LH-102: one-word display words keep their display size when the body could grow on (text never shrinks)', () => {
  // LH-102's further growth of a short layout body sets a display word from its list's grown base size (70 px), under the display size
  // LH-136 gives it after LH-48's steps (74.85 px): the body keeps the three steps.
  const words = compose([{ text: 'Scope' }, { text: 'Measures' }, { text: 'Decision' }]);
  for (const item of words.items.filter((entry) => entry.field === 'items')) assert.ok(item.text.listEntries[0].text.fontSize > 74, `${item.path}: ${item.text.listEntries[0].text.fontSize}`);
});
