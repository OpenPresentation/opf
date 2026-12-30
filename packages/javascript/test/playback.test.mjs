// opf#1865: views, clips, and when and how slides change.
import assert from 'node:assert/strict';
import test from 'node:test';
import { composeSlide } from '../dist/composition.js';
import { paginate } from '../dist/pagination.js';
import { presentationTimeline, selectViews, slideAdvance, slideLength, slideTransition, stepTimes, validate } from '../dist/index.js';

const picture = (src) => ({ src, alt: src });
const deck = (extra = {}) => ({
  name: 'From orbit to silicon', language: 'en-US',
  design: { advance: 'click', transition: { type: 'fade', duration: 0.5 } },
  assets: { orbit: { src: './media/orbit.mp4', alt: 'The satellite in orbit' }, still: picture('./media/orbit.jpg'), camera: picture('./media/camera.svg') },
  slides: [
    { id: 'camera', title: 'A satellite photographs Earth', views: [{ label: '3D', video: { src: 'asset:orbit', preview: 'asset:still' } }, { label: 'Diagram', image: 'asset:camera' }], design: { advance: { on: 'click-or-time', after: 'video', hold: 0.5 } } },
    { id: 'downlink', title: 'The image travels by radio', image: 'asset:camera' },
  ],
  ...extra,
});
const clipSeconds = (source) => ({ './media/orbit.mp4': 4.5 })[source];
const change = (edit) => { const own = deck(); edit(own); return own; };
const rules = (input) => validate(input).findings.filter((finding) => finding.severity === 'error').map((finding) => finding.ruleId);

test('the example validates, and a mistake in any new field does not', () => {
  assert.deepEqual(rules(deck()), []);
  const views = (own) => own.slides[0].views, clip = (own) => views(own)[0].video;
  for (const [name, edit] of Object.entries({
    'one view': (own) => { views(own).length = 1; }, 'no label': (own) => { delete views(own)[0].label; }, 'two kinds in a view': (own) => { views(own)[0].image = 'asset:camera'; },
    'zero speed': (own) => { clip(own).speed = 0; }, 'unknown clip key': (own) => { clip(own).autoplay = true; }, 'unknown transition': (own) => { own.design.transition = 'dissolve'; },
    'negative hold': (own) => { own.slides[0].design.advance.hold = -1; }, 'null advance': (own) => { own.design.advance = null; }, 'views beside an image': (own) => { own.slides[0] = { title: 'T', blocks: [{ views: views(own), image: 'asset:camera' }] }; },
  })) assert.notDeepEqual(rules(change(edit)), [], name);
  assert.deepEqual(rules(change((own) => { views(own)[1].label = '3D'; })), ['opf/view-label-duplicate']);
  assert.deepEqual(rules(change((own) => { clip(own).trim = { from: 3, to: 2 }; })), ['opf/video-trim-order']);
});

test('a slide that moves on by time needs a length', () => {
  assert.deepEqual(rules(change((own) => { own.design.advance = 'time'; })), ['opf/slide-timing'], 'the first slide has one');
  assert.deepEqual(rules(change((own) => { own.slides[0].views[0].video.loop = true; })), ['opf/slide-timing']);
  assert.deepEqual(rules(change((own) => { own.slides[1].design = { advance: { on: 'time', after: 'video' } }; })), ['opf/slide-timing']);
  assert.deepEqual(rules(change((own) => { own.slides[1].hidden = true; own.design.advance = 'time'; })), [], 'a hidden slide is not played');
});

test('a clip written into the document stays valid with a warning, also through an asset', () => {
  const report = validate(change((own) => { own.assets.orbit.src = 'data:video/mp4;base64,AAAA'; }));
  assert.equal(report.findings.find((finding) => finding.ruleId === 'opf/video-data-uri')?.severity, 'warning');
  assert.equal(report.valid, true);
});

test('each field of advance and transition resolves slide, layout record, deck, theme', () => {
  const catalogs = { custom: { layouts: { film: { name: 'Film', design: { advance: { hold: 1 }, transition: 'wipe' }, regions: [{ name: 'title' }, { name: 'body' }] } }, themes: { slow: { name: 'Slow', colorScheme: 'office', fontScheme: 'aptos', design: { advance: { on: 'time', after: 9 } } } } } };
  const own = { catalogs, design: { theme: 'custom:slow', transition: { type: 'fade', duration: 0.8 } }, slides: [{ title: 'A', layout: 'custom:film', design: { advance: 'click-or-time' } }, { title: 'B', design: { transition: 'none' } }, { title: 'C' }] };
  assert.deepEqual(slideAdvance(own, 0), { on: 'click-or-time', after: 9, hold: 1 });
  assert.deepEqual(slideTransition(own, 0), { type: 'wipe', duration: 0.8 });
  assert.deepEqual([slideAdvance(own, 1), slideTransition(own, 1).type, slideTransition(own, 2).type], [{ on: 'time', after: 9, hold: 0 }, 'none', 'fade']);
  assert.deepEqual([slideAdvance({ slides: [{}] }, 0), slideTransition({ slides: [{}] }, 0)], [{ on: 'click', hold: 0 }, { type: 'none', duration: 0.5 }]);
});

test('the timeline: clip length, hold, transition, hidden slides and continued pages', () => {
  const line = presentationTimeline(deck(), { clipSeconds, clickSeconds: 10 });
  assert.deepEqual(line.slides.map(({ index, transition, start, end }) => [index, transition.type, transition.duration, start, end]), [[0, 'none', 0, 0, 5000], [1, 'fade', 500, 5500, 15500]]);
  assert.equal(line.duration, 15500);
  assert.equal(slideLength(change((own) => { Object.assign(own.slides[0].views[0].video, { trim: { from: 0.5, to: 3.5 }, speed: 1.5 }); }), 0, { clipSeconds }), 2500);
  assert.equal(slideLength(deck(), 1), undefined, 'a slide that waits for a click has no length');
  const hidden = presentationTimeline(change((own) => { own.slides[0].hidden = true; }), { clickSeconds: 10 });
  assert.deepEqual(hidden.slides.map(({ index, start, end }) => [index, start, end]), [[1, 0, 10000]]);
  const pages = presentationTimeline(deck(), { clipSeconds, clickSeconds: 10, pages: (index) => (index === 1 ? 3 : 1) }).slides[1].pages;
  assert.deepEqual(pages, [{ start: 5500, end: 8833 }, { start: 8833, end: 12167 }, { start: 12167, end: 15500 }]);
});

test('opf#250: the clicks of a slide share its time evenly; a clip that a click shows plays whole', () => {
  const steps = (index) => (index === 1 ? 4 : 0);
  assert.deepEqual(presentationTimeline(deck(), { clipSeconds, clickSeconds: 10, steps }).slides.map(({ pages }) => pages[0].steps), [undefined, [7500, 9500, 11500, 13500]]);
  assert.deepEqual(stepTimes(9000, 2), [3000, 6000]);
  assert.deepEqual(stepTimes(9000, 3, 2), [0, 0, 4500]);
  assert.deepEqual(stepTimes(9000, 0), []);
});

test('a length that is not known is an error, never a guess', () => {
  assert.throws(() => presentationTimeline(deck(), { clipSeconds }), (error) => error.code === 'slide-length' && /^Slide 2 has no length/.test(error.message));
  assert.throws(() => presentationTimeline(deck(), { clickSeconds: 10 }), (error) => error.code === 'slide-length' && /orbit\.mp4 is not known/.test(error.message));
});

test('selectViews shows the first view or the labelled one, and leaves other presentations alone', () => {
  const own = deck(), before = structuredClone(own);
  assert.deepEqual(selectViews(own).slides[0].video, own.slides[0].views[0].video);
  const diagram = selectViews(own, { view: 'Diagram' });
  assert.deepEqual([diagram.slides[0].image, diagram.slides[0].views, diagram.slides[1]], ['asset:camera', undefined, own.slides[1]]);
  assert.deepEqual(own, before, 'the input is not changed');
  assert.throws(() => selectViews(own, { view: 'Photo' }), (error) => error.code === 'invalid-option' && /"3D", "Diagram"/.test(error.message));
  const plain = { slides: [{ title: 'A' }] };
  assert.equal(selectViews(plain), plain);
});

test('views compose as the view shown, at the authored path, and switching never moves the title', () => {
  const own = deck(), title = (composed) => composed.items.find((item) => item.field === 'title');
  const first = composeSlide(own.slides[0], { presentation: own });
  assert.deepEqual(first.items.filter((item) => item.field !== 'title').map((item) => [item.field, item.path]), [['video', 'slides.0.views.0.video']]);
  const second = selectViews(own, { view: 'Diagram' });
  assert.deepEqual(title(composeSlide(second.slides[0], { presentation: second })).box, title(first).box);
  const grouped = { slides: [{ title: 'T', blocks: [{ text: 'Beside it' }, { views: own.slides[0].views }] }], assets: own.assets };
  assert.ok(composeSlide(grouped.slides[0], { presentation: grouped }).items.some((item) => item.path === 'slides.0.blocks.1.views.0.video'));
});

test('paginate keeps the authored views', () => {
  assert.deepEqual(paginate(deck()).presentation.slides[0].views, deck().slides[0].views);
});

test("moving content between slides, blocks and regions keeps views whole", async () => {
  const { mergeSlides, readContent } = await import("../dist/convert.js");
  const { regionAccepts, blockKind } = await import("../dist/composition.js");
  const views = [{ label: "Film", video: "./a.mp4" }, { label: "Plan", image: "./a.png" }];
  assert.deepEqual({ ...readContent({ views }) }, { key: "views", kind: "views", content: views });
  const merged = mergeSlides({ slides: [{ title: "A", views }, { title: "B", text: "Words" }] }, 0);
  const slide = (merged.presentation ?? merged).slides[0];
  assert.deepEqual(slide.blocks.find((block) => block.views)?.views, views);
  // A block of views goes where its first view, the one that is drawn, may go.
  assert.equal(blockKind({ type: "views", views }), "video");
  assert.equal(blockKind({ views: views.toReversed() }), "image");
  assert.equal(regionAccepts({ accepts: ["image"] }, { views }), false);
  assert.equal(regionAccepts({ accepts: ["image", "video"] }, { views }), true);
});
