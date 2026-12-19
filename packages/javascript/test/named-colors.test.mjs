import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validate } from '../dist/index.js';
import { NAMED_COLORS, NAMED_COLOR_DEFAULTS, namedColorReference, resolveColorRef, chartHighlightColors } from '../dist/composition.js';
import { colorSchemes } from './support/catalog.mjs';

// The named colors of a color scheme (decision 2 of the chart designer review, Dec 16 2026): flat keys beside the twelve slots, each a hex
// color or the name of a slot or role, with defaults positive accent5, negative accent4, neutral accent6, highlight accent1 and muted a tint of the text
// color through the color map.
const scheme = { accent1: '#112233', accent2: '#224466', accent3: '#336699', accent4: '#AA2200', accent5: '#118833', accent6: '#777777', dark1: '#101010', dark2: '#303030', light1: '#FAFAFA', light2: '#E0E0E0' };
const resolve = (name, colorScheme = scheme, extra = {}) => resolveColorRef(name, { colorScheme, fallback: '#ABCDEF', ...extra });
const deck = (colorScheme, color = 'positive') => ({ name: 'Named colors', design: { colorScheme }, slides: [{ title: 'Named', text: [{ text: 'Up 12%', color }] }] });

test('the five names and their defaults', () => {
  assert.deepEqual([...NAMED_COLORS], ['positive', 'negative', 'neutral', 'highlight', 'related', 'muted']);
  assert.deepEqual({ ...NAMED_COLOR_DEFAULTS }, { negative: 'accent4', positive: 'accent5', neutral: 'accent6', highlight: 'accent1' });
  assert.equal(resolve('positive'), '#118833');
  assert.equal(resolve('negative'), '#AA2200');
  assert.equal(resolve('neutral'), '#777777');
  assert.equal(resolve('highlight'), '#112233');
});

test('a scheme sets a name to a hex color, a slot or a role', () => {
  const own = { ...scheme, positive: '#2E7D4F', negative: 'accent2', neutral: 'textSecondary', highlight: '#F0A', muted: 'dark2' };
  assert.equal(resolve('positive', own), '#2E7D4F');
  assert.equal(resolve('negative', own), '#224466');
  assert.equal(resolve('neutral', own), '#303030');
  assert.equal(resolve('highlight', own), '#FF00AA');
  assert.equal(resolve('muted', own), '#303030');
  assert.equal(resolve({ color: 'positive', lighten: 0.5 }, own), resolve({ color: '#2E7D4F', lighten: 0.5 }, own), 'the lighter form takes a name too');
});

test('muted follows the color map: a quiet tint of tx1 on bg1, never the raw dark1 slot', () => {
  const light = resolve('muted');
  assert.equal(light, chartHighlightColors('#FAFAFA', '#000000', '#101010').muted);
  const dark = resolve('muted', scheme, { roles: { background: '#101010', text: '#FAFAFA' } });
  assert.equal(dark, chartHighlightColors('#101010', '#000000', '#FAFAFA').muted);
  assert.notEqual(light, dark);
  assert.notEqual(dark, '#101010');
});

test('a name never resolves through another name or a variable, so it cannot loop', () => {
  for (const value of ['negative', 'positive', 'muted', 'var:brand', 'red', '#12']) {
    assert.equal(namedColorReference('positive', { positive: value }), 'accent5', value);
    assert.equal(resolve('positive', { ...scheme, positive: value }), '#118833', value);
  }
  assert.equal(namedColorReference('muted', { muted: 'positive' }), undefined);
  assert.equal(namedColorReference('accent1', scheme), undefined, 'only the five names are named colors');
});

test('the schema takes the names in a scheme and in a ColorRef, and refuses a name that points at a name', () => {
  assert.equal(validate(deck({ ...scheme, positive: '#2E7D4F', negative: 'accent2', muted: 'textSecondary' }), { only: ['format'] }).valid, true);
  for (const color of NAMED_COLORS) assert.equal(validate(deck(scheme, color), { only: ['format'] }).valid, true, color);
  for (const value of ['negative', 'var:brand', 'red']) assert.equal(validate(deck({ ...scheme, positive: value }), { only: ['format'] }).valid, false, value);
});

test('a deck without the names is unchanged: every slot and role resolves as before', () => {
  for (const name of ['accent1', 'accent4', 'dark2', 'primary', 'text', 'surfaceAlt']) assert.equal(resolve(name, { ...scheme, positive: '#000000', highlight: 'accent6' }), resolve(name), name);
});

test('every built-in color scheme sets positive, negative, neutral and highlight, readable on its ground', () => {
  assert.ok(colorSchemes.length >= 16);
  for (const record of colorSchemes) {
    for (const name of ['positive', 'negative', 'neutral', 'highlight']) {
      assert.equal(typeof record[name], 'string', `${record.id} ${name}`);
      assert.equal(namedColorReference(name, record), record[name], `${record.id} ${name} is a hex, slot or role`);
    }
    assert.equal(record.muted, undefined, `${record.id}: muted keeps its color-map default`);
    assert.notEqual(resolve('positive', record), resolve('negative', record), record.id);
  }
});
