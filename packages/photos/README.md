# @openpresentation/photos

The default photographs of OPF: about sixty pictures of places, work, objects and nature, each CC0 or in the public domain,
for the default themes, the showcase decks, the starter and the layout samples. Every file is a JPEG of 1600 pixels on its
long side (quality 70, sRGB, no metadata). `photos.manifest.json` describes each one: its group (`places`, `work`,
`objects`, `nature`), mood (`bright`, `dark`, `warm`, `neutral`), the uses it suits (`full-bleed`, `half`, `band`, `tile`),
whether it has calm space for a title, focal points for a landscape, portrait and square cut, alt text, and where it came from
(source page, original file, author, license, the page that shows the license, the date it was checked, and any crop).

The package is part of the OpenPresentation/opf workspace. It is not on npm yet (see "Publishing" below); inside the
workspace, depend on it with `"@openpresentation/photos": "workspace:*"`.

## Using a photograph in a deck

An OPF image names its file by path or URL in `image.src`; a local path resolves next to the deck file. In a deck stored in this
repository, give the path relative to the deck, and copy the record's `alt`:

```json
{ "type": "image", "image": { "src": "../../packages/photos/photos/sea-and-sky.jpg", "alt": "<the record's alt>" } }
```

Outside the repository, copy the file beside your deck, or serve the `photos/` folder and give its URL.

From code, look up a record and resolve its file:

```js
import { findPhotos, getPhoto, photoUrl } from '@openpresentation/photos';
import { photoPath } from '@openpresentation/photos/node';

const sea = getPhoto('sea-and-sky');
photoPath('sea-and-sky'); // absolute path of the JPEG in the installed package (Node)
photoUrl('sea-and-sky', 'https://example.org/photos/'); // where you serve the photos/ folder
findPhotos({ use: 'full-bleed', titleSpace: true, mood: 'dark' }); // grounds for a dark cover
```

Use the record's `alt` as the image's alternative text, and its `focal` point for the frame you cut it to.

## The license rule

Only two statuses are allowed: `CC0-1.0`, or `public-domain` with its basis (a work of the U.S. federal government, with the
agency named). Nothing that needs attribution or carries a share-alike or noncommercial condition goes in. The pictures are not
under the package's MIT License; [LICENSES.md](LICENSES.md) explains both statuses. No picture may show a logo, a readable brand
name, a signature, a watermark or an identifiable face. `pnpm check:picture-licenses` (part of `pnpm test`) fails when a file
has no record, a record has no file, a hash, size or byte count differs, a license is not one of the two, or a record lacks
its source, author, evidence page or check date.

## Adding a picture

1. Find it on a page that states CC0 or U.S. federal public domain (Wikimedia Commons with a CC0 or `PD-USGov-*` template and no
   restriction, NASA's image library, The Met's Open Access). Skip copies of stock-site uploads whose CC0 claim cannot be
   checked at the origin.
2. Download the original, look at it at full size, and crop out anything the rule above forbids.
3. Resize it to 1600 px on the long side, JPEG quality 70, sRGB, metadata removed, and save it as `photos/<id>.jpg`
   (`<id>` in kebab case, describing the picture).
4. Add its record to `photos.manifest.json` with every field, the sha256 and byte count of the file, today's date in `checked`,
   and the crop in `edits`.
5. Run `pnpm check:picture-licenses` and `pnpm --filter @openpresentation/photos test`.

## Publishing

The package is `private` until its name exists on npm with the trusted publisher of `npm-publish.yml` (a one-time owner step,
as for `@openpresentation/mcp`; see [DD-10](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/programs/design-defaults/burndown.md)). Then it joins the shared version and the
release lists like the other packages.
