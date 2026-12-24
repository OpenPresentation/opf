import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';

const middle = { anchor: { y: 'middle' } };
function columns(kind, left = {}, right = {}, row = {}) {
  return {
    name: 'Columns',
    direction: 'column',
    regions: [
      { name: 'title' },
      {
        direction: 'row',
        ...row,
        regions: [
          { name: 'left', accepts: [kind], max: 1, ...left },
          { name: 'right', accepts: [kind], max: 1, ...right },
        ],
      },
    ],
  };
}
function body(slide, layout, direction = 'ltr') {
  const result = composeSlide(slide, { width: 1280, height: 720, layout, direction });
  assert.deepEqual(result.diagnostics.filter(d => ['text-overflow', 'small-cell'].includes(d.code)), []);
  const blocks = result.items.filter(item => item.field !== 'title');
  assert.equal(blocks.length, 2);
  return blocks;
}
const sizes = items => items.map(item => item.text.fontSize);

test('#1769: a metric beside an unanchored metric grows just as far with a written middle', () => {
  const slide = { title: 'Ferry figures', blocks: [
    { metric: { value: '14', label: 'Daily crossings' } },
    { metric: { value: '2', label: 'New weekend runs' } },
  ] };
  const expected = sizes(body(slide, columns('metric')));
  assert.ok(expected.every(size => size > 110));
  for (const [left, right] of [[middle, {}], [{}, middle], [middle, middle]]) {
    assert.deepEqual(sizes(body(slide, columns('metric', left, right))), expected);
  }
});

test('#1769: a sized split with a middle anchor keeps the growth of the unanchored split', () => {
  const slide = { title: 'Ferry changes', blocks: [{ text: 'Moves in April.' }, { text: 'Crew starts at six.' }] };
  const expected = sizes(body(slide, columns('text', {}, {}, { size: 4 })));
  assert.ok(expected.every(size => size >= 75));
  assert.deepEqual(sizes(body(slide, columns('text', {}, {}, { size: 4, ...middle }))), expected);
});

test('#1769: unequal columns share a centered top when both inherit or write middle', () => {
  const slide = { title: 'Ferry changes', blocks: [
    { region: 'left', text: 'The new morning service leaves the harbor at six and makes two stops before the island.' },
    { region: 'right', text: 'Check the timetable.' },
  ] };
  for (const direction of ['ltr', 'rtl']) {
    for (const layout of [columns('text', middle, middle), columns('text', {}, {}, middle), { ...columns('text'), ...middle }]) {
      const [a, b] = body(slide, layout, direction);
      assert.ok(a.text.lines.length > b.text.lines.length);
      assert.ok(Math.abs(a.box.y - b.box.y) < 1, `uneven tops ${a.box.y}, ${b.box.y}`);
      assert.ok(a.box.y > 115, 'the row still sits below the top of the body');
      assert.equal(a.text.fontSize, b.text.fontSize);
    }
  }
});
