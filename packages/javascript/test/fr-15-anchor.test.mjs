// FR-15: where blocks sit, as one key `anchor` with two named directions ({ x: start|center|end|stretch, y: top|middle|bottom|stretch }) on
// a composition, a block (a shape block included) and a group; `distribute: between`; shared tracks across sibling groups
// (Composition.tracks). Without the keys nothing moves. The text inside a shape, an overlay shape and a table cell sits up and down by
// `verticalAlign` (decision C, 2026-12-16). `opf fix` reads the released one-direction anchor string by where it is written
// (verticalAlign on a box that holds text, { y } on a layout record, a split and a region) and rewrites the other direction's middle word.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide, layoutTable } from '../dist/composition.js';
import { fromMarkdown, toMarkdown } from '../dist/markdown.js';
import { fromYaml, toYaml } from '../dist/yaml.js';
import { fix, validate } from '../dist/index.js';


const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const presentation = { assets: { portrait: png } };
const list = ['Plan the work', 'Ship the pilot', 'Measure the result'];
const portrait = { image: { src: 'asset:portrait', alt: 'A portrait', aspectRatio: 0.75 } };
const circle = { shape: { name: 'ellipse', aspectRatio: 1, fill: 'accent1' } };
const item = (result, path) => result.items.find((entry) => entry.path === path);
const middle = (box) => box.y + box.height / 2;
const near = (a, b, tolerance = 1.5) => Math.abs(a - b) <= tolerance;
const compose = (slide, options = {}) => composeSlide(slide, { presentation, ...options });

test('anchor y middle sets a list in the middle of a row beside a picture; top and bottom at its top and foot', () => {
  const at = (y) => compose({ title: 'Beside a picture', composition: { mode: 'row', anchor: { y } }, blocks: [portrait, { list: list }] });
  const centered = at('middle'), body = centered.contentBox, listBox = item(centered, 'slides.0.blocks.1.list').box;
  assert.ok(listBox.height < body.height / 2, 'the list takes the height it needs');
  assert.ok(near(middle(listBox), middle(body)), 'in the middle of the row');
  assert.ok(near(item(at('top'), 'slides.0.blocks.1.list').box.y, body.y), 'top: at the top');
  const end = item(at('bottom'), 'slides.0.blocks.1.list').box;
  assert.ok(near(end.y + end.height, body.y + body.height), 'bottom: at the foot');
});

test("a block's own anchor wins over its container's, one direction at a time", () => {
  const result = compose({ title: 'Own anchor', composition: { mode: 'row', anchor: { y: 'bottom' } }, blocks: [circle, { list: list, anchor: { y: 'top' } }] });
  assert.ok(near(item(result, 'slides.0.blocks.1.list').box.y, result.contentBox.y));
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
  assert.deepEqual(warnings({ blocks: [{ image: { src: 'asset:portrait', alt: 'A portrait', placement: 'left' }, anchor: { y: 'middle' } }, text('a')] }).filter((entry) => entry.startsWith('opf/anchor-ignored')), ['opf/anchor-ignored /slides/0/blocks/0/anchor']);
  // A shape's anchor places the shape: in a row cell taller than the shape, y moves it, so nothing is reported.
  assert.deepEqual(warnings({ composition: { mode: 'row' }, blocks: [{ shape: 'rectangle', text: 'a', anchor: { x: 'end', y: 'bottom' } }, text('b')] }), []);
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
  const row = (y) => ({ title: 'Cards', design: { surface: 'card' }, composition: { mode: 'row', ...(y ? { anchor: { y } } : {}) }, blocks: [{ text: 'Ten seats, shared folders, chat support and a named contact for the first month.' }, { text: 'Two seats.' }] });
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
  const grid = (y) => ({ title: 'Good to know', design: { surface: 'card' }, composition: { mode: 'grid', columns: 2, ...(y ? { anchor: { y } } : {}) }, blocks: notes });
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

// The 0.37 deck of decision 2: a string anchor on a shape block, an overlay shape, a table cell, a layout record, a split and a region.
const legacyDeck = () => ({ name: 'Old', catalogs: { custom: { layouts: {
  low: { name: 'Low', anchor: 'bottom', regions: [{ name: 'title' }, { direction: 'row', anchor: 'middle', regions: [{ name: 'left', anchor: 'top' }, { name: 'right' }] }] },
} } }, slides: [
  { title: 'Shapes and cells', blocks: [{ shape: 'rectangle', text: 'hi', anchor: 'bottom' }, { table: { columns: ['A'], rows: [[{ value: 'x', style: { anchor: 'top' } }]] } }],
    shapes: [{ shape: 'rectangle', x: 0.6, y: 0.6, width: 0.3, height: 0.3, text: 'Note', anchor: 'bottom' }] },
  { title: 'A layout', layout: 'low', blocks: [{ region: 'left', text: 'One' }, { region: 'right', text: 'Two' }] },
] });

test('opf fix reads a 0.37 anchor string by where it is written: verticalAlign on a box that holds text, { y } on a layout', () => {
  const result = fix(legacyDeck()), doc = result.document, [shapes, layout] = doc.slides, record = doc.catalogs.custom.layouts.low;
  assert.equal(result.stopped, 'stable');
  assert.deepEqual(shapes.blocks[0].shape, { name: 'rectangle', verticalAlign: 'bottom' });
  assert.equal(shapes.blocks[0].anchor, undefined, 'a shape block keeps no anchor: the 0.37 string placed its text');
  assert.equal(shapes.blocks[1].table.rows[0][0].style.verticalAlign, 'top');
  assert.deepEqual(shapes.shapes[0].shape, { name: 'rectangle', verticalAlign: 'bottom' });
  assert.deepEqual(record.anchor, { y: 'bottom' });
  assert.deepEqual(record.regions[1].anchor, { y: 'middle' });
  assert.deepEqual(record.regions[1].regions[0].anchor, { y: 'top' });
  assert.deepEqual(layout.blocks, [{ region: 'left', text: 'One' }, { region: 'right', text: 'Two' }]);
  // Each rewrite is one safe fix that draws the same.
  const findings = validate(legacyDeck()).findings, at = (path) => findings.find((finding) => finding.path === path)?.fixes?.map((entry) => [entry.id, entry.safe]);
  assert.deepEqual(at('/slides/0/blocks/0/anchor'), [['use-vertical-align', true]]);
  assert.deepEqual(at('/slides/0/blocks/1/table/rows/0/0/style/anchor'), [['use-vertical-align', true]]);
  assert.deepEqual(at('/slides/0/shapes/0/anchor'), [['use-vertical-align', true]]);
  assert.deepEqual(at('/catalogs/custom/layouts/low/anchor'), [['use-anchor-y', true]]);
  assert.deepEqual(validate(doc).findings.filter((finding) => finding.severity === 'error'), []);
});

test('opf fix of a 0.37 deck is idempotent: fixing twice is fixing once', () => {
  const once = fix(legacyDeck()).document, twice = fix(structuredClone(once));
  assert.deepEqual(twice.document, once);
  assert.deepEqual(twice.applied, []);
});

test("the other direction's middle word is rewritten; the draft keys get no rewrite", () => {
  const deck = { name: 'Old', slides: [
    { title: 'Synonyms', composition: { mode: 'row', anchor: { y: 'center' } }, blocks: [{ text: 'a', anchor: { x: 'middle' } }, { text: 'b' }] },
    { title: 'Draft keys', composition: { mode: 'row', place: 'end' }, blocks: [{ text: 'a' }, { text: 'b' }] },
  ] };
  const result = fix(deck), slides = result.document.slides;
  // y center is middle, x middle is center: safe, applied.
  assert.deepEqual(slides[0].composition.anchor, { y: 'middle' });
  assert.deepEqual(slides[0].blocks[0].anchor, { x: 'center' });
  const synonym = validate(deck).findings.find((finding) => finding.path === '/slides/0/composition/anchor/y');
  assert.deepEqual(synonym.fixes.map((entry) => [entry.id, entry.safe]), [['change-to:middle', true]]);
  // place and distribute start, center and end never shipped: no rewrite, the schema error stays.
  assert.deepEqual(slides[1].composition, { mode: 'row', place: 'end' });
  const draft = result.findings.find((finding) => finding.path === '/slides/1/composition/place');
  assert.ok(!draft.fixes?.some((entry) => /anchor|vertical/.test(entry.id)));
  assert.deepEqual(validate(result.document).findings.filter((finding) => finding.severity === 'error').map((finding) => finding.path), ['/slides/1/composition/place']);
});

test('verticalAlign places the text in a shape block, an overlay shape and a table cell; the shape and its box stay where they are', () => {
  const slide = (y) => compose({ title: 'Text low', blocks: [{ shape: 'rectangle', text: 'In the shape', ...(y ? { verticalAlign: y } : {}) },
    { table: { columns: ['A'], rows: [[{ value: 'In the cell', style: y ? { verticalAlign: y } : {} }]] } }],
    shapes: [{ shape: 'rectangle', x: 0.6, y: 0.1, width: 0.3, height: 0.25, text: 'Overlay', ...(y ? { verticalAlign: y } : {}) }] });
  const plain = slide(), top = slide('top'), bottom = slide('bottom');
  const shapeOf = (result) => item(result, 'slides.0.blocks.0.shape');
  assert.deepEqual(shapeOf(bottom).box, shapeOf(plain).box, 'the shape does not move');
  assert.equal(shapeOf(plain).shape.anchor, 'middle');
  assert.equal(shapeOf(top).shape.anchor, 'top');
  assert.equal(shapeOf(bottom).shape.anchor, 'bottom');
  assert.ok(shapeOf(bottom).shape.textArea.y > shapeOf(top).shape.textArea.y + 20, 'the text sits lower');
  const overlay = (result) => result.overlayShapes.find((entry) => entry.kind === 'shape');
  assert.deepEqual(overlay(bottom).box, overlay(plain).box, 'the overlay shape does not move');
  assert.equal(overlay(plain).shape.anchor, 'middle');
  assert.equal(overlay(bottom).shape.anchor, 'bottom');
  const cell = (y) => layoutTable({ rows: [[{ value: 'A', rowSpan: 2, style: { verticalAlign: y } }, 'B'], [null, 'C']] }, { x: 0, y: 0, width: 400, height: 200 }).rows[0].cells[0];
  assert.ok(cell('bottom').textBox.y > cell('top').textBox.y + 20, 'the cell text sits lower');
});

test('anchor places a shape block in its cell, both directions (x end, y bottom)', () => {
  const row = (anchor) => compose({ title: 'Placed', composition: { mode: 'row' }, blocks: [{ shape: { name: 'ellipse', aspectRatio: 1 }, text: 'Mark', ...(anchor ? { anchor } : {}) }, { text: 'A note beside the mark.' }] });
  const plain = item(row(), 'slides.0.blocks.0.shape').box, placed = item(row({ x: 'end', y: 'bottom' }), 'slides.0.blocks.0.shape').box;
  const body = row().contentBox;
  assert.ok(near(placed.y + placed.height, body.y + body.height), 'at the foot of the cell');
  assert.ok(placed.x > plain.x, 'at the end of the cell');
  assert.ok(near(placed.width, plain.width), 'the shape keeps its size');
});

test('an anchor on a shape block whose box fills its cell is reported (anchor-ignored), naming the block and pointing to verticalAlign', () => {
  const findings = validate({ slides: [{ title: 'Fills', composition: { mode: 'row' }, blocks: [{ id: 'banner', shape: { name: 'rectangle', aspectRatio: 3 }, text: 'a', anchor: { x: 'end' } }, { text: 'b' }] }] }).findings
    .filter((finding) => finding.ruleId === 'opf/anchor-ignored');
  assert.deepEqual(findings.map((finding) => finding.path), ['/slides/0/blocks/0/anchor']);
  assert.match(findings[0].message, /the shape "banner"/);
  assert.match(findings[0].message, /fills its cell/);
  assert.match(`${findings[0].message} ${findings[0].help ?? ''}`, /verticalAlign/);
});

test('a grid with an explicit anchor y moves its rows together toward it at the type size it has without the anchor; without one nothing changes', () => {
  const cards = ['Water at dawn, before the sun is on the beds.', 'Return every tool to the shed.', 'Compost goes in the left bay only.', 'Gates stay shut.'];
  const grid = (y) => compose({ title: 'Garden rules', design: { cards: true }, composition: { mode: 'grid', columns: 2, ...(y ? { anchor: { y } } : {}) }, blocks: cards.map((text) => ({ text })) });
  const frames = (result) => [...new Map(result.items.filter((entry) => entry.frameBox).map((entry) => [JSON.stringify(entry.frameBox), entry.frameBox])).values()];
  const sizes = (result) => [...new Set(result.items.filter((entry) => entry.field === 'text' && entry.text).map((entry) => entry.text.fontSize))];
  const span = (result) => { const boxes = frames(result).length ? frames(result) : result.items.filter((entry) => entry.field === 'text').map((entry) => entry.box); return [Math.min(...boxes.map((box) => box.y)), Math.max(...boxes.map((box) => box.y + box.height))]; };
  const none = grid(), body = none.contentBox;
  for (const y of ['top', 'middle', 'bottom']) {
    const placed = grid(y), [first, last] = span(placed);
    assert.deepEqual(sizes(placed), sizes(none), `${y}: the type size stays`);
    if (y === 'top') assert.ok(near(first, body.y), 'top: the first row at the top of the body');
    if (y === 'bottom') assert.ok(near(last, body.y + body.height), 'bottom: the last row at the foot');
    if (y === 'middle') assert.ok(near(first - body.y, body.y + body.height - last, 2), 'middle: as much room above as below');
  }
  const [noneFirst, noneLast] = span(none), [topFirst, topLast] = span(grid('top'));
  assert.ok(topLast - topFirst <= noneLast - noneFirst + 0.5, 'the rows pack: no taller than the unanchored grid');
});

test('an equal 2x3 grid anchored top starts at the body top; a dense 3x3 grid that fills its space does not change for any y (#1693 review)', () => {
  const frames = (result) => [...new Map(result.items.filter((entry) => entry.frameBox).map((entry) => [JSON.stringify(entry.frameBox), entry.frameBox])).values()];
  const span = (result) => { const boxes = frames(result); return [Math.min(...boxes.map((box) => box.y)), Math.max(...boxes.map((box) => box.y + box.height))]; };
  const sizes = (result) => [...new Set(result.items.filter((entry) => entry.field === 'text' && entry.text).map((entry) => entry.text.fontSize))];
  const grid = (title, texts, y) => compose({ title, design: { surface: 'card' }, composition: { mode: 'grid', columns: 3, ...(y ? { anchor: { y } } : {}) }, blocks: texts.map((text) => ({ text })) });
  const equal = ['Beds', 'Water', 'Tools', 'Compost', 'Seeds', 'Paths'].map((name) => `${name}: ask at the shed on Saturdays.`);
  const loose = grid('Ask at the shed', equal), top = grid('Ask at the shed', equal, 'top');
  assert.equal(frames(top).length, 6);
  assert.ok(span(loose)[0] > loose.contentBox.y + 20, 'without an anchor the equal grid sits lower than the body top');
  assert.ok(near(span(top)[0], top.contentBox.y), 'top: the first row starts at the body top');
  assert.deepEqual(sizes(top), sizes(loose), 'the type size stays');
  const dense = [
    'Plots open on the first Saturday of March, after the committee walks the beds and marks the ones that need new boards.',
    'Water barrels fill from the shed roof, so close the lids after each use and report a leak on the board.',
    'Tools live in the blue box; clean the soil off before you put them back and lock the box at dusk.',
    'Compost bays turn on Sundays; green waste goes left, woody waste goes right, and nothing cooked goes in at all.',
    'Seeds swap at the gate table each Saturday morning; label every packet with the plant, the year and your plot.',
    'Paths stay clear of hoses, barrows and bags, so a wheelchair can reach every bed at any time of day.',
    'Children are welcome with an adult; the pond has a fence, and the gate latch is high for a reason.',
    'Dogs stay on a lead outside the beds, and owners pick up after them before they leave the garden.',
    'Work parties meet on the last Saturday of each month at nine, with tea at eleven and lunch shared at noon.',
  ];
  const plain = grid("Members' handbook", dense);
  for (const y of ['top', 'middle', 'bottom']) {
    const placed = grid("Members' handbook", dense, y);
    assert.deepEqual(frames(placed), frames(plain), `dense ${y}: every card where it is without the anchor`);
    assert.deepEqual(sizes(placed), sizes(plain), `dense ${y}: the type size stays`);
  }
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

test("opf fix never rewrites a table cell's verticalAlign (a body cell, a header cell, a cell of a table block), not on a second run either", () => {
  // 0.37's k-anchor rename (verticalAlign to anchor) is gone (decision C, 2026-12-16): verticalAlign is the 0.38 key, so fix leaves it.
  const deck = {
    name: 'Cells', language: 'en-US',
    slides: [
      { title: 'Body and header cells', table: {
        columns: [{ value: 'Team', style: { verticalAlign: 'bottom' } }, { value: 'Status', style: { verticalAlign: 'middle', align: 'end' } }],
        rows: [[{ value: 'Design', rowSpan: 2, style: { verticalAlign: 'top' } }, 'Ready'], [null, { value: 'Late', style: { verticalAlign: 'bottom', bold: true } }]],
      } },
      { title: 'In a group', blocks: [{ table: { columns: ['A', 'B'], rows: [[{ value: 'x', style: { verticalAlign: 'middle' } }, 'y']] } }] },
    ],
  };
  assert.deepEqual(validate(deck).findings.filter((finding) => finding.severity === 'error'), []);
  const once = fix(structuredClone(deck)), twice = fix(structuredClone(once.document));
  for (const result of [once, twice]) {
    assert.deepEqual(result.applied.filter((entry) => /verticalAlign|anchor/.test(JSON.stringify(entry))), []);
    assert.deepEqual(result.document, deck);
  }
});

test('another anchor on a cell or an overlay points to verticalAlign with no fix; verticalAlign "center" gets the safe fix change-to:middle (#1693 review)', () => {
  const findings = (slide) => validate({ name: 'Cells', slides: [{ title: 'T', ...slide }] }).findings.filter((finding) => finding.severity === 'error');
  const cell = findings({ table: { columns: ['A'], rows: [[{ value: 'x', style: { anchor: { y: 'top' } } }]] } });
  assert.deepEqual(cell.map((finding) => [finding.path, (finding.fixes ?? []).map((entry) => entry.id)]), [['/slides/0/table/rows/0/0/style/anchor', []]]);
  assert.match(cell[0].help, /verticalAlign/);
  const overlay = findings({ shapes: [{ shape: 'rectangle', x: 0.1, y: 0.1, width: 0.2, height: 0.2, text: 'Note', anchor: 'center' }] });
  assert.deepEqual(overlay.map((finding) => [finding.path, (finding.fixes ?? []).map((entry) => entry.id)]), [['/slides/0/shapes/0/anchor', []]], 'no move into extensions');
  assert.match(overlay[0].help, /verticalAlign/);
  const centered = { name: 'Center', slides: [{ title: 'T', blocks: [{ shape: { name: 'rectangle', verticalAlign: 'center' }, text: 'Plan' }] }] };
  const found = validate(centered).findings.filter((finding) => finding.severity === 'error');
  assert.deepEqual(found.map((finding) => [finding.path, finding.fixes.map((entry) => [entry.id, entry.safe])]), [['/slides/0/blocks/0/shape/verticalAlign', [['change-to:middle', true]]]]);
  assert.equal(fix(centered).document.slides[0].blocks[0].shape.verticalAlign, 'middle');
});

test("a 0.37 record imported as written (a cell's or a shape's string anchor) fails validate with a message that names opf fix", () => {
  const deck = { name: 'From a 0.37 file', slides: [
    { title: 'Cell', table: { columns: ['A'], rows: [[{ value: 'x', style: { anchor: 'top' } }]] } },
    { title: 'Shape', blocks: [{ shape: 'roundedRectangle', text: 'Plan', anchor: 'bottom' }] },
  ] };
  const errors = validate(deck).findings.filter((finding) => finding.severity === 'error');
  assert.deepEqual(errors.map((finding) => finding.path), ['/slides/0/table/rows/0/0/style/anchor', '/slides/1/blocks/0/anchor']);
  for (const finding of errors) assert.match(finding.message, /opf fix/, finding.message);
});

// A row of three cards whose text grows one body step together (LH-48): placing one card's blocks, or lining the cards up on shared
// tracks, moves boxes only (card-row defect: each key below set the whole row back to the role size, and tracks reported small cells).
test("a card row keeps its grown type size and reports no small cell under a card's anchor, its composition's anchor or distribute, and shared tracks", () => {
  const card = (name, figure, note) => ({ surface: 'card', blocks: [{ text: name }, { text: figure }, { text: note }] });
  const row = (cards, composition = {}) => ({ title: 'Three crews, one season', composition: { mode: 'row', ...composition }, blocks: cards });
  const cards = () => [card('Harbor', '9', 'boats refitted'), card('Quarry', '24', 'trucks on the new route'), card('Upper river and the two ferry towns', '63', 'landings rebuilt before the thaw')];
  const textSizes = (result) => result.items.filter((entry) => entry.text && entry.field !== 'title').map((entry) => `${entry.path.replace(/^slides\.0\./, '')}=${entry.text.fontSize}`).join(' ');
  const smallCells = (result) => result.diagnostics.filter((entry) => entry.code === 'small-cell').map((entry) => entry.path);
  const plain = compose(row(cards()));
  const base = textSizes(plain);
  assert.deepEqual(smallCells(plain), []);
  assert.ok(compose(row(cards()), { fill: false }).items.find((entry) => entry.path === 'slides.0.blocks.0.blocks.0.text').text.fontSize < item(plain, 'slides.0.blocks.0.blocks.0.text').text.fontSize, 'the plain row grows past its role size');
  const variants = [['own anchor.y bottom', (list) => { list[1].anchor = { y: 'bottom' }; }]];
  for (const y of ['top', 'middle', 'bottom', 'stretch']) variants.push([`composition.anchor.y ${y}`, (list) => { list[1].composition = { anchor: { y } }; }]);
  variants.push(['composition.distribute between', (list) => { list[1].composition = { distribute: 'between' }; }]);
  for (const [name, change] of variants) {
    const list = cards();
    change(list);
    const result = compose(row(list));
    assert.equal(textSizes(result), base, name);
    assert.deepEqual(smallCells(result), [], name);
  }
  const tracked = compose(row(cards(), { tracks: 'shared' }));
  assert.equal(textSizes(tracked), base, 'tracks shared');
  assert.deepEqual(smallCells(tracked), [], 'tracks shared');
  const bodies = [0, 1, 2].map((index) => item(tracked, `slides.0.blocks.${index}.blocks.1.text`).box.y);
  assert.ok(bodies.every((y) => near(y, bodies[0])), `the figures share one track: ${bodies.join(', ')}`);
});

test("a card placed at the height it needs keeps its blocks stacked, as they are without the anchor (they were set side by side)", () => {
  const card = (name, figure, note, extra = {}) => ({ surface: 'card', ...extra, blocks: [{ text: name }, { text: figure }, { text: note }] });
  for (const extra of [{ anchor: { y: 'bottom' } }, { anchor: { y: 'middle' } }]) {
    const result = compose({ title: 'Three crews, one season', composition: { mode: 'row' }, blocks: [card('Harbor', '9', 'boats refitted'), card('Quarry', '24', 'trucks on the new route', extra), card('Upper river', '63', 'landings rebuilt')] });
    const boxes = [0, 1, 2].map((index) => item(result, `slides.0.blocks.1.blocks.${index}.text`).box);
    assert.ok(boxes.every((box) => near(box.x, boxes[0].x) && near(box.width, boxes[0].width)), `one column: ${JSON.stringify(extra)}`);
    assert.ok(boxes[0].y < boxes[1].y && boxes[1].y < boxes[2].y, `stacked in order: ${JSON.stringify(extra)}`);
  }
});
