// OPF 0.38.2: a slide taller than it is wide stacks what its layout sets side by side, and what is drawn on it uses its height.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { composeSlide } from '../dist/composition.js';
import { catalogs, gallery } from './support/catalog.mjs';

const TALL = { width: 720, height: 1280 }, WIDE = { width: 1280, height: 720 }, POST = { width: 720, height: 900 };
const compose = (slide, size) => composeSlide(slide, { layout: gallery.layouts[slide.layout], ...size, catalogs });
const chart = { chart: { type: 'column', data: { columns: ['Day', 'Kilos'], rows: [['Wed', 310], ['Thu', 420], ['Fri', 690]] } } };
const image = { image: 'https://example.invalid/picture.png' };
const box = (result, path) => result.items.find(item => item.path === path || item.path.endsWith(`.${path}`)).box;
const under = (a, b) => assert.ok(b.y >= a.y + a.height - 0.5, `${JSON.stringify(b)} is under ${JSON.stringify(a)}`);
const noOverlap = result => {
  const boxes = result.items.map(item => item.box);
  for (const [i, a] of boxes.entries()) {
    assert.ok(a.x >= -0.5 && a.x + a.width <= result.width + 0.5 && a.y >= -0.5 && a.y + a.height <= result.height + 0.5, result.items[i].path);
    for (const [j, b] of boxes.entries()) if (j > i) assert.ok(a.x >= b.x + b.width - 1 || b.x >= a.x + a.width - 1 || a.y >= b.y + b.height - 1 || b.y >= a.y + a.height - 1, `${result.items[i].path} over ${result.items[j].path}`);
  }
};

for (const [name, size] of [['9:16', TALL], ['4:5', POST]]) {
  test(`${name}: a chart is above its text and both take the width of the slide; 16:9 keeps them side by side`, () => {
    const slide = { layout: 'chart-beside', title: 'Sales', blocks: [chart, { items: ['Friday sells the most', 'Wednesday is quiet', 'Rain halves a day'] }] };
    const tall = compose(slide, size), wide = compose(slide, WIDE);
    under(box(tall, 'title'), box(tall, 'chart'));
    under(box(tall, 'chart'), box(tall, 'items'));
    assert.ok(box(tall, 'items').width > size.width * 0.75);
    assert.ok(box(wide, 'items').x > box(wide, 'chart').x + box(wide, 'chart').width - 1);
    noOverlap(tall);
  });
  test(`${name}: a cover's picture is across the top, over the title`, () => {
    const tall = compose({ layout: 'cover', title: 'Cherry season', subtitle: 'Summer', blocks: [{ region: 'media', ...image }] }, size);
    const picture = box(tall, 'image');
    assert.deepEqual([picture.x, picture.y, picture.width], [0, 0, size.width]);
    under(picture, box(tall, 'title'));
  });
  test(`${name}: a picture meets the text under it`, () => {
    const tall = compose({ layout: 'image-beside', title: 'A basket', blocks: [image, { text: 'One hour of picking.' }] }, size);
    under(box(tall, 'image'), box(tall, 'text'));
  });
}

test('9:16: every built-in layout keeps its regions, and none is left beside another', () => {
  let turned = 0;
  const beside = (a, b) => (a.x >= b.x + b.width - 1 || b.x >= a.x + a.width - 1) && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
  const pairs = regions => regions.flatMap((a, i) => regions.slice(i + 1).filter(b => a.box.width && b.box.width && beside(a.box, b.box)).map(b => `${a.name} beside ${b.name}`));
  for (const id of Object.keys(gallery.layouts)) {
    const slide = { layout: id, title: 'Title', subtitle: 'Subtitle' };
    const tall = compose(slide, TALL).regions ?? [], wide = compose(slide, WIDE).regions ?? [];
    assert.deepEqual(tall.map(region => region.name).sort(), wide.map(region => region.name).sort(), id);
    assert.deepEqual(pairs(tall), [], id);
    if (pairs(wide).length) turned += 1;
  }
  assert.ok(turned >= 5, `${turned} layouts have regions side by side at 16:9`);
});

test('9:16: the steps of a process run down the slide in one column, in both directions of reading', () => {
  const step = (text, start) => ({ items: [{ text, description: 'What happens in this step.', start }], numbering: 'arabic' });
  const slide = { layout: 'process', title: 'Steps', blocks: ['Pick', 'Cool', 'Sort', 'Sell'].map((text, i) => step(text, i + 1)) };
  for (const direction of ['ltr', 'rtl']) {
    const items = composeSlide(slide, { layout: gallery.layouts.process, ...TALL, catalogs, direction }).items.filter(item => item.field !== 'title');
    assert.equal(items.length, 4);
    for (const [i, item] of items.entries()) if (i) { under(items[i - 1].box, item.box); assert.ok(Math.abs(item.box.x - items[0].box.x) < 1); }
  }
});

test('steps keep their numbers on every tall slide: one column at 9:16, rows where six do not fit under one another', () => {
  const step = text => ({ items: [{ text, description: 'What the team does in this step before the next one starts.' }] });
  for (const count of [3, 4, 5, 6]) for (const size of [TALL, POST]) {
    const slide = { layout: 'process', title: 'Steps', blocks: ['Survey', 'Order', 'Fit', 'Train', 'Start', 'Review'].slice(0, count).map(step) };
    const result = compose(slide, size);
    assert.deepEqual((result.steps ?? []).flatMap(row => row.badges.map(badge => badge.label)), Array.from({ length: count }, (_, i) => String(i + 1)), `${count} steps on ${size.width}x${size.height}`);
    if (size === TALL) assert.equal(result.steps.length, 1);
  }
});

test('9:16: figures stack, and a lone timeline and pyramid stand in the middle of the slide', () => {
  const figures = compose({ layout: 'metrics', title: 'Numbers', blocks: ['18', '26', '9'].map(value => ({ region: 'body', metric: { value, label: 'Label' } })) }, TALL).items.filter(item => item.field === 'metric');
  under(figures[0].box, figures[1].box); under(figures[1].box, figures[2].box);
  const events = ['Jan', 'Apr', 'Jun', 'Aug'].map(when => ({ when, what: 'Work' }));
  for (const [layout, block] of [['timeline', { timeline: { events } }], ['pyramid', { region: 'body', items: ['One', 'Two', 'Three', 'Four'] }]]) {
    const result = compose({ layout, title: 'Title', blocks: [block] }, TALL);
    noOverlap(result);
    assert.ok(!result.warnings?.some(warning => warning.code === 'arrangement-adapted'), layout);
  }
});

test('a widescreen deck gets no opf/word-split, and opf/reading-order accepts a cover on a tall slide', () => {
  const rules = (deck, only) => validate(deck, { catalogs, only }).findings;
  const deck = dimensions => ({ design: { theme: 'studio', dimensions }, slides: [
    { layout: 'cover', title: 'Cherry season', blocks: [{ region: 'media', image: { src: 'https://example.invalid/a.png', alt: 'Cherries' } }] },
    { title: 'Narrow', composition: { mode: 'row' }, blocks: ['Internationalization', 'Telecommunications', 'Institutionalized', 'Counterrevolutionary'].map(text => ({ metric: { value: '1', label: text } })) },
  ] });
  assert.deepEqual(rules(deck('9:16'), ['opf/reading-order']), []);
  assert.deepEqual(rules(deck('16:9'), ['opf/word-split']), []);
});
