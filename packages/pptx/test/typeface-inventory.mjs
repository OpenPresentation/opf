import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {XMLValidator} from 'fast-xml-parser';
import {resolveSlideContext} from '@openpresentation/opf';
import {gallery as defaultCatalog} from '@openpresentation/gallery';
// DD-13: the generated gallery decks in their frozen 0.37 form (packages/integration/fixtures/corpus-0.37).
import { regressionExamples as examples } from '../../integration/fixtures/corpus-0.37/index.mjs';
import {resolveFontFamilies, resolveScriptFonts} from '@openpresentation/opf/composition';
import {writeWorkbookFonts} from '../src/package-fonts.js';
import {toPptx as exportPptx, checkTypefaces, inventoryTypefaces, THEME_SCRIPT_SUPPLEMENTS} from '../src/index.js';
import {APTOS_FONT_SCHEME} from './helpers/former-default.mjs';

// OPF 0.15 (FA-23): the gallery records these checks name come from the snapshot, which a host registers explicitly
// (`catalogs: [defaultCatalog]`); `records` lists them with their keys as ids.
const records = Object.fromEntries(Object.entries(defaultCatalog).filter(([, map]) => map && typeof map === 'object').map(([kind, map]) => [kind, Object.entries(map).map(([id, record]) => ({id, ...record}))]));
const toPptx = (presentation, options = {}) => exportPptx(presentation, {catalogs: [defaultCatalog], ...options});

// FF-08 (font-fidelity-everywhere): the exported package names only the fonts
// the document chose. checkTypefaces walks every XML part, including the
// embedded chart workbooks, and allows chosen fonts, theme references that
// resolve to them, empty theme ea/cs slots (FF-05) and the documented theme
// script supplements.

const vendor = await readFile(new URL('../vendor/pptxgenjs/pptxgen.es.js', import.meta.url), 'utf8');
const count = (source, needle) => source.split(needle).length - 1;
// Vendor-shape guards: these are the hard-coded defaults the export rewrites.
// A vendor update that changes them must revisit src/package-fonts.js.
// pptxgenjs-plus 4.3.4 shapes (PptxGenJS 4.0.1 had 5 data-label fallbacks; 7 here, the chartex one included and a latin/cs-only legend).
assert.equal(count(vendor, "encodeXmlEntities(opts.dataLabelFontFace) || 'Arial'"), 7, 'chart data-label Arial fallbacks');
assert.equal(count(vendor, '<a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:latin typeface="${encodeXmlEntities(opts.dataLabelFontFace) || \'Arial\'}"/>'), 1, 'pie data-label Arial');
assert.equal(count(vendor, '<a:ea    typeface="\' + encodeXmlEntities(rel.opts.legendFontFace)'), 1, 'legend writes latin/ea/cs');
assert.match(vendor, /<vt:lpstr>Arial<\/vt:lpstr>\s*<vt:lpstr>Calibri<\/vt:lpstr>/, 'app.xml fixed fonts');
assert.match(vendor, /<name val="Geneva"\/>/, 'workbook styles font');
assert.match(vendor, /<a:latin typeface="Calibri Light" panose="020F0302020204030204"\/>/, 'workbook theme font');

const parts = bytes => unzipSync(new Uint8Array(bytes));
const text = (entries, name) => strFromU8(entries[name]);
const names = (entries, pattern) => Object.keys(entries).filter(name => pattern.test(name)).sort();
const repack = (bytes, edit) => { const entries = parts(bytes); edit(entries); return zipSync(entries, {level: 0}); };
const replacePart = (entries, name, from, to) => {
  const before = text(entries, name), after = before.replace(from, to);
  assert.notEqual(after, before, `mutation did not apply to ${name}`);
  entries[name] = strToU8(after);
};
const reasons = result => result.violations.map(violation => violation.reason);
const fontsUsed = entries => {
  const xml = text(entries, 'docProps/app.xml');
  const pairs = [...xml.match(/<HeadingPairs>[\s\S]*<\/HeadingPairs>/)[0].matchAll(/<vt:(?:lpstr|i4)>([^<]*)</g)].map(match => match[1]);
  const titles = [...xml.match(/<TitlesOfParts>[\s\S]*<\/TitlesOfParts>/)[0].matchAll(/<vt:lpstr>([^<]*)</g)].map(match => match[1]);
  assert.equal(pairs[0], 'Fonts Used');
  return titles.slice(0, Number(pairs[1]));
};

// The documented supplements are exactly the vendored theme's script list.
const plain = parts(await toPptx({slides: [{title: 'Plain', text: 'Body'}]}, {strictAssets: true}));
const theme = text(plain, 'ppt/theme/theme1.xml');
for (const role of ['major', 'minor']) {
  const block = theme.match(new RegExp(`<a:${role}Font>[\\s\\S]*?</a:${role}Font>`))[0];
  const listed = Object.fromEntries([...block.matchAll(/<a:font script="([^"]*)" typeface="([^"]*)"\/>/g)].map(match => [match[1], match[2]]));
  assert.deepEqual(listed, {...THEME_SCRIPT_SUPPLEMENTS[role]}, `${role} script supplements`);
}
// The plain deck names no font scheme: the engine default, studio's Figtree for both roles (DD-07b).
assert.deepEqual(fontsUsed(plain), ['Figtree']);
assert.ok(checkTypefaces(plain, {families: ['Figtree']}).ok);

// Chart deck: every chart family, a code slide, a table, notes and a per-slide
// serif override that carries its own chart.
const data = {columns: ['Quarter', 'North', 'South'], rows: [['Q1', 4, 6], ['Q2', 7, 5], ['Q3', 9, 8]]};
const chartSlides = ['bar', 'column', 'line', 'area', 'pie', 'doughnut', 'scatter'].map(type => ({title: `${type} chart`, chart: {type, data}, notes: 'Speaker notes'}));
const deck = {name: 'Charts', design: {fontScheme: 'consolas'}, slides: [
  ...chartSlides,
  {title: 'Code', layout: 'code', code: {source: 'const score = urgency * confidence;', language: 'ts'}},
  {title: 'Table', table: {columns: ['Name', 'Value'], rows: [['A', '1'], ['B', '2']]}},
  {title: 'Serif override', design: {fontScheme: 'georgia'}, chart: {type: 'bar', data}},
]};

const consolas = resolveFontFamilies(records.fontSchemes.find(record => record.id === 'consolas'));
const georgia = resolveFontFamilies(records.fontSchemes.find(record => record.id === 'georgia'));
const chosen = [...new Set([...Object.values(consolas), ...Object.values(georgia)])];
const monospace = [consolas.heading, consolas.body, consolas.code, georgia.code];
const bytes = await toPptx(deck, {strictAssets: true});
const entries = parts(bytes);
assert.equal(Buffer.compare(Buffer.from(bytes), Buffer.from(await toPptx(deck, {strictAssets: true}))), 0, 'byte-deterministic');

const result = checkTypefaces(bytes, {families: chosen, monospace});
assert.deepEqual(result.violations, []);
const charts = names(entries, /^ppt\/charts\/chart\d+\.xml$/);
const workbooks = names(entries, /^ppt\/embeddings\/.*\.xlsx$/);
assert.equal(charts.length, chartSlides.length + 1);
assert.equal(workbooks.length, charts.length);
const chartFamily = new Map();
for (const chart of charts) {
  const xml = text(entries, chart);
  assert.equal(XMLValidator.validate(xml), true, chart);
  assert.doesNotMatch(xml, /Arial|\+mj-/, `${chart} names no default or heading font`);
  // Every text property element names the chart font in latin, ea and cs: the family itself, or (where it is the theme's body family of
  // the chart's slide) the theme's body slots, which the inventory resolves to that family.
  const resolved = new Map(result.inventory.typefaces.filter(entry => entry.part === chart && entry.resolved).map(entry => [entry.typeface, entry.resolved]));
  const properties = [...xml.matchAll(/<a:(defRPr|rPr)\b[^>]*?(?:\/>|>([\s\S]*?)<\/a:\1>)/g)];
  assert.ok(properties.length > 0, chart);
  const families = new Set();
  for (const [node, , body = ''] of properties) {
    const slots = [...body.matchAll(/<a:(latin|ea|cs) typeface="([^"]*)"\/>/g)];
    assert.deepEqual(slots.map(slot => slot[1]), ['latin', 'ea', 'cs'], node);
    const latin = slots[0][2];
    for (const [, slot, face] of slots.slice(1)) assert.equal(face, latin === '+mn-lt' ? `+mn-${slot}` : latin, node);
    families.add(latin === '+mn-lt' ? resolved.get('+mn-lt') : latin);
  }
  assert.equal(families.size, 1, chart);
  chartFamily.set(chart, [...families][0]);
}
// Frame order follows slides: the last chart belongs to the Georgia slide.
assert.deepEqual(new Set(chartFamily.values()), new Set([consolas.body, georgia.body]));
assert.equal([...chartFamily.values()].filter(family => family === georgia.body).length, 1);
for (const workbook of workbooks) {
  const nested = unzipSync(entries[workbook]);
  for (const name of names(nested, /\.xml$/)) assert.equal(XMLValidator.validate(text(nested, name)), true, `${workbook}!/${name}`);
  const styles = text(nested, 'xl/styles.xml'), workbookTheme = text(nested, 'xl/theme/theme1.xml');
  const faces = new Set([...styles.matchAll(/<name val="([^"]*)"\/>/g)].map(match => match[1]));
  assert.equal(faces.size, 1, workbook);
  assert.ok([consolas.body, georgia.body].includes([...faces][0]));
  assert.doesNotMatch(workbookTheme, /<a:font script=|Calibri|panose/, workbook);
  assert.match(workbookTheme, /<a:minorFont><a:latin typeface="[^"]+"\/><a:ea typeface=""\/><a:cs typeface=""\/><\/a:minorFont>/);
}
// "Fonts Used" is the package's own font list: theme plus explicit runs.
assert.deepEqual(fontsUsed(entries), result.fontsUsed);
assert.ok(!fontsUsed(entries).includes('Arial') && !fontsUsed(entries).includes('Calibri'));
assert.ok(fontsUsed(entries).includes(consolas.body) && fontsUsed(entries).includes(georgia.body));
// pitchFamily follows the catalog type: fixed for monospace, roman for serif.
const pitches = new Map();
// RR-105 (opf#1293): a theme font reference counts as the family it resolves to (the inventory's `resolved`).
for (const entry of result.inventory.typefaces) if (entry.pitchFamily !== undefined) { const family = entry.resolved ?? entry.typeface; pitches.set(family, new Set([...(pitches.get(family) ?? []), entry.pitchFamily])); }
assert.deepEqual([...pitches.get(consolas.body)], [49]);
assert.deepEqual([...pitches.get(georgia.body)], [18]);
if (pitches.has(consolas.code)) assert.deepEqual([...pitches.get(consolas.code)], [49]);
const aptos = parts(await toPptx({design: {fontScheme: APTOS_FONT_SCHEME}, slides: [{title: 'Rule', layout: 'code', code: {source: 'let x = 1;', language: 'ts'}}]}, {strictAssets: true}));
const aptosCheck = checkTypefaces(aptos, {families: ['Aptos', 'Aptos Display', 'Roboto Mono'], monospace: ['Roboto Mono']});
assert.deepEqual(aptosCheck.violations, []);
assert.ok(aptosCheck.inventory.typefaces.some(entry => (entry.resolved ?? entry.typeface) === 'Aptos Display' && entry.pitchFamily === 34));
assert.ok(aptosCheck.inventory.typefaces.some(entry => entry.typeface === 'Roboto Mono' && entry.pitchFamily === 49));

// Workbook fonts outside <fonts> (differential formats, rich-text runs) are rewritten too.
{
  const styles = '<styleSheet><fonts count="1"><font><name val="Geneva"/></font></fonts><dxfs count="1"><dxf><font><b/><name val="Arial"/></font></dxf></dxfs></styleSheet>';
  const strings = '<sst><si><r><rPr><rFont val="Calibri"/></rPr><t>x</t></r></si></sst>';
  const rewritten = unzipSync(writeWorkbookFonts(zipSync({'xl/styles.xml': strToU8(styles), 'xl/sharedStrings.xml': strToU8(strings)}), {heading: 'Georgia', body: 'Georgia'}));
  assert.equal(text(rewritten, 'xl/styles.xml'), styles.replace('Geneva', 'Georgia').replace('Arial', 'Georgia'));
  assert.equal(text(rewritten, 'xl/sharedStrings.xml'), strings.replace('Calibri', 'Georgia'));
}

// Negative controls: each leak class is detected, including nested parts.
const firstChart = charts[0], firstWorkbook = workbooks[0];
const control = (edit, options = {}) => reasons(checkTypefaces(repack(bytes, edit), {families: chosen, monospace, ...options}));
assert.ok(control(e => replacePart(e, firstChart, /<a:latin typeface="[^"]*"\/>/, '<a:latin typeface="Arial"/>')).includes('foreign-typeface'));
assert.ok(control(e => { const nested = unzipSync(e[firstWorkbook]); replacePart(nested, 'xl/styles.xml', /<name val="[^"]*"\/>/, '<name val="Geneva"/>'); e[firstWorkbook] = zipSync(nested); })
  .includes('foreign-typeface'));
assert.ok(control(e => replacePart(e, 'docProps/app.xml', `<vt:lpstr>${georgia.body}</vt:lpstr>`, `<vt:lpstr>${consolas.body}</vt:lpstr>`)).includes('fonts-used-mismatch'));
assert.ok(control(e => replacePart(e, 'docProps/app.xml', /(<TitlesOfParts><vt:vector size="\d+" baseType="lpstr">)/, '$1<vt:lpstr>Calibri</vt:lpstr>')).includes('foreign-fonts-used'));
assert.ok(control(e => replacePart(e, 'ppt/theme/theme1.xml', '<a:font script="Jpan" typeface="游ゴシック"/>', '<a:font script="Jpan" typeface="MS Gothic"/>')).includes('foreign-script-supplement'));
assert.ok(control(e => replacePart(e, 'ppt/theme/theme1.xml', /<a:minorFont><a:latin typeface="[^"]*"/, '<a:minorFont><a:latin typeface="Calibri"')).includes('foreign-theme-reference'));
assert.ok(control(e => replacePart(e, 'ppt/slides/slide8.xml', /pitchFamily="49"/g, 'pitchFamily="34"')).includes('monospace-not-fixed-pitch'));
assert.ok(control(() => {}, {allowEmptyThemeScripts: false}).includes('empty-typeface'), 'FF-05 empty theme ea/cs is an explicit allowance');
assert.throws(() => checkTypefaces(bytes, {}), TypeError);

// Corpus: every example deck, with the fonts its design and runs choose.
const designFonts = (presentation, index) => {
  // Core's slide context resolves the slide's font scheme (slide design, deck design, theme, engine default).
  const scheme = resolveSlideContext(presentation, index, {catalogs: [defaultCatalog]}).resolved.fontScheme;
  return {...resolveFontFamilies(scheme), mono: scheme.type === 'monospace' ? [scheme.major, scheme.minor] : []};
};
// FF-07 writes the language's script fonts (theme and run ea/cs and the language's
// own theme supplement) through core resolveScriptFonts(); those resolved families are chosen fonts too.
const scriptFonts = presentation => {
  return [undefined, ...presentation.slides.keys()].flatMap(slideIndex => {
    const resolved = resolveScriptFonts(presentation, {catalogs: [defaultCatalog], ...(slideIndex === undefined ? {} : {slideIndex})});
    const slots = [resolved.heading, resolved.body].flatMap(slot => [slot.latin, slot.eastAsian, slot.complexScript]);
    return [...slots, ...(resolved.supplement ? [resolved.supplement.heading, resolved.supplement.body] : [])].filter(Boolean);
  });
};
const runFamilies = value => !value || typeof value !== 'object' ? [] : Object.entries(value).flatMap(([key, child]) => key === 'fontFamily' && typeof child === 'string' ? [child] : runFamilies(child));
const corpus = {decks: 0, charts: 0, workbooks: 0, typefaces: 0, failures: []};
for (const {file, deck: example} of examples) {
  const roles = example.slides.map((_, index) => designFonts(example, index));
  const fonts = [...new Set([...roles.flatMap(role => [role.heading, role.body, role.code]), ...runFamilies(example.slides), ...scriptFonts(example)])];
  // A scheme's type describes its major/minor, not inline heading/body overrides.
  const mono = roles.flatMap(role => [...role.mono, role.code]);
  const exported = await toPptx(example, {imageResolver: async () => new Uint8Array(await readFile(new URL('./fixtures/images/wide.png', import.meta.url)))});
  // FF-49: a theme ea/cs is written exactly where the deck selected a script font (scheme slot or language), else empty.
  const deckSlots = resolveScriptFonts(example, {catalogs: [defaultCatalog]});
  const supplied = role => Object.fromEntries([['ea', 'eastAsian'], ['cs', 'complexScript']].map(([element, key]) => [element, deckSlots.sources[key] === 'latin' ? '' : deckSlots[role][key]]));
  const checked = checkTypefaces(exported, {families: fonts, monospace: mono, themeScripts: {major: supplied('heading'), minor: supplied('body')}});
  corpus.decks++;
  corpus.typefaces += checked.inventory.typefaces.length;
  corpus.charts += checked.inventory.typefaces.filter(entry => /^ppt\/charts\/chart\d+\.xml$/.test(entry.part)).length ? 1 : 0;
  corpus.workbooks += new Set(checked.inventory.typefaces.filter(entry => entry.part.includes('.xlsx!/')).map(entry => entry.part.split('!/')[0])).size;
  if (!checked.ok) corpus.failures.push({file, fonts, violations: checked.violations.slice(0, 5)});
}
assert.equal(corpus.decks, examples.length);
assert.deepEqual(corpus.failures, [], JSON.stringify(corpus.failures, null, 1));
assert.ok(corpus.workbooks > 0, 'the corpus exercises embedded chart workbooks');
assert.equal(typeof inventoryTypefaces, 'function');

// FF-49: themeScripts flags a slot that should be set but is empty or different, and accepts an empty slot when nothing
// was selected (Office's convention); a Latin deck selects nothing.
{
  // Both decks name the Aptos scheme (the default until DD-07b) these slot checks were written for.
  const japanese = await toPptx({name: 'ja', language: 'ja', design: {fontScheme: APTOS_FONT_SCHEME}, slides: [{title: 'これは日本語です', text: 'Body'}]});
  const latinDeck = await toPptx({name: 'en', design: {fontScheme: APTOS_FONT_SCHEME}, slides: [{title: 'Title', text: 'Body'}]});
  const jaFonts = ['Aptos', 'Aptos Display', 'Yu Gothic'];
  const selected = {major: {ea: 'Yu Gothic'}, minor: {ea: 'Yu Gothic'}};
  assert.deepEqual(checkTypefaces(japanese, {families: jaFonts, themeScripts: selected}).violations, []);
  const emptied = repack(japanese, e => replacePart(e, 'ppt/theme/theme1.xml', /<a:ea typeface="Yu Gothic"[/]>/, '<a:ea typeface=""/>'));
  assert.ok(reasons(checkTypefaces(emptied, {families: jaFonts, themeScripts: selected})).includes('theme-script-slot'), 'a selected ea that is empty is flagged');
  assert.deepEqual(checkTypefaces(emptied, {families: jaFonts}).violations, [], 'without themeScripts an empty slot stays allowed');
  const wrong = repack(japanese, e => replacePart(e, 'ppt/theme/theme1.xml', /<a:ea typeface="Yu Gothic"[/]>/, '<a:ea typeface="Aptos"/>'));
  assert.ok(reasons(checkTypefaces(wrong, {families: jaFonts, themeScripts: selected})).includes('theme-script-slot'), 'a different ea is flagged');
  assert.deepEqual(checkTypefaces(latinDeck, {families: ['Aptos', 'Aptos Display'], themeScripts: {}}).violations, [], 'nothing selected: empty ea/cs are fine');
}

console.log(JSON.stringify({test: 'typeface-inventory', passed: true, charts: charts.length, corpus: {decks: corpus.decks, decksWithCharts: corpus.charts, workbooks: corpus.workbooks, typefaces: corpus.typefaces}}));
