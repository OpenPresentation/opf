// OPF 0.37 renamed eight keys. A PowerPoint file written before 0.37 keeps the old spelling inside its stored OPF records; the importer
// reads each record through core's rename table, so such a file imports as the same deck with the new keys. A record that needs no
// rewrite is the same object after the read.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {fromPptx, toPptx} from './helpers/default-catalog.mjs';
import {gallery} from '@openpresentation/gallery';
import {upgradeTag} from '../dist/legacy-tags.js';

const decode = xml => [...xml.matchAll(/<p:tag name="([^"]+)" val="([0-9A-Fa-f]*)"/g)].map(match => [match[1], Buffer.from(match[2], 'hex').toString('utf8')]);
const tagText = bytes => Object.entries(unzipSync(bytes)).filter(([part]) => /^ppt\/tags\/.*\.xml$/.test(part)).flatMap(([, data]) => decode(strFromU8(data)));

// 1. A file PowerPoint saved with 0.36 (the native-panels fixture) holds `languageFamily` (and the short script values) in its document record.
const legacy = new Uint8Array(await readFile(new URL('fixtures/lh34-native-panels/native-saved.pptx', import.meta.url)));
const stored = tagText(legacy).map(([, text]) => text).join('\n');
assert.match(stored, /"languageFamily"/, 'the 0.36 file stores the old key');
assert.doesNotMatch(stored, /"scriptGroup"/);
const imported = await fromPptx(legacy);
const text = JSON.stringify(imported);
assert.doesNotMatch(text, /"languageFamily"|"organizationId"|"minFontSize"|"maxFontSize"/, 'no old key survives the import');
const errors = validate(imported).findings.filter(finding => finding.severity === 'error');
assert.deepEqual(errors.map(finding => `${finding.path}: ${finding.message}`), [], 'the imported deck is valid OPF 0.37');
assert.match(text, /"scriptGroup"/, 'the record is read as scriptGroup');

// 2. A file written now stores the new spelling, and importing it changes nothing.
const written = await toPptx(imported);
const storedNow = tagText(written).map(([, value]) => value).join('\n');
assert.doesNotMatch(storedNow, /"languageFamily"|"organizationId"/);
const again = await fromPptx(written);
assert.deepEqual(validate(again).findings.filter(finding => finding.severity === 'error'), []);

// 3. A record that needs nothing is not rewritten, not even copied.
for (const [family, record] of [
  ['document', {v: 1, vocabulary: 2, slides: 1, design: {fontScheme: {scriptGroup: 'complexScript'}, background: {appearance: 'dark'}}, native: {}}],
  ['slide', {v: 1, vocabulary: 2, slide: 0, composition: {minFontSizePx: 16, maxFontSizePx: 40}, native: {}}],
  ['data', {v: 1, vocabulary: 2, kind: 'table', authored: {columns: ['A'], rows: [[{value: 'x', style: {verticalAlign: 'top'}}]]}}],
]) assert.equal(upgradeTag(record, family), record, `${family}: the same object`);

// 4. An older record is rewritten by the table, and the input is left alone. (A 0.36 cell's verticalAlign is the 0.38 key again: FR-15.)
const old = {v: 1, vocabulary: 2, kind: 'table', authored: {columns: ['A'], rows: [[{value: 'x', style: {verticalAlign: 'top'}}]]}};
assert.deepEqual(upgradeTag(old, 'data').authored.rows[0][0].style, {verticalAlign: 'top'});
assert.equal(old.authored.rows[0][0].style.verticalAlign, 'top');
const note = upgradeTag({v: 1, role: 'entry', slide: 0, entry: 0, number: 1, kind: 'reference', id: 'r', source: 'references.0', url: 'https://example.com/r'}, 'annotation');
assert.equal(note.link, 'https://example.com/r');
assert.equal(note.url, undefined);

// Authored identifiers are opaque, even when their spelling was a structural key in 0.36.
const ids = {
  assets: {verticalAlign: './picture.png'},
  metadata: {variables: {organizationId: 'literal', languageFamily: 'ea'}},
  catalogs: {languageFamily: {fontSchemes: {minFontSize: {languageFamily: 'ea'}}}},
};
assert.deepEqual(upgradeTag(ids, 'document'), {
  ...ids,
  catalogs: {languageFamily: {fontSchemes: {minFontSize: {scriptGroup: 'eastAsian'}}}},
});
const authoredChart = {kind: 'chart', data: [{organizationId: 'EMEA', minFontSize: 4}, {organizationId: 'APAC', minFontSize: 9}]};
assert.equal(upgradeTag(authoredChart, 'data'), authoredChart);
const keyedDeck = {slides: [{title: 'Keys'}], assets: {verticalAlign: './picture.png', minFontSize: './another-picture.png'}};
const keyedRoundTrip = await fromPptx(await toPptx(keyedDeck));
assert.deepEqual(keyedRoundTrip.assets, keyedDeck.assets);

// 5. OPF 0.39: a file written before `tags` became `keywords` and a speaker's `title` became `role`. The stored records are put back to the
// old names, then imported: the same deck, an unused embedded layout and its search words included.
const {id: _id, ...layout} = gallery.layouts.text;
const deck39 = {
  name: 'Search words', keywords: ['sales', 'quarterly'], audience: {id: 'board', name: 'Board', keywords: ['execs']}, speaker: [{id: 'ada', name: 'Ada', role: 'CTO'}],
  catalogs: {house: {source: 'https://example.com/house', layouts: {used: {...layout, name: 'Used', keywords: ['Text', 'house']}, spare: {...layout, name: 'Spare', keywords: ['Text', 'spare']}}}},
  slides: [{title: 'One', layout: 'house:used', text: 'Body'}],
};
const now = await toPptx(deck39);
const expected39 = await fromPptx(now);
assert.deepEqual([expected39.keywords, expected39.audience.keywords, expected39.speaker[0].role, expected39.catalogs.house.layouts.used.keywords], [['sales', 'quarterly'], ['execs'], 'CTO', ['Text', 'house']]);
const parts = unzipSync(now);
let rewritten = 0;
for (const [part, data] of Object.entries(parts)) if (/^ppt\/tags\/.*\.xml$/.test(part)) parts[part] = strToU8(strFromU8(data).replace(/(<p:tag name="[^"]+" val=")([0-9A-Fa-f]*)"/g, (_, head, hex) => {
  const before = Buffer.from(hex, 'hex').toString('utf8'), after = before.replaceAll('"keywords":', '"tags":').replaceAll('"role":"CTO"', '"title":"CTO"');
  if (after !== before) rewritten++;
  return `${head}${Buffer.from(after, 'utf8').toString('hex').toUpperCase()}"`;
}));
assert.ok(rewritten >= 2, 'the document record and the layout records hold the old names');
const from38 = await fromPptx(zipSync(parts));
assert.deepEqual(from38, expected39);
assert.deepEqual(validate(from38).findings.filter(finding => finding.severity === 'error'), []);

// 6. OPF 0.39: a file written before a list's `items` became `list` and the numbering style `arabic` became `numbers`. The stored records
// and the shape names go back to the old words; the import is the same deck, with its entry ids, icons, descriptions and numbering.
const deckOfLists = {
  name: 'Lists',
  slides: [
    {id: 'steps', title: 'Steps', list: [{id: 'a', text: 'Define', description: 'Agree the scope'}, {id: 'b', text: 'Build'}], numbering: {style: 'numbers', suffix: 'paren'}},
    {id: 'mixed', title: 'Mixed', blocks: [{id: 'left', list: [{text: 'Truck', icon: 'lucide:truck'}, {text: 'Timer', icon: 'lucide:timer'}]}, {id: 'right', bullets: ['One', 'Two'], numbering: ['numbers', 'alpha-lower']}]},
    {id: 'shape', title: 'Pyramid', layout: 'pyramid', list: ['Vision', 'Goals', 'Programs']},
  ],
};
const listsNow = await toPptx(deckOfLists), expectedLists = await fromPptx(listsNow);
assert.deepEqual([expectedLists.slides[0].list[0].id, expectedLists.slides[0].numbering, expectedLists.slides[1].blocks[0].list[0].icon, expectedLists.slides[1].blocks[1].numbering], ['a', {suffix: 'paren'}, 'lucide:truck', 'numbers']);
const listParts = unzipSync(listsNow);
const oldWords = value => value.replace(/(slides\.\d+(?:\.blocks\.\d+)*)\.list\b/g, '$1.items').replaceAll('"list":', '"items":').replaceAll('"field":"list"', '"field":"items"').replaceAll('"numbers"', '"arabic"');
let oldRecords = 0, oldNames = 0;
for (const [part, data] of Object.entries(listParts)) {
  if (/^ppt\/tags\/.*\.xml$/.test(part)) listParts[part] = strToU8(strFromU8(data).replace(/(<p:tag name="[^"]+" val=")([0-9A-Fa-f]*)"/g, (_, head, hex) => {
    const before = Buffer.from(hex, 'hex').toString('utf8'), after = oldWords(before);
    if (after !== before) oldRecords++;
    return `${head}${Buffer.from(after, 'utf8').toString('hex').toUpperCase()}"`;
  }));
  if (/^ppt\/slides\/slide\d+\.xml$/.test(part)) listParts[part] = strToU8(strFromU8(data).replace(/ name="([^"]*)"/g, (_, name) => {
    const after = oldWords(name);
    if (after !== name) oldNames++;
    return ` name="${after}"`;
  }));
}
assert.ok(oldRecords >= 2 && oldNames >= 2, `the records (${oldRecords}) and the shape names (${oldNames}) hold the old words`);
const listsFrom38 = await fromPptx(zipSync(listParts));
assert.deepEqual(listsFrom38, expectedLists);
assert.deepEqual(validate(listsFrom38).findings.filter(finding => finding.severity === 'error'), []);

console.log('Renamed keys: a 0.36 PowerPoint file imports as valid 0.37 OPF, records written now use the new spelling, current records are not copied.');
