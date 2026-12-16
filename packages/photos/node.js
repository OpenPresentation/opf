// @openpresentation/photos/node: the absolute file path of a photograph in the installed package (Node only).
import { fileURLToPath } from 'node:url';
import { photoUrl } from './index.js';

export * from './index.js';

/** The absolute path of a photograph's JPEG file. */
export function photoPath(id) {
  return fileURLToPath(photoUrl(id));
}
