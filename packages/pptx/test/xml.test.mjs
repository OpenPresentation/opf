// The XML parser every reader shares (src/xml.js) keeps the trees of one file while it is read or written.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {XMLParser as Parser} from 'fast-xml-parser';
import {XMLParser, keepParsedXml} from '../src/xml.js';

const xml = '<p:sld xmlns:p="urn:p"><p:cSld name="a &amp; b"><p:sp id="1"> one </p:sp><p:sp id="2"/><p:sp id="3"><a:t>x</a:t></p:sp></p:cSld></p:sld>';
const plain = {ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false};

test('it gives the trees of fast-xml-parser', async () => {
  for (const options of [plain, {...plain, preserveOrder: true}, {...plain, removeNSPrefix: true}, {...plain, isArray: name => name === 'p:cSld'}]) {
    const expected = new Parser(options).parse(xml), parser = new XMLParser(options);
    assert.deepEqual(parser.parse(xml), expected);
    await keepParsedXml(async () => { for (let turn = 0; turn < 3; turn++) assert.deepEqual(parser.parse(xml), expected); });
  }
});

test('a caller that changes its tree changes no other reader\'s', () => keepParsedXml(async () => {
  const one = new XMLParser(plain), other = new XMLParser({...plain}), expected = new Parser(plain).parse(xml);
  const tree = one.parse(xml);
  tree['p:sld']['p:cSld']['p:sp'].length = 0;
  delete tree['p:sld']['xmlns:p'];
  assert.deepEqual(other.parse(xml), expected);
  assert.deepEqual(one.parse(xml), expected);
}));

test('parsers with other options, and XML that cannot be parsed, are not mixed up', () => keepParsedXml(async () => {
  new XMLParser(plain).parse(xml);
  const ordered = {...plain, preserveOrder: true};
  assert.deepEqual(new XMLParser(ordered).parse(xml), new Parser(ordered).parse(xml));
  const deep = '<a>'.repeat(200) + '</a>'.repeat(200);
  for (let turn = 0; turn < 2; turn++) assert.throws(() => new XMLParser(plain).parse(deep));
}));
