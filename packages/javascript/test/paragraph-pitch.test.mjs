// #1590: a paragraph's line pitch follows its largest run, not the size of its role.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';

const compose = (slide) => composeSlide(slide, { width: 1280, height: 720, slideIndex: 0 });
const field = (slide, name) => compose(slide).items.find((item) => item.field === name).text;
const long = 'Prepared by the harbor office for the spring meeting of the council, with notes from the ferry company and the two boat yards on the north quay';
const near = (a, b) => assert.ok(Math.abs(a - b) < .05, `${a} is not ${b}`);

test('small authored text in a heading is spaced for its own size', () => {
  for (const name of ['title', 'subtitle']) {
    const text = field({ title: 'Harbor report', text: 'A body.', [name]: [{ text: `${long} ${name === 'title' ? long : ''}`, fontSize: 14.4 }] }, name);
    assert.ok(text.richLines.length >= 2);
    for (const line of text.richLines) near(line.height, 19.2 * 1.22);
    near(text.richLines[0].baseline, 19.2);
  }
});

test('a large run sets the pitch of its own paragraph only', () => {
  const { richLines, fontSize } = field({ title: 'Numbers', text: [{ text: '42', fontSize: 80 }, { text: `\n${long} ${long}` }] }, 'text');
  assert.ok(richLines[0].height > 1.5 * fontSize * 1.22);
  assert.ok(richLines.length >= 3);
  for (const line of richLines.slice(1)) near(line.height, fontSize * 1.22);
});

test('the lines of one paragraph share the pitch of its largest run, and an ordinary paragraph keeps its size', () => {
  const small = field({ title: 'Mixed', text: [{ text: 'Lead ', fontSize: 18 }, { text: `${long} ${long}`, fontSize: 12 }] }, 'text');
  assert.ok(small.richLines.length >= 2);
  for (const line of small.richLines) near(line.height, 24 * 1.22);
  const mixed = field({ title: 'Mixed', text: [{ text: 'Plain and ' }, { text: 'small', fontSize: 10 }] }, 'text');
  near(mixed.richLines[0].height, mixed.fontSize * 1.22);
  const raised = field({ title: 'Raised', text: [{ text: 'x', fontSize: 12 }, { text: '2', fontSize: 12, subscript: true }] }, 'text');
  assert.ok(raised.richLines[0].height >= 16 * 1.22 - .05);
});
