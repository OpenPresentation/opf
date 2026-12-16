// DD-12: the small copies of photographs the layout previews embed (scripts/sample-photos/) are the committed files the
// index describes, and each one's license and source are those of the photo set's manifest (packages/photos).
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {test} from 'node:test';
import {QUALITY, WIDTHS} from '../scripts/build-sample-photos.mjs';

const root = new URL('../scripts/sample-photos/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../../photos/photos.manifest.json', import.meta.url), 'utf8'));

test('every copy is the file its record describes, and no other file is there', () => {
  assert.deepEqual(index.photos.map(photo => photo.id), Object.keys(WIDTHS));
  assert.equal(index.quality, QUALITY);
  for (const photo of index.photos) {
    const bytes = readFileSync(new URL(photo.file, root));
    assert.equal(bytes.length, photo.bytes, photo.id);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), photo.sha256, photo.id);
    assert.ok(Math.max(photo.width, photo.height) <= 640, `${photo.id}: at most 640 px on the long side`);
    assert.equal(Math.max(photo.width, photo.height), WIDTHS[photo.id], photo.id);
  }
  assert.deepEqual(readdirSync(root).sort(), ['index.json', ...index.photos.map(photo => photo.file)].sort());
  assert.ok(index.photos.reduce((sum, photo) => sum + photo.bytes, 0) < 300_000, 'the copies stay small: every preview embeds one');
});

test('every copy keeps the license, author, source, alt text and focal points of its photograph', () => {
  for (const photo of index.photos) {
    const record = manifest.photos.find(entry => entry.id === photo.id);
    assert.ok(record, `${photo.id} is a photograph of packages/photos`);
    assert.equal(photo.sourceSha256, record.sha256, `${photo.id}: made from the current file (run scripts/build-sample-photos.mjs)`);
    assert.ok(['CC0-1.0', 'public-domain'].includes(photo.license), photo.id);
    for (const key of ['license', 'licenseBasis', 'author', 'source', 'page', 'alt']) assert.equal(photo[key], record[key], `${photo.id}: ${key}`);
    assert.deepEqual(photo.focal, record.focal, photo.id);
  }
});
