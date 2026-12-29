// opf#1971: a font profile is checked as a whole, becomes the options of `loadFonts`, and `fontReport` says what a deck asked for and drew.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { FONT_PROFILE_FORMAT as format, fontProfileOptions, fontReport, readFontProfile } from '../dist/font-profile.js';
import { loadPreviewFonts } from '../dist/export-edge.js';
import { loadFonts } from '../dist/fonts-node.js';
import { toSvg } from '../dist/index.js';

const file = (name) => readFile(new URL(`../fonts/figtree/${name}`, import.meta.url));
const regular = await file('Figtree_400Regular.ttf'), bold = await file('Figtree_700Bold.ttf');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const store = { 'fonts/a.ttf': regular, 'fonts/b.ttf': bold };
const read = async (name) => store[name] ?? null;
const profile = {
  format, name: 'Acme brand',
  faces: [{ file: 'fonts/a.ttf', family: 'Acme Sans', sha256: sha256(regular) }, { file: 'fonts/b.ttf', family: 'Acme Sans', weight: 700, license: 'Licensed to Acme' }],
  aliases: { 'Old Acme': 'Acme Sans', 'Client Serif': 'Tinos' },
};
const problems = (source) => { try { readFontProfile(source); return []; } catch (error) { assert.equal(error.code, 'invalid-font-profile'); return error.details.problems.map(({ path }) => path); } };

describe('a font profile', () => {
  it('is read from JSON with its defaults filled in', () => {
    const checked = readFontProfile(JSON.stringify(profile));
    assert.equal(checked.substitutionPolicy, 'visual');
    assert.deepEqual(checked.faces.map(({ weight, italic }) => [weight, italic]), [[400, false], [700, false]]);
    assert.ok(Object.isFrozen(checked) && Object.isFrozen(checked.faces) && Object.isFrozen(checked.aliases));
    assert.deepEqual(readFontProfile({ format }), { format, faces: [], aliases: {}, substitutionPolicy: 'visual' });
  });

  it('reports every problem at once, each with where it is', () => {
    assert.deepEqual(problems('{'), ['']);
    assert.deepEqual(problems([]), ['']);
    assert.deepEqual(problems({ format: 'opf-font-profile/v2', font: 1, name: '', faces: [{ file: 'a.woff2', family: 'A' }, { file: 'b.ttf', family: 'B', weight: 0, bold: true }], substitutionPolicy: 'any' }),
      ['/font', '/format', '/name', '/faces/0/file', '/faces/1/bold', '/faces/1/weight', '/substitutionPolicy']);
  });

  it('names files in its own folder only', () => {
    for (const name of ['../a.ttf', '/etc/a.ttf', 'C:/a.ttf', 'https://example.com/a.ttf', 'x/../../a.ttf', 'x\\a.ttf', '']) assert.deepEqual(problems({ format, faces: [{ file: name, family: 'A' }] }), ['/faces/0/file'], name);
  });

  it('refuses rules that contradict each other or lead nowhere', () => {
    const faces = [{ file: 'a.ttf', family: 'Acme Sans' }];
    assert.deepEqual(problems({ format, faces: [...faces, { file: 'b.ttf', family: 'acme sans' }] }), ['/faces/1']);
    assert.deepEqual(problems({ format, faces, aliases: { 'Acme Sans': 'Roboto', One: 'Two', Two: 'Roboto', 'A/B': 'Nowhere' } }), ['/aliases/Acme Sans', '/aliases/One', '/aliases/A~1B']);
    assert.deepEqual(problems({ format, fallbackFamily: 'Nowhere' }), ['/fallbackFamily']);
  });

  it('gives loadFonts its options, each file read and verified', async () => {
    const options = await fontProfileOptions(profile, { read });
    assert.deepEqual(options.faces.map(({ family, weight, data }) => [family, weight, data.length]), [['Acme Sans', 400, regular.length], ['Acme Sans', 700, bold.length]]);
    assert.deepEqual(options.aliases, profile.aliases);
    await assert.rejects(fontProfileOptions(profile, { read: async () => null }), (error) => error.code === 'font-resource-unavailable' && /fonts\/a\.ttf/.test(error.message));
    await assert.rejects(fontProfileOptions(profile, { read: async () => bold }), { code: 'font-hash-mismatch' });
  });
});

describe('the font report', () => {
  const deck = {
    design: { fontScheme: { heading: 'Acme Sans', body: 'Old Acme', code: 'Consolas' } },
    slides: [{ title: 'Quarterly review', text: 'Prepared with our brand font.' }, { title: [{ text: 'Aptos', fontFamily: 'Aptos' }], text: [{ text: 'In ' }, { text: 'Arial', fontFamily: 'Arial' }] }],
  };

  it('says per font what was chosen, what was drawn, why and where', async () => {
    const options = await fontProfileOptions(profile, { read });
    const fonts = await loadFonts({ pack: 'office', ...options, presentation: deck });
    const rows = fontReport(deck, { fonts, aliases: options.aliases });
    const row = (chosen) => rows.filter((entry) => entry.chosen === chosen).map(({ drawn, how, slides }) => [drawn, how, slides]);
    assert.deepEqual(row('Acme Sans'), [['Acme Sans', 'own', [1]]]);
    assert.deepEqual(row('Old Acme'), [['Acme Sans', 'alias', [1, 2]]]);
    assert.deepEqual(row('Aptos'), [['Intos', 'replacement', [2]]]);
    assert.deepEqual(row('Arial'), [['Arimo', 'replacement', [2]]]);
    assert.equal(rows.find((entry) => entry.chosen === 'Arial').compatibility, 'metric');
    assert.equal(rows.some((entry) => entry.chosen === 'Consolas'), false, 'a role no text uses is not reported');
    assert.match(toSvg(deck, 1, { fonts }), /font-family="[^"]*Acme Sans/);
  });

  it('says the same where the fonts are served, not installed', async () => {
    const options = await fontProfileOptions(profile, { read });
    const roots = { 'lazy/': new URL('../', import.meta.url), 'base/roboto/': new URL('../node_modules/@expo-google-fonts/roboto/', import.meta.url) };
    const served = async (url) => {
      const file = String(url).replace('https://fonts.test/', ''), prefix = Object.keys(roots).find((name) => file.startsWith(name));
      return prefix ? new Response(await readFile(new URL(file.slice(prefix.length), roots[prefix]))) : new Response(null, { status: 404 });
    };
    const branded = { ...deck, slides: deck.slides.slice(0, 1) };
    const fonts = await loadPreviewFonts('https://fonts.test/', { fetch: served, registryOptions: options });
    await fonts.ensure(branded);
    assert.deepEqual(fontReport(branded, { fonts, aliases: options.aliases }).map(({ chosen, drawn, how }) => [chosen, drawn, how]), [['Acme Sans', 'Acme Sans', 'own'], ['Old Acme', 'Acme Sans', 'alias']]);
  });

  it('keeps two apps with the same family name apart', async () => {
    const other = { ...profile, faces: [{ file: 'fonts/b.ttf', family: 'Acme Sans' }], aliases: { 'Old Acme': 'Roboto' } };
    const one = await fontProfileOptions(profile, { read }), two = await fontProfileOptions(other, { read });
    const [first, second] = await Promise.all([one, two].map((options) => loadFonts({ pack: 'office', ...options, presentation: deck })));
    const drawnFor = (fonts, options) => fontReport(deck, { fonts, aliases: options.aliases }).find((entry) => entry.chosen === 'Old Acme').drawn;
    assert.equal(drawnFor(first, one), 'Acme Sans');
    assert.equal(drawnFor(second, two), 'Roboto');
    const width = (fonts) => fonts.textMeasurement.measure('Quarterly review', 40, { fontFamily: 'Acme Sans', fontWeight: 400 });
    assert.notEqual(width(first), width(second));
  });
});
