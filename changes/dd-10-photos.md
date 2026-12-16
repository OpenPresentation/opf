---
type: added
packages: []
---
DD-10: `packages/photos` (`@openpresentation/photos`, private until its first publish): the default photographs for the themes, showcase decks, starter and layout samples, each CC0-1.0 or a U.S. federal public-domain work, as 2400 px JPEGs with `photos.manifest.json` (source page, original file, author, license and its basis, evidence page, check date, crops, group, mood, uses, focal points and alt text per picture) and a small ESM entry (`getPhoto`, `findPhotos`, `photoUrl`, and `photoPath` from `./node`). `pnpm check:picture-licenses` fails on a file without a record, a record without a file, a changed hash or size, a license other than CC0 or public domain, or a record without its source, author, evidence or date.
