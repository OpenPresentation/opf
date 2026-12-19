// LH-200 (L3): four heading and cover records made from existing layout keys only: section-centered (the heading group in the
// middle, centered, no rule), cover-top and cover-middle (the cover with its headings at the top or in the middle), and
// chart-under-title (the title over the chart column only, the takeaway beside both). These tests hold what each record
// promises, at the reference size with core's estimated measurement.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '@openpresentation/opf/composition';
import { gallery } from '../dist/index.js';

const W = 1280, H = 720;
const compose = (id, slide) => composeSlide({ layout: id, ...slide }, { width: W, height: H, layout: gallery.layouts[id] });
const picture = { image: { src: 'https://example.com/ridge.png', alt: 'A ridge above a valley at dawn' } };
const middle = (box) => box.y + box.height / 2;
const center = (box) => box.x + box.width / 2;
const item = (result, field) => result.items.find((entry) => entry.field === field);
const region = (result, name) => result.regions.find((entry) => entry.name === name);
const headings = (result) => result.items.filter((entry) => ['tag', 'title', 'subtitle'].includes(entry.field));
const groupBox = (result) => {
  const boxes = headings(result).map((entry) => entry.box);
  const top = Math.min(...boxes.map((box) => box.y)), bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { y: top, height: bottom - top };
};

test('section-centered: the heading group stands centered in the middle of the slide, with no rule, on accent1', () => {
  const record = gallery.layouts['section-centered'];
  // OPF 0.38 (title keys): the title's alignment is design.title.align and its rule design.title.rule; this record sets no rule.
  assert.deepEqual(record.design, { title: { align: 'center' }, align: 'center', variant: 'accent1' });
  assert.equal(record.titleSlide, true, 'a title slide');
  assert.equal(record.regions.length, 1);
  assert.equal(record.regions[0].rule, undefined, 'no rule');
  assert.equal(record.design.title.rule, undefined, 'no rule');
  for (const slide of [{ title: 'What comes next' }, { title: 'What comes next', subtitle: 'Part four: the next season' }, { tag: 'Part 4', title: 'What comes next' }]) {
    const result = compose('section-centered', slide);
    assert.deepEqual(result.diagnostics, [], JSON.stringify(slide));
    assert.ok(!result.titleRule, 'no rule is drawn');
    const group = groupBox(result);
    assert.ok(Math.abs(middle(group) - H / 2) < H * 0.06, `the group is in the middle (${middle(group)})`);
    const title = item(result, 'title');
    assert.equal(title.alignment, 'center', 'the title is centered');
    assert.ok(Math.abs(center(title.box) - W / 2) < 2, 'the title box is centered across the slide');
  }
  // The plain section keeps its low, start-aligned title with a rule.
  const section = compose('section', { title: 'What comes next' });
  assert.ok(section.titleRule && item(section, 'title').box.y > H / 2, 'section stays low with its rule');
});

test('cover-top and cover-middle: the cover with its headings at the top or in the middle, its rule and an optional picture', () => {
  const cover = gallery.layouts.cover;
  for (const [id, anchor] of [['cover-top', 'top'], ['cover-middle', 'middle']]) {
    const record = gallery.layouts[id];
    // The same record as cover, but for the title's anchor.
    assert.deepEqual({ ...record.regions[0], anchor: { y: 'bottom' } }, cover.regions[0], `${id}: the cover's title region but for its anchor`);
    assert.deepEqual(record.regions[0].anchor, { y: anchor });
    assert.deepEqual(record.regions.slice(1), cover.regions.slice(1), `${id}: the cover's picture region`);
    assert.deepEqual(record.design, cover.design, `${id}: the cover's design`);
    for (const blocks of [[], [picture]]) {
      const result = compose(id, { title: 'After the January storms', subtitle: 'The winter repair plan', blocks });
      assert.deepEqual(result.diagnostics, [], `${id} ${blocks.length}`);
      assert.ok(result.titleRule, `${id}: the cover keeps its rule`);
      const group = groupBox(result);
      if (anchor === 'top') assert.ok(group.y < H * 0.3, `${id}: the headings start at the top (${group.y})`);
      else assert.ok(Math.abs(middle(group) - H / 2) < H * 0.08, `${id}: the headings stand in the middle (${middle(group)})`);
      assert.equal(item(result, 'title').alignment, 'left', `${id}: the title is at the start edge`);
      const media = region(result, 'media');
      if (blocks.length) {
        const drawn = result.items.find((entry) => entry.region === 'media');
        assert.ok(Math.abs(drawn.box.y) < 1 && Math.abs(drawn.box.height - H) < 1 && Math.abs(drawn.box.x + drawn.box.width - W) < 1, `${id}: the picture fills its side to the edges`);
        assert.ok(item(result, 'title').box.x + item(result, 'title').box.width <= drawn.box.x + 1, `${id}: the title is beside the picture`);
      } else assert.ok(media.collapsed, `${id}: without a picture the title takes the whole slide`);
    }
  }
  // The cover itself still sets its headings low.
  const low = groupBox(compose('cover', { title: 'After the January storms', subtitle: 'The winter repair plan' }));
  assert.ok(low.y + low.height > H * 0.7, 'cover stays low');
});

test('chart-under-title: the title spans the chart column only, the chart is under it, the takeaway in a full-height column beside both', () => {
  const record = gallery.layouts['chart-under-title'];
  assert.equal(record.direction, 'row');
  const [column, aside] = record.regions;
  assert.deepEqual(column.regions.map((entry) => entry.name), ['title', 'body']);
  assert.equal(aside.name, 'aside');
  const chart = { chart: { type: 'column', data: { columns: ['Winter', 'Cost'], rows: [['2024', 4800], ['2025', 7900], ['2026', 11400]] }, alt: 'Repair cost by winter' } };
  const result = compose('chart-under-title', { title: 'Repairs cost more after every stormy winter', blocks: [{ region: 'body', ...chart }, { region: 'aside', metric: { value: '$11,400', label: 'Spent in 2026' } }, { region: 'aside', text: 'Two of five winters brought gales.' }] });
  assert.deepEqual(result.diagnostics, []);
  const title = item(result, 'title'), body = region(result, 'body'), side = region(result, 'aside');
  assert.equal(body.content.length, 1, 'the chart binds to the body');
  assert.equal(side.content.length, 2, 'the metric and the text bind to the aside');
  assert.ok(title.box.y + title.box.height <= body.box.y + 1, 'the chart is under the title');
  assert.ok(title.box.x + title.box.width <= side.box.x + 1, 'the title stops at the chart column');
  assert.ok(Math.abs(title.box.x - body.box.x) < 1 && Math.abs(title.box.width - body.box.width) < 1, 'the title spans the chart column');
  const share = body.box.width / (body.box.width + side.box.width);
  assert.ok(Math.abs(share - 0.6) < 0.03, `the chart column takes three fifths (${share.toFixed(3)})`);
  assert.ok(side.box.y < title.box.y + title.box.height, 'the takeaway column starts beside the title, not under it');
  // A slide with only a title and a chart: the aside collapses and the chart column takes the width.
  const alone = compose('chart-under-title', { title: 'Repairs by winter', blocks: [chart] });
  assert.ok(region(alone, 'aside').collapsed, 'an empty aside collapses');
});
