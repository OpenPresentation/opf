// C14: LH-06's foot band under a short body (a one-line snippet) stands one gap under the body's lowest content, so the snippet and its
// takeaway are one centered group instead of a snippet in the middle and a band at the foot with a quarter of the body between them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';

test('C14: a foot band follows a short snippet, one gap under it, and the group is centered', () => {
  const result = composeSlide({ title: 'Sum the items', blocks: [{ code: { language: 'javascript', source: 'sum(items);' } }, { text: 'One call.' }] }, { width: 1280, height: 720 });
  assert.equal(result.emphasis?.source, 'foot-band');
  const code = result.items.find((item) => item.field === 'code');
  const gap = result.emphasis.box.y - (code.box.y + code.box.height);
  assert.ok(gap > 0 && gap < 40, `the band follows the snippet (${gap} px between them)`);
  const top = code.box.y - result.contentBox.y, bottom = result.contentBox.y + result.contentBox.height - (result.emphasis.box.y + result.emphasis.box.height);
  assert.ok(bottom > 40, 'the band no longer sits at the foot of the body');
  assert.ok(top > 0, 'the snippet keeps its place under the title');
});

test('C14: a comparison\'s verdict band stays at the foot of the body, however short the options are', async () => {
  const { layouts } = await import('./support/template-samples.mjs');
  const options = [
    { text: 'Option A: focused pilot\nTwo teams, six weeks, low setup cost.' },
    { text: 'Option B: broad rollout\nAll teams, three months, wider reach, more coordination, a higher cost and a longer wait for the first result.' },
    { text: 'Recommendation: Option A.' },
  ];
  const result = composeSlide({ title: 'Choose the smallest useful test', blocks: options }, { width: 1280, height: 720, layout: layouts.comparison });
  assert.equal(result.emphasis?.source, 'foot-band');
  const foot = result.contentBox.y + result.contentBox.height - (result.emphasis.box.y + result.emphasis.box.height);
  assert.ok(foot < 40, `the verdict band stands at the foot of the body (${foot} px under it)`);
});

test('DD-44: a verdict with a bold label keeps its band when the text is measured with outlines', async () => {
  // With a font handle the placed lines of a text are a little taller than its line boxes (the ink of the first and last line). The band
  // sized its text box from the line boxes of a rich text (the bold "Recommendation:" label makes it one), so the same text set again in
  // that box stepped down a size, the note read smaller than on the slide without the band, and the band was dropped.
  const { layouts } = await import('./support/template-samples.mjs');
  const measure = (text, size) => [...text].length * size * 0.42;
  const textMeasurement = { measure, outlineBounds: (text, size) => text.trim() ? { x: 0, y: -size * 0.95, width: measure(text, size), height: size * 1.3 } : null };
  const blocks = [
    { text: 'Option A: focused pilot\nTwo teams, six weeks. Low setup cost and a clear baseline.' },
    { text: 'Option B: broad rollout\nAll teams, three months. Wider reach with greater coordination needs.' },
    { text: 'Recommendation: establish the evidence with Option A before committing to Option B.' },
  ];
  const result = composeSlide({ title: 'Choose the smallest useful test', blocks }, { width: 1280, height: 720, layout: layouts.comparison, textMeasurement });
  assert.equal(result.emphasis?.source, 'foot-band');
  const size = (index) => result.items.find((item) => item.path === `blocks.${index}.text` || item.path.endsWith(`blocks.${index}.text`)).text.fontSize;
  assert.equal(size(2), size(0), 'the verdict is as large in its band as the options above it');
  const note = result.items.find((item) => item.path.endsWith('blocks.2.text'));
  assert.ok(note.box.height >= note.text.placement.height - 0.01, 'the band holds the height its placed lines take');
});
