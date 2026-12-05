#!/usr/bin/env node
// DD-10: every photograph in packages/photos is CC0 or public domain, and the manifest says so for exactly the files that ship.
// packages/photos/photos.manifest.json holds one record per file of packages/photos/photos/. This check fails when
//   1. a file under photos/ has no record, or a record names a file that does not exist (no unlisted file, no missing file);
//   2. a file's SHA-256, byte count or JPEG pixel size differs from its record, or its long side is over LONG_SIDE;
//   3. a license is not `CC0-1.0` or `public-domain`, or has no basis (`licenseBasis`);
//   4. a record lacks its source, source page, original URL, author, license evidence URL or the date the license was checked
//      (YYYY-MM-DD), or its alt text, group, mood, uses, focal points or edits list is malformed.
//   node scripts/check-picture-licenses.mjs [package directory]
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PACKAGE_DIR = path.join(root, 'packages', 'photos');
export const LICENSES = ['CC0-1.0', 'public-domain'];
export const GROUPS = ['places', 'work', 'objects', 'nature'];
export const MOODS = ['bright', 'dark', 'warm', 'neutral'];
export const USES = ['full-bleed', 'half', 'band', 'tile'];
export const LONG_SIDE = 1600;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const DATE = /^\d{4}-\d{2}-\d{2}$/u;
const SHA256 = /^[0-9a-f]{64}$/u;
const TEXT_FIELDS = ['source', 'author', 'licenseBasis', 'alt', 'title'];
const URL_FIELDS = ['page', 'original', 'evidence'];

const isText = (value) => typeof value === 'string' && value.trim().length > 0;
const isHttpsUrl = (value) => {
  if (!isText(value)) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};
const isValidDate = (value) => DATE.test(value ?? '') && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
const isFocal = (point) => point && typeof point === 'object' && [point.x, point.y].every((n) => typeof n === 'number' && n >= 0 && n <= 1);

/** Width and height from a JPEG's first start-of-frame marker, or null when the bytes are not a JPEG. */
export function jpegSize(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    const length = bytes.readUInt16BE(offset + 2);
    // SOF0 to SOF15, except DHT (C4), JPG (C8) and DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

/** Problems with one record's own fields (not its file). */
export function checkRecord(record, where = record?.id ?? '(record)') {
  const problems = [];
  const say = (text) => problems.push(`${where}: ${text}`);
  if (!record || typeof record !== 'object') return [`${where}: not an object`];
  if (!ID.test(record.id ?? '')) say(`id ${JSON.stringify(record.id)} is not a kebab-case id`);
  if (record.file !== `photos/${record.id}.jpg`) say(`file must be photos/${record.id}.jpg, found ${JSON.stringify(record.file)}`);
  if (!SHA256.test(record.sha256 ?? '')) say('sha256 is not 64 lowercase hex digits');
  for (const field of ['bytes', 'width', 'height']) if (!Number.isInteger(record[field]) || record[field] <= 0) say(`${field} is not a positive whole number`);
  if (!LICENSES.includes(record.license)) say(`license ${JSON.stringify(record.license)} is not one of ${LICENSES.join(', ')}`);
  for (const field of TEXT_FIELDS) if (!isText(record[field])) say(`${field} is missing`);
  for (const field of URL_FIELDS) if (!isHttpsUrl(record[field])) say(`${field} is not an https URL`);
  if (!isValidDate(record.checked)) say(`checked ${JSON.stringify(record.checked)} is not a YYYY-MM-DD date`);
  if (!GROUPS.includes(record.group)) say(`group ${JSON.stringify(record.group)} is not one of ${GROUPS.join(', ')}`);
  if (!MOODS.includes(record.mood)) say(`mood ${JSON.stringify(record.mood)} is not one of ${MOODS.join(', ')}`);
  if (!Array.isArray(record.uses) || record.uses.length === 0 || record.uses.some((use) => !USES.includes(use))) say(`uses must be a nonempty list of ${USES.join(', ')}`);
  if (typeof record.titleSpace !== 'boolean') say('titleSpace is not true or false');
  if (!record.focal || !['landscape', 'portrait', 'square'].every((frame) => isFocal(record.focal[frame]))) say('focal needs landscape, portrait and square points with x and y from 0 to 1');
  if (!Array.isArray(record.edits) || record.edits.some((edit) => !isText(edit))) say('edits must be a list of sentences (empty when the picture was only resized)');
  return problems;
}

/**
 * Problems for a manifest against the files that ship. `files` maps each file under the package's photos/ folder
 * (`photos/<name>`) to its bytes.
 */
export function checkPictures(manifest, files) {
  const problems = [];
  if (!manifest || !Array.isArray(manifest.photos)) return ['photos.manifest.json: no photos list'];
  const seen = new Set();
  for (const [index, record] of manifest.photos.entries()) {
    const where = isText(record?.id) ? record.id : `photos[${index}]`;
    problems.push(...checkRecord(record, where));
    if (seen.has(record?.file)) problems.push(`${where}: ${record.file} has two records`);
    seen.add(record?.file);
    const bytes = files.get(record?.file);
    if (!bytes) {
      problems.push(`${where}: ${record?.file} does not exist`);
      continue;
    }
    if (bytes.length !== record.bytes) problems.push(`${where}: ${record.file} has ${bytes.length} bytes, the record says ${record.bytes}`);
    const digest = createHash('sha256').update(bytes).digest('hex');
    if (digest !== record.sha256) problems.push(`${where}: ${record.file} has SHA-256 ${digest}, the record says ${record.sha256}`);
    const size = jpegSize(bytes);
    if (!size) problems.push(`${where}: ${record.file} is not a JPEG`);
    else {
      if (size.width !== record.width || size.height !== record.height) problems.push(`${where}: ${record.file} is ${size.width} x ${size.height}, the record says ${record.width} x ${record.height}`);
      if (Math.max(size.width, size.height) > LONG_SIDE) problems.push(`${where}: ${record.file} is ${Math.max(size.width, size.height)} px on the long side, more than ${LONG_SIDE}`);
    }
  }
  for (const file of files.keys()) if (!seen.has(file)) problems.push(`${file}: no record in photos.manifest.json`);
  return problems;
}

/** The files under `<dir>/photos`, recursively, as `photos/<relative path>` mapped to their bytes. */
export function readPhotoFiles(dir) {
  const files = new Map();
  const walk = (folder) => {
    if (!existsSync(folder)) return;
    for (const name of readdirSync(folder).sort()) {
      const full = path.join(folder, name);
      if (statSync(full).isDirectory()) walk(full);
      else files.set(path.relative(dir, full).split(path.sep).join('/'), readFileSync(full));
    }
  };
  walk(path.join(dir, 'photos'));
  return files;
}

export function run(dir = PACKAGE_DIR) {
  const manifestFile = path.join(dir, 'photos.manifest.json');
  if (!existsSync(manifestFile)) return { problems: [`${manifestFile}: missing`], count: 0 };
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const files = readPhotoFiles(dir);
  return { problems: checkPictures(manifest, files), count: manifest.photos?.length ?? 0, bytes: [...files.values()].reduce((sum, b) => sum + b.length, 0) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { problems, count, bytes } = run(process.argv[2] ? path.resolve(process.argv[2]) : PACKAGE_DIR);
  if (problems.length) {
    for (const problem of problems) console.error(`check:picture-licenses: ${problem}`);
    process.exit(1);
  }
  console.log(`check:picture-licenses: ${count} photographs, all CC0-1.0 or public domain with source, author, evidence and date; files match (${(bytes / 1048576).toFixed(1)} MB)`);
}
