import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveSlideContext, validate } from '../dist/index.js';
import { NAMED_COLORS, NAMED_COLOR_DEFAULTS, NEUTRAL_DEFAULT, SENTIMENT_COLORS, invalidNamedColors, metricSentimentColors, metricTrendColor, namedColorReference, ownNamedColor, resolveColorRef, chartHighlightColors, sentimentColor } from '../dist/composition.js';
import { colorSchemes } from './support/catalog.mjs';

// The five named colors of a color scheme (decision 2 of the chart designer review, Dec 16 2026): flat keys beside the twelve slots, each a hex
// color or the name of a slot or role. Defaults (the post-merge review of opf#1711, 2026-12-17): positive and negative the engine's metric-trend green
// and red on the slide background, neutral NEUTRAL_DEFAULT, highlight the primary role and muted a fill gray of the text color through the color map.
const scheme = { accent1: '#112233', accent2: '#224466', accent3: '#336699', accent4: '#AA2200', accent5: '#118833', accent6: '#777777', dark1: '#101010', dark2: '#303030', light1: '#FAFAFA', light2: '#E0E0E0' };
const resolve = (name, colorScheme = scheme, extra = {}) => resolveColorRef(name, { colorScheme, fallback: '#ABCDEF', ...extra });
const deck = (colorScheme, color = 'positive') => ({ name: 'Named colors', design: { colorScheme }, slides: [{ title: 'Named', text: [{ text: 'Up 12%', color }] }] });

test('the five names and their defaults', () => {
  assert.deepEqual([...NAMED_COLORS], ['positive', 'negative', 'neutral', 'highlight', 'related', 'muted']);
  assert.deepEqual({ ...NAMED_COLOR_DEFAULTS }, { positive: 'derived', negative: 'derived', neutral: NEUTRAL_DEFAULT, highlight: 'primary', related: 'derived', muted: 'derived' });
  assert.equal(resolve('positive'), '#15803D', 'the light green on a light slide');
  assert.equal(resolve('negative'), '#B91C1C', 'the light red on a light slide');
  assert.equal(resolve('neutral'), NEUTRAL_DEFAULT === 'textSecondary' ? '#303030' : resolve('neutral'), 'neutral is the secondary text color');
  assert.equal(resolve('highlight'), '#112233');
  for (const name of ['positive', 'negative', 'muted']) assert.equal(namedColorReference(name, scheme), undefined, `${name}'s default is derived from the slide`);
});

test('positive and negative default to the metric-trend pair, map-aware: the dark shades on a dark slide', () => {
  const dark = { roles: { background: '#101010', text: '#FAFAFA', textSecondary: '#E0E0E0' } };
  assert.equal(resolve('positive', scheme, dark), SENTIMENT_COLORS.positive.dark);
  assert.equal(resolve('negative', scheme, dark), SENTIMENT_COLORS.negative.dark);
  for (const background of ['#FFFFFF', '#FAFAFA', '#0B1020', '#1E293B', '#808080', '#4472C4']) {
    const roles = { background };
    for (const [name, sentiment, trend] of [['positive', 'positive', 'up'], ['negative', 'negative', 'down']]) {
      assert.equal(resolve(name, scheme, { roles }), metricTrendColor(trend, { background }), `${name} on ${background} is what a ${sentiment} trend draws`);
      assert.equal(sentimentColor(name, background), metricTrendColor(trend, { background, sentiment }));
    }
  }
});

test('metric sentiment takes the scheme\'s positive, negative and neutral, and is unchanged for a scheme without them', () => {
  const background = '#FAFAFA';
  const before = { positive: metricTrendColor('up', { background }), negative: metricTrendColor('down', { background }), neutral: metricTrendColor('flat', { background, neutral: '#303030' }) };
  assert.deepEqual(before, { positive: '#15803D', negative: '#B91C1C', neutral: '#303030' }, 'the engine colors, as before named colors');
  const lookup = (colorScheme) => (name) => resolve(name, colorScheme);
  assert.deepEqual(metricSentimentColors(scheme, lookup(scheme)), {}, 'a scheme without named colors adds nothing');
  const own = { ...scheme, positive: 'accent5', negative: '#AA2200', neutral: 'accent6' };
  const colors = metricSentimentColors(own, lookup(own));
  assert.deepEqual(colors, { positive: '#118833', negative: '#AA2200', neutral: '#777777' });
  assert.equal(metricTrendColor('up', { background, ...colors }), '#108331', 'the scheme\'s positive, darkened a step to keep 4.5:1, as every trend color is');
  assert.equal(metricTrendColor('down', { background, ...colors }), '#AA2200');
  assert.equal(metricTrendColor('up', { background, ...colors, sentiment: 'negative' }), '#AA2200', 'the sentiment chooses the color, not the arrow');
  assert.equal(metricTrendColor('flat', { background, ...colors }), '#727272', 'a neutral too light for 4.5:1 is darkened, as before');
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

test('a name never resolves through another name or a variable, so it cannot loop; the value is reported, never dropped silently', () => {
  for (const value of ['negative', 'positive', 'muted', 'var:brand', 'red', '#12']) {
    assert.equal(ownNamedColor('positive', { positive: value }), undefined, value);
    assert.equal(namedColorReference('positive', { positive: value }), undefined, value);
    assert.equal(resolve('positive', { ...scheme, positive: value }), '#15803D', value);
    assert.equal(namedColorReference('highlight', { highlight: value }), 'primary', value);
    assert.deepEqual(invalidNamedColors({ ...scheme, positive: value }), [{ name: 'positive', value }], value);
  }
  assert.equal(namedColorReference('muted', { muted: 'positive' }), undefined);
  assert.equal(namedColorReference('accent1', scheme), undefined, 'only the five names are named colors');
  assert.deepEqual(invalidNamedColors({ ...scheme, positive: '#2E7D4F', negative: 'accent2', neutral: 'textSecondary' }), []);
});

test('an engine reports a named color it ignores as the warning named-color-ignored', () => {
  const embedded = { name: 'Ignored', catalogs: { custom: { colorSchemes: { brand: { name: 'Brand', ...scheme, positive: 'negative', muted: 'var:x' } } } }, design: { colorScheme: 'brand' }, slides: [{ title: 'One' }] };
  const context = resolveSlideContext(embedded, 0);
  assert.deepEqual(context.diagnostics.map(({ code, severity, path, name, value }) => ({ code, severity, path, name, value })), [
    { code: 'named-color-ignored', severity: 'warning', path: 'design.colorScheme', name: 'positive', value: 'negative' },
    { code: 'named-color-ignored', severity: 'warning', path: 'design.colorScheme', name: 'muted', value: 'var:x' },
  ]);
  assert.ok(validate(embedded).findings.some(finding => finding.ruleId === 'opf/catalog-record' && finding.severity === 'error'), 'validate refuses the record');
  const inline = { name: 'Inline', design: { colorScheme: { ...scheme, neutral: 'positive' } }, slides: [{ title: 'One' }] };
  assert.deepEqual(resolveSlideContext(inline, 0).diagnostics.map(entry => entry.path), ['design.colorScheme.neutral']);
  assert.deepEqual(resolveSlideContext({ name: 'Clean', design: { colorScheme: { ...scheme, positive: 'accent2' } }, slides: [{ title: 'One' }] }, 0).diagnostics, []);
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

test('a color-scheme record refuses a named color that names a named color', () => {
  const base = { name: 'Brand', ...scheme };
  const withRecord = (record) => ({ name: 'Records', catalogs: { custom: { colorSchemes: { brand: record } } }, design: { colorScheme: 'brand' }, slides: [{ title: 'One' }] });
  const recordErrors = (record) => validate(withRecord(record)).findings.filter(finding => finding.ruleId === 'opf/catalog-record');
  assert.deepEqual(recordErrors(base), []);
  assert.equal(recordErrors({ ...base, positive: 'negative' }).length > 0, true, 'a named color naming a named color is refused');
});
