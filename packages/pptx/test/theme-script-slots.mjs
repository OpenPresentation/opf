import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {unzipSync} from 'fflate';
import {gallery as defaultCatalog} from '@openpresentation/gallery';
import {LANGUAGES, resolveScriptFonts} from '@openpresentation/opf/composition';
// DD-13: the generated gallery decks in their frozen 0.37 form (packages/integration/fixtures/corpus-0.37).
import { regressionExamples as examples } from '../../integration/fixtures/corpus-0.37/index.mjs';
import {resolvePresentation} from '@openpresentation/opf-render';
import {fromPptx, toPptx, inventoryTypefaces} from '../dist/index.js';

// FF-49 / FF-50 (font-fidelity-everywhere). The presentation theme's major and minor `a:ea` / `a:cs` typefaces follow
// Office's convention and the owner font policy (the PPTX names what the author selected and nothing else):
// - a slot is written only when a script font is actually selected for it (an explicit `eastAsian`/`complexScript`
//   on the design font scheme, the scheme's own script family, or the language's script font, Model C);
// - complex-script slots with nothing selected stay empty, as in Office's own themes (FF-05: the ea slot is never empty, it repeats
//   the latin family, because PowerPoint lists an empty ea as an empty-name font through every paragraph end mark);
// - the language never changes the theme's latin fonts.
// The preview resolves the same slots (opf-render's per-slide script profile): equal to the theme where the theme
// names a family, and the latin family where the theme is empty. Export is deterministic; re-import keeps the
// scheme and language.

const slide = text => ({title: text, text});
const deck = (fontScheme, language, extra = {}) => ({name: 'Theme slots', ...(language === undefined ? {} : {language}), ...(fontScheme === undefined ? {} : {design: {fontScheme}}), ...extra, slides: [slide('Heading'), {title: 'Second', list: ['One', 'Two']}]});

// OPF 0.15: the font schemes come from the gallery snapshot, which the host registers for every engine (export, preview,
// import and core's resolver); languages are BCP-47 tags in core's language vocabulary.
const catalogs = [defaultCatalog];
const fontSchemeRecords = Object.entries(defaultCatalog.fontSchemes).map(([id, record]) => ({id, ...record}));
const exported = async (presentation, options = {}) => {
  const diagnostics = [];
  const bytes = await toPptx(structuredClone(presentation), {catalogs, ...options, onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
  return {bytes, diagnostics, inventory: inventoryTypefaces(bytes)};
};
// The presentation package's own theme (prefix ''), slots as {latin, ea, cs}.
const theme = inventory => ({major: inventory.themes[''].major, minor: inventory.themes[''].minor});
const previewProfile = presentation => resolvePresentation(structuredClone(presentation), {catalogs}).slides[0].scriptFonts.profile;
const SLOTS = [['ea', 'eastAsian'], ['cs', 'complexScript']];
// What the resolver says was actually selected for each slot: its family, or '' when nothing was.
const supplied = (resolved, role, key) => resolved.sources[key] === 'latin' ? '' : resolved[role][key];

const fontSchemeIds = fontSchemeRecords.map(record => record.id);
assert.ok(fontSchemeIds.length >= 89, 'the gallery snapshot has the 89 upstream font schemes');

// 1. Every font scheme in the default language selects no script font: ea and cs stay empty (as Office's themes),
// latin is the scheme's family, and the preview's ea/cs slots repeat latin.
for (const record of fontSchemeRecords) {
  const {inventory, diagnostics} = await exported(deck(record.id));
  const {major, minor} = theme(inventory);
  assert.deepEqual({major, minor}, {major: {latin: record.heading, ea: record.heading, cs: ''}, minor: {latin: record.body, ea: record.body, cs: ''}}, `${record.id}: theme names latin, and ea repeats it`);
  assert.deepEqual(diagnostics.filter(diagnostic => /script|language/.test(diagnostic.code)), [], `${record.id}: no script diagnostics`);
  const profile = previewProfile(deck(record.id));
  assert.deepEqual([profile.heading.latin, profile.heading.eastAsian, profile.heading.complexScript], [record.heading, record.heading, record.heading], `${record.id}: preview heading slots`);
  assert.deepEqual([profile.body.latin, profile.body.eastAsian, profile.body.complexScript], [record.body, record.body, record.body], `${record.id}: preview body slots`);
}

// 2. Schemes x languages: Latin-only, CJK, Arabic, Hebrew, Indic, Thai and the Latin-slot scripts that keep their font in the
// per-script entry. A slot is written only when supplied; the language never changes latin.
const languages = [
  ['en-US', 'latin'], ['fr', 'latin'], ['ru', 'latin'], ['el', 'latin'],
  ['hy', 'latin'], ['ka', 'latin'], ['am', 'latin'],
  ['ja', 'eastAsian'], ['zh-Hans', 'eastAsian'], ['zh-Hant', 'eastAsian'], ['ko', 'eastAsian'],
  ['ar', 'complexScript'], ['he', 'complexScript'], ['fa', 'complexScript'], ['ur', 'complexScript'],
  ['hi', 'complexScript'], ['bn', 'complexScript'], ['ta', 'complexScript'], ['th', 'complexScript'], ['km', 'complexScript'],
];
const schemes = ['aptos', 'calibri', 'georgia', 'meiryo', 'arabic-typesetting', 'mangal'];
let writtenSlots = 0, emptySlots = 0;
for (const scheme of schemes) {
  const record = fontSchemeRecords.find(entry => entry.id === scheme);
  for (const [language, role] of languages) {
    const presentation = deck(scheme, language);
    const label = `${scheme} + ${language}`;
    const resolved = resolveScriptFonts(presentation, {catalogs});
    assert.equal(resolved.scriptRole, role, `${label}: script role`);
    const {inventory, diagnostics, bytes} = await exported(presentation);
    const {major, minor} = theme(inventory);
    assert.deepEqual([major.latin, minor.latin], [record.heading, record.body], `${label}: latin stays the scheme (Model C)`);
    const profile = previewProfile(presentation);
    const languageFont = LANGUAGES.find(entry => entry.tag === language)?.fonts.powerpoint;
    const selected = new Set([record.heading, record.body, languageFont?.heading, languageFont?.body]);
    for (const [element, key] of SLOTS) {
      for (const [name, slots, roleKey, latinFamily] of [['major', major, 'heading', record.heading], ['minor', minor, 'body', record.body]]) {
        const want = supplied(resolved, roleKey, key);
        // FF-05: ea is never empty (PowerPoint lists an empty slot as an empty-name font); it repeats the latin family. cs stays empty.
        const expectedFace = want || (element === 'ea' ? latinFamily : '');
        assert.equal(slots[element], expectedFace, `${label}: ${name} ${element} is ${want ? 'the selected script font' : element === 'ea' ? 'the latin family (nothing selected)' : 'empty (nothing selected)'}`);
        if (want) {
          assert.ok(selected.has(want), `${label}: ${name} ${element} "${want}" is a selected family`);
          writtenSlots += 1;
        } else emptySlots += 1;
        // Preview and export agree: equal where the theme names a family, latin where it is empty.
        assert.equal(profile[roleKey][key], want || latinFamily, `${label}: preview ${roleKey} ${key}`);
      }
    }
    // The slot the language's script uses names the language's script font, and only that slot.
    if (role === 'latin') assert.deepEqual([major.ea, major.cs, minor.ea, minor.cs], [record.heading, '', record.body, ''], `${label}: Latin-slot language writes the latin family in ea and no cs`);
    else {
      const own = role === 'eastAsian' ? 'ea' : 'cs', other = own === 'ea' ? 'cs' : 'ea';
      assert.ok(major[own] && minor[own], `${label}: the language's ${own} is written`);
      assert.deepEqual([major[other], minor[other]], other === 'ea' ? [record.heading, record.body] : ['', ''], `${label}: the other slot is ${other === 'ea' ? 'the latin family' : 'empty'}`);
    }
    assert.equal(profile.lang, resolved.lang, `${label}: preview lang`);
    assert.equal(profile.rtl, resolved.rtl, `${label}: preview direction`);
    assert.deepEqual((await exported(presentation)).bytes, bytes, `${label}: deterministic`);
    const imported = [];
    const restored = await fromPptx(bytes, {catalogs, onDiagnostic: diagnostic => imported.push(diagnostic.code)});
    assert.equal(restored.language, language, `${label}: language re-imports`);
    assert.equal(restored.design?.fontScheme, scheme, `${label}: font scheme re-imports`);
    assert.deepEqual(imported.filter(code => /script-font|language|rtl/.test(code)), [], `${label}: import diagnostics`);
    assert.deepEqual(diagnostics.filter(diagnostic => /script|language/.test(diagnostic.code)), [], `${label}: export diagnostics`);
  }
}
assert.ok(writtenSlots > 0 && emptySlots > 0);

// 3. Re-import then export again reproduces the same theme slots (FF-32 provenance restores the scheme and language).
for (const [scheme, language] of [['meiryo', 'ja'], ['calibri', 'en-US'], ['aptos', 'ar'], ['mangal', 'hi'], ['georgia', 'he']]) {
  const {bytes, inventory} = await exported(deck(scheme, language));
  const again = await exported(await fromPptx(bytes, {catalogs}));
  assert.deepEqual(theme(again.inventory), theme(inventory), `${scheme} + ${language}: re-import exports the same theme slots`);
}

// 4. Embedded (gallery legacy) records select nothing; an explicit script slot on the design scheme is written.
{
  const record = {name: 'Legacy face', app: 'powerpoint', scriptGroup: 'latin', languages: [], heading: 'Legacy Head', body: 'Legacy Body', type: 'sans-serif'};
  const {inventory} = await exported(deck('legacy-face', undefined, {catalogs: {custom: {fontSchemes: {'legacy-face': record}}}}));
  assert.deepEqual(theme(inventory), {major: {latin: 'Legacy Head', ea: 'Legacy Head', cs: ''}, minor: {latin: 'Legacy Body', ea: 'Legacy Body', cs: ''}});
  const explicit = {id: 'aptos', eastAsian: {heading: 'Noto Sans JP', body: 'Noto Sans JP'}, complexScript: {heading: 'Noto Naskh Arabic', body: 'Noto Naskh Arabic'}};
  const slots = theme((await exported(deck(explicit, 'en-US'))).inventory);
  assert.deepEqual([slots.major.ea, slots.major.cs, slots.minor.ea, slots.minor.cs], ['Noto Sans JP', 'Noto Naskh Arabic', 'Noto Sans JP', 'Noto Naskh Arabic']);
  const only = theme((await exported(deck({id: 'aptos', eastAsian: {heading: 'Noto Sans JP', body: 'Noto Sans JP'}}, 'en-US'))).inventory);
  assert.deepEqual([only.major.cs, only.minor.cs], ['', ''], 'only the selected slot is written');
}

// 5. Run-level slots (FF-05): a run names only its latin face, as PowerPoint writes it; an explicit ea/cs typeface makes
// PowerPoint list an empty-name font, so the East Asian and complex-script faces come from the theme slots.
{
  const {bytes} = await exported(deck('calibri'));
  const slideXml = new TextDecoder().decode(unzipSync(bytes)['ppt/slides/slide1.xml']);
  // RR-105 (opf#1293): a run in its theme's family names it through the theme reference (+mj-lt, +mn-lt).
  assert.ok([...slideXml.matchAll(/<a:latin typeface="([^"]+)"/g)].length > 0, 'runs name their latin face');
  assert.doesNotMatch(slideXml, /<a:(?:ea|cs)\s+typeface="[^+"]/, 'runs name no explicit ea/cs typeface');
}

// 6. The example corpus: a theme slot is written exactly where the deck selected a script font, and never with an open replacement.
const image = new Uint8Array(await readFile(new URL('./fixtures/images/wide.png', import.meta.url)));
const families = new Set(fontSchemeRecords.flatMap(record => [record.heading, record.body]));
let corpus = 0, corpusWritten = 0;
for (const {file, deck: example} of examples) {
  const resolved = resolveScriptFonts(example, {catalogs});
  const {major, minor} = theme((await exported(example, {imageResolver: async () => image})).inventory);
  for (const [element, key] of SLOTS) {
    // ea names a font in every deck (FF-05): the selected script font, a font for East Asian text in the deck, else the latin family.
    const eastAsianText = element === 'ea' && /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(JSON.stringify(example.slides));
    for (const [slots, role] of [[major, 'heading'], [minor, 'body']]) {
      const want = supplied(resolved, role, key);
      if (want || element === 'cs') assert.equal(slots[element], want, `${file}: ${role} ${element}`);
      else if (eastAsianText) assert.ok(slots.ea, `${file}: ${role} ea names a font for the East Asian text`);
      else assert.equal(slots.ea, slots.latin, `${file}: ${role} ea repeats latin`);
    }
    for (const face of [major[element], minor[element]]) if (face && (element === 'cs' || face !== major.latin && face !== minor.latin)) { corpusWritten += 1; assert.ok(families.has(face) || face === example.design?.fontScheme?.[key]?.major || face === example.design?.fontScheme?.[key]?.minor, `${file}: ${face} is selected`); }
  }
  corpus += 1;
}

console.log(JSON.stringify({test: 'theme-script-slots', passed: true, fontSchemes: fontSchemeIds.length, combinations: schemes.length * languages.length, corpusDecks: corpus, corpusWrittenSlots: corpusWritten}));
