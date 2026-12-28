import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {XMLValidator} from 'fast-xml-parser';
import {validate} from '@openpresentation/opf';
import {resolveColorRoles} from '@openpresentation/opf/composition';
import {gallery as defaultCatalog} from '@openpresentation/gallery';
import {nativeTableBytes} from './table-values.js';
import {colorHex} from './helpers/scheme-colors.mjs';
import {toPptx as exportPptx, fromPptx as importPptx} from '../dist/index.js';
import {themeSlotColors, writeThemeColors} from '../dist/theme-colors.js';

// OPF 0.15 (FA-23): the gallery records these checks name come from the snapshot, which a host registers explicitly
// (`catalogs: [defaultCatalog]`); `records` lists them with their keys as ids.
const records = Object.fromEntries(Object.entries(defaultCatalog).filter(([, map]) => map && typeof map === 'object').map(([kind, map]) => [kind, Object.entries(map).map(([id, record]) => ({id, ...record}))]));
const toPptx = (presentation, options = {}) => exportPptx(presentation, {catalogs: [defaultCatalog], ...options});
const fromPptx = (bytes, options = {}) => importPptx(bytes, {catalogs: [defaultCatalog], ...options});

// FF-24c: table cell fills, borders and text that name a theme slot or role, and
// the engine's theme-linked header/body/text chrome are written as a:schemeClr.
// Structural default borders are neutral literals, and authored literal/slot
// borders retain their exact semantics. A theme switch recolors referenced parts.

const SLOT_NAMES = ['light1', 'dark1', 'light2', 'dark2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hyperlink', 'followedHyperlink'];
const ROLE_NAMES = ['primary', 'secondary', 'accent', 'text', 'textSecondary', 'surface', 'background'];
const NAMES = [...SLOT_NAMES, ...ROLE_NAMES];
const CLR = {dk1: 'dark1', lt1: 'light1', dk2: 'dark2', lt2: 'light2', tx1: 'dark1', bg1: 'light1', tx2: 'dark2', bg2: 'light2', hlink: 'hyperlink', folHlink: 'followedHyperlink'};
const hex = value => value.replace(/^#/, '').toUpperCase();
const parts = bytes => unzipSync(new Uint8Array(bytes));
const slideXml = (entries, index = 1) => {
  const xml = strFromU8(entries[`ppt/slides/slide${index}.xml`]);
  assert.equal(XMLValidator.validate(xml), true, 'slide XML');
  return xml;
};
const themeSlots = entries => {
  const scheme = strFromU8(entries['ppt/theme/theme1.xml']).match(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/)[0];
  const byElement = {};
  for (const [, element, value] of scheme.matchAll(/<a:(\w+)><a:srgbClr val="([0-9A-F]{6})"\/>/g).map(m => [m[0], m[1], m[2]])) byElement[element] = value;
  return byElement;
};
const clrOf = (xml) => {
  const match = xml?.match(/<a:(srgbClr|schemeClr) val="([^"]+)"(?:\/>|>([\s\S]*?)<\/a:\1>)/);
  if (!match) return undefined;
  // RR-96: a derived neutral is a scheme colour with transforms.
  const transforms = Object.fromEntries([...(match[3] ?? '').matchAll(/<a:(hue|hueOff|sat|satMod|lumMod|lumOff) val="(-?\d+)"\/>/g)].map(m => [`a:${m[1]}`, {val: Number(m[2])}]));
  return {kind: match[1] === 'schemeClr' ? 'scheme' : 'srgb', val: match[2], ...(Object.keys(transforms).length ? {transforms} : {})};
};
// RR-96: a scheme value resolves through the clrMap in force: the master's, or the slide's own override (a dark deck maps bg1 to a
// dark slot). `theme` carries the slot colours and, as `clrMap`, that map.
const clrMapOf = (entries, index = 1) => {
  const attrs = source => Object.fromEntries([...source.matchAll(/(\w+)="(\w+)"/g)].map(m => [m[1], m[2]]));
  const override = strFromU8(entries[`ppt/slides/slide${index}.xml`]).match(/<a:overrideClrMapping ([^>]*)\/>/);
  return attrs(override?.[1] ?? strFromU8(entries['ppt/slideMasters/slideMaster1.xml']).match(/<p:clrMap ([^>]*)\/>/)[1]);
};
const resolve = (color, theme, clrMap = theme.clrMap ?? {}) => {
  if (color.kind === 'srgb') return color.val;
  const scheme = {val: color.val, ...color.transforms};
  return colorHex({'a:schemeClr': scheme}, theme, clrMap);
};
// A colour the slide can name as a scheme colour: a slot some clrMap role points at, an accent or a hyperlink. A content slot nothing points
// at (dark1 on a dark2 deck, light1 on a light2 deck) has no scheme name to be written as, so it stays the literal the slot holds.
const reachable = (hexValue, theme) => [...Object.values(theme.clrMap).filter(slot => !/^(accent\d|hlink|folHlink)$/.test(slot)), ...Object.keys(theme).filter(key => /^(accent\d|hlink|folHlink)$/.test(key))].some(slot => theme[slot] === hexValue);
const rowsOf = xml => [...xml.matchAll(/<a:tr\b[\s\S]*?<\/a:tr>/g)].map(row => [...row[0].matchAll(/<a:tc\b[\s\S]*?<\/a:tc>/g)].map(cell => {
  const body = cell[0];
  const tcPr = body.match(/<a:tcPr[\s\S]*?<\/a:tcPr>/)[0];
  const borders = {};
  for (const edge of ['L', 'R', 'T', 'B']) borders[edge] = clrOf(tcPr.match(new RegExp(`<a:ln${edge}\\b[\\s\\S]*?</a:ln${edge}>`))?.[0]);
  return {
    text: [...body.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m => m[1]).join(''),
    fill: clrOf(tcPr.replace(/<a:ln[LRTB]\b[\s\S]*?<\/a:ln[LRTB]>/g, '')),
    color: clrOf(body.match(/<a:rPr[\s\S]*?<\/a:rPr>/)?.[0]),
    borders,
  };
}));
const edgeColors = cell => Object.values(cell.borders);
// WI-5 (P20): the default rules of a table are the top and bottom edges of each cell.
const ruleColors = cell => [cell.borders.T, cell.borders.B];

// 1. Every catalog color scheme on four theme backgrounds: every named slot or role
// is a scheme reference for fill, text and all four borders, and resolves to exactly
// the literal the same slide exports when pinned by a slide-level scheme.
const authored = name => ({value: name, style: {fill: name, color: name, borders: Object.fromEntries(['top', 'end', 'bottom', 'start'].map(edge => [edge, {color: name, width: 1}]))}});
let references = 0;
for (const record of records.colorSchemes) {
  for (const slot of [undefined, 'dark1', 'light2', 'dark2']) {
    const design = {colorScheme: record.id, ...(slot ? {background: {type: 'theme', slot}} : {})};
    const table = {columns: ['Name', 'Value'], rows: NAMES.map(name => [name, authored(name)])};
    const entries = parts(await toPptx({design, slides: [{title: 'Named', table}]}));
    const pinned = parts(await toPptx({design, slides: [{title: 'Named', design: {colorScheme: record.id}, table}]}));
    const theme = {...themeSlots(entries), clrMap: clrMapOf(entries)};
    for (const [element, value] of Object.entries(themeSlots(entries))) if (CLR[element] || /^accent\d$/.test(element)) assert.equal(value, hex(record[CLR[element] ?? element]), `${record.id} theme ${element}`);
    const rows = rowsOf(slideXml(entries)), literal = rowsOf(slideXml(pinned));
    assert.equal(rows.length, NAMES.length + 1);
    assert.doesNotMatch(slideXml(pinned).match(/<a:tbl>[\s\S]*<\/a:tbl>/)[0], /schemeClr val="(?:accent\d|bg\d)"/, 'a slide with its own scheme keeps a literal table, chrome included, apart from its text (color-map-follow.mjs)');
    for (const [index, name] of NAMES.entries()) {
      const cell = rows[index + 1][1], expected = literal[index + 1][1], where = `${record.id} ${slot ?? 'default'} ${name}`;
      for (const [part, actual, want] of [['fill', cell.fill, expected.fill], ['text', cell.color, expected.color], ...Object.keys(cell.borders).map(edge => [`border ${edge}`, cell.borders[edge], expected.borders[edge]])]) {
        // The pinned slide's colors are literal, but for its text, which is a theme color too (color-map-follow.mjs).
        const wanted = resolve(want, theme);
        if (reachable(wanted, theme)) assert.equal(actual?.kind, 'scheme', `${where} ${part} is a scheme reference`);
        assert.equal(resolve(actual, theme), wanted, `${where} ${part} resolves to the pinned literal`);
        references++;
      }
    }
  }
}

// 2. The engine's own table chrome follows the theme too. DD-23: the header is a soft band (an sRGB literal, core tableHeaderColor of
// the ground and the text) with the text role on it, and a plain body cell has no fill. Structural borders are neutral
// literals; authored slot borders above still follow the theme.
let chrome = 0;
for (const record of records.colorSchemes) {
  // The default theme (studio since DD-07b) is a light1 deck; light1 and light2 decks use the bg2 surface, dark2 is the former default ground.
  for (const slot of [undefined, 'dark1', 'dark2', 'light2']) {
    const design = {colorScheme: record.id, ...(slot ? {background: {type: 'theme', slot}} : {})};
    const table = {columns: ['Head', 'Head 2'], rows: [['a', 'b'], ['c', 'd']]};
    const entries = parts(await toPptx({design, slides: [{title: 'Default', table}]}));
    const pinned = parts(await toPptx({design, slides: [{title: 'Default', design: {colorScheme: record.id}, table}]}));
    const theme = {...themeSlots(entries), clrMap: clrMapOf(entries)};
    const rows = rowsOf(slideXml(entries)), literal = rowsOf(slideXml(pinned));
    for (const [r, row] of rows.entries()) for (const [c, cell] of row.entries()) {
      const want = literal[r][c], where = `${record.id} ${slot ?? 'default'} r${r}c${c}`;
      for (const [part, actual, expected] of [['fill', cell.fill, want.fill], ['text', cell.color, want.color], ]) {
        if (part === 'fill' && r > 0) { assert.deepEqual([actual, expected], [undefined, undefined], `${where} no body fill`); chrome++; continue; }
        if (part === 'fill') { assert.equal(actual.kind, 'scheme', `${where} the header band follows the background style`); assert.equal(resolve(actual, theme), resolve(expected, theme), `${where} header band`); chrome++; continue; }
        const wanted = resolve(expected, theme);
        if (reachable(wanted, theme)) assert.equal(actual.kind, 'scheme', `${where} ${part} is a scheme reference`);
        assert.equal(resolve(actual, theme), wanted, `${where} ${part} resolves to the pinned literal`);
        chrome++;
      }
      // RR-96, DD-28: the structural border is the derived neutral, tx1 over bg1, an opaque transform of one of the two on a light and on a
      // dark ground, so it follows a variant and PowerPoint's background styles (color-map-follow.mjs).
      // WI-5 (P20): the structural rules are horizontal only: the top and bottom edges draw, the left and right ones have no line.
      assert.deepEqual([cell.borders.L, cell.borders.R], [undefined, undefined], `${where} no vertical rules`);
      assert.ok(ruleColors(cell).every(color => color.kind === 'scheme' && /^(?:bg|tx)1$/.test(color.val) && color.transforms), `${where} neutral scheme borders`);
      assert.deepEqual(ruleColors(cell).map(color => resolve(color, theme)), Array(2).fill(resolveColorRoles(record, {variant: {background: slot ?? 'light1'}}) /* DD-07b: the default ground is studio's light1 */.border.slice(1)), 'structural borders are the scheme-derived neutral (tx1 over bg1 of the slide variant)');
      if (r > 0) assert.equal(cell.color.val, 'tx1', `${where} body text is the text role, which the clrMap pairs with the surface`);
      // DD-23: the header text is the text role on the soft band, as the body's is.
      else assert.equal(cell.color.val, 'tx1', `${where} header text is the text role`);
    }
  }
}

// 3. Authored literals stay literal, including a literal that equals a theme slot,
// document variables, and the default text on a literal fill.
const forest = records.colorSchemes.find(record => record.id === 'forest-green');
const literalTable = {columns: ['A', 'B'], rows: [
  ['equal', {value: 'accent1 hex', style: {fill: forest.accent1, color: forest.light1, borders: {top: {color: forest.accent2, width: 1}}}}],
  ['vars', {value: 'variable', style: {fill: 'var:risk', color: 'var:risk', borders: {bottom: {color: 'var:risk', width: 1}}}}],
  ['plain', {value: 'literal fill', style: {fill: '#123456'}}],
  ['mixed', {value: 'named fill, literal text', style: {fill: 'accent3', color: '#FEDCBA'}}],
  ['alpha', {value: 'translucent', style: {fill: '#4A7C5980', color: 'accent1', borders: {start: {color: 'accent1', width: 1}}}}],
]};
const literalDeck = {design: {colorScheme: 'forest-green'}, variables: {risk: '#B42318'}, slides: [{title: 'Literals', table: literalTable}]};
const literalRows = rowsOf(slideXml(parts(await toPptx(literalDeck))));
const cellOf = label => literalRows.flat().find(cell => cell.text === label);
const equal = cellOf('accent1 hex');
assert.deepEqual([equal.fill, equal.color, equal.borders.T], [{kind: 'srgb', val: hex(forest.accent1)}, {kind: 'srgb', val: hex(forest.light1)}, {kind: 'srgb', val: hex(forest.accent2)}], 'a literal that equals a slot stays literal');
const variable = cellOf('variable');
assert.deepEqual([variable.fill, variable.color, variable.borders.B], Array(3).fill({kind: 'srgb', val: 'B42318'}));
const plain = cellOf('literal fill');
assert.deepEqual(plain.fill, {kind: 'srgb', val: '123456'});
assert.equal(plain.color.kind, 'srgb', 'default text on a literal fill stays literal');
const mixed = cellOf('named fill, literal text');
assert.deepEqual([mixed.fill.kind, mixed.fill.val, mixed.color], ['scheme', 'accent3', {kind: 'srgb', val: 'FEDCBA'}]);
const translucent = cellOf('translucent');
assert.deepEqual(translucent.fill, {kind: 'srgb', val: '4A7C59'}, 'a translucent literal fill stays literal');
assert.deepEqual([translucent.color.kind, translucent.color.val, translucent.borders.L.kind, translucent.borders.L.val], ['scheme', 'accent1', 'scheme', 'accent1']);

// 4. hyperlink and followedHyperlink. PptxGenJS cannot write them, so a reserved literal is
// rewritten in the slide part. It never reaches the package, and a document that uses one
// of the reserved values keeps its own literal.
const linkTable = {columns: ['A', 'B'], rows: [['links', {value: 'link', style: {fill: 'hyperlink', color: 'followedHyperlink', borders: {top: {color: 'hyperlink', width: 1}}}}], ['runs', {value: [{text: 'linked run', color: 'hyperlink'}, ' ', {text: 'followed run', color: 'followedHyperlink'}]}]]};
for (const reserved of [[], ['#FE01A0'], ['#FE01A1', '#FE02B0'], ['#FE01A0', '#FE02B0', '#FE03C0']]) {
  const deck = {design: {colorScheme: 'forest-green'}, slides: [{title: 'Links', table: linkTable, text: reserved.map((color, index) => ({text: `keep${index}`, color}))}]};
  const entries = parts(await toPptx(deck)), xml = slideXml(entries), where = reserved.join(',') || 'none';
  const authoredHex = reserved.map(hex);
  for (const [name, bytes] of Object.entries(entries)) {
    if (!name.endsWith('.xml') || name.startsWith('ppt/tags/')) continue;
    for (const value of ['FE01A0', 'FE01A1', 'FE02B0', 'FE02B1', 'FE03C0', 'FE03C1']) {
      const count = strFromU8(bytes).split(value).length - 1;
      assert.equal(count, name === 'ppt/slides/slide1.xml' && authoredHex.includes(value) ? 1 : 0, `${name} carries ${value} only where the document authored it (${where})`);
    }
  }
  if (reserved.length === 0 || reserved.length < 3) {
    const cell = rowsOf(xml)[1][1];
    assert.deepEqual([cell.fill, cell.color, cell.borders.T], [{kind: 'scheme', val: 'hlink'}, {kind: 'scheme', val: 'folHlink'}, {kind: 'scheme', val: 'hlink'}], where);
    const runColor = text => xml.match(new RegExp(`<a:rPr[^>]*>(?:(?!</a:rPr>)[\\s\\S])*</a:rPr><a:t>${text}</a:t>`))?.[0].match(/<a:schemeClr val="([^"]+)"/)?.[1];
    assert.deepEqual([runColor('linked run'), runColor('followed run')], ['hlink', 'folHlink'], `${where} table runs`);
  } else {
    // Every reserved pair is authored: the link colors stay literal rather than colliding.
    const cell = rowsOf(xml)[1][1];
    // RR-96: the colour is the link slot's literal; the final pass may write it as another scheme colour of the slide with the same hex
    // (forest-green's hyperlink is its accent1), so compare what it resolves to.
    const linkTheme = {...themeSlots(entries), clrMap: clrMapOf(entries)};
    assert.deepEqual([cell.fill, cell.color].map(color => resolve(color, linkTheme)), [hex(forest.hyperlink), hex(forest.followedHyperlink)], where);
  }
  for (const [index, color] of reserved.entries()) assert.match(xml, new RegExp(`<a:srgbClr val="${hex(color)}"`), `authored ${color} stays literal (${where}, keep${index})`);
}

// 5. Re-import and theme switch. The package resolves to the same colors, design.colorScheme
// returns as the catalog id, and switching the theme in the package recolors exactly the
// references (named parts and the engine chrome) while authored literals stay put.
const boost = records.colorSchemes.find(record => record.id === 'boost');
const switched = records.colorSchemes.find(record => record.id === 'corporate-blue');
const deck = {
  design: {colorScheme: 'boost', background: {type: 'theme', slot: 'dark1'}},
  slides: [{title: 'Switch', table: {columns: ['Named', 'Literal'], rows: [
    [{value: 'slots', style: {fill: 'accent2', color: 'light1', borders: {bottom: {color: 'accent4', width: 2}}}}, {value: 'fixed', style: {fill: '#123456', color: '#FEDCBA', borders: {bottom: {color: '#00AA00', width: 2}}}}],
    ['default', 'default too'],
  ]}}],
};
const authoredSource = await toPptx(deck);
assert.deepEqual((await fromPptx(authoredSource)).slides[0].table, deck.slides[0].table, 'unchanged provenance retains authored theme references');
// The theme recoloring checks below observe raw native cells independently of authored restoration.
const source = nativeTableBytes(authoredSource);
const importTable = async bytes => {
  const diagnostics = [];
  const document = await fromPptx(bytes, {onDiagnostic: d => diagnostics.push(d)});
  assert.equal(validate(document, {only: ['format']}).valid, true);
  assert.deepEqual(diagnostics.filter(d => /table/.test(d.code)), []);
  const found = [];
  (function visit(node) { if (node && typeof node === 'object') { if (node.table) found.push(node.table); Object.values(node).forEach(visit); } })(document.slides[0]);
  return {document, table: found[0], design: diagnostics.filter(d => d.path?.startsWith('design.'))};
};
const plainText = cell => { const value = cell?.value ?? cell; return Array.isArray(value) ? value.map(run => typeof run === 'string' ? run : run.text).join('') : value; };
const before = await importTable(source);
assert.deepEqual(before.design, [], 'an unedited export imports without design diagnostics');
assert.equal(before.document.design.colorScheme, 'boost', 'the recovered design.colorScheme is the catalog id');
const cells = table => Object.fromEntries([...(table.columns ? [table.columns] : []), ...table.rows].flat().map(cell => [plainText(cell), cell]));
const named = cells(before.table);
assert.equal(named.slots.style.fill, `#${hex(boost.accent2)}`);
assert.equal(named.slots.value[0].color, `#${hex(boost.light1)}`);
assert.equal(named.slots.style.borders.bottom.color, `#${hex(boost.accent4)}`);
assert.equal(named.fixed.style.fill, '#123456');

const themeFor = record => themeSlotColors(record);
const entries = parts(source);
entries['ppt/theme/theme1.xml'] = strToU8(writeThemeColors(strFromU8(entries['ppt/theme/theme1.xml']), {colors: themeFor(switched), schemeName: switched.name}));
const after = await importTable(zipSync(entries));
assert.deepEqual(after.design.map(d => [d.code, d.path]), [['design-reference-changed', 'design.colorScheme']], 'the changed theme is reported once and the observed scheme is kept');
assert.equal(after.document.design.colorScheme, 'corporate-blue', 'the switched theme is recognized as its catalog scheme');
const moved = cells(after.table);
assert.equal(moved.slots.style.fill, `#${hex(switched.accent2)}`, 'named fill follows the theme');
assert.equal(moved.slots.value[0].color, `#${hex(switched.light1)}`, 'named text follows the theme');
assert.equal(moved.slots.style.borders.bottom.color, `#${hex(switched.accent4)}`, 'named border follows the theme');
assert.equal(moved.fixed.style.fill, '#123456', 'literal fill does not move');
assert.equal(moved.fixed.value[0].color, '#FEDCBA', 'literal text does not move');
assert.equal(moved.fixed.style.borders.bottom.color, '#00AA00', 'literal border does not move');
const header = (table, index) => (table.columns ?? [])[index]?.style;
// DD-23: the default header is the soft band, mixed from the ground and the text, a transform of one of them that reads back as the
// color it gives and moves with the theme; a default body cell has no fill and reads back transparent.
assert.match(header(before.table, 0)?.fill ?? '', /^#[0-9A-F]{6}$/, 'default header fill is the soft band');
assert.notEqual(header(after.table, 0)?.fill, header(before.table, 0)?.fill, 'the soft band follows the theme');
const surface = table => plainText(table.rows[1][0]) === 'default' ? table.rows[1][0].style?.fill : undefined;
assert.equal(surface(before.table), '#00000000', 'default body cell has no fill');
assert.equal(surface(after.table), '#00000000', 'and still none after the switch');

// 6. Determinism: repeated exports are byte-identical.
const again = await toPptx(deck);
assert.deepEqual(new Uint8Array(again), new Uint8Array(authoredSource), 'export is deterministic');
const twice = await toPptx(literalDeck), thrice = await toPptx(literalDeck);
assert.deepEqual(new Uint8Array(twice), new Uint8Array(thrice));
console.log(JSON.stringify({test: 'table-theme-colors', passed: true, schemes: records.colorSchemes.length, namedReferences: references, chromeReferences: chrome}));
