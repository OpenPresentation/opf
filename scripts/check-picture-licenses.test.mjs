import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { checkPictures, checkRecord, jpegSize, run } from './check-picture-licenses.mjs';

/** A minimal JPEG header: SOI, an APP0 segment and an SOF0 frame of the given size (enough for jpegSize). */
function fakeJpeg(width, height, extra = 0) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const sof = Buffer.alloc(19);
  sof.set([0xff, 0xc0, 0x00, 0x11, 0x08]);
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.alloc(extra), Buffer.from([0xff, 0xd9])]);
}

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

function record(id, bytes, overrides = {}) {
  return {
    id,
    file: `photos/${id}.jpg`,
    sha256: sha(bytes),
    bytes: bytes.length,
    width: 2400,
    height: 1600,
    group: 'nature',
    mood: 'bright',
    uses: ['full-bleed', 'half'],
    focal: { landscape: { x: 0.5, y: 0.5 }, portrait: { x: 0.4, y: 0.5 }, square: { x: 0.45, y: 0.5 } },
    titleSpace: true,
    alt: 'Low clouds over a calm sea.',
    title: 'Clouds over the sea',
    source: 'Wikimedia Commons',
    page: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
    original: 'https://upload.wikimedia.org/wikipedia/commons/a/aa/Example.jpg',
    author: 'Example Author',
    license: 'CC0-1.0',
    licenseBasis: 'CC0 1.0 dedication by the author',
    evidence: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
    checked: '2026-12-04',
    edits: [],
    ...overrides,
  };
}

function fixture() {
  const a = fakeJpeg(2400, 1600, 10);
  const b = fakeJpeg(2400, 1600, 20);
  const manifest = {
    schema: 1,
    photos: [
      record('sea-and-sky', a),
      record('old-laboratory', b, { license: 'public-domain', licenseBasis: 'US federal government work (NPS)', edits: ['Cropped 6% from the bottom.'] }),
    ],
  };
  const files = new Map([
    ['photos/sea-and-sky.jpg', a],
    ['photos/old-laboratory.jpg', b],
  ]);
  return { manifest, files };
}

test('jpegSize reads the frame size and refuses other bytes', () => {
  assert.deepEqual(jpegSize(fakeJpeg(2400, 1350)), { width: 2400, height: 1350 });
  assert.equal(jpegSize(Buffer.from('not a jpeg')), null);
});

test('a manifest whose records match the files passes', () => {
  const { manifest, files } = fixture();
  assert.deepEqual(checkPictures(manifest, files), []);
});

test('an unlisted file and a record without its file fail', () => {
  const { manifest, files } = fixture();
  files.set('photos/stray.jpg', fakeJpeg(10, 10));
  files.set('photos/notes.txt', Buffer.from('x'));
  files.delete('photos/sea-and-sky.jpg');
  const problems = checkPictures(manifest, files);
  assert.ok(problems.some((p) => p.startsWith('photos/stray.jpg: no record')), problems.join('\n'));
  assert.ok(problems.some((p) => p.startsWith('photos/notes.txt: no record')), problems.join('\n'));
  assert.ok(problems.some((p) => p.includes('sea-and-sky: photos/sea-and-sky.jpg does not exist')), problems.join('\n'));
});

test('a changed file fails on its hash and byte count; a wrong pixel size and an oversized file fail', () => {
  const { manifest, files } = fixture();
  files.set('photos/sea-and-sky.jpg', fakeJpeg(2400, 1600, 11));
  manifest.photos[1].width = 2000;
  let problems = checkPictures(manifest, files);
  assert.ok(problems.some((p) => p.includes('has SHA-256')), problems.join('\n'));
  assert.ok(problems.some((p) => p.includes('bytes, the record says')), problems.join('\n'));
  assert.ok(problems.some((p) => p.includes('is 2400 x 1600, the record says 2000 x 1600')), problems.join('\n'));
  const big = fakeJpeg(3000, 2000);
  const only = { photos: [record('big', big, { width: 3000, height: 2000 })] };
  problems = checkPictures(only, new Map([['photos/big.jpg', big]]));
  assert.ok(problems.some((p) => p.includes('more than 2400')), problems.join('\n'));
});

test('a license other than CC0-1.0 or public-domain fails, and so does one without a basis', () => {
  const bytes = fakeJpeg(2400, 1600);
  for (const license of ['CC-BY-4.0', 'CC0', 'public domain', 'CC-BY-SA-4.0', undefined]) {
    assert.ok(checkRecord(record('x', bytes, { license })).some((p) => p.includes('license')), String(license));
  }
  assert.ok(checkRecord(record('x', bytes, { license: 'public-domain', licenseBasis: '' })).some((p) => p.includes('licenseBasis is missing')));
});

test('a record without source, author, evidence or date fails', () => {
  const bytes = fakeJpeg(2400, 1600);
  const cases = {
    source: 'source is missing',
    author: 'author is missing',
    evidence: 'evidence is not an https URL',
    page: 'page is not an https URL',
    original: 'original is not an https URL',
    checked: 'checked',
  };
  for (const [field, message] of Object.entries(cases)) {
    const problems = checkRecord(record('x', bytes, { [field]: undefined }));
    assert.ok(problems.some((p) => p.includes(message)), `${field}: ${problems.join('\n')}`);
  }
  assert.ok(checkRecord(record('x', bytes, { checked: '2026-13-40' })).some((p) => p.includes('checked')));
  assert.ok(checkRecord(record('x', bytes, { evidence: 'http://example.com/' })).some((p) => p.includes('evidence')));
});

test('malformed ids, files, uses and focal points fail', () => {
  const bytes = fakeJpeg(2400, 1600);
  assert.ok(checkRecord(record('Sea_And_Sky', bytes)).some((p) => p.includes('kebab-case')));
  assert.ok(checkRecord(record('x', bytes, { file: 'photos/y.jpg' })).some((p) => p.includes('file must be photos/x.jpg')));
  assert.ok(checkRecord(record('x', bytes, { uses: ['poster'] })).some((p) => p.includes('uses')));
  assert.ok(checkRecord(record('x', bytes, { focal: { landscape: { x: 2, y: 0 } } })).some((p) => p.includes('focal')));
  assert.ok(checkRecord(record('x', bytes, { edits: [''] })).some((p) => p.includes('edits')));
});

test('the photos package passes', () => {
  const { problems, count } = run();
  assert.deepEqual(problems, []);
  assert.ok(count >= 55 && count <= 70, `about 60 photographs, found ${count}`);
});
