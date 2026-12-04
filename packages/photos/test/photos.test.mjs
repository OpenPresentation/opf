import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { findPhotos, getPhoto, manifest, photoFile, photoIds, photos, photoUrl } from '../index.js';
import { photoPath } from '../node.js';

test('the manifest lists about sixty photographs with unique ids', () => {
  assert.equal(manifest.schema, 1);
  assert.equal(manifest.name, '@openpresentation/photos');
  assert.equal(photos.length, 63, 'the owner-approved set of DD-10 has 63 photographs');
  assert.equal(new Set(photoIds()).size, photos.length);
});

test('every photograph resolves to its file in the package', () => {
  for (const id of photoIds()) {
    const file = photoPath(id);
    assert.ok(existsSync(file), file);
    assert.equal(statSync(file).size, getPhoto(id).bytes);
    assert.equal(photoFile(id), `photos/${id}.jpg`);
    assert.ok(photoUrl(id).startsWith('file:') && photoUrl(id).endsWith(`/photos/${id}.jpg`));
  }
});

test('photoUrl puts the file under a served base', () => {
  const [first] = photos;
  assert.equal(photoUrl(first.id, 'https://example.org/assets/photos/'), `https://example.org/assets/photos/${first.id}.jpg`);
  assert.throws(() => photoUrl('no-such-photo'), /no photograph with the id/);
  assert.equal(getPhoto('no-such-photo'), undefined);
});

test('findPhotos filters by group, mood, use and title space', () => {
  assert.equal(findPhotos().length, photos.length);
  for (const group of ['places', 'work', 'objects', 'nature']) {
    const found = findPhotos({ group });
    assert.ok(found.length > 0, group);
    assert.ok(found.every((photo) => photo.group === group));
  }
  const bleed = findPhotos({ use: 'full-bleed', titleSpace: true });
  assert.ok(bleed.length >= 12, `at least 12 full-bleed grounds with title space, found ${bleed.length}`);
  assert.ok(bleed.every((photo) => photo.uses.includes('full-bleed') && photo.titleSpace));
});

test('the package ships its files and license notes', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  for (const file of ['photos', 'photos.manifest.json', 'LICENSES.md', 'LICENSE', 'index.js', 'index.d.ts', 'node.js', 'node.d.ts']) assert.ok(pkg.files.includes(file), file);
  const notes = readFileSync(new URL('../LICENSES.md', import.meta.url), 'utf8');
  assert.match(notes, /CC0/);
  assert.match(notes, /public domain/i);
});
