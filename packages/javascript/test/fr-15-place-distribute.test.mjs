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

const sizes = (result) => result.items.filter((entry) => entry.text?.fontSize || entry.metricLayout).map((entry) => `${entry.path}:${Math.round(entry.text?.fontSize ?? entry.metricLayout?.fit?.valueSize ?? 0)}`).join(' ');
const regionLayout = { id: 'one', name: 'One', direction: 'column', anchor: 'top', regions: [{ name: 'title' }, { name: 'body', accepts: ['text', 'list'], role: 'primary', flow: 'column' }] };

test("in a layout region anchored top, a lone block's place puts it at the top, middle or foot; stretch keeps the top; the type size stays", () => {
  const at = (place) => composeSlide({ title: 'Region', blocks: [{ text: 'One short note.', ...(place ? { place } : {}) }] }, { layout: regionLayout, fill: false });
  const area = (result) => result.regions.find((region) => region.content.length).box, text = (result) => item(result, 'slides.0.blocks.0.text');
  const plain = at(undefined), region = area(plain);
  assert.ok(near(text(at('start')).box.y, region.y), 'start: the top');
  assert.ok(near(text(at('stretch')).box.y, region.y), 'stretch: the top of the region');
  const end = text(at('end')).box;
  assert.ok(near(end.y + end.height, region.y + region.height), 'end: the foot of the region');
  assert.ok(near(middle(text(at('center')).box), middle(region)), 'center: the middle');
  for (const place of ['start', 'center', 'end', 'stretch']) assert.equal(sizes(at(place)), sizes(plain), `${place}: the same type size`);
  // With growth (LH-48 centers a lone under-filled body), start still takes the top at the size growth gave the text.
  const grown = composeSlide({ title: 'Region', blocks: [{ text: 'One short note.', place: 'start' }] }, { layout: regionLayout });
  assert.ok(near(text(grown).box.y, region.y), 'start: the top after growth');
  assert.equal(sizes(grown), sizes(composeSlide({ title: 'Region', blocks: [{ text: 'One short note.' }] }, { layout: regionLayout })));
});

test("a block's place in a region that holds several blocks has no effect and is reported (place-ignored)", () => {
  const blocks = (place) => [{ text: 'One short note.', ...(place ? { place } : {}) }, { text: 'A second note.' }];
  const plain = composeSlide({ title: 'Region', blocks: blocks() }, { layout: regionLayout, fill: false });
  const placed = composeSlide({ title: 'Region', blocks: blocks('end') }, { layout: regionLayout, fill: false });
  assert.deepEqual(item(placed, 'slides.0.blocks.0.text').box, item(plain, 'slides.0.blocks.0.text').box);
  assert.deepEqual(placed.diagnostics.map((entry) => [entry.code, entry.path]), [['place-ignored', 'slides.0.blocks.0.place']]);
});

test("place never changes the slide's type size: pinned cells, a row with a metric, a column of a shape and text", () => {
  const slides = [
    { title: 'A note anchored in its cell', blocks: [{ region: 'start+center', text: 'The pilot cut the time from request to decision by a third across both teams.' }, { region: 'end', text: 'Next review: the first Monday of the quarter.' }] },
    { title: 'Results', composition: { mode: 'row' }, blocks: [{ blocks: [{ metric: { value: '34%', label: 'Faster decisions' } }, { text: 'Across both pilot teams.' }] }, { text: 'The pilot ran for six weeks with two teams and one shared workflow.' }] },
    { title: 'Mark', composition: { mode: 'column' }, blocks: [circle, { text: 'A caption under the mark.' }] },
  ];
  for (const slide of slides) {
    const base = sizes(compose(slide));
    for (const place of ['stretch', 'start', 'center', 'end']) {
      assert.equal(sizes(compose({ ...slide, composition: { ...(slide.composition ?? {}), place } })), base, `${slide.title}: composition.place ${place}`);
      slide.blocks.forEach((_, index) => {
        const copy = structuredClone(slide);
        copy.blocks[index].place = place;
        assert.equal(sizes(compose(copy)), base, `${slide.title}: block ${index} place ${place}`);
      });
    }
  }
});

test('validate warns where a key has no effect and names the key that would work', () => {
  const warnings = (slide) => validate({ slides: [{ title: 'Keys', ...slide }] }).findings.filter((finding) => /-ignored$/.test(finding.ruleId)).map((finding) => `${finding.ruleId} ${finding.path}`);
  const text = (value) => ({ text: value });
  assert.deepEqual(warnings({ composition: { mode: 'column', weights: [1, 2], distribute: 'center' }, blocks: [text('a'), text('b')] }), ['opf/distribute-ignored /slides/0/composition/distribute']);
  assert.deepEqual(warnings({ composition: { mode: 'grid', columns: 2, distribute: 'center' }, blocks: [text('a'), text('b'), text('c'), text('d')] }), ['opf/distribute-ignored /slides/0/composition/distribute']);
  assert.deepEqual(warnings({ composition: { mode: 'row', tracks: 'shared' }, blocks: [text('a'), text('b')] }), ['opf/tracks-ignored /slides/0/composition/tracks']);
  assert.deepEqual(warnings({ blocks: [{ image: { src: 'asset:portrait', alt: 'A portrait' }, placement: 'left', place: 'center' }, text('a')] }).filter((entry) => entry.startsWith('opf/place-ignored')), ['opf/place-ignored /slides/0/blocks/0/place']);
  // Found by composition: text across a column, a column with a chart, groups of one block each.
  assert.deepEqual(warnings({ composition: { mode: 'column' }, blocks: [{ text: 'a', place: 'end' }, text('b')] }), ['opf/place-ignored /slides/0/blocks/0/place']);
  assert.deepEqual(warnings({ composition: { mode: 'column', distribute: 'center' }, blocks: [text('a'), { chart: { type: 'bar', data: { columns: ['Stage', 'Count'], rows: [['One', 1], ['Two', 2]] } } }] }), ['opf/distribute-ignored /slides/0/composition/distribute']);
  assert.deepEqual(warnings({ composition: { mode: 'row', tracks: 'shared' }, blocks: [{ blocks: [text('a')] }, { blocks: [text('b')] }] }), ['opf/tracks-ignored /slides/0/composition/tracks']);
  // The keys where they work: no warning.
  assert.deepEqual(warnings({ composition: { mode: 'column', place: 'start' }, blocks: [circle, text('a')] }), [], 'the circle moves, so the container place works');
  assert.deepEqual(warnings({ composition: { mode: 'column', distribute: 'between' }, blocks: [text('a'), text('b')] }), []);
});

test('stretch makes a card the height of the row where its siblings hug their text, at the type size the row has without it', () => {
  const row = (place) => ({ title: 'Cards', design: { contentBox: true }, composition: { mode: 'row', ...(place ? { place } : {}) }, blocks: [{ text: 'Ten seats, shared folders, chat support and a named contact for the first month.' }, { text: 'Two seats.' }] });
  const stretched = (slide) => ({ ...slide, blocks: [slide.blocks[0], { ...slide.blocks[1], place: 'stretch' }] });
  const hugging = compose(row('start')), placed = compose(stretched(row('start')));
  const frame = (result, index) => item(result, `slides.0.blocks.${index}.text`).frameBox;
  assert.ok(frame(hugging, 1).height < frame(hugging, 0).height, 'start: the short card hugs its text');
  assert.ok(near(frame(placed, 1).height, placed.contentBox.height, 2), 'stretch: the short card fills the row');
  assert.ok(frame(placed, 1).height > frame(placed, 0).height, 'its sibling still hugs its text');
  for (const place of [undefined, 'start']) assert.equal(sizes(compose(stretched(row(place)))), sizes(compose(row(place))), `row place ${place ?? 'automatic'}`);
});
