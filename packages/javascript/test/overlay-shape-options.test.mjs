// OPF 0.40 (opf#1954): overlay shapes on a block's corners and on a table's columns, rows and cells, cut at the block's edges, in groups, with
// text along a curve, and pictures with a shadow.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { composeSlide } from '../dist/composition.js';

const pixel = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const plans = { id: 'plans', table: { columns: ['', 'Free', 'Pro', 'Pro'], rows: [['Decks', '3', '9', '9'], ['Price', '$0', '$19', '$29']] } };
const photo = { id: 'photo', image: { src: pixel, alt: 'Sample' } };
const compose = (slide, extra = {}) => composeSlide(slide, { slideIndex: 0, presentation: { slides: [slide], ...extra } });
const overlays = (blocks, shapes, extra) => compose({ title: 'Plans', blocks, shapes }, extra).overlayShapes;
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < .01, `${message ?? 'value'}: ${actual}, expected ${expected}`);
const middle = box => [box.x + box.width / 2, box.y + box.height / 2];

test('a corner carries the center of the shape, and offset moves it out along both axes', () => {
  const at = (edge, offset) => overlays([photo], [{ shape: 'rectangle', at: { block: 'photo', edge, widthPx: 40, heightPx: 20, ...(offset === undefined ? {} : { offset }) } }]);
  const block = overlays([photo], [{ shape: 'rectangle', at: { block: 'photo', edge: 'center', width: 1, height: 1 } }])[0].shape.box;
  const corners = { 'top-start': [block.x, block.y, -1, -1], 'top-end': [block.x + block.width, block.y, 1, -1], 'bottom-start': [block.x, block.y + block.height, -1, 1], 'bottom-end': [block.x + block.width, block.y + block.height, 1, 1] };
  for (const [edge, [x, y, dx, dy]] of Object.entries(corners)) {
    for (const offset of [undefined, 10, -30]) {
      const [cx, cy] = middle(at(edge, offset)[0].shape.box);
      near(cx, x + dx * (offset ?? 0), `${edge} ${offset}`); near(cy, y + dy * (offset ?? 0), `${edge} ${offset}`);
    }
  }
  const rtl = overlays([photo], [{ shape: 'rectangle', at: { block: 'photo', edge: 'top-start', widthPx: 40, heightPx: 20 } }], { language: 'ar-SA' });
  near(middle(rtl[0].shape.box)[0], block.x + block.width, 'start is the right edge in a right-to-left deck');
});

test('column and row follow the parts of a table by text or number', () => {
  const box = at => overlays([plans], [{ shape: 'rectangle', at: { block: 'plans', edge: 'center', width: 1, height: 1, ...at } }])[0]?.shape.box;
  const table = box({}), free = box({ column: 'Free' }), price = box({ row: 'Price' }), cell = box({ column: 'Free', row: 'Price' });
  near(free.y, table.y, 'a column starts at the top of the table'); near(free.y + free.height, price.y + price.height, 'and ends with its last row'); near(price.width, table.width, 'a row has the width of the table');
  for (const [side, from] of [['x', free], ['width', free], ['y', price], ['height', price]]) near(cell[side], from[side], `the cell's ${side}`);
  assert.deepEqual(box({ column: 1 }), free); assert.deepEqual(box({ row: 1 }), price);
  assert.ok(box({ column: 3 }).x > box({ column: 2 }).x, 'numbers tell repeated names apart');
  for (const at of [{ column: 'Pro' }, { column: 'Team' }, { row: 'Seats' }, { column: 9 }]) {
    const slide = { title: 'Plans', blocks: [plans], shapes: [{ shape: 'rectangle', at: { block: 'plans', edge: 'center', ...at } }] };
    assert.equal(compose(slide).overlayShapes?.length ?? 0, 0, `${JSON.stringify(at)} is not drawn`);
    assert.ok(validate({ slides: [slide] }).findings.some(finding => finding.ruleId === 'opf/shape-anchor-missing'), `${JSON.stringify(at)} is reported`);
  }
  assert.ok(validate({ slides: [{ title: 'Photo', blocks: [photo], shapes: [{ shape: 'rectangle', at: { block: 'photo', column: 0, edge: 'center' } }] }] }).findings.some(finding => finding.ruleId === 'opf/shape-anchor-missing'), 'a picture has no columns');
});

test('clip cuts the shape at the edges of the block, without a line on the cut', () => {
  const ribbon = clip => overlays([photo], [{ shape: { name: 'rectangle', rotate: 45 }, text: 'New', at: { block: 'photo', edge: 'top-end', offset: -60, clip, widthPx: 400, heightPx: 40 } }])[0].shape;
  const whole = ribbon(false), cut = ribbon(true);
  assert.equal(whole.clipped, undefined); assert.ok(cut.clipped);
  assert.deepEqual(cut.box, whole.box, 'the frame, and with it the anchor, stays');
  assert.ok(cut.paths.some(path => path.fill !== 'none' && !path.stroke) && cut.paths.some(path => path.fill === 'none' && path.stroke), 'the area has no line; what is left of the outline has');
  const inside = overlays([photo], [{ shape: 'ellipse', at: { block: 'photo', edge: 'center', clip: true, widthPx: 40, heightPx: 40 } }])[0].shape;
  assert.equal(inside.clipped, undefined, 'a shape inside the block keeps its own geometry');
  const away = { title: 'Photo', blocks: [photo], shapes: [{ shape: 'rectangle', at: { block: 'photo', edge: 'top-end', offset: 60, clip: true, widthPx: 20, heightPx: 20 } }] };
  assert.equal(compose(away).overlayShapes?.length ?? 0, 0);
  assert.ok(validate({ slides: [away] }).findings.some(finding => finding.ruleId === 'opf/shape-off-slide'));
});

test('the members of a group are drawn together, at the place of the last', () => {
  const place = { x: .1, y: .3, width: .1, height: .1 };
  const drawn = overlays([{ text: 'Body' }], [{ shape: 'rectangle', ...place, group: 'pair' }, { shape: 'ellipse', ...place }, { shape: 'star5', ...place, group: 'pair' }, { shape: 'cloud', ...place }]);
  assert.deepEqual(drawn.map(entry => entry.path), ['slides.0.shapes.1', 'slides.0.shapes.0', 'slides.0.shapes.2', 'slides.0.shapes.3']);
});

test('text runs along each curve inside the frame, as one line', () => {
  const frame = { x: .3, y: .25, width: .3, height: .5333 };
  for (const [textCurve, preset] of [['circle', 'textCircle'], ['arch-up', 'textArchUp'], ['arch-down', 'textArchDown'], ['wave', 'textWave1']]) {
    const { shape, text } = overlays([{ text: 'Body' }], [{ shape: { name: 'ellipse', textCurve }, ...frame, text: 'Tested and\napproved' }])[0], { curve, box } = shape;
    assert.equal(curve.kind, textCurve); assert.equal(curve.warp.preset, preset);
    assert.equal(curve.glyphs.map(glyph => glyph.text).join(''), 'Testedandapproved', 'a letter each, the line break a space');
    assert.equal(text.richLines.length, 1); assert.ok(!text.overflow);
    for (const glyph of curve.glyphs) assert.ok(glyph.x > box.x && glyph.x < box.x + box.width && glyph.y > box.y && glyph.y < box.y + box.height, `${textCurve}: ${glyph.text} is inside`);
    const center = box.y + box.height / 2;
    if (textCurve === 'circle' || textCurve === 'arch-up') assert.ok(curve.glyphs[8].y < center, 'the middle is at the top');
    if (textCurve === 'arch-down') assert.ok(curve.glyphs.every(glyph => glyph.y > center));
  }
  const [long] = overlays([{ text: 'Body' }], [{ shape: { name: 'ellipse', textCurve: 'circle' }, x: .3, y: .3, width: .06, height: .1067, text: 'Far more words than a small badge can ever hold around its edge' }]);
  assert.ok(long.text.overflow, 'text that does not fit at the floor is reported');
  // PowerPoint runs textCircle once around only from the left, so its frame is turned to begin at the bottom.
  const [round] = overlays([{ text: 'Body' }], [{ shape: { name: 'ellipse', textCurve: 'circle' }, x: .2, y: .3, width: .4, height: .4, text: 'Round' }]);
  assert.equal(round.shape.curve.warp.rotate, 270); assert.deepEqual(round.shape.curve.warp.avLst, {}, 'the default start');
  assert.ok(round.shape.curve.warp.box.height > round.shape.curve.warp.box.width, 'a wide frame stands on its side before the turn');
});

// opf#2038: PowerPoint stretches the ink of the letters, not their line height, to the 60% of the effect's frame that the wave leaves.
test('the frame of a wave follows the ink of its letters', () => {
  const frame = { x: .2, y: .3, width: .4, height: .4 }, wave = (text, extra) => overlays([{ text: 'Body' }], [{ shape: { name: 'rectangle', textCurve: 'wave' }, ...frame, text: [{ text, fontSize: 30 }] }], extra)[0].shape.curve;
  const size = 40, [low, tall, deep] = ['xxxx', 'HHHH', 'Hgpy'].map(text => wave(text).warp);
  near(low.box.height * .6, .54 * size); near(tall.box.height * .6, .73 * size); near(deep.box.height * .6, .93 * size);
  near(tall.box.y, low.box.y - (.72 - .53) * size - (tall.box.height - low.box.height) * .2, 'both stand on one baseline');
  const slide = { title: 'Plans', blocks: [{ text: 'Body' }], shapes: [{ shape: { name: 'rectangle', textCurve: 'wave' }, ...frame, text: [{ text: 'Hg', fontSize: 30 }] }] };
  const textMeasurement = { measure: (text, fontSize) => [...text].length * fontSize / 2, outlineBounds: (text, fontSize) => ({ x: 2, y: -.7 * fontSize, width: [...text].length * fontSize / 2 - 5, height: .9 * fontSize }) };
  const { curve } = composeSlide(slide, { slideIndex: 0, presentation: { slides: [slide] }, textMeasurement }).overlayShapes[0].shape;
  near(curve.warp.box.height * .6, .9 * size, 'the measured ink'); near(curve.warp.box.width, size - 5, 'across too');
});

test('a picture has a shadow; a surface picture has none', () => {
  const item = compose({ title: 'Photo', blocks: [{ image: { ...photo.image, shadow: 'soft' } }] }).items.find(entry => entry.field === 'image');
  assert.equal(item.image.effects.shadow, 'soft');
  assert.equal(compose({ title: 'Photo', blocks: [photo] }).items.find(entry => entry.field === 'image').image.effects, undefined);
  assert.equal(validate({ slides: [{ blocks: [{ text: 'Card', surface: { image: { src: pixel, alt: 'Sample', shadow: 'soft' } } }] }] }).schemaValid, false);
});
