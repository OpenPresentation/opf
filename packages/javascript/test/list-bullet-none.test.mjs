import assert from 'node:assert/strict';
import {test} from 'node:test';
import {composeSlide, fitList} from '../dist/composition.js';
import {validate} from '../dist/index.js';

// design.list: { bullet: "none" } draws no marker and no hanging indent. A label and its description keep their two roles
// (a 32 px label and a smaller muted description), and a numbered list keeps its numbers. The lists are stacked (`list: { style: "stack" }`):
// a list of short labels with descriptions is otherwise drawn as ruled rows (LH-08), which draw no bullet either way.
const LABELED = [
  {text: 'Clear scope', description: 'Two teams and one workflow keep the pilot focused.'},
  {text: 'Consistent measures', description: 'Track completion and task time against a baseline.'},
];
const layout = design => ({id: 'labels', design, regions: [{name: 'title'}, {name: 'body', accepts: ['list'], max: 1}]});
const listOf = composed => composed.items.find(item => item.field === 'items');

test('none draws no marker geometry and no indent; labels and descriptions keep their roles', () => {
  const plain = listOf(composeSlide({title: 'T', items: LABELED, design: {list: { style: 'stack' }}}));
  const none = listOf(composeSlide({title: 'T', items: LABELED, design: {list: { bullet: 'none', style: 'stack' }}}));
  for (const entry of plain.text.listEntries) assert.equal(entry.marker.none, undefined);
  assert.deepEqual(plain.text.listEntries.map(entry => entry.marker.text), ['•', '•']);
  for (const entry of none.text.listEntries) {
    assert.equal(entry.marker.none, true);
    assert.equal(entry.marker.text, '');
    assert.equal(entry.marker.indent, 0);
    // No hanging indent: the text and its description start at the list box's left edge.
    assert.equal(entry.textBox.x, none.box.x);
    assert.equal(entry.descriptionBox.x, none.box.x);
    assert.equal(entry.bulletImage, undefined);
  }
  // Same two roles as with bullets: a label above a smaller description, one size across the list.
  assert.deepEqual(none.text.listEntries.map(entry => entry.text.fontSize), plain.text.listEntries.map(entry => entry.text.fontSize));
  for (const entry of none.text.listEntries) assert.ok(entry.description.fontSize < entry.text.fontSize);
  // The bullet list is indented by one marker width (1.1 em); the unmarked list is not.
  const [bulleted] = plain.text.listEntries, [bare] = none.text.listEntries;
  assert.ok(Math.abs(bulleted.textBox.x - plain.box.x - bulleted.text.fontSize * 1.1) < 1e-6);
  assert.equal(bare.textBox.x, none.box.x);
  assert.ok(bare.textBox.width > bulleted.textBox.width);
});

// The one order (decisions.md, Title keys, row "The design": slide, layout record, deck, theme): a layout record's listBullet beats the deck's.
test('none comes from the slide, the layout or the deck, in that order of precedence', () => {
  const slide = {title: 'T', items: LABELED, layout: 'labels'}, stack = {list: { style: 'stack' }};
  const markers = (composed) => listOf(composed).text.listEntries.map(entry => entry.marker.none === true);
  assert.deepEqual(markers(composeSlide(slide, {layout: layout({list: { bullet: 'none', style: 'stack' }})})), [true, true]);
  assert.deepEqual(markers(composeSlide(slide, {layout: layout({list: { bullet: 'none', style: 'stack' }}), presentation: {design: {list: { bullet: 'character' }}}})), [true, true]);
  assert.deepEqual(markers(composeSlide({...slide, design: {list: { bullet: 'character' }}}, {layout: layout({list: { bullet: 'none', style: 'stack' }})})), [false, false]);
  assert.deepEqual(markers(composeSlide({...slide, design: {list: { bullet: 'none' }}}, {layout: layout(stack), presentation: {design: {list: { bullet: 'character' }}}})), [true, true]);
  assert.deepEqual(markers(composeSlide(slide, {layout: layout(stack), presentation: {design: {list: { bullet: 'none' }}}})), [true, true]);
});

test('none keeps nested levels indented and a numbered list keeps its numbers', () => {
  const nested = listOf(composeSlide({title: 'T', items: ['One', {text: 'Child', level: 1}], design: {list: { bullet: 'none' }}})).text.listEntries;
  assert.equal(nested[0].textBox.x < nested[1].textBox.x, true);
  assert.ok(Math.abs(nested[1].textBox.x - nested[0].textBox.x - nested[1].text.fontSize * 1.1) < 1e-6);
  const numbered = listOf(composeSlide({title: 'T', items: LABELED, numbering: 'arabic', design: {list: { bullet: 'none' }}})).text.listEntries;
  assert.deepEqual(numbered.map(entry => entry.marker.text), ['1.', '2.']);
  assert.equal(numbered[0].marker.none, undefined);
  assert.ok(numbered[0].marker.indent > 0);
});

test('none never draws a picture bullet, and needs no logo', () => {
  const composed = composeSlide({title: 'T', items: LABELED, design: {list: { bullet: 'none' }}}, {presentation: {design: {list: { bullet: 'none' }}, organization: {id: 'acme', name: 'Acme', logo: {icon: 'data:image/png;base64,AAAA'}}}});
  assert.equal(listOf(composed).bulletImage, undefined);
  assert.deepEqual(composed.diagnostics, []);
});

test('fitList option bullet none is the same list without markers', () => {
  const box = {x: 10, y: 20, width: 600, height: 400};
  const fit = fitList(LABELED, box, 32, 16, {style: {fontFamily: 'sans-serif', fontWeight: 400}, bullet: 'none'});
  assert.equal(fit.overflow, false);
  assert.ok(fit.listEntries.every(entry => entry.marker.none && entry.textBox.x === 10));
});

test('validation: listBullet none is a schema value on the deck and the slide', () => {
  const deck = {design: {list: { bullet: 'none' }}, slides: [{title: 'T', items: ['a'], design: {list: { bullet: 'none' }}}]};
  assert.equal(validate(deck).valid, true, JSON.stringify(validate(deck)));
  const bad = {design: {list: { bullet: 'hidden' }}, slides: [{title: 'T', items: ['a']}]};
  assert.equal(validate(bad).valid, false);
});
