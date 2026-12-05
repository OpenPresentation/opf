// FA-21 (OPF 0.15): zero built-in records. Core resolves only what a document embeds and what a host registers; the
// pinned gallery snapshot is @openpresentation/gallery (RR-78); theme, colour-scheme and font fallbacks are engine
// defaults in code; the cover rule is a record rule, not a list of ids.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { ENGINE_DEFAULT_COLOR_SCHEME, ENGINE_DEFAULT_FONT_SCHEME, ENGINE_DEFAULT_THEME, embed, resolveSlideContext, validate } from '../dist/index.js';
import { composeSlide } from '../dist/composition.js';
import { GALLERY_SOURCE, gallery } from '@openpresentation/gallery';

const drawn = (record, keys) => Object.fromEntries(keys.filter((key) => record[key] !== undefined).map((key) => [key, record[key]]));

describe('no built-in records', () => {
  test('a gallery id resolves only when the host registers the default catalog', () => {
    const deck = { design: { theme: 'studio' }, slides: [{ layout: 'two-column', title: 'x' }] };
    const alone = resolveSlideContext(deck, 0);
    assert.deepEqual(alone.diagnostics.map((entry) => entry.reference), ['studio', 'two-column']);
    assert.equal(alone.options.layout, undefined);
    const hosted = resolveSlideContext(deck, 0, { catalogs: [gallery] });
    assert.deepEqual(hosted.diagnostics, []);
    assert.equal(hosted.options.layout.name, gallery.layouts['two-column'].name);
    assert.equal(gallery.source, GALLERY_SOURCE);
  });

  test('validate reports what no catalog defines, and nothing once the records are embedded', () => {
    const deck = { narrative: 'classic-story', design: { theme: 'studio' }, slides: [{ layout: 'two-column', title: 'x' }] };
    // RR-75: the Node build registers the default catalog unless the call names catalogs; `catalogs: []` registers none.
    const unresolved = validate(deck, { only: ['references'], catalogs: [] }).findings.filter((finding) => finding.ruleId === 'opf/unresolved-reference');
    assert.deepEqual(unresolved.map((finding) => finding.path), ['/narrative', '/design/theme', '/slides/0/layout']);
    const saved = embed(deck, { catalogs: [gallery] }).document;
    assert.deepEqual(validate(saved, { only: ['format', 'references'], catalogs: [] }).findings, []);
    // Reopened in a fresh process with no catalog registered: every referenced record is embedded exactly once.
    const reopened = JSON.parse(JSON.stringify(saved));
    assert.deepEqual(Object.keys(reopened.catalogs), ['default']);
    assert.deepEqual(Object.keys(reopened.catalogs.default.layouts), ['two-column']);
    assert.deepEqual(Object.keys(reopened.catalogs.default.themes), ['studio']);
    assert.deepEqual(resolveSlideContext(reopened, 0).diagnostics, []);
  });
});

describe('engine defaults', () => {
  const defaults = JSON.parse(readFileSync(new URL('../../../spec/reference/engine-defaults.json', import.meta.url), 'utf8'));

  test('the engine defaults are spec/reference/engine-defaults.json, compiled into code', () => {
    assert.deepEqual(ENGINE_DEFAULT_THEME, defaults.theme);
    assert.deepEqual(ENGINE_DEFAULT_COLOR_SCHEME, defaults.colorScheme);
    assert.deepEqual(ENGINE_DEFAULT_FONT_SCHEME, defaults.fontScheme);
  });

  // DD-01 reworked the gallery's color schemes and left the engine default as it was, and DD-07 retired the gallery's minimal
  // theme the engine default theme was taken from: the engine defaults move with the default theme (studio) in a later
  // design-defaults step (DD-07b), which ties them to gallery records again. Until then the theme keeps the former minimal's
  // drawing fields, the color scheme cool-horizon's slots from before DD-01, and only the font scheme is a gallery record's.
  test('they are the former minimal theme, the aptos font scheme, and a full twelve-slot scheme', () => {
    assert.deepEqual(ENGINE_DEFAULT_THEME, { background: { type: 'theme', slot: 'dark2' }, dimensions: 'widescreen' });
    assert.equal(gallery.themes.minimal, undefined, 'the gallery no longer has the minimal theme');
    const slots = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'dark1', 'dark2', 'light1', 'light2', 'hyperlink', 'followedHyperlink'];
    assert.deepEqual(Object.keys(ENGINE_DEFAULT_COLOR_SCHEME).sort(), [...slots].sort());
    assert.deepEqual(Object.keys(drawn(gallery.colorSchemes['cool-horizon'], slots)).sort(), [...slots].sort());
    assert.deepEqual(ENGINE_DEFAULT_FONT_SCHEME, drawn(gallery.fontSchemes.aptos, ['major', 'minor', 'scriptGroup']));
  });

  test('a deck that names nothing draws the same with and without the default catalog', () => {
    const deck = { slides: [{ title: 'Title', text: 'Body' }] };
    const alone = resolveSlideContext(deck, 0), hosted = resolveSlideContext(deck, 0, { catalogs: [gallery] });
    assert.deepEqual(alone.options.fontFamilies, hosted.options.fontFamilies);
    assert.equal(alone.options.darkBackground, hosted.options.darkBackground);
    assert.deepEqual([alone.options.width, alone.options.height], [hosted.options.width, hosted.options.height]);
    // the colors are the engine default's either way: registering the catalog adds nothing a deck does not name
    for (const slot of ['accent1', 'dark2', 'light1']) {
      assert.equal(alone.resolved.colorScheme[slot], ENGINE_DEFAULT_COLOR_SCHEME[slot], slot);
      assert.equal(hosted.resolved.colorScheme[slot], ENGINE_DEFAULT_COLOR_SCHEME[slot], slot);
    }
  });
});

describe('the cover rule is a record rule', () => {
  const titleY = (geometry) => geometry.items.find((item) => item.field === 'title').box.y;
  const compose = (slide, layout) => composeSlide(slide, { width: 1280, height: 720, ...(layout ? { layout } : {}) });

  test('a template with only a title region centres a slide with no body, whatever its id', () => {
    const slide = { title: 'Cover', subtitle: 'Subtitle' };
    const headings = { name: 'Opening', regions: [{name: 'title', size: 1}] };
    const centred = titleY(compose(slide, headings));
    assert.ok(centred > 720 * 0.25, `${centred}`);
    assert.equal(titleY(compose(slide)), centred, 'no layout record: the same cover');
  });

  test('empty regions collapse while populated regions retain a content heading', () => {
    const body = { id: 'title', name: 'Title', regions: [{name:'title'},{name:'body',accepts:['text'],max: 1}] };
    assert.ok(titleY(compose({title:'Cover'},body)) > 720 * 0.25);
    assert.ok(titleY(compose({title:'Content',text:'Body'},body)) < 720 * 0.2);
  });
});

describe('every default-catalog layout composed bare', () => {
  test('validates and composes with a minimal document and no example additions', () => {
    for (const [id, record] of Object.entries(gallery.layouts)) {
      const deck = { slides: [{ layout: id, title: 'Title' }], catalogs: { default: { source: GALLERY_SOURCE, layouts: { [id]: record } } } };
      const report = validate(deck, { only: ['format', 'references'] });
      assert.deepEqual(report.findings, [], id);
      const context = resolveSlideContext(deck, 0);
      assert.deepEqual(context.diagnostics, [], id);
      assert.doesNotThrow(() => composeSlide(deck.slides[0], context.options), id);
    }
  });
});
