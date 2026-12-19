// FR-15 with FR-14 (review Q7, decisions.md): a block's own surface takes the block's own box, the one its anchor (or its FR-21 size)
// gives it, not the whole cell, as LH-48's card hugs a lone block. stretch on both axes gives the block, and its surface, the cell. The
// anchor moves the block and its surface and never sets its text at another size, and opf/surface-ignored does not fire for an
// anchored block.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { validate } from '../dist/index.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const presentation = { assets: { p: png } };
const picture = { image: { src: 'asset:p', alt: 'A picture' } };
const neighbor = { text: 'A longer neighbor that takes more room than the short one beside it, over several lines of text in its cell.' };
const near = (a, b, tolerance = 1.5) => Math.abs(a - b) <= tolerance;
const compose = (slide) => composeSlide({ title: 'Anchor and surface', design: { surface: 'none' }, ...slide }, { presentation });
const item = (result, path) => result.items.find((entry) => entry.path === path);
const surfaceBox = (result, entry) => result.blockSurfaces?.[entry.blockSurface]?.box;
const same = (a, b) => !!a && !!b && ['x', 'y', 'width', 'height'].every((key) => near(a[key], b[key], 0.01));
const inside = (inner, outer) => inner.x >= outer.x - 0.5 && inner.y >= outer.y - 0.5 && inner.x + inner.width <= outer.x + outer.width + 0.5 && inner.y + inner.height <= outer.y + outer.height + 0.5;
const surfaces = [['an authored surface', { fill: 'accent1', padding: 16 }], ['surface card', 'card']];
const ignored = (result) => result.diagnostics.filter((entry) => entry.code === 'surface-ignored');

for (const [label, surface] of surfaces) {
  const row = (anchor) => compose({ composition: { mode: 'row' }, blocks: [neighbor, { text: 'Two seats.', surface, ...(anchor ? { anchor } : {}) }] });
  const at = (anchor) => { const result = row(anchor); return { result, entry: item(result, 'slides.0.blocks.1.text') }; };

  test(`${label}: anchor y top, middle and bottom move the block and its surface, which hugs the block; stretch on both axes takes the cell`, () => {
    const cell = at({ x: 'stretch', y: 'stretch' }).entry.frameBox;
    assert.ok(near(cell.height, row().contentBox.height, 2), 'stretch: the surface is as tall as the row');
    const sizes = new Set();
    for (const y of ['top', 'middle', 'bottom']) {
      const { result, entry } = at({ y }), frame = entry.frameBox;
      assert.ok(frame.height < cell.height / 2, `${y}: the surface hugs the block (${frame.height} of ${cell.height})`);
      assert.ok(near(frame.x, cell.x) && near(frame.width, cell.width), `${y}: text keeps the cell's width`);
      if (y === 'top') assert.ok(near(frame.y, cell.y), 'top: at the top of the cell');
      if (y === 'bottom') assert.ok(near(frame.y + frame.height, cell.y + cell.height), 'bottom: at the foot of the cell');
      if (y === 'middle') assert.ok(near(frame.y - cell.y, cell.y + cell.height - frame.y - frame.height, 2), 'middle: as much room above as below');
      assert.ok(inside(entry.box, frame), `${y}: the text is on its surface`);
      if (typeof surface === 'object') assert.ok(same(surfaceBox(result, entry), frame), `${y}: the drawn surface is the block's box`);
      assert.deepEqual(ignored(result), []);
      sizes.add(entry.text.fontSize);
    }
    assert.equal(sizes.size, 1, 'one type size at every anchor');
  });

  test(`${label}: a lone block keeps the type size it grows to without its anchor`, () => {
    const lone = (anchor) => item(compose({ composition: { mode: 'column' }, blocks: [{ text: 'Two seats.', surface, ...(anchor ? { anchor } : {}) }] }), 'slides.0.blocks.0.text');
    const free = lone();
    for (const y of ['top', 'middle', 'bottom']) {
      const placed = lone({ y });
      assert.equal(placed.text.fontSize, free.text.fontSize, `${y}: the type size stays`);
      assert.ok(near(placed.frameBox.height, free.frameBox.height), `${y}: the surface hugs as it does without the anchor`);
    }
  });
}

test('stretch sets the text at the size it has without an anchor, on a surface or not (the anchor-free sizes cap stretch too)', () => {
  const sizes = (anchor, surface) => {
    const result = compose({ composition: { mode: 'row' }, blocks: [neighbor, { text: 'Two seats.', ...(surface ? { surface } : {}), ...(anchor ? { anchor } : {}) }] });
    return [0, 1].map((index) => item(result, `slides.0.blocks.${index}.text`).text.fontSize);
  };
  for (const surface of [undefined, { fill: 'accent1', padding: 16 }, 'card']) {
    const free = sizes(undefined, surface);
    for (const anchor of [{ y: 'stretch' }, { x: 'stretch', y: 'stretch' }]) assert.deepEqual(sizes(anchor, surface), free, `${JSON.stringify(anchor)} on ${JSON.stringify(surface ?? 'no surface')}`);
  }
});

test('a picture of fixed proportions on its own surface: anchor x start, center and end move the picture and its surface across the cell', () => {
  const at = (x) => { const result = compose({ composition: { mode: 'column' }, blocks: [neighbor, { ...picture, aspectRatio: 1, surface: { fill: 'accent1', padding: 10 }, anchor: { x } }] }); return { result, entry: item(result, 'slides.0.blocks.1.image') }; };
  const body = at('start').result.contentBox;
  for (const x of ['start', 'center', 'end']) {
    const { result, entry } = at(x), frame = entry.frameBox;
    assert.ok(frame.width < body.width / 2, `${x}: the surface hugs the picture`);
    assert.ok(inside(entry.box, frame), `${x}: the picture is on its surface`);
    assert.ok(same(surfaceBox(result, entry), frame), 'the drawn surface is the block\'s box');
    if (x === 'start') assert.ok(near(frame.x, body.x), 'start: at the start of the cell');
    if (x === 'end') assert.ok(near(frame.x + frame.width, body.x + body.width), 'end: at the end of the cell');
    if (x === 'center') assert.ok(near(frame.x - body.x, body.x + body.width - frame.x - frame.width, 2), 'center: in the middle of the cell');
    assert.deepEqual(ignored(result), []);
  }
});

test("a sized picture's own surface is the picture's box with the surface's padding around it, wherever its anchor puts it", () => {
  const at = (anchor) => { const result = compose({ composition: { mode: 'row' }, blocks: [neighbor, { ...picture, size: { widthPx: 200, heightPx: 150 }, surface: { fill: 'accent1', padding: 10 }, anchor }, { text: 'Third.' }] }); return { result, entry: item(result, 'slides.0.blocks.1.image') }; };
  const tops = new Set(), lefts = new Set();
  for (const x of ['start', 'center', 'end']) for (const y of ['top', 'middle', 'bottom']) {
    const { result, entry } = at({ x, y }), frame = entry.frameBox, box = entry.box;
    assert.ok(near(frame.x, box.x - 10) && near(frame.y, box.y - 10) && near(frame.width, box.width + 20) && near(frame.height, box.height + 20), `${x} ${y}: the surface hugs the sized picture`);
    assert.ok(same(surfaceBox(result, entry), frame), 'the drawn surface is the block\'s box');
    assert.deepEqual(result.diagnostics.filter((entry) => entry.code === 'surface-ignored' || entry.code === 'anchor-ignored'), [], `${x} ${y}: the anchor and the surface are honored`);
    tops.add(Math.round(frame.y)); lefts.add(Math.round(frame.x));
  }
  assert.equal(tops.size, 3, 'three heights'); assert.equal(lefts.size, 3, 'three sides');
  // An explicit size is the author's, and stretch only fills what is not sized: the picture and its surface stay at the sized box.
  const { result, entry } = at({ x: 'stretch', y: 'stretch' }), frame = entry.frameBox, box = entry.box;
  assert.ok(near(box.width, 200, 0.6) && near(box.height, 150, 0.6), 'stretch: the picture keeps its size');
  assert.ok(near(frame.x, box.x - 10) && near(frame.y, box.y - 10) && near(frame.width, box.width + 20) && near(frame.height, box.height + 20), 'stretch: the surface hugs the sized picture');
  assert.ok(same(surfaceBox(result, entry), frame), 'stretch: the drawn surface is the sized box');
});

test('validation reports no surface-ignored for an anchored block on its own surface', () => {
  const deck = { $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Deck', slides: [{ title: 'Anchor and surface', composition: { mode: 'row' }, blocks: [neighbor, { text: 'Two seats.', surface: { fill: 'accent1' }, anchor: { x: 'center', y: 'middle' } }] }] };
  const report = validate(deck), findings = report.findings ?? [];
  assert.equal(report.valid, true);
  assert.deepEqual(findings.filter((entry) => (entry.rule ?? entry.code ?? '').includes('surface-ignored')), []);
});
