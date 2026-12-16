// FR-13: the typography keys survive every patch, and the rich text toolbar sets a run's weight, letterSpacing and capitals.
import assert from 'node:assert/strict';
import {formatRichTextRange as format} from '../dist/rich-text.js';
import {createEditorSession} from '../dist/index.js';

assert.deepEqual(format(['Quarterly review'], 0, 9, {fontWeight: 300, letterSpacing: 0.12, caps: 'small'}), [{text: 'Quarterly', fontWeight: 300, letterSpacing: 0.12, caps: 'small'}, ' review']);
assert.deepEqual(format([{text: 'Label', fontWeight: 300, letterSpacing: 0.1, caps: 'all'}], 0, 5, {fontWeight: null, letterSpacing: null, caps: null}), [{text: 'Label'}]);
for (const patch of [{fontWeight: 450}, {fontWeight: 1000}, {letterSpacing: 0.6}, {letterSpacing: -0.2}, {caps: 'upper'}]) assert.throws(() => format('text', 0, 4, patch), /Invalid run style/);

const deck = {
  design: {tag: {fontSize: 15, fontWeight: 500, color: 'textSecondary', letterSpacing: 0, caps: 'none'}},
  slides: [{tag: 'Quarterly review', title: [{text: 'A quiet title', fontWeight: 300}],
    blocks: [{text: 'Orders held steady.\nMargins rose.', lineSpacing: 1.3, paragraphSpacing: 0.6, fontWeight: 300}, {items: ['North', 'South'], caps: 'small', letterSpacing: 0.08}],
    shapes: [{shape: 'rect', x: 0.1, y: 0.8, width: 0.3, height: 0.1, text: 'Draft', fontWeight: 500, caps: 'all', lineSpacing: 1.1}]}],
};
const editor = createEditorSession(structuredClone(deck), {rejectInvalid: true});
editor.set('slides.0.blocks.0.text', 'Orders held steady.\nMargins rose by two points.', {rejectInvalid: true});
editor.set('slides.0.shapes.0.text', 'Final', {rejectInvalid: true});
editor.set('slides.0.title', format(editor.get('slides.0.title'), 0, 1, {fontWeight: 700}), {rejectInvalid: true});
editor.set('design.tag.color', 'accent2', {rejectInvalid: true});
const block = editor.get('slides.0.blocks.0');
assert.deepEqual([block.lineSpacing, block.paragraphSpacing, block.fontWeight], [1.3, 0.6, 300], 'a text edit keeps the block keys');
assert.deepEqual([editor.get('slides.0.blocks.1.caps'), editor.get('slides.0.blocks.1.letterSpacing')], ['small', 0.08]);
const overlay = editor.get('slides.0.shapes.0');
assert.deepEqual([overlay.text, overlay.fontWeight, overlay.caps, overlay.lineSpacing], ['Final', 500, 'all', 1.1]);
assert.deepEqual(editor.get('slides.0.title'), [{text: 'A', fontWeight: 700}, {text: ' quiet title', fontWeight: 300}]);
assert.deepEqual(editor.get('design.tag'), {...deck.design.tag, color: 'accent2'});
assert.throws(() => editor.set('slides.0.blocks.1.lineSpacing', 1.3, {rejectInvalid: true}), error => error.code === 'invalid-opf-edit', 'a list keeps its own spacing');
assert.throws(() => editor.set('design.tag.chip', true, {rejectInvalid: true}), error => error.code === 'invalid-opf-edit');
for (let step = 0; step < 4; step++) editor.undo();
assert.deepEqual(editor.presentation.slides, deck.slides);
assert.deepEqual(editor.presentation.design, deck.design);
console.log('FR-13: typography keys survive text, run and design edits; the toolbar format accepts weight, letterSpacing and caps.');
