import assert from 'node:assert/strict';
import {test} from 'node:test';
import {composeSlide} from '../dist/composition.js';

// Renderer and PPTX anchor native and preview text to item.alignment, so the
// value must follow the same resolution that core uses for placement.
const slide = {title: 'Quarterly review', subtitle: 'Supporting context', blocks: [{text: 'Body copy'}, {metric: {value: 42, label: 'Accounts'}}, {items: ['First', 'Second']}]};
const alignments = composition => composition.items.map(item => [item.field, item.alignment]);

test('composed metrics default to center and other items default to left alignment', () => {
  // LH-112: a metric beside one or two blocks of other kinds starts at the start edge; alone or among metrics it is centered.
  assert.deepEqual(alignments(composeSlide(slide)), [['title', 'left'], ['subtitle', 'left'], ['text', 'left'], ['metric', 'left'], ['items', 'left']]);
  assert.deepEqual(alignments(composeSlide({...slide, blocks: [{metric: {value: 42, label: 'Accounts'}}, {metric: {value: 7, label: 'Regions'}}]})).slice(2), [['metric', 'center'], ['metric', 'center']]);
});

test('the heading group follows titleAlignment and every other item follows contentAlignment', () => {
  const composed = composeSlide(slide, {presentation: {design: {title: {align: 'center'}}}, contentAlignment: 'end'});
  assert.deepEqual(alignments(composed), [['title', 'center'], ['subtitle', 'center'], ['text', 'right'], ['metric', 'right'], ['items', 'right']]);
  assert.equal(composed.items[3].metricLayout.alignment, 'right');
  // The title never inherits content alignment.
  assert.equal(composeSlide(slide, {contentAlignment: 'center'}).items[0].alignment, 'left');
});

test('slide design overrides host alignment options', () => {
  const composed = composeSlide({...slide, design: {title: { align: 'end' }, contentAlignment: 'center'}}, {presentation: {design: {title: {align: 'center'}}}, contentAlignment: 'end'});
  assert.deepEqual(alignments(composed), [['title', 'right'], ['subtitle', 'center'], ['text', 'center'], ['metric', 'center'], ['items', 'center']]);
});

test('accepted outline placement uses the item alignment', () => {
  const textMeasurement = {measure: (text, size) => text.length * size * .5, outlineBounds: (text, size) => text.trim() ? {x: 0, y: -size * .8, width: text.length * size * .5, height: size} : null};
  const composed = composeSlide(slide, {presentation: {design: {title: {align: 'center'}}}, contentAlignment: 'end', textMeasurement});
  for (const item of composed.items) if (item.text?.placement) assert.equal(item.text.placement.alignment, item.alignment, item.path);
  assert.ok(composed.items.filter(item => item.text?.placement).length >= 3);
});

// A cover has no content region: tag, title and subtitle are one heading group, so a deck that
// aligns its title and its content differently must not split the group.
const cover = {tag: 'Compliance', title: 'Compliance Readiness Review', subtitle: 'Tandem BioSystems Compliance'};
const titleSubtitle = {id: 'title-subtitle', regions: [{name: 'title', size: 1}]};

test('cover tag, title and subtitle share titleAlignment', () => {
  for (const layout of [titleSubtitle, undefined]) {
    assert.deepEqual(alignments(composeSlide(cover, {layout, presentation: {design: {title: {align: 'start'}}}, contentAlignment: 'center'})), [['tag', 'left'], ['title', 'left'], ['subtitle', 'left']]);
    assert.deepEqual(alignments(composeSlide(cover, {layout, presentation: {design: {title: {align: 'end'}}}, contentAlignment: 'start'})), [['tag', 'right'], ['title', 'right'], ['subtitle', 'right']]);
  }
  // Unset titleAlignment is left, as for the title itself; a host contentAlignment alone does not move the group.
  assert.deepEqual(alignments(composeSlide(cover, {contentAlignment: 'center'})), [['tag', 'left'], ['title', 'left'], ['subtitle', 'left']]);
  const composed = composeSlide({title: 'Cover'}, {presentation: {design: {title: {align: 'center'}}}, contentAlignment: 'end'});
  assert.deepEqual(alignments(composed), [['title', 'center']]);
});

test('cover slide design contentAlignment still sets tag and subtitle explicitly', () => {
  const composed = composeSlide({...cover, design: {title: { align: 'start' }, contentAlignment: 'center'}}, {presentation: {design: {title: {align: 'end'}}}, contentAlignment: 'end'});
  assert.deepEqual(alignments(composed), [['tag', 'center'], ['title', 'left'], ['subtitle', 'center']]);
  // Slide titleAlignment alone moves the whole group.
  assert.deepEqual(alignments(composeSlide({...cover, design: {title: { align: 'center' }}}, {contentAlignment: 'end'})), [['tag', 'center'], ['title', 'center'], ['subtitle', 'center']]);
});

test('slides with body content keep the heading group on design.title.align: tag and subtitle follow the title (RR-93a, WI-2)', () => {
  const composed = composeSlide({...cover, text: 'Body copy'}, {presentation: {design: {title: {align: 'start'}}}, contentAlignment: 'center'});
  assert.deepEqual(alignments(composed), [['tag', 'left'], ['title', 'left'], ['subtitle', 'left'], ['text', 'center']]);
});

test('cover accepted outline placement follows the shared alignment', () => {
  const textMeasurement = {measure: (text, size) => text.length * size * .5, outlineBounds: (text, size) => text.trim() ? {x: 0, y: -size * .8, width: text.length * size * .5, height: size} : null};
  const composed = composeSlide(cover, {presentation: {design: {title: {align: 'end'}}}, contentAlignment: 'start', textMeasurement});
  for (const item of composed.items) assert.equal(item.text.placement.alignment, 'right', item.path);
});
