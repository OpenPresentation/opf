import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';

const picture = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000"><rect width="1600" height="1000" fill="#3f8a55"/></svg>').toString('base64')}`;
const canvas = { width: 1280, height: 720 };
const list = ['Two more weekend crossings', 'First boat leaves at six', 'Tickets move to the app', 'Bikes ride free on Sundays'];
const item = (slide, field) => composeSlide(slide, canvas).items.find((entry) => entry.field === field);

test('opf#1660: a heading beside a side picture is not smaller than the list under it', () => {
  const blocks = [{ image: { src: picture, placement: { edge: 'start', size: 0.3 } }, region: 'start' }, { region: 'center+end', list: ['Check the tide table', 'Load the morning ferry', 'Close the harbor gate'] }];
  const title = item({ title: 'Crews keep the harbor moving safely', blocks }, 'title');
  assert.equal(title.text.fontSize, 54);
  assert.equal(title.text.lines.length, 2);
  // A title that fits one line at its size, and one over a full-width body, are as before.
  assert.equal(item({ title: 'Crews keep moving', blocks }, 'title').text.lines.length, 1);
  const longList = { region: 'center+end', list: Array.from({ length: 8 }, (_, index) => `Check that every deck on boat ${index + 1} is swept before the first crossing`) };
  assert.ok(item({ title: 'Crews keep the harbor moving safely', blocks: [blocks[0], longList] }, 'title').text.fontSize < 54, 'a title larger than its body still steps down to one line');
});

test('opf#1661: texts under a banner share one top', () => {
  const slide = (banner) => composeSlide({ title: 'Spring', blocks: [
    ...(banner ? [{ image: { src: picture, placement: { edge: 'top', size: 0.34 } }, region: 'top' }] : []),
    { region: 'middle+bottom:start', list: list },
    { region: 'middle+bottom:center+end', text: 'Agreed by the board in March.' }] }, canvas);
  for (const banner of [true, false]) {
    const [items, text] = ['list', 'text'].map((field) => slide(banner).items.find((entry) => entry.field === field));
    assert.ok(Math.abs(items.box.y - text.box.y) <= 0.51, `banner ${banner}: ${items.box.y} and ${text.box.y}`);
  }
});

test('opf#1684: a wider heading gap moves a short list down and keeps its size', () => {
  for (const count of [3, 4]) {
    const slide = (headingGap) => item({ title: 'Spring timetable', ...(headingGap === undefined ? {} : { composition: { headingGap } }), list: list.slice(0, count) }, 'list');
    const usual = slide(undefined);
    let before = usual.box.y;
    for (const gap of [0.0667, 0.1, 0.15, 0.2]) {
      const wider = slide(gap);
      assert.equal(wider.text.fontSize, usual.text.fontSize, `${count} entries, gap ${gap}`);
      assert.ok(wider.box.y > before, 'the list sits lower');
      assert.ok(wider.box.y + wider.box.height <= 720 * 0.92 + 0.51, 'and inside the slide padding');
      before = wider.box.y;
    }
  }
});
