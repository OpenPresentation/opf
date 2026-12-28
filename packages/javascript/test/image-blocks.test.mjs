import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { composeSlide, fitImage, imageShape } from '../dist/composition.js';
import { resolveSlideContext } from '../dist/index.js';
import { check, errorsOf } from './support/validation.mjs';

// FA-22: every content picture is an image block. It carries fit and focus and the treatment vocabulary of 0.14's slide
// image (shape, cornerRadius, border, opacity, recolor, overlay, aspectRatio); composeSlide reports the resolved picture
// geometry as ComposedItem.image, computed by the same code 0.14 used for the slide image.

const photo = 'data:image/png;base64,iVBORw0KGgo=';
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-5, `${label}: ${actual} vs ${expected}`);
const imageOf = (geometry) => geometry.items.find((item) => item.field === 'image');
const compose = (picture, options = {}, slide = {}) => composeSlide({ title: 'Heading', blocks: [{ type: 'image', image: { src: photo, ...picture } }], ...slide }, options);
const deck = (slides, design) => ({ $schema: 'https://openpresentation.org/schema/opf/v1', name: 'Images', ...(design ? { design } : {}), slides });

test('every image item carries its picture geometry; an untreated block draws in its cell', () => {
  const item = imageOf(compose({}));
  assert.deepEqual(item.image.region, item.box);
  assert.deepEqual(item.image.box, item.box);
  assert.equal(item.image.fit, 'contain', 'automatic composition shows the whole picture (WI-3)');
  assert.deepEqual(item.image.focus, { x: 0.5, y: 0.5 });
  assert.equal(item.image.shape.preset, 'rect');
  for (const key of ['border', 'opacity', 'recolor', 'overlay', 'placement']) assert.equal(item.image[key], undefined, key);
  // Slide.image is shorthand for one image block, and region payloads carry the same geometry.
  assert.equal(imageOf(composeSlide({ title: 'Heading', image: photo })).image.fit, 'contain');
  assert.equal(imageOf(compose({}, { layout: { name: 'Plain', direction: 'column', regions: [{ name: 'title' }, { name: 'body', accepts: ['image'], role: 'primary', max: 1 }] } })).image.fit, 'cover', 'a layout keeps the engine default');
  assert.ok(imageOf(composeSlide({ title: 'Heading', blocks: [{ region: 'start', image: { src: photo, shape: 'ellipse' } }, { region: 'end', text: 'Body' }] })).image.shape.preset === 'ellipse');
  // The payload holds every setting of the block beside its image, with the shape as its DrawingML preset.
  const { payload } = imageOf(compose({ fit: 'contain', shape: 'roundedRectangle' }));
  assert.deepEqual([payload.type, payload.fit, payload.shape], ['image', 'contain', 'roundRect']);
});

// The one order (decisions.md, Title keys, row "The design": slide, layout record, deck, theme): a layout record's imageFit beats the deck's.
test('fit: the block, then design.imageFit of the slide, the layout record and the deck, then cover (contain with no layout)', () => {
  const fit = (block, slide, presentation, layout) => imageOf(compose(block, { ...(presentation ? { presentation: { design: presentation } } : {}), ...(layout ? { layout: { design: layout } } : {}) }, slide ? { design: slide } : {})).image.fit;
  assert.equal(fit({}), 'contain');
  assert.equal(fit({}, undefined, undefined, { image: { fit: 'contain' } }), 'contain');
  assert.equal(fit({}, undefined, { image: { fit: 'stretch' } }, { image: { fit: 'contain' } }), 'contain');
  assert.equal(fit({}, undefined, { image: { fit: 'stretch' } }, {}), 'stretch');
  assert.equal(fit({}, { image: { fit: 'cover' } }, { image: { fit: 'stretch' } }, { image: { fit: 'contain' } }), 'cover');
  assert.equal(fit({}, { image: { fit: 'cover' } }, { image: { fit: 'stretch' } }), 'cover');
  assert.equal(fit({ fit: 'contain' }, { image: { fit: 'cover' } }), 'contain');
  assert.equal(fit({ fit: 'nonsense' }), 'contain');
});

test('aspect ratio and circle shape the frame inside the region', () => {
  const letterbox = imageOf(compose({ aspectRatio: 2.39 })).image;
  near(letterbox.box.width / letterbox.box.height, 2.39, 'letterbox ratio');
  near(letterbox.box.x + letterbox.box.width / 2, letterbox.region.x + letterbox.region.width / 2, 'centered');
  near(letterbox.box.y + letterbox.box.height / 2, letterbox.region.y + letterbox.region.height / 2, 'centered');
  const circle = imageOf(compose({ shape: 'ellipse', aspectRatio: 3 })).image;
  assert.equal(circle.box.width, circle.box.height);
  assert.equal(circle.shape.preset, 'ellipse');
});

test('shape outlines follow the DrawingML preset formulas: the four built-in masks, and every other preset from SH-01', () => {
  const box = { x: 10, y: 20, width: 300, height: 200 };
  assert.deepEqual(imageShape('rect', box), { kind: 'rect', preset: 'rect', adjust: {}, path: 'M10 20H310V220H10Z' });
  // roundRect: radius = min(w,h) * adj / 100000, circular arcs.
  const rounded = imageShape('roundRect', box);
  assert.deepEqual(rounded.adjust, { adj: 16667 });
  assert.equal(rounded.path, 'M10 53.334A33.334 33.334 0 0 1 43.334 20H276.666A33.334 33.334 0 0 1 310 53.334V186.666A33.334 33.334 0 0 1 276.666 220H43.334A33.334 33.334 0 0 1 10 186.666Z');
  assert.deepEqual(imageShape('roundRect', box, { adj: 0.25 }).adjust, { adj: 25000 });
  assert.equal(imageShape('roundRect', box, { adj: 0 }).path, 'M10 20H310V220H10Z');
  assert.equal(imageShape('ellipse', { x: 0, y: 0, width: 100, height: 100 }).path, 'M0 50A50 50 0 1 1 100 50A50 50 0 1 1 0 50Z');
  // hexagon (adj 25000, vf 115470): x1 = ss*adj/100000, dy1 = h/2 * vf/100000 * sin 60.
  const hexagon = imageShape('hexagon', { x: 0, y: 0, width: 100, height: 100 });
  assert.deepEqual(hexagon.adjust, { adj: 25000, vf: 115470 });
  const points = [...hexagon.path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((match) => [Number(match[1]), Number(match[2])]);
  const dy1 = 50 * 1.1547 * Math.sin(Math.PI / 3);
  for (const [actual, expected] of points.map((point, index) => [point, [[0, 50], [25, 50 - dy1], [75, 50 - dy1], [100, 50], [75, 50 + dy1], [25, 50 + dy1]][index]])) {
    near(actual[0], expected[0], 'hexagon x'); near(actual[1], expected[1], 'hexagon y');
  }
  // SH-02: every other preset is a mask, its outline SH-01's evaluated geometry.
  const chevron = imageShape('chevron', box);
  assert.equal(chevron.preset, 'chevron');
  assert.match(chevron.path, /^M 10 20 L /);
});

test('border, opacity, recolor and overlay are normalized for both engines', () => {
  const image = imageOf(compose({ shape: { name: 'roundedRectangle', adjust: { adj: 0.1 } }, stroke: { color: 'dark1', width: 12 }, opacity: 0.4,
    recolor: { dark: 'accent1', light: '#FFFFFF' }, overlay: { color: '#000000', opacity: 0.55 } }, { width: 1920, height: 1080 })).image;
  assert.deepEqual(image.stroke, { color: 'dark1', width: 18, dash: 'solid', cap: 'flat', join: 'miter', miterLimit: 8, compound: 'single', align: 'center' });
  assert.equal(image.opacity, 0.4);
  assert.deepEqual(image.recolor, { type: 'duotone', dark: 'accent1', light: '#FFFFFF' });
  assert.deepEqual(image.overlay, { path: 'slides.0.blocks.0.image.overlay', color: '#000000', box: image.box, shape: image.shape, opacity: 0.55 });
  assert.deepEqual(imageOf(compose({ recolor: 'grayscale' })).image.recolor, { type: 'grayscale' });
  assert.equal(imageOf(compose({ opacity: 1, stroke: { color: 'dark1', width: 0 } })).image.opacity, undefined);
  assert.equal(imageOf(compose({ stroke: { color: 'dark1', width: 0 } })).image.stroke, undefined);
  const caption = imageOf(compose({ overlay: { color: 'dark1', opacity: 0.75, edge: 'bottom', size: 0.25 } })).image;
  assert.equal(caption.overlay.edge, 'bottom');
  near(caption.overlay.box.height, caption.box.height * 0.25, 'band height');
  near(caption.overlay.box.y + caption.overlay.box.height, caption.box.y + caption.box.height, 'band at the bottom');
  assert.equal(caption.overlay.shape.preset, 'rect');
});

test('edge overlays on masked frames are reported, not drawn, and never fail strict layout', () => {
  const result = composeSlide({ title: 'Heading', composition: { overflow: 'error' }, blocks: [{ image: { src: photo, shape: 'ellipse', overlay: { color: '#000000', opacity: 0.5, edge: 'bottom' } } }] });
  assert.equal(imageOf(result).image.overlay, undefined);
  assert.deepEqual(result.diagnostics.map((d) => [d.code, d.path]), [['unsupported-image-treatment', 'slides.0.blocks.0.image.overlay.edge']]);
});

test('the treatment vocabulary validates on image payloads and is refused elsewhere', () => {
  const block = { type: 'image', image: {
    src: photo,
    shape: { name: 'roundedRectangle', adjust: { adj: 0.12 } },
    fit: 'contain',
    focus: { x: 0.2, y: 0.8 },
    aspectRatio: 0.5,
    stroke: { color: 'dark1', width: 12 },
    opacity: 0.8,
    recolor: { dark: 'accent1', light: 'light1' },
    overlay: { color: 'text', opacity: 0.2, edge: 'bottom', size: 0.3 },
    placement: { edge: 'end', size: 0.4, inset: 57.6 }
  } };
  assert.equal(check(deck([{ title: 'Heading', blocks: [block] }])).valid, true);
  for (const invalid of [{ blur: 8 }, { shadow: true }, { shape: 'star' }, { recolor: 'sepia' }, { fit: 'tile' }, { fit: 'crop' }, { opacity: 2 }, { stroke: { color: 'dark1', width: 70 } }, { border: { color: 'dark1', width: 2 } }, { cornerRadius: 0.1 }, { placement: { edge: 'middle' } }, { placement: { edge: 'start', size: 0.95 } }])
    assert.equal(check(deck([{ title: 'Heading', blocks: [{ image: { src: photo, ...invalid } }] }])).valid, false, JSON.stringify(invalid));
  // Image options on a text block or a group: opf/image-option-unsupported-payload at the option.
  const text = check(deck([{ title: 'Heading', blocks: [{ text: 'Body', fit: 'cover' }] }]));
  assert.deepEqual(errorsOf(text).map((f) => [f.ruleId, f.path]), [['opf/schema', '/slides/0/blocks/0/fit']]);
  const group = check(deck([{ title: 'Heading', blocks: [{ blocks: [{ image: photo }], shape: 'ellipse' }] }]));
  assert.deepEqual(errorsOf(group).map((f) => [f.ruleId, f.path]), [['opf/image-option-unsupported-payload', '/slides/0/blocks/0/shape']]);
  // The root of a slide takes the same settings, but for the two that place a block (placement, portrait).
  assert.equal(check(deck([{ title: 'Heading', image: { src: photo, shape: 'ellipse', fit: 'cover' } }])).valid, true);
  assert.equal(check(deck([{ title: 'Heading', image: { src: photo, placement: { edge: 'start' } } }])).valid, false);
});

// The 15 pptx.gallery image treatments (docs/fixtures/image-treatments.opf.json) against core 0.14's frozen picture goldens.
const fixture = JSON.parse(readFileSync(new URL('../../../docs/fixtures/image-treatments.opf.json', import.meta.url), 'utf8'));
const golden = JSON.parse(readFileSync(new URL('./fixtures/image-treatments-0.14.json', import.meta.url), 'utf8')).treatments;
const composeTreatment = (slide, override = {}) => {
  const index = fixture.slides.indexOf(slide);
  const presentation = { ...fixture, slides: fixture.slides.map((entry, at) => (at === index ? { ...entry, ...override } : entry)) };
  const context = resolveSlideContext(presentation, index);
  // `fill: false`: the frozen 0.14 headings are at their role sizes; LH-129 grows the headings of a slide with no body (a cover).
  return composeSlide(presentation.slides[index], { ...context.options, fill: false });
};
// SH-02: masks are SH-01's evaluated presets, so a frame's shape is compared by its preset and its non-default adjust values (0.14 wrote
// roundRect's and hexagon's defaults), and the picture's stroke (renamed from border) by its color and width.
const PRESET_DEFAULTS = { roundRect: { adj: 16667 }, hexagon: { adj: 25000, vf: 115470 } };
const shapeKey = (shape) => shape && { preset: shape.preset, adjust: Object.fromEntries(Object.entries(shape.adjust).filter(([name, value]) => PRESET_DEFAULTS[shape.preset]?.[name] !== value)) };
const frameOf = (image) => ({ fit: image.fit, box: image.box, shape: shapeKey(image.shape), ...(image.stroke ? { border: { color: image.stroke.color, width: image.stroke.width } } : {}), ...(image.opacity !== undefined ? { opacity: image.opacity } : {}),
  ...(image.recolor ? { recolor: image.recolor } : {}), ...(image.overlay ? { overlay: { color: image.overlay.color, opacity: image.overlay.opacity, box: image.overlay.box, shape: shapeKey(image.overlay.shape) } } : {}) });
const goldenFrame = (frame) => ({ ...frame, shape: shapeKey(frame.shape), ...(frame.overlay ? { overlay: { ...frame.overlay, shape: shapeKey(frame.overlay.shape) } } : {}) });

test('the fixture holds the 15 gallery treatments, all valid 0.15 documents', () => {
  assert.equal(fixture.slides.length, 15);
  assert.deepEqual(fixture.slides.map((slide) => slide.id), Object.keys(golden));
  assert.deepEqual(errorsOf(check(fixture)), []);
});

test('backgrounds: full-bleed, text-overlay, background-blur and duotone keep 0.14 frames, recolor, overlays and headings', () => {
  for (const id of ['full-bleed', 'text-overlay', 'background-blur', 'duotone']) {
    const geometry = composeTreatment(fixture.slides.find((slide) => slide.id === id));
    const expected = golden[id];
    assert.deepEqual(geometry.backgroundImage.box, expected.box, id);
    assert.equal(geometry.backgroundImage.fit, expected.fit, id);
    const overlay = geometry.backgroundImage.overlay;
    assert.deepEqual(overlay && { color: overlay.color, opacity: overlay.opacity, box: overlay.box, shape: shapeKey(overlay.shape) }, expected.overlay && { ...expected.overlay, shape: shapeKey(expected.overlay.shape) }, id);
    assert.deepEqual(geometry.backgroundImage.recolor, expected.recolor, `${id} recolor`);
    assert.equal(geometry.items.some((item) => item.field === 'image'), false, `${id}: no content picture`);
    assert.deepEqual(geometry.items.filter((item) => item.field !== 'image').map((item) => item.box), expected.headings, `${id} headings`);
  }
});

test('placed image blocks: side-by-side, masked-shape, circular-crop, image-strip, device-frame and cutout-subject keep 0.14 frames, treatments and headings', () => {
  for (const id of ['side-by-side', 'masked-shape', 'circular-crop', 'image-strip', 'device-frame', 'cutout-subject']) {
    const geometry = composeTreatment(fixture.slides.find((slide) => slide.id === id));
    const item = imageOf(geometry), expected = golden[id];
    assert.equal(item.image.placement.edge, expected.position, id);
    assert.deepEqual(item.image.region, expected.region, `${id} region`);
    const { position, region, headings, ...frame } = expected;
    assert.deepEqual(frameOf(item.image), goldenFrame(frame), `${id} frame`);
    assert.deepEqual(geometry.items.filter((entry) => entry.field !== 'image').map((entry) => entry.box), headings, `${id} headings`);
  }
});

test('frame treatments behind 0.14 headings (caption-overlay, rounded-card, watermark, cinematic-crop) compose the same frame as an image block filling the content area', () => {
  // A background has no inset, shape, border or aspect ratio, so these four are content image blocks. With no
  // headings, the content area is exactly 0.14's frame region: the slide inside the default padding for an inset
  // treatment, the whole slide with composition.padding 0 otherwise. The treatment code then gives 0.14's frames.
  for (const id of ['caption-overlay', 'rounded-card', 'watermark', 'cinematic-crop']) {
    const slide = fixture.slides.find((entry) => entry.id === id);
    const expected = golden[id];
    const inset = expected.region.width !== expected.box.width && expected.box.x === 57.6;
    const geometry = composeTreatment(slide, { title: undefined, subtitle: undefined, ...(inset ? {} : { composition: { padding: 0 } }) });
    const item = imageOf(geometry);
    const { position, region, headings, ...frame } = expected;
    if (item.image.fit === 'contain' && item.image.picture) {
      // WI-3: a contained picture's frame is the picture's own rectangle at the top of its cell; the picture and every treatment
      // draw where 0.14 drew them, so the whole picture lands on the 0.14 frame's centered contain rectangle.
      const whole = fitImage(frame.box, 'contain', item.image.picture.image.width / item.image.picture.image.height);
      near(item.image.picture.image.width, whole.image.width, `${id} picture width`);
      near(item.image.picture.image.x, whole.image.x, `${id} picture x`);
      near(item.image.picture.image.y, whole.image.y, `${id} picture y`);
      const { box, shape, ...rest } = frameOf(item.image), { box: _box, shape: _shape, ...expectedRest } = goldenFrame(frame);
      assert.deepEqual(rest, expectedRest, id);
      assert.deepEqual(box, item.image.picture.image, `${id}: the frame is the picture`);
    } else assert.deepEqual(frameOf(item.image), goldenFrame(frame), id);
    // With its headings, the block composes below them like any content picture.
    const titled = imageOf(composeTreatment(slide));
    assert.ok(titled.image.box.y > 100, `${id} sits in the content area`);
  }
});

test('collage-grid: four image blocks in a two-column grid, cropped to cover', () => {
  const geometry = composeTreatment(fixture.slides.find((slide) => slide.id === 'collage-grid'));
  const images = geometry.items.filter((item) => item.field === 'image');
  assert.deepEqual(images.map((item) => item.box), golden['collage-grid'].items);
  assert.ok(images.every((item) => item.image.fit === 'cover'));
});
