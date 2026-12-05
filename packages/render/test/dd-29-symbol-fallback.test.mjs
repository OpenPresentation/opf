// DD-29: a symbol the run's face lacks (U+2713 in Figtree, U+2192 in Roboto, U+2714 in Intos) draws from a loaded open face that
// has it, as a script character already does: measurement, SVG, PNG and PDF agree on that face, and the demand loaders (scripts:
// 'auto', fonts.ensure, the browser's pending scripts) ask for the symbol faces a deck's text needs. opf#1636: a list's bullet
// character takes the face the engines pick for it. The base pack holds the engine default font scheme's bundled faces.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINE_DEFAULT_FONT_SCHEME } from '@openpresentation/opf/composition';
import { BUNDLED_FONT_MANIFEST, autoScriptSelection, loadFonts } from '../dist/fonts-node.js';
import { BULLET_FONT_FAMILY, createScriptFonts, detectScripts } from '../dist/fonts.js';
import { packPackages } from '../dist/font-demand.js';
import { toPdf } from '../dist/pdf.js';
import { toPng } from '../dist/png.js';
import { toSvg } from '../dist/svg.js';

// The characters the DD-07b probe found missing from Figtree, Roboto, Lato or Intos (the Aptos preview face).
const SYMBOLS = [...'→←↑↓↔⇒≈∞√∑∆✓✔✗★☆●○■□▲►◆♦'];
const FAMILIES = ['Figtree', 'Roboto', 'Lato', 'Aptos'];
const SYMBOL_FACES = ['Noto Sans Symbols 2', 'Noto Sans Symbols', 'Noto Sans Math'];
const office = { pack: 'office', substitutionPolicy: 'visual' };
const deckIn = (family, body, title = 'Status ✓') => ({ name: 'Symbols', design: { fontScheme: { major: family, minor: family } }, slides: [{ title, text: body }] });
const families = svg => [...svg.matchAll(/font-family="([^"]*)"/g)].map(match => match[1].split(',')[0].replace(/'/g, '').trim());

test('every measured symbol renders in Figtree, Roboto, Lato and Aptos with the office pack and scripts: auto', async () => {
  for (const family of FAMILIES) {
    const lines = SYMBOLS.map(symbol => `${symbol} Done`);
    const deck = deckIn(family, [...lines, { text: SYMBOLS.join(' '), bold: true }, { text: SYMBOLS.join(' '), italic: true }]);
    const fonts = await loadFonts({ ...office, scripts: 'auto', presentation: deck });
    const svg = toSvg(deck, 1, { fonts });
    const drawn = new Set(families(svg));
    assert.ok([...drawn].some(name => SYMBOL_FACES.includes(name)), `${family}: a symbol face draws what ${family} lacks`);
    // Each symbol is drawn by a face that has it: the measurement of the drawn run in that face never throws.
    for (const symbol of SYMBOLS) assert.ok(svg.includes(symbol), `${family}: ${symbol} is drawn`);
  }
});

test('a plain handle draws the symbols after fonts.ensure, and PNG and PDF draw them too', async () => {
  const deck = deckIn('Figtree', ['✓ Done ≈ 40%', '↔ ★ ■ ✔ ✗']);
  const fonts = await loadFonts(office);
  const before = (() => { try { toSvg(deck, 1, { fonts }); return undefined; } catch (error) { return error; } })();
  assert.equal(before?.code, 'missing-glyph', 'without the symbol faces the preview refuses the deck');
  assert.deepEqual(before.details.scripts, ['Zsym']);
  assert.match(before.message, /open symbol faces.*scripts: \['Zsym'\]/);
  const ensured = await fonts.ensure(deck);
  assert.ok(ensured.scripts.includes('@expo-google-fonts/noto-sans-symbols-2'), 'ensure loads the symbol faces the text needs');
  const svg = toSvg(deck, 1, { fonts });
  assert.ok(families(svg).includes('Noto Sans Symbols 2'));
  const png = await toPng(deck, 1, { fonts });
  assert.ok(png.byteLength > 1000);
  const pdf = await toPdf(deck, { fonts });
  assert.ok(new TextDecoder('latin1').decode(pdf).includes('NotoSansSymbols2'), 'the PDF embeds the face the SVG names');
});

test('widths come from the face that draws the symbol', async () => {
  const fonts = await loadFonts({ ...office, scripts: ['Zsym'] });
  const scripts = createScriptFonts({}, fonts.textMeasurement);
  const style = { fontFamily: 'Figtree', fontWeight: 400 };
  const runs = scripts.plan('✓', style);
  assert.equal(runs.length, 1);
  assert.notEqual(runs[0].family, 'Figtree');
  assert.ok(SYMBOL_FACES.includes(runs[0].family), runs[0].family);
  assert.equal(scripts.textMeasurement.measure('✓', 30, style), fonts.textMeasurement.measure('✓', 30, { ...style, fontFamily: runs[0].family }));
  // A symbol the run's face has stays in that face: Figtree has its own arrows.
  assert.deepEqual(scripts.plan('→', style).map(run => run.own), [true]);
});

test('the analysis asks for the symbol faces (Zsym) for symbols, not for plain text or emoji', () => {
  assert.deepEqual(detectScripts('✓ Done', {}), ['Zsym']);
  assert.deepEqual(detectScripts('Revenue ≈ 40% → 50%', {}), ['Zsym']);
  assert.deepEqual(detectScripts('Plain text • – “quoted”', {}), []);
  assert.deepEqual(detectScripts('Launch \u{1F680}', {}), ['Zsye']);
  assert.ok(autoScriptSelection(deckIn('Figtree', '★ Rated', 'Status')).scripts.includes('Zsym'));
  assert.ok(!autoScriptSelection(deckIn('Figtree', 'Rated', 'Status')).scripts.includes('Zsym'));
});

test('demand loading prepares only the symbol faces a deck draws', async () => {
  // Intos (the Aptos preview face) has U+2713 and U+2248: nothing more is loaded.
  const covered = deckIn('Aptos', '✓ Done ≈ 40%');
  const fonts = await loadFonts({ ...office, scripts: 'auto', presentation: covered });
  assert.ok(!fonts.registry.describeFaces().some(face => SYMBOL_FACES.includes(face.family)));
  // Intos lacks U+2714: the chain is probed in order (Noto Sans, Noto Sans Math) up to the face that has it; the last symbol face is not loaded.
  const heavy = deckIn('Aptos', '✔ Done', 'Status');
  const more = await loadFonts({ ...office, scripts: 'auto', presentation: heavy });
  const symbolFaces = more.registry.describeFaces().filter(face => SYMBOL_FACES.includes(face.family)).map(face => face.family);
  assert.deepEqual([...new Set(symbolFaces)], ['Noto Sans Math', 'Noto Sans Symbols 2']);
  assert.ok(toSvg(heavy, 1, { fonts: more }).includes("'Noto Sans Symbols 2'"));
});

test('opf#1636: a bullet its face lacks is drawn in Arial (Arimo), else along the glyph fallback chain', async () => {
  assert.equal(BULLET_FONT_FAMILY, 'Arial');
  const fonts = await loadFonts({ ...office, scripts: ['Zsym'] });
  const scripts = createScriptFonts({}, fonts.textMeasurement);
  const style = { fontFamily: 'Figtree', fontWeight: 400 };
  assert.equal(scripts.bulletFace('•', style), undefined, 'a bullet the face has stays in it');
  assert.deepEqual(scripts.bulletFace('■', style), { family: 'Arial', drawn: 'Arimo' });
  // Arimo has no check mark: the glyph fallback chain gives Noto Sans Math, which has 22 of the 24 measured symbols.
  assert.deepEqual(scripts.bulletFace('✓', style), { family: 'Noto Sans Math', drawn: 'Noto Sans Math' });
  assert.deepEqual(scripts.bulletFace('✔', style), { family: 'Noto Sans Symbols 2', drawn: 'Noto Sans Symbols 2' });
  assert.equal(scripts.textMeasurement.bulletFace, scripts.bulletFace, 'the measurement carries it for an exporter');
  // A list marker in a body face that lacks it (Noto Sans Math has no en dash, the second level's marker) draws in Arimo.
  const deck = { name: 'Bullets', design: { fontScheme: { major: 'Noto Sans Math', minor: 'Noto Sans Math' } }, slides: [{ title: 'List', items: ['One', { text: 'Nested', level: 1 }] }] };
  const handle = await loadFonts({ ...office, scripts: 'auto', presentation: deck });
  const markers = [...toSvg(deck, 1, { fonts: handle }).matchAll(/<text([^>]*)>([^<]*)</g)].filter(match => match[1].includes('aria-hidden="true"')).map(match => [match[2], /font-family="([^",]*)/.exec(match[1])[1]]);
  assert.deepEqual(markers, [['•', 'Noto Sans Math'], ['–', 'Arimo']]);
});

test('the base pack holds the bundled faces of the engine default font scheme', async () => {
  const wanted = new Set([ENGINE_DEFAULT_FONT_SCHEME.major, ENGINE_DEFAULT_FONT_SCHEME.minor].map(name => name.toLowerCase()));
  const bundled = BUNDLED_FONT_MANIFEST.packages.filter(pkg => pkg.vendored && pkg.pack === 'open' && pkg.faces.some(face => wanted.has(face.family.toLowerCase())));
  assert.deepEqual(packPackages('base').map(pkg => pkg.name), [...BUNDLED_FONT_MANIFEST.packages.filter(pkg => pkg.pack === 'base'), ...bundled].map(pkg => pkg.name));
  const base = await loadFonts({ pack: 'base', substitutionPolicy: 'visual' });
  const held = new Set(base.registry.describeFaces().map(face => face.family));
  for (const pkg of bundled) for (const face of pkg.faces) assert.ok(held.has(face.family), face.family);
  // A deck that names no font scheme renders with the base pack; when the default's faces are bundled, under every policy and exactly.
  const plain = { name: 'Plain', slides: [{ title: 'Quarterly review', text: ['One ≈ two'] }] };
  for (const policy of bundled.length ? ['none', 'metric', 'visual'] : ['visual']) {
    const fonts = await loadFonts({ pack: 'base', substitutionPolicy: policy, scripts: 'auto', presentation: plain });
    const svg = toSvg(plain, 1, { fonts });
    if (bundled.length) assert.ok(families(svg).includes(ENGINE_DEFAULT_FONT_SCHEME.minor), `${policy}: the default's own face draws`);
  }
  // The office pack loads such a face once, through the open pack, also without the base pack's Roboto.
  for (const options of [office, { ...office, includeOpenFonts: false }]) {
    const fonts = await loadFonts(options);
    const faces = fonts.registry.describeFaces().map(face => `${face.family}:${face.weight}:${face.italic}`);
    assert.equal(new Set(faces).size, faces.length);
  }
});

test('the browser loader asks for the symbol faces and draws the symbols with them', async () => {
  const { loadFonts: loadBrowserFonts } = await import('../dist/fonts-browser.js');
  const { readFile } = await import('node:fs/promises');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  class Face { constructor(family, bytes, descriptors) { this.family = family; this.bytes = bytes; this.descriptors = descriptors; } async load() { return this; } }
  const document = { fonts: Object.assign(new Set(), { ready: Promise.resolve() }), defaultView: { FontFace: Face } };
  const base = (await loadFonts({ pack: 'base' })).registry.selectEmbeddedFonts(face => !face.scripts)
    .filter(face => face.family === 'Roboto' && face.weight === 400 && !face.italic)
    .map(face => ({ ...face, data: Uint8Array.from(Buffer.from(face.dataUrl.split(',')[1], 'base64')) }));
  const prefix = 'https://fonts.test/pack/';
  const fetch = async url => {
    if (!url.startsWith(prefix)) return { ok: false, status: 404 };
    const bytes = await readFile(path.join(root, 'node_modules/@expo-google-fonts', url.slice(prefix.length)));
    return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  };
  const deck = deckIn('Roboto', ['→ ✓ ★ ■ ✔ ♦'], 'Status');
  const fonts = await loadBrowserFonts({ faces: base, document, fetch, substitutionPolicy: 'visual', fallbackFamily: 'Roboto', scriptBaseUrl: prefix });
  const { registry } = fonts;
  const pending = registry.pendingScripts(deck).map(name => name.replace('@expo-google-fonts/', ''));
  for (const name of ['noto-sans-math', 'noto-sans-symbols-2']) assert.ok(pending.includes(name), `${name} is pending`);
  await registry.ensureScripts(deck);
  assert.deepEqual(registry.pendingScripts(deck), []);
  const drawn = new Set(families(toSvg(deck, 1, { fonts })));
  assert.ok([...drawn].some(name => SYMBOL_FACES.includes(name)), [...drawn].join(', '));
});
