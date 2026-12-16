// FR-15: where blocks sit, as one key `anchor` with two named directions ({ x: start|center|end|stretch, y: top|middle|bottom|stretch }) on
// a composition, a block and a group; `distribute: between`; shared tracks across sibling groups (Composition.tracks). Without the keys
// nothing moves. `opf fix` rewrites the released one-direction anchor string and the other direction's middle word (y center, x middle).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { fromMarkdown, toMarkdown } from '../dist/markdown.js';
import { fromYaml, toYaml } from '../dist/yaml.js';
import { fix, validate } from '../dist/index.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const presentation = { assets: { portrait: png } };
const list = ['Plan the work', 'Ship the pilot', 'Measure the result'];
const portrait = { image: { src: 'asset:portrait', alt: 'A portrait' }, aspectRatio: 0.75 };
const circle = { shape: 'ellipse', aspectRatio: 1, fill: 'accent1' };
const item = (result, path) => result.items.find((entry) => entry.path === path);
const middle = (box) => box.y + box.height / 2;
const near = (a, b, tolerance = 1.5) => Math.abs(a - b) <= tolerance;
const compose = (slide, options = {}) => composeSlide(slide, { presentation, ...options });

test('anchor y middle sets a list in the middle of a row beside a picture; top and bottom at its top and foot', () => {
  const at = (y) => compose({ title: 'Beside a picture', composition: { mode: 'row', anchor: { y } }, blocks: [portrait, { items: list }] });
  const centered = at('middle'), body = centered.contentBox, listBox = item(centered, 'slides.0.blocks.1.items').box;
  assert.ok(listBox.height < body.height / 2, 'the list takes the height it needs');
  assert.ok(near(middle(listBox), middle(body)), 'in the middle of the row');
  assert.ok(near(item(at('top'), 'slides.0.blocks.1.items').box.y, body.y), 'top: at the top');
  const end = item(at('bottom'), 'slides.0.blocks.1.items').box;
  assert.ok(near(end.y + end.height, body.y + body.height), 'bottom: at the foot');
});

test("a block's own anchor wins over its container's, one direction at a time", () => {
  const result = compose({ title: 'Own anchor', composition: { mode: 'row', anchor: { y: 'bottom' } }, blocks: [circle, { items: list, anchor: { y: 'top' } }] });
  assert.ok(near(item(result, 'slides.0.blocks.1.items').box.y, result.contentBox.y));
});

test("anchor x start packs a person's text against the portrait in a row", () => {
  const plain = compose({ title: 'Person', composition: { mode: 'row' }, blocks: [portrait, { text: 'Product lead. Ten years of field work and two launches.' }] });
  const packed = compose({ title: 'Person', composition: { mode: 'row', anchor: { x: 'start' } }, blocks: [portrait, { text: 'Product lead. Ten years of field work and two launches.' }] });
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
  // Down a column, anchor y places the blocks together at the heights they need.
  for (const [value, top] of [['top', body.y], ['bottom', undefined], ['middle', undefined]]) {
    const placed = compose({ title: 'Steps', composition: { mode: 'column', anchor: { y: value } }, blocks: [{ text: 'First step' }, { text: 'Second step' }] });
    const first = item(placed, 'slides.0.blocks.0.text').box, last = item(placed, 'slides.0.blocks.1.text').box;
    if (top !== undefined) assert.ok(near(first.y, top), `${value}: at the top`);
    if (value === 'bottom') assert.ok(near(last.y + last.height, body.y + body.height), 'bottom: at the foot');
    if (value === 'middle') assert.ok(near((first.y + last.y + last.height) / 2, middle(body)), 'middle: in the middle');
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

test("a block's anchor moves it in its cell; anchor x start in a column puts a shape at the line's start (the right edge right to left)", () => {
  const cell = (y) => compose({ title: 'Pinned', blocks: [{ region: 'top:start+center', text: 'Top note of the slide.' }, { region: 'bottom:start+center', text: 'The second note of the slide.', anchor: { y } }] });
  const top = item(cell('top'), 'slides.0.blocks.1.text').box, bottom = item(cell('bottom'), 'slides.0.blocks.1.text').box;
  assert.ok(bottom.y > top.y + 10, 'bottom sits lower in the cell than top');
  for (const direction of ['ltr', 'rtl']) {
    const result = compose({ title: 'Column', composition: { mode: 'column', anchor: { x: 'start' } }, blocks: [circle, { text: 'A caption under the mark.' }] }, { direction });
    const shape = item(result, 'slides.0.blocks.0.shape').box, body = result.contentBox;
    assert.ok(shape.width < body.width / 2, 'the circle keeps its proportions');
    assert.ok(direction === 'ltr' ? near(shape.x, body.x) : near(shape.x + shape.width, body.x + body.width), `start edge (${direction})`);
  }
});

test('the keys are valid on a slide, a group and a block; other values are schema errors', () => {
  const deck = { slides: [{ title: 'Keys', composition: { mode: 'row', anchor: { y: 'middle' }, distribute: 'between', tracks: 'shared' }, blocks: [{ text: 'One', anchor: { y: 'bottom' } }, { composition: { mode: 'column', anchor: { x: 'center', y: 'middle' } }, blocks: [{ text: 'Two' }, { text: 'Three' }] }] }] };
  assert.deepEqual(validate(deck).findings.filter((finding) => finding.severity === 'error'), []);
  const bad = { slides: [{ title: 'Keys', composition: { anchor: { y: 'center' }, distribute: 'center', tracks: 'own' }, blocks: [{ text: 'One', anchor: { x: 'top' } }, { text: 'Two', anchor: {} }] }] };
  assert.equal(validate(bad).findings.filter((finding) => finding.severity === 'error').length >= 4, true);
});

test('Markdown and YAML round trips keep anchor, distribute and tracks', () => {
  const deck = {
    name: 'Placement',
    slides: [
      { title: 'Row', composition: { mode: 'row', anchor: { x: 'start', y: 'middle' }, tracks: 'shared' }, blocks: [{ text: 'Left', anchor: { y: 'bottom' } }, { blocks: [{ text: 'Name' }, { text: 'Body' }], composition: { distribute: 'between' }, anchor: { y: 'top' } }] },
    ],
  };
  assert.deepEqual(fromMarkdown(toMarkdown(deck).markdown).presentation.slides, deck.slides);
  assert.deepEqual(fromYaml(toYaml(deck).yaml).presentation.slides, deck.slides);
});

const sizes = (result) => result.items.filter((entry) => entry.text?.fontSize || entry.metricLayout).map((entry) => `${entry.path}:${Math.round(entry.text?.fontSize ?? entry.metricLayout?.fit?.valueSize ?? 0)}`).join(' ');
const regionLayout = { id: 'one', name: 'One', direction: 'column', anchor: { y: 'top' }, regions: [{ name: 'title' }, { name: 'body', accepts: ['text', 'list'], role: 'primary', flow: 'column' }] };

test("in a layout region anchored top, a lone block's anchor y puts it at the top, middle or foot; stretch keeps the top; the type size stays", () => {
  const at = (y) => composeSlide({ title: 'Region', blocks: [{ text: 'One short note.', ...(y ? { anchor: { y } } : {}) }] }, { layout: regionLayout, fill: false });
  const area = (result) => result.regions.find((region) => region.content.length).box, text = (result) => item(result, 'slides.0.blocks.0.text');
  const plain = at(undefined), region = area(plain);
  assert.ok(near(text(at('top')).box.y, region.y), 'top: the top');
  assert.ok(near(text(at('stretch')).box.y, region.y), 'stretch: the top of the region');
  const end = text(at('bottom')).box;
  assert.ok(near(end.y + end.height, region.y + region.height), 'bottom: the foot of the region');
  assert.ok(near(middle(text(at('middle')).box), middle(region)), 'middle: the middle');
  for (const y of ['top', 'middle', 'bottom', 'stretch']) assert.equal(sizes(at(y)), sizes(plain), `${y}: the same type size`);
  // With growth (LH-48 centers a lone under-filled body), top still takes the top at the size growth gave the text.
  const grown = composeSlide({ title: 'Region', blocks: [{ text: 'One short note.', anchor: { y: 'top' } }] }, { layout: regionLayout });
  assert.ok(near(text(grown).box.y, region.y), 'top: the top after growth');
  assert.equal(sizes(grown), sizes(composeSlide({ title: 'Region', blocks: [{ text: 'One short note.' }] }, { layout: regionLayout })));
});

test("a block's anchor in a region that holds several blocks has no effect and is reported (anchor-ignored)", () => {
  const blocks = (y) => [{ text: 'One short note.', ...(y ? { anchor: { y } } : {}) }, { text: 'A second note.' }];
  const plain = composeSlide({ title: 'Region', blocks: blocks() }, { layout: regionLayout, fill: false });
  const placed = composeSlide({ title: 'Region', blocks: blocks('bottom') }, { layout: regionLayout, fill: false });
  assert.deepEqual(item(placed, 'slides.0.blocks.0.text').box, item(plain, 'slides.0.blocks.0.text').box);
  assert.deepEqual(placed.diagnostics.map((entry) => [entry.code, entry.path]), [['anchor-ignored', 'slides.0.blocks.0.anchor']]);
});

test("anchor never changes the slide's type size: pinned cells, a row with a metric, a column of a shape and text", () => {
  const slides = [
    { title: 'A note anchored in its cell', blocks: [{ region: 'start+center', text: 'The pilot cut the time from request to decision by a third across both teams.' }, { region: 'end', text: 'Next review: the first Monday of the quarter.' }] },
    { title: 'Results', composition: { mode: 'row' }, blocks: [{ blocks: [{ metric: { value: '34%', label: 'Faster decisions' } }, { text: 'Across both pilot teams.' }] }, { text: 'The pilot ran for six weeks with two teams and one shared workflow.' }] },
    { title: 'Mark', composition: { mode: 'column' }, blocks: [circle, { text: 'A caption under the mark.' }] },
  ];
  for (const slide of slides) {
    const base = sizes(compose(slide));
    for (const anchor of [{ x: 'stretch' }, { x: 'start' }, { x: 'center' }, { x: 'end' }, { y: 'stretch' }, { y: 'top' }, { y: 'middle' }, { y: 'bottom' }]) {
      const name = JSON.stringify(anchor);
      assert.equal(sizes(compose({ ...slide, composition: { ...(slide.composition ?? {}), anchor } })), base, `${slide.title}: composition.anchor ${name}`);
      slide.blocks.forEach((_, index) => {
        const copy = structuredClone(slide);
        copy.blocks[index].anchor = anchor;
        assert.equal(sizes(compose(copy)), base, `${slide.title}: block ${index} anchor ${name}`);
      });
    }
  }
});

test('validate warns where a key has no effect and names the key that would work', () => {
  const warnings = (slide) => validate({ slides: [{ title: 'Keys', ...slide }] }).findings.filter((finding) => /-ignored$/.test(finding.ruleId)).map((finding) => `${finding.ruleId} ${finding.path}`);
  const text = (value) => ({ text: value });
  assert.deepEqual(warnings({ composition: { mode: 'column', weights: [1, 2], distribute: 'between' }, blocks: [text('a'), text('b')] }), ['opf/distribute-ignored /slides/0/composition/distribute']);
  assert.deepEqual(warnings({ composition: { mode: 'grid', columns: 2, distribute: 'between' }, blocks: [text('a'), text('b'), text('c'), text('d')] }), ['opf/distribute-ignored /slides/0/composition/distribute']);
  assert.deepEqual(warnings({ composition: { mode: 'row', tracks: 'shared' }, blocks: [text('a'), text('b')] }), ['opf/tracks-ignored /slides/0/composition/tracks']);
  assert.deepEqual(warnings({ blocks: [{ image: { src: 'asset:portrait', alt: 'A portrait' }, placement: 'left', anchor: { y: 'middle' } }, text('a')] }).filter((entry) => entry.startsWith('opf/anchor-ignored')), ['opf/anchor-ignored /slides/0/blocks/0/anchor']);
  // A shape's anchor places its text: x and y stretch place nothing there.
  assert.deepEqual(warnings({ blocks: [{ shape: 'rect', text: 'a', anchor: { x: 'end', y: 'stretch' } }] }), ['opf/anchor-ignored /slides/0/blocks/0/anchor/x', 'opf/anchor-ignored /slides/0/blocks/0/anchor/y']);
  // Found by composition: text across a column (its own anchor x, or its container's where nothing moves), groups of one block each.
  assert.deepEqual(warnings({ composition: { mode: 'column' }, blocks: [{ text: 'a', anchor: { x: 'end' } }, text('b')] }), ['opf/anchor-ignored /slides/0/blocks/0/anchor/x']);
  assert.deepEqual(warnings({ composition: { mode: 'column', anchor: { x: 'end' } }, blocks: [text('a'), text('b')] }), ['opf/anchor-ignored /slides/0/composition/anchor/x']);
  assert.deepEqual(warnings({ composition: { mode: 'row', tracks: 'shared' }, blocks: [{ blocks: [text('a')] }, { blocks: [text('b')] }] }), ['opf/tracks-ignored /slides/0/composition/tracks']);
  // The keys where they work: no warning.
  assert.deepEqual(warnings({ composition: { mode: 'column', anchor: { x: 'start' } }, blocks: [circle, text('a')] }), [], 'the circle moves, so the container anchor works');
  assert.deepEqual(warnings({ composition: { mode: 'column', distribute: 'between' }, blocks: [text('a'), text('b')] }), []);
  assert.deepEqual(warnings({ composition: { mode: 'column', anchor: { y: 'middle' } }, blocks: [text('a'), text('b')] }), []);
});

test('stretch makes a card the height of the row where its siblings hug their text, at the type size the row has without it', () => {
  const row = (y) => ({ title: 'Cards', design: { contentBox: true }, composition: { mode: 'row', ...(y ? { anchor: { y } } : {}) }, blocks: [{ text: 'Ten seats, shared folders, chat support and a named contact for the first month.' }, { text: 'Two seats.' }] });
  const stretched = (slide) => ({ ...slide, blocks: [slide.blocks[0], { ...slide.blocks[1], anchor: { y: 'stretch' } }] });
  const hugging = compose(row('top')), placed = compose(stretched(row('top')));
  const frame = (result, index) => item(result, `slides.0.blocks.${index}.text`).frameBox;
  assert.ok(frame(hugging, 1).height < frame(hugging, 0).height, 'top: the short card hugs its text');
  assert.ok(near(frame(placed, 1).height, placed.contentBox.height, 2), 'stretch: the short card fills the row');
  assert.ok(frame(placed, 1).height > frame(placed, 0).height, 'its sibling still hugs its text');
  for (const y of [undefined, 'top']) assert.equal(sizes(compose(stretched(row(y)))), sizes(compose(row(y))), `row anchor ${y ?? 'automatic'}`);
});

test('in a grid of cards, anchor y moves the cards and keeps the type size the grid has without it (FR-15 defect: the text grew)', () => {
  const notes = [{ text: 'Open at six.' }, { text: 'The rye sells out before nine on most days, so we now bake two rounds.' }, { text: 'Closed on Mondays.' }, { text: 'Cash and cards.' }];
  const grid = (y) => ({ title: 'Good to know', design: { contentBox: true }, composition: { mode: 'grid', columns: 2, ...(y ? { anchor: { y } } : {}) }, blocks: notes });
  const base = sizes(compose(grid()));
  for (const y of ['top', 'middle', 'bottom', 'stretch']) assert.equal(sizes(compose(grid(y))), base, `grid anchor y ${y}`);
  const top = item(compose(grid('top')), 'slides.0.blocks.0.text').box.y, bottom = item(compose(grid('bottom')), 'slides.0.blocks.0.text').box.y;
  assert.ok(bottom > top + 10, 'bottom sits lower in its cell than top');
});

test('a lone text anchored up or down keeps its display size (FR-15 defect: distribute center set it at the body size)', () => {
  const lone = (anchor) => compose({ title: 'Our rule', ...(anchor ? { composition: { anchor } } : {}), blocks: [{ text: 'Bread takes time.' }] });
  const base = item(lone(), 'slides.0.blocks.0.text');
  for (const y of ['top', 'middle', 'bottom']) {
    const placed = item(lone({ y }), 'slides.0.blocks.0.text');
    assert.equal(placed.text.fontSize, base.text.fontSize, `${y}: the same display size`);
    if (y === 'top') assert.ok(placed.box.y < base.box.y - 10, 'top: higher than the automatic middle');
    if (y === 'bottom') assert.ok(placed.box.y > base.box.y + 10, 'bottom: lower than the automatic middle');
  }
});

test('opf fix rewrites the released one-direction anchor and the other direction\'s middle word; the draft keys get no rewrite', () => {
  const deck = { name: 'Old', slides: [
    { title: 'Shapes and cells', blocks: [{ shape: 'rect', text: 'hi', anchor: 'bottom' }, { table: { columns: ['A'], rows: [[{ value: 'x', style: { anchor: 'top' } }]] } }] },
    { title: 'Synonyms', composition: { mode: 'row', anchor: { y: 'center' } }, blocks: [{ text: 'a', anchor: { x: 'middle' } }, { text: 'b' }] },
    { title: 'Draft keys', composition: { mode: 'row', place: 'end' }, blocks: [{ text: 'a' }, { text: 'b' }] },
  ] };
  const result = fix(deck), slides = result.document.slides;
  assert.deepEqual(slides[0].blocks[0].anchor, { y: 'bottom' });
  assert.deepEqual(slides[0].blocks[1].table.rows[0][0].style.anchor, { y: 'top' });
  // y center is middle, x middle is center: safe, applied.
  assert.deepEqual(slides[1].composition.anchor, { y: 'middle' });
  assert.deepEqual(slides[1].blocks[0].anchor, { x: 'center' });
  const synonym = validate(deck).findings.find((finding) => finding.path === '/slides/1/composition/anchor/y');
  assert.deepEqual(synonym.fixes.map((entry) => [entry.id, entry.safe]), [['change-to:middle', true]]);
  // place and distribute start, center and end never shipped: no rewrite, the schema error stays.
  assert.deepEqual(slides[2].composition, { mode: 'row', place: 'end' });
  const draft = result.findings.find((finding) => finding.path === '/slides/2/composition/place');
  assert.ok(!draft.fixes?.some((entry) => /anchor/.test(entry.id)));
  assert.deepEqual(validate(result.document).findings.filter((finding) => finding.severity === 'error').map((finding) => finding.path), ['/slides/2/composition/place']);
});

test('a chart with its own anchor y is reported (it fills its cell); anchor.x names the block it is on', () => {
  const findings = (slide) => validate({ slides: [{ title: 'Keys', ...slide }] }).findings.filter((finding) => finding.ruleId === 'opf/anchor-ignored').map((finding) => [finding.path, finding.message.split(':')[0]]);
  const chart = { chart: { type: 'column', alt: 'Loaves', data: { columns: ['Week', 'Loaves'], rows: [['1', 14], ['2', 10]] } } };
  assert.deepEqual(findings({ composition: { mode: 'row' }, blocks: [{ text: 'Fewer each week.' }, { ...chart, anchor: { x: 'end', y: 'bottom' } }] }), [
    ['/slides/0/blocks/1/anchor/x', 'anchor.x has no effect on a chart'],
    ['/slides/0/blocks/1/anchor/y', 'anchor.y has no effect on a chart'],
  ]);
  assert.deepEqual(findings({ composition: { mode: 'row' }, blocks: [{ text: 'Prices.' }, { table: { columns: ['Loaf', 'Price'], rows: [['Plain', '$4']] }, anchor: { x: 'end', y: 'bottom' } }] }), [
    ['/slides/0/blocks/1/anchor/x', 'anchor.x has no effect on a table'],
  ], 'a table moves down, so only x is reported');
  assert.deepEqual(findings({ composition: { mode: 'row' }, blocks: [{ text: 'Fewer each week.' }, { ...chart, anchor: { y: 'stretch' } }] }), [], 'stretch is what a chart does');
});
