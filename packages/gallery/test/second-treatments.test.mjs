// DD-09: six second treatments as layout records (cover-split, section-picture, agenda-beside, list-beside, metrics-beside,
// numbers). Records only: these tests hold what each record promises, at the role sizes with core's estimated measurement.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '@openpresentation/opf/composition';
import { gallery } from '../dist/index.js';

const W = 1280, H = 720;
const compose = (id, slide) => composeSlide({ layout: id, ...slide }, { width: W, height: H, layout: gallery.layouts[id] });
const picture = { image: { src: 'https://example.com/harbor.png', alt: 'A harbor at dusk' } };
const metrics = (...values) => values.map((value, index) => ({ metric: { value, label: `Measure ${index + 1}` } }));
const middle = (box) => box.y + box.height / 2;
const titleOf = (result) => result.items.find((item) => item.field === 'title');
const region = (result, name) => result.regions.find((entry) => entry.name === name);

test('list-beside and metrics-beside: the heading column is under two fifths and its heading stands in the middle', () => {
  for (const [id, blocks] of [
    ['list-beside', [{ items: [{ text: 'First sailing at 6:10', description: 'Twenty minutes earlier.' }, { text: 'Sunday service returns', description: 'Three round trips.' }, { text: 'One boat on standby', description: 'For repairs and storm days.' }] }]],
    ['metrics-beside', metrics('41,200', '96%', '11')],
  ]) {
    const record = gallery.layouts[id];
    assert.equal(record.direction, 'row', id);
    const [title, body] = record.regions;
    assert.deepEqual([title.name, body.name], ['title', 'body'], id);
    assert.ok(title.size / (title.size + body.size) < 0.4, `${id}: the title column is under two fifths`);
    const result = compose(id, { title: 'What changes in November', subtitle: 'All on the outer line.', blocks });
    assert.deepEqual(result.diagnostics, [], id);
    const heading = titleOf(result), content = region(result, 'body');
    assert.ok(heading.box.x + heading.box.width <= content.box.x + 1, `${id}: the heading is beside the body, not over it`);
    assert.ok(heading.box.y > H * 0.25 && heading.box.y + heading.box.height < H * 0.75, `${id}: the heading stands in the middle band`);
  }
});

test('list-beside draws its list as ruled rows; metrics-beside stacks its numbers at one start edge and never breaks a figure', () => {
  assert.equal(gallery.layouts['list-beside'].design.list?.style, 'rows');
  const result = compose('metrics-beside', { title: 'The summer in three numbers', blocks: metrics('41,200', '96%', '11') });
  const items = result.items.filter((item) => item.metricLayout);
  assert.equal(items.length, 3);
  assert.equal(new Set(items.map((item) => Math.round(item.box.x))).size, 1, 'one start edge');
  assert.ok(items[0].box.y < items[1].box.y && items[1].box.y < items[2].box.y, 'one under another');
  for (const item of items) {
    const value = item.metricLayout.parts.find((part) => part.role === 'value');
    assert.equal(value.lines?.length ?? 1, 1, `${item.path}: the figure is on one line`);
  }
});

test('cover-split and section-picture: the picture reaches the slide edges on its side and the title keeps the solid side', () => {
  for (const [id, pictureAtStart, low] of [['cover-split', true, false], ['section-picture', false, true]]) {
    const result = compose(id, { title: 'The winter timetable', subtitle: 'Members’ meeting', blocks: [picture] });
    assert.deepEqual(result.diagnostics, [], id);
    const media = result.items.find((item) => item.region === 'media'), heading = titleOf(result);
    assert.ok(Math.abs(media.box.y) < 1 && Math.abs(media.box.height - H) < 1, `${id}: the picture is the slide's full height`);
    if (pictureAtStart) assert.ok(Math.abs(media.box.x) < 1 && heading.box.x >= media.box.x + media.box.width, `${id}: picture at the start, title after it`);
    else assert.ok(Math.abs(media.box.x + media.box.width - W) < 1 && heading.box.x + heading.box.width <= media.box.x, `${id}: picture at the end, title before it`);
    assert.ok(media.box.width < W * 0.5, `${id}: the solid side is the larger`);
    if (low) assert.ok(heading.box.y > H * 0.5, `${id}: the title sits low, as on a section`);
    else assert.ok(Math.abs(middle(heading.box) - H / 2) < H * 0.15, `${id}: the title stands near the middle`);
    // Without a picture the title takes the whole slide.
    const alone = compose(id, { title: 'The winter timetable' });
    assert.ok(region(alone, 'media').collapsed, `${id}: an empty picture side collapses`);
  }
});

test('agenda-beside: the title over a numbered list on the plain side, the picture bled on the other', () => {
  const result = compose('agenda-beside', { title: 'Tonight', blocks: [{ items: ['The summer in numbers', 'The winter timetable', 'Boats and crews', 'The vote'] }, picture] });
  assert.deepEqual(result.diagnostics, []);
  const media = result.items.find((item) => item.region === 'media'), heading = titleOf(result), body = region(result, 'body');
  assert.equal(gallery.layouts['agenda-beside'].regions[0].regions[1].arrangement, 'numbered');
  assert.ok(Math.abs(media.box.x + media.box.width - W) < 1 && Math.abs(media.box.height - H) < 1, 'the picture fills its side to the edges');
  assert.ok(heading.box.y < body.box.y && body.box.x + body.box.width <= media.box.x + 1, 'title over the list, both beside the picture');
});

test('numbers: one row of up to four bare numerals under the heading and its accent rule', () => {
  const record = gallery.layouts.numbers;
  assert.equal(record.overflowRegion, 'body');
  for (const count of [3, 4]) {
    const result = compose('numbers', { title: 'Last winter, for comparison', blocks: metrics('312', '9', '18,400', '4.6 min').slice(0, count) });
    assert.deepEqual(result.diagnostics, [], `${count} numbers`);
    assert.ok(result.titleRule, `${count} numbers: the heading keeps its rule`);
    const items = result.items.filter((item) => item.metricLayout);
    assert.equal(items.length, count);
    assert.ok(items.every((item) => !item.frameBox), 'no cards');
    const values = items.map((item) => item.metricLayout.parts.find((part) => part.role === 'value').box);
    assert.equal(new Set(values.map((box) => Math.round(box.y))).size, 1, 'the numerals share one line');
    assert.ok(values.every((box, index) => !index || box.x > values[index - 1].x), 'in one row');
    assert.ok(titleOf(result).box.y + titleOf(result).box.height <= Math.min(...items.map((item) => item.box.y)) + 1, 'under the heading');
  }
});
