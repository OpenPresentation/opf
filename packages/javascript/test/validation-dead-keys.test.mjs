import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { embed, normalizeScriptGroup, validate, validateCatalogRecord } from '../dist/index.js';
import { gallery } from '@openpresentation/gallery';
import { resolveFontFamilies } from '../dist/composition.js';
import { check, errorsOf, warningsOf } from './support/validation.mjs';
// The format, references and policy findings: the checks that decide whether a deck is correct OPF.
const checkAll = (input, options = {}) => validate(input, { only: ['format', 'references', 'policy'], catalogs: [gallery], ...options });
// The default catalog's records as published record files: with their $schema and id.
const published = (kind, schema) => Object.entries(gallery[kind]).map(([id, record]) => ({ $schema: `https://openpresentation.org/schema/opf-${schema}/v1`, id, ...record }));
const colorSchemes = published('colorSchemes', 'color-scheme');
const fontSchemes = published('fontSchemes', 'font-scheme');

// FA-07 (format audit): validation tightening and dead keys. Each newly invalid form is rejected and the valid
// forms still validate.
const deck = (extra = {}, slide = {}) => ({ name: 'FA-07', slides: [{ title: 'Slide', ...slide }], ...extra });
const valid = (document) => {
  const result = check(document);
  assert.equal(result.valid, true, JSON.stringify(errorsOf(result)));
  return result;
};
const invalid = (document, ...parts) => {
  const result = check(document);
  assert.equal(result.valid, false, 'expected the document to be invalid');
  for (const part of parts) assert.ok(errorsOf(result).some((error) => `${error.path} ${error.message}`.includes(part)), `${part} in ${JSON.stringify(errorsOf(result).map((e) => [e.path, e.message]))}`);
  return result;
};

describe('color-scheme slots are hex colors', () => {
  const slots = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'dark1', 'dark2', 'light1', 'light2', 'hyperlink', 'followedHyperlink'];
  test('an inline ColorScheme accepts #RGB, #RRGGBB and #RRGGBBAA and rejects everything else', () => {
    for (const key of slots) {
      for (const good of ['#fff', '#2874A6', '#0F172AFF']) valid(deck({ design: { colorScheme: { id: 'cool-horizon', [key]: good } } }));
      for (const bad of ['red', 'accent1', 'var:brand', '2874A6', '#12', '#12345']) invalid(deck({ design: { colorScheme: { id: 'cool-horizon', [key]: bad } } }), `/design/colorScheme/${key}`);
    }
  });
  test('the color-scheme record schema enforces the same pattern, and every bundled record validates', () => {
    assert.equal(colorSchemes.length, 25);
    for (const record of colorSchemes) {
      const result = validateCatalogRecord('colorSchemes', record);
      assert.equal(result.valid, true, `${record.id}: ${JSON.stringify(errorsOf(result))}`);
    }
    const base = { $schema: 'https://openpresentation.org/schema/opf-color-scheme/v1', id: 'x', name: 'X' };
    assert.equal(validateCatalogRecord('colorSchemes', { ...base, accent1: '#2874A6' }).valid, true);
    for (const key of slots) assert.equal(validateCatalogRecord('colorSchemes', { ...base, [key]: 'blue' }).valid, false, key);
  });
  test('a color-scheme record accepts only its own fields and x-* members: a role is never set (opf#1729, OPF 0.40)', () => {
    const base = { $schema: 'https://openpresentation.org/schema/opf-color-scheme/v1', id: 'x', name: 'X' };
    for (const role of ['primary', 'secondary', 'accent', 'background', 'surface', 'text', 'textSecondary', 'acent1'])
      assert.equal(validateCatalogRecord('colorSchemes', { ...base, [role]: '#0B1B2B' }).valid, false, role);
    assert.equal(validateCatalogRecord('colorSchemes', { ...base, 'x-gallery': { featured: true } }).valid, true);
    // Beside the record's id on design.colorScheme too, since OPF 0.40: opf fix writes the slots.
    const inline = checkAll({ name: 'Roles', design: { colorScheme: { id: 'cool-horizon', background: '#0B1B2B', text: '#E8F1F8' } }, slides: [{ title: 'T' }] });
    assert.deepEqual(errorsOf(inline).map((finding) => [finding.path, finding.fixes?.[0]?.id]), [['/design/colorScheme/background', 'role-to-slot'], ['/design/colorScheme/text', 'role-to-slot']]);
    // A copy a document embeds under catalogs.<group>.colorSchemes is checked against the same record schema.
    const embedded = checkAll({ name: 'Roles', design: { colorScheme: 'night-roles' }, catalogs: { custom: { colorSchemes: { 'night-roles': { name: 'Night', dark1: '#0B1B2B', background: '#0B1B2B' } } } }, slides: [{ title: 'T' }] });
    assert.ok(errorsOf(embedded).some((finding) => finding.ruleId === 'opf/catalog-record'), JSON.stringify(errorsOf(embedded)));
  });
  test('ColorScheme.custom is gone from the schema', async () => {
    const { schemas } = await import('../dist/schemas.js');
    assert.equal(schemas.presentation.$defs.ColorScheme.properties.custom, undefined);
    assert.doesNotMatch(schemas.presentation.$defs.ColorScheme.description, /custom/);
  });
});

describe('solid, gradient and pattern background colors are ColorRef', () => {
  const solid = (color) => deck({ design: { background: { type: 'solid', color } } });
  const stop = (color) => deck({ design: { background: { type: 'gradient', gradient: { stops: [{ color, position: 0 }, { color: '#000000', position: 1 }] } } } });
  const pattern = (key, color) => deck({ design: { background: { type: 'pattern', pattern: { preset: 'pct5', [key]: color } } } });
  test('a hex color, a scheme slot or role name and a var: reference are accepted', () => {
    for (const color of ['#0F172A', '#fff', '#0F172AFF', 'accent2', 'dark1', 'primary', 'textSecondary', 'var:brand']) {
      valid(solid(color));
      valid(stop(color));
      valid(pattern('foregroundColor', color));
      valid(pattern('backgroundColor', color));
    }
  });
  test('anything else is rejected', () => {
    for (const color of ['red', 'rgb(0,0,0)', 'Accent2', 'var:Brand', '#12', '']) {
      invalid(solid(color), '/design/background/color');
      invalid(stop(color), '/design/background/gradient/stops/0/color');
      invalid(pattern('foregroundColor', color), '/design/background/pattern/foregroundColor');
      invalid(pattern('backgroundColor', color), '/design/background/pattern/backgroundColor');
    }
  });
  test('a gradient needs at least two stops', () => {
    const gradient = (stops) => deck({ design: { background: { type: 'gradient', gradient: { angle: 90, stops } } } });
    valid(gradient([{ color: '#000000', position: 0 }, { color: '#FFFFFF', position: 1 }]));
    invalid(gradient([{ color: '#000000', position: 0 }]), '/design/background/gradient/stops');
    invalid(gradient([]), '/design/background/gradient/stops');
  });
  test('an undeclared var: reference in a background warns, a declared one does not', () => {
    const warnings = (document) => warningsOf(check(document, { only: ['format', 'references'] })).filter((w) => w.ruleId === 'opf/variable-reference-unknown').map((w) => w.path);
    assert.deepEqual(warnings(solid('var:brand')), ['/design/background/color']);
    assert.deepEqual(warnings(stop('var:brand')), ['/design/background/gradient/stops/0/color']);
    assert.deepEqual(warnings(pattern('backgroundColor', 'var:brand')), ['/design/background/pattern/backgroundColor']);
    assert.deepEqual(warnings({ ...solid('var:brand'), variables: { brand: '#0F4C81' } }), []);
  });
  test('the audit reads names and variables in a background like the preview', () => {
    // dark1 in the default scheme is a near-black: white text on it passes, dark text fails. Before FA-07 a name fell back to white.
    const slide = (text) => ({ title: 'Contrast', text: [{ text: 'Body copy for contrast', color: text, fontSize: 24 }] });
    const findings = (document) => validate(document, { only: ['text-contrast'] }).findings.length;
    const dark = { design: { background: { type: 'solid', color: 'dark1' } } };
    assert.equal(findings({ name: 'a', language: 'en-US', ...dark, slides: [slide('#FFFFFF')] }), 0);
    assert.equal(findings({ name: 'a', language: 'en-US', ...dark, slides: [slide('#111111')] }), 1);
    const viaVariable = { design: { background: { type: 'solid', color: 'var:ink' } }, variables: { ink: '#0B1220' } };
    assert.equal(findings({ name: 'a', language: 'en-US', ...viaVariable, slides: [slide('#222222')] }), 1);
    assert.equal(findings({ name: 'a', language: 'en-US', ...viaVariable, slides: [slide('#FFFFFF')] }), 0);
  });
});

describe('TextRun.link', () => {
  const run = (link) => deck({}, { text: [{ text: 'link', link }] });
  test('http, https, mailto and tel links are accepted', () => {
    for (const link of ['http://acme.com', 'https://acme.com/a?b=c#d', 'mailto:hello@acme.com', 'tel:+15551234567']) valid(run(link));
  });
  test('relative paths, other schemes, empty and spaced links are rejected', () => {
    for (const link of ['readme.md', '/docs/a', 'ftp://acme.com', 'javascript:alert(1)', 'https://', 'https://a b', 'mailto:', '', ' https://acme.com']) invalid(run(link), '/slides/0/text/0/link');
  });
});

describe('Watermark', () => {
  const watermark = (value) => deck({ design: { watermark: value } });
  test('src is required, and so is opacity in the object form', () => {
    valid(watermark({ src: 'asset:w', opacity: 0.08 }));
    valid(watermark('asset:w'));
    valid(watermark({ src: 'asset:w', alt: 'Acme' }));
    valid(watermark('none'));
    invalid(watermark({ opacity: 0.1 }));
    invalid(watermark({}));
  });
  test('the opacity range still applies', () => {
    invalid(watermark({ src: 'asset:w', opacity: 2 }));
  });
});

describe("a slide's design cannot set dimensions", () => {
  test('the deck sets dimensions, a slide does not', () => {
    valid(deck({ design: { dimensions: '4:3' } }));
    valid(deck({}, { design: { background: 'dark1', title: { align: 'start' } } }));
    const result = invalid(deck({}, { design: { dimensions: 'a4' } }), '/slides/0/design');
    assert.ok(errorsOf(result).some((error) => /cannot set 'dimensions'/.test(error.message)), JSON.stringify(errorsOf(result)));
    invalid(deck({}, { design: { dimensions: { preset: '16:9' } } }), '/slides/0/design');
    invalid(deck({}, { design: { dimensions: { widthInches: 10, heightInches: 5 } } }), '/slides/0/design');
  });
  test('a slide-level theme whose dimensions differ from the deck is a references warning', () => {
    const catalogs = { custom: { themes: { 'wide-a4': { name: 'A4', dimensions: 'a4' } } } };
    const mixed = deck({ design: { theme: 'night' }, catalogs }, { design: { theme: 'wide-a4' } });
    const result = checkAll(mixed);
    assert.equal(result.valid, true, JSON.stringify(errorsOf(result)));
    const warning = warningsOf(result).find((issue) => issue.ruleId === 'opf/slide-theme-dimensions');
    assert.ok(warning, JSON.stringify(warningsOf(result)));
    assert.equal(warning.path, '/slides/0/design/theme');
    const lint = checkAll(mixed);
    const finding = lint.findings.find((entry) => entry.ruleId === 'opf/slide-theme-dimensions');
    assert.ok(finding, JSON.stringify(lint.findings.map((d) => d.ruleId)));
    assert.equal(finding.severity, 'warning');
    assert.equal(finding.path, '/slides/0/design/theme');
    // A theme of a named catalog group counts too.
    const named = deck({ design: { theme: 'night' }, catalogs: { acme: { source: 'pkg:@acme/opf-catalog', themes: { square: { name: 'Square', dimensions: '4:3' } } } } }, { design: { theme: 'acme:square' } });
    assert.ok(warningsOf(checkAll(named)).some((issue) => issue.ruleId === 'opf/slide-theme-dimensions'));
    // Same size: nothing to say. A deck-level dimensions override is reported as ignored.
    assert.equal(warningsOf(checkAll(deck({ design: { theme: 'wide-a4' }, catalogs }, { design: { theme: 'wide-a4' } }))).some((issue) => issue.ruleId === 'opf/slide-theme-dimensions'), false);
    assert.equal(warningsOf(checkAll(deck({ design: { theme: 'night' } }, { design: { theme: 'studio' } }))).some((issue) => issue.ruleId === 'opf/slide-theme-dimensions'), false);
    assert.ok(warningsOf(checkAll(deck({ design: { dimensions: '4:3' }, catalogs }, { design: { theme: 'wide-a4' } }))).some((issue) => /deck's size is used/.test(issue.message)));
  });
});

describe('root audience accepts one inline Audience object', () => {
  test('a string, an object and an array validate; an object needs an id or a name', () => {
    valid(deck({ audience: 'executive' }));
    valid(deck({ audience: { id: 'executive', attentionBudgetMinutes: 20 } }));
    valid(deck({ audience: { name: 'Regional Sales Leaders', seniority: 'director' } }));
    valid(deck({ audience: [{ name: 'Regional Sales Leaders' }, 'board'] }));
    invalid(deck({ audience: { seniority: 'director' } }), '/audience');
    invalid(deck({ audience: 7 }), '/audience');
  });
  test('an object id is checked against the audiences catalog like an array entry', () => {
    const unknown = (audience) => warningsOf(checkAll(deck({ audience }))).filter((w) => w.ruleId === 'opf/unresolved-reference' && w.path.startsWith('/audience')).map((w) => w.path);
    assert.deepEqual(unknown({ id: 'no-such-audience' }), ['/audience/id']);
    assert.deepEqual(unknown([{ id: 'no-such-audience' }]), ['/audience/0/id']);
    assert.deepEqual(unknown({ id: 'executive' }), []);
    assert.deepEqual(unknown({ name: 'Custom' }), []);
  });
  test('embed embeds the record a single audience object names', () => {
    const embedded = embed(deck({ audience: { id: 'executive' } }), { catalogs: [gallery] });
    assert.ok(embedded.document.catalogs?.default?.audiences?.executive, JSON.stringify(embedded.added));
  });
});

describe('Asset.format is removed', () => {
  test('an asset object with format is rejected; mediaType says the same thing', () => {
    valid(deck({ assets: { data: { src: './data/revenue.csv', mediaType: 'text/csv' } } }));
    invalid(deck({ assets: { data: { src: './data/revenue.csv', format: 'csv' } } }), '/assets/data');
  });
});

describe('ChartDataSource is removed', () => {
  test('chart data is inline or a dataset; src, sheet and range are errors', () => {
    const chart = (data) => deck({ datasets: { r: { columns: ['Q', 'V'], rows: [['Q1', 1]] } } }, { chart: { type: 'column', data } });
    valid(chart({ columns: ['Q', 'V'], rows: [['Q1', 1]], datasource: { src: './revenue.csv' }, query: 'Summary!A1:B2' }));
    invalid(chart({ columns: ['Q', 'V'], rows: [['Q1', 1]], source: { src: './revenue.csv', sheet: 'Summary', range: 'A1:B2' } }), '/slides/0/chart/data/source');
    valid(chart({ dataset: 'r' }));
    invalid(chart({ src: 'asset:revenue' }), '/slides/0/chart/data');
    invalid(chart({ src: './revenue.csv', sheet: 'Summary', range: 'A1:B2', columns: ['Q', 'V'] }), '/slides/0/chart/data');
    invalid(chart({ columns: ['Q', 'V'], rows: [['Q1', 1]], src: './revenue.csv' }), '/slides/0/chart/data');
  });
  test('no chart-data-source-unresolved warning exists any more', () => {
    const document = deck({}, { chart: { type: 'column', data: { src: 'asset:revenue' } } });
    assert.equal(warningsOf(check(document)).some((issue) => issue.ruleId === 'opf/chart-data-source-unresolved'), false);
    assert.equal(checkAll(document).findings.some((entry) => entry.ruleId === 'opf/chart-data-source-unresolved'), false);
  });
});

describe('fonts are family-name strings', () => {
  test('heading, body, accent and code are strings; a Font object is rejected', () => {
    valid(deck({ design: { fontScheme: { id: 'aptos', heading: 'Inter', body: 'Inter', accent: 'Impact', code: 'JetBrains Mono' } } }));
    for (const role of ['heading', 'body', 'accent', 'code']) {
      invalid(deck({ design: { fontScheme: { id: 'aptos', [role]: { family: 'Inter', weight: 700 } } } }), `/design/fontScheme/${role}`);
    }
  });
  test('resolveFontFamilies reads family names only', () => {
    assert.deepEqual(resolveFontFamilies({ heading: 'Inter', body: 'Lora', code: 'JetBrains Mono', accent: 'Impact' }), { heading: 'Inter', body: 'Lora', code: 'JetBrains Mono', accent: 'Impact' });
    assert.equal(resolveFontFamilies({ code: { family: 'JetBrains Mono' } }).code, 'Roboto Mono');
    assert.equal(resolveFontFamilies({ heading: { family: 'Inter' }, body: 'Aptos' }).heading, 'Aptos');
  });
  test('the font-scheme record takes code as a string; the two monospace records carry it', () => {
    const base = { $schema: 'https://openpresentation.org/schema/opf-font-scheme/v1', id: 'team-mono', name: 'Team Mono', heading: 'Inter', body: 'Inter' };
    assert.equal(validateCatalogRecord('fontSchemes', { ...base, code: 'JetBrains Mono' }).valid, true);
    assert.equal(validateCatalogRecord('fontSchemes', { ...base, code: { family: 'JetBrains Mono' } }).valid, false);
    assert.deepEqual(fontSchemes.filter((record) => record.code !== undefined).map((record) => [record.id, record.code]).sort(), [['consolas', 'Consolas'], ['courier-new', 'Courier New']]);
  });
});

describe('FontScheme.app and scriptGroup', () => {
  test('app is powerpoint or google-slides, inline and in a record', () => {
    const base = { $schema: 'https://openpresentation.org/schema/opf-font-scheme/v1', id: 'x', name: 'X', heading: 'A', body: 'B' };
    for (const app of ['powerpoint', 'google-slides']) {
      valid(deck({ design: { fontScheme: { id: 'aptos', app } } }));
      assert.equal(validateCatalogRecord('fontSchemes', { ...base, app }).valid, true, app);
    }
    for (const app of ['PowerPoint', 'Google Slides', 'googleSlides', 'keynote']) {
      invalid(deck({ design: { fontScheme: { id: 'aptos', app } } }), '/design/fontScheme/app');
      assert.equal(validateCatalogRecord('fontSchemes', { ...base, app }).valid, false, app);
    }
  });
  test('every bundled font-scheme record uses the new app values and validates', () => {
    assert.equal(fontSchemes.length, 106);
    for (const record of fontSchemes) {
      if (record.app !== undefined) assert.ok(['powerpoint', 'google-slides'].includes(record.app), `${record.id}: ${record.app}`);
      const result = validateCatalogRecord('fontSchemes', record);
      assert.equal(result.valid, true, `${record.id}: ${JSON.stringify(errorsOf(result))}`);
    }
  });
  test('scriptGroup accepts latin, eastAsian and complexScript, and not the short names of 0.36', () => {
    const base = { $schema: 'https://openpresentation.org/schema/opf-font-scheme/v1', id: 'x', name: 'X', heading: 'A', body: 'B' };
    for (const scriptGroup of ['latin', 'eastAsian', 'complexScript']) {
      valid(deck({ design: { fontScheme: { id: 'aptos', scriptGroup } } }));
      assert.equal(validateCatalogRecord('fontSchemes', { ...base, scriptGroup }).valid, true, scriptGroup);
    }
    for (const scriptGroup of ['arabic', 'EA', 'east-asian', 'ea', 'cs']) invalid(deck({ design: { fontScheme: { id: 'aptos', scriptGroup } } }), '/design/fontScheme/scriptGroup');
  });
  test('core normalizes the long names to the slot names', () => {
    assert.deepEqual(['latin', 'ea', 'eastAsian', 'cs', 'complexScript', 'x', undefined].map(normalizeScriptGroup), ['latin', undefined, 'ea', undefined, 'cs', undefined, undefined]);
  });
});

describe('descriptions state what the engines do', () => {
  test('FontScheme.code names code blocks and inline code runs (FA-13), and the catalog source text says engines never fetch', async () => {
    const { schemas } = await import('../dist/schemas.js');
    const defs = schemas.presentation.$defs;
    assert.match(defs.FontScheme.properties.code.description, /code blocks/);
    assert.match(defs.FontScheme.properties.code.description, /inline code runs/);
    assert.match(schemas.fontScheme.properties.code.description, /inline code runs/);
    assert.match(defs.CatalogSource.description, /never fetch/);
    assert.match(defs.CatalogSource.description, /registers the catalog/);
    assert.equal(defs.CatalogEntry, undefined, "OPF 0.15 groups records by catalog (CatalogGroup), not by kind");
    assert.match(defs.Slide.properties.video.description, /placeholder/);
    // opf#1865: a web presenter plays a clip; every other output draws its preview.
    assert.match(defs.Slide.properties.video.description, /Where it is not played, engines draw its 'preview'/);
    assert.match(defs.ContentPayload.properties.video.description, /placeholder/);
    assert.match(defs.Watermark.description, /fixed frame/);
    assert.equal(defs.ChartDataSource, undefined);
    assert.equal(defs.Font, undefined);
  });
});
