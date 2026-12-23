// OPF 0.38: a layout record's type gives the PowerPoint type of its slide layout: title is Title Slide (title), section Section Header
// (secHead), titleOnly Title Only (titleOnly) when the record has no body region, else cust; a content record keeps its built-in id's type.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {gallery} from '@openpresentation/gallery';
import {powerPointLayoutType} from '../src/template-layouts.js';

test('the record type picks the PowerPoint slide layout type, for the gallery and for a deck of its own', () => {
  const expected = {cover: 'title', 'cover-top': 'title', 'cover-middle': 'title', 'cover-split': 'title', closing: 'title', section: 'secHead', 'section-centered': 'secHead', 'section-picture': 'secHead', statement: 'cust', text: 'obj', 'two-column': 'twoObj', 'image-beside': 'picTx', quote: 'cust'};
  for (const [id, type] of Object.entries(expected)) assert.equal(powerPointLayoutType(id, gallery.layouts[id]), type, id);
  assert.equal(powerPointLayoutType('part', {type: 'section', regions: [{name: 'title'}]}), 'secHead');
  assert.equal(powerPointLayoutType('ask', {type: 'titleOnly', regions: [{name: 'title'}, {name: 'subtitle'}]}), 'titleOnly');
  assert.equal(powerPointLayoutType('ask', {type: 'titleOnly', regions: [{name: 'title'}, {name: 'body', accepts: ['text']}]}), 'cust');
  // No name list for title slides: a deck's own record called cover that says no type is a content layout.
  assert.equal(powerPointLayoutType('cover', {regions: [{name: 'title'}]}), 'cust');
});
