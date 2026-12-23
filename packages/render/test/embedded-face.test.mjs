// The registry's embeddable faces encode their data URL when it is first read (src/embedded-face.js), and their bytes are hashed and encoded
// by the runtime where it can (src/sha256.js, src/base64.js). Each must give what the plain JavaScript gave.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {base64, base64Length} from '../src/base64.js';
import {dataUrlLength, embeddedFace, embeddedSource, withFields} from '../src/embedded-face.js';
import {sha256Bytes, sha256Script} from '../src/sha256.js';

const bytes = length => Uint8Array.from({length}, (_, index) => (index * 167 + (index >> 8)) & 255);
const lengths = [0, 1, 2, 3, 55, 56, 63, 64, 65, 1000, 0x6000, 0x6001, 70000];

test('SHA-256 is the same from the runtime and from the script', () => {
  for (const length of lengths) {
    const expected = new Uint8Array(createHash('sha256').update(bytes(length)).digest());
    assert.deepEqual(sha256Script(bytes(length)), expected);
    assert.deepEqual(sha256Bytes(bytes(length)), expected);
  }
  const part = bytes(300).subarray(100, 200);
  assert.deepEqual(sha256Bytes(part), sha256Script(part));
});

test('base64 is the same with every encoder a runtime can have', () => {
  const {Buffer} = globalThis;
  for (const length of lengths) {
    const data = bytes(length + 5).subarray(5), expected = Buffer.from(data).toString('base64');
    assert.equal(base64(data), expected);
    assert.equal(base64Length(data), expected.length);
    globalThis.Buffer = undefined;
    try { assert.equal(base64(data), expected); } finally { globalThis.Buffer = Buffer; }
  }
});

test('a face encodes its data URL when it is read, and copies like plain data', () => {
  let encoded = 0;
  const face = {format: 'ttf', data: Object.assign(bytes(10), {toBase64() { encoded++; return Buffer.from(this).toString('base64'); }})};
  const url = `data:font/ttf;base64,${Buffer.from(bytes(10)).toString('base64')}`;
  const font = embeddedFace({family: 'Example', weight: 400}, face), renamed = withFields(font, {family: 'Other'});
  assert.equal(dataUrlLength(font), url.length);
  assert.equal(embeddedSource(font).data, face.data);
  assert.equal(encoded, 0);
  assert.deepEqual({...font}, {family: 'Example', weight: 400, dataUrl: url});
  assert.equal(renamed.dataUrl, url);
  assert.equal(renamed.family, 'Other');
  assert.equal(JSON.parse(JSON.stringify(font)).dataUrl, url);
  assert.equal(encoded, 1);
  font.dataUrl = 'data:font/ttf;base64,AAAA';
  assert.equal(embeddedSource(font), undefined);
  assert.equal(dataUrlLength(font), 25);
  assert.equal(renamed.dataUrl, url);
});
