// opf#1759: a theme record refuses a key it does not declare, as the other design records do. opf#1758: a color role written on a
// color-scheme record, which the record's schema refuses, does not reach the drawing; the same role on design.colorScheme does.
import assert from 'node:assert/strict';
import test from 'node:test';
import { gallery } from '@openpresentation/gallery';
import { resolveDesignRecords, validate, validateCatalogRecord } from '../dist/index.js';
import { composeSlide } from '../dist/composition.js';

const theme = { $schema: 'https://openpresentation.org/schema/opf-theme/v1', id: 'harbor', name: 'Harbor', colorScheme: 'studio', fontScheme: 'studio' };

test('a theme record refuses an undeclared key and accepts publisher x-* members (#1759)', () => {
  assert.equal(validateCatalogRecord('themes', theme).valid, true);
  assert.equal(validateCatalogRecord('themes', { ...theme, 'x-gallery': { order: 1 } }).valid, true);
  for (const key of ['colourScheme', 'fontSchme']) assert.equal(validateCatalogRecord('themes', { ...theme, [key]: 'studio' }).valid, false, key);
  for (const [id, record] of Object.entries(gallery.themes)) assert.equal(validateCatalogRecord('themes', { $schema: theme.$schema, id, ...record }).valid, true, id);
  const deck = (record) => ({ language: 'en-US', design: { theme: 'custom:harbor' }, catalogs: { custom: { themes: { harbor: record } } }, slides: [{ title: 'Harbor' }] });
  const { $schema: _schema, id: _id, ...embedded } = theme;
  const errors = (document) => validate(document, { catalogs: [gallery] }).findings.filter((finding) => finding.severity === 'error').map((finding) => finding.path);
  assert.deepEqual(errors(deck(embedded)), []);
  assert.equal(errors(deck({ ...embedded, colourScheme: 'studio' })).length > 0, true);
});

test('a color role on a color-scheme record has no effect; on design.colorScheme it has (#1758)', () => {
  const { $schema: _schema, id: _id, ...plain } = gallery.colorSchemes.studio;
  const roles = { text: '#C00000', textSecondary: '#C00001', primary: '#C00002', secondary: '#C00003', accent: '#C00004', background: '#C00005', surface: '#C00006', surfaceAlt: '#C00007' };
  const deck = (record, reference = 'custom:harbor') => ({ language: 'en-US', design: { colorScheme: reference }, catalogs: { custom: { colorSchemes: { harbor: record } } }, slides: [{ title: 'Harbor', text: 'Ships' }] });
  const options = { catalogs: [gallery] };
  const scheme = (document) => resolveDesignRecords(document, 0, options).colorScheme;
  assert.deepEqual(scheme(deck({ ...plain, ...roles })), scheme(deck(plain)));
  assert.deepEqual(composeSlide(deck({ ...plain, ...roles }), 0, options), composeSlide(deck(plain), 0, options));
  assert.equal(scheme(deck(plain, { id: 'custom:harbor', text: '#C00000' })).text, '#C00000');
});
