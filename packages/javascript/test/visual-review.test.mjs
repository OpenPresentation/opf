// The visual review's defaults (2026-12): slides that drew badly with plain content, each with the geometry that reads.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { galleryIconSets } from '@openpresentation/gallery/icon-sets';
import { allocateRows, arrangementPaint, colorContrast, composeSlide, cycleLoop, ensureIcons } from '../dist/composition.js';
import { resolveChartData, resolveSlideContext } from '../dist/index.js';

const catalogs = [gallery, galleryIconSets()];
const compose = (slide, options = {}) => composeSlide(slide, { layout: gallery.layouts[slide.layout], ...options });
const bottom = box => box.y + box.height;

test('a scatter chart of two number columns plots the first as X', () => {
  const chart = { type: 'scatter', data: { columns: ['Floor area', 'Waste'], rows: [[40, 16], [52, 14.5], [160, 5.5]] } };
  const resolved = resolveChartData(chart);
  assert.equal(resolved.hasX, true);
  assert.deepEqual(resolved.rows.map(row => row.slice(-2)), [[40, 16], [52, 14.5], [160, 5.5]]);
  const named = resolveChartData({ ...chart, data: { columns: ['Shop', 'Waste'], rows: [['North', 16], ['East', 14.5]] } });
  assert.notEqual(named.hasX, true, 'a first column of names is no X');
});

test('six steps on a narrow slide wrap to rows, keep their numbers and break no word', () => {
  const steps = [['Survey', 'Check power and floor space.'], ['Order', 'Lead time is six weeks.'], ['Fit', 'One closed day per shop.'], ['Train', 'Two days on site with a baker from a pilot shop.'], ['Start', 'First second bake, with support.'], ['Review', 'Compare waste after ten weeks.']];
  const slide = { layout: 'process', title: 'From survey to second bake', blocks: steps.map(([text, description]) => ({ list: [{ text, description }] })) };
  for (const [width, height] of [[720, 720], [720, 900], [960, 720]]) {
    const composed = compose(slide, { width, height }), rows = composed.steps ?? [];
    assert.ok(rows.length >= 2, `${width}x${height}: rows of steps`);
    assert.deepEqual(rows.flatMap(row => row.badges.map(badge => badge.label)), ['1', '2', '3', '4', '5', '6'], `${width}x${height}: numbered in order`);
    assert.deepEqual(composed.diagnostics.filter(entry => entry.code === 'text-overflow'), []);
  }
  assert.equal(compose(slide, { width: 1280, height: 720 }).steps.length, 1, 'one row on a wide slide');
});

test('a dense table takes the room of the note under it before it spills over the note', () => {
  // At their starting sizes the table (420) and the note (68) do not both fit; the table is held to its floor, the note shrinks towards its own.
  const heights = allocateRows([{ size: 'auto', need: 132, kind: 'heading' }, { size: 1, need: 900, floor: 400, kind: 'body' }, { size: 'auto', need: 68, floor: 20, kind: 'body' }], 605, 24);
  assert.ok(heights[1] >= 400, `the table keeps its floor (${heights[1]})`);
  assert.ok(heights[2] >= 20 && heights[2] < 68, `the note shrinks (${heights[2]})`);
  assert.equal(allocateRows([{ size: 1, need: 900, kind: 'body' }, { size: 'auto', need: 68, floor: 20, kind: 'body' }], 605, 24)[1], 68, 'a numeric row without a floor leaves the note its need');
});

test('a cycle of seven long entries in a narrow region is a loop of equal boxes, not a list', () => {
  const composed = compose({ layout: 'cycle', title: 'How a loaf gets to five o’clock', list: ['Order flour and salt from the mill', 'Mix', 'First bake', 'Count', 'Forecast the afternoon', 'Second bake', 'Weigh'] }, { width: 1280, height: 720, textMeasurement: { measure: (text, size) => [...text].length * size * 0.38 } });
  const nodes = composed.arrangements?.[0]?.nodes ?? [];
  assert.equal(nodes.length, 7);
  assert.equal(new Set(nodes.map(node => `${Math.round(node.box.width)}x${Math.round(node.box.height)}`)).size, 1, 'one box size');
  const close = cycleLoop({ x: 0, y: 0, width: 684, height: 605 }, 7, 12, false, 3), wide = cycleLoop({ x: 0, y: 0, width: 684, height: 605 }, 7, 24, false, 3);
  assert.ok(close.arrows[0].box.width / 24 > wide.arrows[0].box.width / 48, 'arrows between close boxes fill more of their room');
});

test('a portrait with a name and a role is one card', () => {
  const people = ['Maud Ferrier', 'Joris Handel', 'Ada Quist'].map((name, index) => ({ blocks: [{ image: { src: `https://example.com/${index}.jpg`, alt: name } }, { text: name }, { text: 'Chief executive' }] }));
  const composed = compose({ title: 'Who runs the program', design: { surface: 'card' }, blocks: people }, { width: 1280, height: 720 });
  const frames = new Set(composed.items.filter(item => item.surface ?? item.frame).map(item => JSON.stringify(item.surface?.box ?? item.frame)));
  const names = composed.items.filter(item => item.field === 'text');
  assert.equal(names.length, 6);
  assert.ok(frames.size <= 3, `three cards at most, not ${frames.size}`);
  for (const item of composed.items) assert.ok(bottom(item.box) <= bottom(composed.contentBox) + 1);
});

test('a soft tint is the plain mix with white, not a brighter color', () => {
  const tint = arrangementPaint('#046B56', '#FFFFFF', '#111111', colorContrast, { light1: '#FFFFFF', dark1: '#111111' }).arrow;
  assert.equal(tint.lumMod, 60000);
  assert.equal(tint.lumOff, 40000);
  const channels = [1, 3, 5].map(at => parseInt(tint.hex.slice(at, at + 2), 16)), mix = [0x04, 0x6b, 0x56].map(value => value + (255 - value) * 0.4);
  channels.forEach((value, index) => { assert.ok(Math.abs(value - mix[index]) <= 3, `${tint.hex} against ${mix.map(Math.round)}`); });
});

test('a line that says something after its colon stays text over a list, and a plain heading of five words is its label', () => {
  const eyebrows = heading => compose({ layout: 'two-column', title: 'Numbers', blocks: [{ text: heading }, { list: ['One early shift', 'Shelves full at eight'] }, { text: 'Every shop keeps its own count.' }] })
    .items.filter(item => item.eyebrow).map(item => item.path);
  assert.deepEqual(eyebrows('One bake a day'), ['slides.0.blocks.0.text']);
  assert.deepEqual(eyebrows('Item 1: Persian number'), []);
});

test('an icon over a card heading never makes the card text smaller than it is with the icon beside it', async () => {
  const cards = [['By the bag', 'At the counter, roasted this week.'], ['By subscription', 'A bag at your door every second Friday.'], ['Wholesale', 'Cafes and offices, from five kilos.']];
  const deck = { $schema: 'https://openpresentation.org/schema/opf/v1', design: { theme: 'studio' }, slides: [{ layout: 'pillars', title: 'Three ways to buy', blocks: cards.map(([text, description]) => ({ list: [{ text, description, icon: 'lucide:repeat' }] })) }] };
  await ensureIcons(deck, { catalogs });
  const context = resolveSlideContext(deck, 0), composed = composeSlide(context.slide, context.options);
  const entries = composed.items.filter(item => item.field === 'list').map(item => item.text.listEntries[0]).map(entry => ({ size: entry.description.fontSize, over: entry.icon?.cy < entry.textBox.y }));
  // 37 px is the size with the icon beside the heading; the chip's own row once stopped the text a step short of it, at 32.
  assert.deepEqual(entries, Array(3).fill({ size: 37, over: true }));
});

test('two plain columns stand twice the gap apart, and a column on a surface of its own keeps the plain gap', () => {
  const layout = gallery.layouts.comparison, text = 'Every shop keeps its own count of loaves and writes it down at four each day.';
  const gapOf = surface => {
    const used = structuredClone(layout);
    const visit = region => { if (region.name === 'second' && surface) region.surface = surface; (region.regions ?? []).forEach(visit); };
    used.regions.forEach(visit);
    const composed = composeSlide({ layout: 'comparison', title: 'Numbers', blocks: [{ text }, { text }] }, { layout: used });
    const [first, second] = ['first', 'second'].map(name => composed.regions.find(region => region.name === name).box);
    return second.x - first.x - first.width;
  };
  const plain = gapOf(), beside = gapOf('card');
  assert.ok(beside > 0 && Math.abs(plain - 2 * beside) < 1, `plain ${plain}, beside a card ${beside}`);
});
