import assert from 'node:assert/strict';
import test from 'node:test';

import { changedNames, comparedPart, compareIndexes, decksOf, judge, plainSvg } from './format-compare.mjs';

const entry = (over = {}) => ({ slides: { 1: 'a', 2: 'b' }, export: { 'ppt/slides/slide1.xml': 'x' }, imported: { 1: 'a', 2: 'b' }, ...over });

test('decks are the tracked OPF files in every syntax, without the conformance refusals', () => {
  assert.deepEqual(decksOf(['b.opf.yaml', 'a.opf.json', 'a.json', 'conformance/invalid/x.opf.json', 'c.opf.md', 'readme.md', '']), ['a.opf.json', 'b.opf.yaml', 'c.opf.md']);
  assert.deepEqual(decksOf(['x/a.opf.json', 'y/a.opf.json'], 'y/'), ['y/a.opf.json']);
});

test('an embedded file stands as its hash, however large, and everything else is kept', () => {
  const font = 'A'.repeat(20_000_000);
  const drawn = (data) => `<svg><style>src:url(data:font/ttf;base64,${data})</style><text x="1">T</text></svg>`;
  assert.match(plainSvg(drawn(font)), /^<svg><style>src:url\(data:font\/ttf;base64,[0-9a-f]{32}\)<\/style><text x="1">T<\/text><\/svg>$/);
  assert.notEqual(plainSvg(drawn(font)), plainSvg(drawn(`${font}B`)));
  assert.equal(plainSvg(drawn('AAAA')), drawn('AAAA'));
});

test('the exporter\'s own records are not compared', () => {
  assert.equal(comparedPart('ppt/tags/opfDocument.xml'), false);
  assert.equal(comparedPart('ppt/slides/slide1.xml'), true);
  assert.deepEqual(changedNames({ a: '1', b: '2' }, { b: '3', c: '4' }), ['a', 'b', 'c']);
});

test('a moved slide, a changed part, a lost deck and an old file that opens differently are each found', () => {
  assert.deepEqual(compareIndexes({ d: entry() }, { d: entry({ opened: { 1: 'a', 2: 'b' } }), added: entry() }), []);
  assert.deepEqual(compareIndexes({ d: entry() }, { d: entry({ slides: { 1: 'a', 2: 'c' } }) }), [{ deck: 'd', kind: 'slides', names: ['2'] }]);
  assert.deepEqual(compareIndexes({ d: entry() }, { d: entry({ export: { 'ppt/slides/slide1.xml': 'y' } }) }), [{ deck: 'd', kind: 'export', names: ['ppt/slides/slide1.xml'] }]);
  assert.deepEqual(compareIndexes({ d: entry() }, { d: entry({ opened: { 1: 'a' } }) }), [{ deck: 'd', kind: 'import', names: ['2'] }]);
  assert.deepEqual(compareIndexes({ d: entry() }, { d: { error: 'refused' } }), [{ deck: 'd', kind: 'error', names: ['refused'] }]);
  assert.deepEqual(compareIndexes({ d: entry() }, {}), [{ deck: 'd', kind: 'missing', names: [] }]);
  assert.deepEqual(compareIndexes({ d: { error: 'an old form' } }, { d: { error: 'another' } }), [], 'a deck the base refuses proves nothing');
});

test('an approved difference is accepted, and an approval that is no longer needed fails', () => {
  const differences = [{ deck: 'a', kind: 'slides', names: ['1'] }, { deck: 'b', kind: 'export', names: ['p'] }];
  assert.deepEqual(judge(differences, { a: 'approved', c: 'gone' }), { unexpected: [differences[1]], approved: [differences[0]], stale: ['c'] });
});
