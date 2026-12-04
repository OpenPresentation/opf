// FR-15: a block's place in its cell (Composition.place, a block's own place), the main-axis distribution of a container's blocks
// (Composition.distribute) and shared tracks across sibling groups (Composition.tracks). Without the keys nothing moves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { fromMarkdown, toMarkdown } from '../dist/markdown.js';
import { fromYaml, toYaml } from '../dist/yaml.js';
import { validate } from '../dist/index.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const presentation = { assets: { portrait: png } };
const list = ['Plan the work', 'Ship the pilot', 'Measure the result'];
const portrait = { image: { src: 'asset:portrait', alt: 'A portrait' }, aspectRatio: 0.75 };
const circle = { shape: 'ellipse', aspectRatio: 1, fill: 'accent1' };
const item = (result, path) => result.items.find((entry) => entry.path === path);
const middle = (box) => box.y + box.height / 2;
const near = (a, b, tolerance = 1.5) => Math.abs(a - b) <= tolerance;
const compose = (slide, options = {}) => composeSlide(slide, { presentation, ...options });

test('place center sets a list in the middle of a row beside a picture; start and end at its top and foot', () => {
  const at = (place) => compose({ title: 'Beside a picture', composition: { mode: 'row', place }, blocks: [portrait, { items: list }] });
  const centered = at('center'), body = centered.contentBox, listBox = item(centered, 'slides.0.blocks.1.items').box;
  assert.ok(listBox.height < body.height / 2, 'the list takes the height it needs');
  assert.ok(near(middle(listBox), middle(body)), 'in the middle of the row');
  assert.ok(near(item(at('start'), 'slides.0.blocks.1.items').box.y, body.y), 'start: at the top');
  const end = item(at('end'), 'slides.0.blocks.1.items').box;
  assert.ok(near(end.y + end.height, body.y + body.height), 'end: at the foot');
});

test("a block's own place wins over its container's", () => {
  const result = compose({ title: 'Own place', composition: { mode: 'row', place: 'end' }, blocks: [circle, { items: list, place: 'start' }] });
  assert.ok(near(item(result, 'slides.0.blocks.1.items').box.y, result.contentBox.y));
});

test("distribute start packs a person's text against the portrait", () => {
  const plain = compose({ title: 'Person', composition: { mode: 'row' }, blocks: [portrait, { text: 'Product lead. Ten years of field work and two launches.' }] });
  const packed = compose({ title: 'Person', composition: { mode: 'row', distribute: 'start' }, blocks: [portrait, { text: 'Product lead. Ten years of field work and two launches.' }] });
  const picture = item(packed, 'slides.0.blocks.0.image'), text = item(packed, 'slides.0.blocks.1.text');
  assert.ok(near(picture.box.width, picture.box.height * 0.75, 2), 'the portrait cell is as wide as the portrait');
  const between = text.box.x - (picture.box.x + picture.box.width);
  assert.ok(between > 0 && between < 0.06 * packed.contentBox.width, 'the text starts one gap after the portrait');
  assert.ok(text.box.width > item(plain, 'slides.0.blocks.1.text').box.width, 'the text takes the width the portrait frees');
});

test('distribute between spreads the entries of a column over its height, with equal gaps', () => {
  const result = compose({ title: 'Steps', composition: { mode: 'column', distribute: 'between' }, blocks: [{ text: 'First step' }, { text: 'Second step' }, { text: 'Third step' }] });
  const boxes = [0, 1, 2].map((index) => item(result, `slides.0.blocks.${index}.text`).box), body = result.contentBox;
  assert.ok(near(boxes[0].y, body.y), 'the first at the top');
  assert.ok(near(boxes[2].y + boxes[2].height, body.y + body.height), 'the last at the foot');
  assert.ok(near(boxes[1].y - boxes[0].y - boxes[0].height, boxes[2].y - boxes[1].y - boxes[1].height), 'equal gaps');
  for (const [value, top] of [['start', body.y], ['end', undefined], ['center', undefined]]) {
    const placed = compose({ title: 'Steps', composition: { mode: 'column', distribute: value }, blocks: [{ text: 'First step' }, { text: 'Second step' }] });
    const first = item(placed, 'slides.0.blocks.0.text').box, last = item(placed, 'slides.0.blocks.1.text').box;
    if (top !== undefined) assert.ok(near(first.y, top), `${value}: at the top`);
    if (value === 'end') assert.ok(near(last.y + last.height, body.y + body.height), 'end: at the foot');
    if (value === 'center') assert.ok(near((first.y + last.y + last.height) / 2, middle(body)), 'center: in the middle');
  }
});

test('shared tracks start every card body at one height across three cards with different heading lengths', () => {
  const card = (heading) => ({ blocks: [{ text: heading }, { text: 'What the plan includes, in one short sentence.' }] });
  const blocks = [card('Basic'), card('A plan name long enough to wrap onto two lines'), card('Team plan')];
  const bodies = (result) => [0, 1, 2].map((index) => item(result, `slides.0.blocks.${index}.blocks.1.text`).box.y);
  const shared = bodies(compose({ title: 'Plans', composition: { mode: 'row', tracks: 'shared' }, blocks }));
  assert.ok(shared.every((y) => near(y, shared[0])), `one start: ${shared.join(', ')}`);
  const own = bodies(compose({ title: 'Plans', composition: { mode: 'row' }, blocks }));
  assert.ok(own.some((y) => !near(y, own[0])), 'without the key the bodies start where each group puts them');
});

test("a block's place moves it in its cell; across a column a shape takes the line's start (the right edge right to left)", () => {
  const cell = (place) => compose({ title: 'Pinned', blocks: [{ region: 'top:start+center', text: 'Top note of the slide.' }, { region: 'bottom:start+center', text: 'The second note of the slide.', place }] });
  const top = item(cell('start'), 'slides.0.blocks.1.text').box, bottom = item(cell('end'), 'slides.0.blocks.1.text').box;
  assert.ok(bottom.y > top.y + 10, 'end sits lower in the cell than start');
  for (const direction of ['ltr', 'rtl']) {
    const result = compose({ title: 'Column', composition: { mode: 'column', place: 'start' }, blocks: [circle, { text: 'A caption under the mark.' }] }, { direction });
    const shape = item(result, 'slides.0.blocks.0.shape').box, body = result.contentBox;
    assert.ok(shape.width < body.width / 2, 'the circle keeps its proportions');
    assert.ok(direction === 'ltr' ? near(shape.x, body.x) : near(shape.x + shape.width, body.x + body.width), `start edge (${direction})`);
  }
});

test('the keys are valid on a slide, a group and a block; other values are schema errors', () => {
  const deck = { slides: [{ title: 'Keys', composition: { mode: 'row', place: 'center', distribute: 'between', tracks: 'shared' }, blocks: [{ text: 'One', place: 'end' }, { composition: { mode: 'column', distribute: 'center' }, blocks: [{ text: 'Two' }, { text: 'Three' }] }] }] };
  assert.deepEqual(validate(deck).findings.filter((finding) => finding.severity === 'error'), []);
  const bad = { slides: [{ title: 'Keys', composition: { place: 'middle', distribute: 'around', tracks: 'own' }, blocks: [{ text: 'One', place: 'top' }] }] };
  assert.equal(validate(bad).findings.filter((finding) => finding.severity === 'error').length >= 4, true);
});

test('Markdown and YAML round trips keep place, distribute and tracks', () => {
  const deck = {
    name: 'Placement',
    slides: [
      { title: 'Row', composition: { mode: 'row', place: 'center', distribute: 'start', tracks: 'shared' }, blocks: [{ text: 'Left', place: 'end' }, { blocks: [{ text: 'Name' }, { text: 'Body' }], composition: { distribute: 'between' }, place: 'start' }] },
    ],
  };
  assert.deepEqual(fromMarkdown(toMarkdown(deck).markdown).presentation.slides, deck.slides);
  assert.deepEqual(fromYaml(toYaml(deck).yaml).presentation.slides, deck.slides);
});
