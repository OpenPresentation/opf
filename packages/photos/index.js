// @openpresentation/photos: the default photographs of OPF (DD-10) and their license manifest.
// Every picture is CC0-1.0 or in the public domain; photos.manifest.json records the source, author, license, evidence and
// edits of each file, and `pnpm check:picture-licenses` keeps the files and the records equal. Edge-safe: no Node built-in
// is imported here (photoPath, which needs one, is in ./node.js).
import manifest from './photos.manifest.json' with { type: 'json' };

export { manifest };

/** Every photograph record, in manifest order. */
export const photos = manifest.photos;

const byId = new Map(photos.map((photo) => [photo.id, photo]));

/** The record of one photograph, or undefined. */
export function getPhoto(id) {
  return byId.get(id);
}

/** The ids of every photograph, in manifest order. */
export function photoIds() {
  return photos.map((photo) => photo.id);
}

/**
 * Photographs that match every given filter: `group`, `mood`, `use` (one of the record's `uses`) and `titleSpace`.
 * An empty filter returns every photograph.
 */
export function findPhotos({ group, mood, use, titleSpace } = {}) {
  return photos.filter(
    (photo) =>
      (group === undefined || photo.group === group) &&
      (mood === undefined || photo.mood === mood) &&
      (use === undefined || photo.uses.includes(use)) &&
      (titleSpace === undefined || photo.titleSpace === titleSpace),
  );
}

function required(id) {
  const photo = byId.get(id);
  if (!photo) throw new Error(`@openpresentation/photos: no photograph with the id ${JSON.stringify(id)}`);
  return photo;
}

/**
 * The URL of a photograph's file. With `base` (a URL string or URL ending in "/", where the package's `photos/` folder is
 * served), the URL under it; without, the file inside this installed package (a file: URL in Node, a bundler asset URL
 * elsewhere).
 */
export function photoUrl(id, base) {
  const photo = required(id);
  if (base !== undefined) return new URL(photo.file.replace(/^photos\//, ''), base).href;
  return new URL(`./${photo.file}`, import.meta.url).href;
}

/** The package-relative path of a photograph's file, `photos/<id>.jpg`. */
export function photoFile(id) {
  return required(id).file;
}
