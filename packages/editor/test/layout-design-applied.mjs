// FA-17: the editor's composition (canvas, pagination, accepted text) applies a layout record's `design`
// as the lowest-precedence default, below the deck's design and the slide's design, per key. OPF 0.38: the heading style
// objects (design.title) are the exception: their fields resolve slide, layout record, deck, theme, so the record beats the deck.
import assert from 'node:assert/strict';
import {createEditorSession} from '../dist/index.js';
import {resolvePresentation} from '@openpresentation/opf-render';

const record = {name: 'Centered', design: {title: { align: 'center' }, contentAlignment: 'end', contentBox: true}, direction: 'column', regions: [{name: 'title'}, {name: 'body', accepts: ['text'], flow: 'auto'}]};
const document = {design: {fontScheme: {major: 'Roboto', minor: 'Roboto'}}, catalogs: {custom: {layouts: {centered: record}}}, slides: [{layout: 'centered', title: 'Heading', text: 'Body'}]};
const alignment = (editor, field) => editor.composeSlide(0).items.find(item => item.field === field).alignment;
const frames = editor => editor.composeSlide(0).items.filter(item => item.frameBox).length;

let editor = createEditorSession(structuredClone(document), {rejectInvalid: true});
assert.equal(alignment(editor, 'title'), 'center', 'layout title.align');
assert.equal(alignment(editor, 'text'), 'right', 'layout contentAlignment');
assert.equal(frames(editor), 1, 'layout contentBox');
assert.deepEqual(editor.composeSlide(0).items, resolvePresentation(editor.presentation).slides[0].geometry.items, 'editor and preview compose the same items');

// The deck's design overrides the layout key by key (but not the record's title.align); the slide's design overrides both.
editor.set('design.title', {align: 'start'});
assert.equal(alignment(editor, 'title'), 'center', 'the record beats the deck for a title field');
assert.equal(alignment(editor, 'text'), 'right', 'the other key still comes from the layout');
editor.set('slides.0.design', {contentAlignment: 'center', contentBox: false});
assert.equal(alignment(editor, 'text'), 'center');
assert.equal(frames(editor), 0);
editor.set('slides.0.design.title', {align: 'start'});
assert.equal(alignment(editor, 'title'), 'left', 'the slide beats the record');
editor.undo(); editor.undo(); editor.undo();
assert.equal(alignment(editor, 'title'), 'center', 'undo restores the layout default');
console.log('Editor layout design applied: layout, deck and slide alignment and content box resolve with one merge in the editor composition.');
