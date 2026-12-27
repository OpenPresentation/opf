# Pictures

A picture is written the same way wherever a deck shows one: `image`, `background`, an organization's `logo`, a quote's or a speaker's
`photo`, a card's `surface.image`, a `watermark`, and an `icon` whose file is an SVG.

| Write | Example | Where the picture is |
|---|---|---|
| A library's picture | `"opf-maps:us-states"` | In a picture library the host registered |
| A web address | `"https://cdn.acme.com/team.jpg"` | On the web, at an https address |
| A file path | `"photos/team.jpg"`, `"./team.jpg"`, `"/srv/team.jpg"`, `"C:/Pictures/team.jpg"` | On the computer that draws the deck; a relative path starts at the deck's folder |
| A deck asset | `"asset:team"` | Under `assets` in the deck: any form of this table, or the picture itself as a data URI |
| A data URI | `"data:image/png;base64,..."` | In the deck, at the place that shows it. For a small one only: put a longer one in `assets`, the last key of the file, so that the slides stay readable |

The object form holds the same source in `src`, with its own `alt`: `{ "src": "opf-maps:us-states", "alt": "Where we sell" }`.

A name or an address keeps the deck small, but the picture is fetched when the deck is drawn. A data URI needs no connection and makes
the deck larger; put it under `assets`, so the slides stay readable and the picture is written once.

## Picture libraries

A library's picture is `<library>:<picture>`, as an icon is `<set>:<name>` ([Icons](icons.md)).

```json
{
  "assets": { "region": { "src": "opf-maps:us-states", "alt": "Our 12 sales regions" } },
  "slides": [
    { "title": "Where we sell", "image": "opf-maps:us-states" },
    { "title": "Our regions", "image": "asset:region" },
    { "title": "Thank you", "design": { "background": "opf-backgrounds:dune" } }
  ]
}
```

- The library supplies the picture's address, its description (`alt`) and its credit. A background also takes the library's
  `appearance` (dark or light) and `focus`. **What the deck writes wins.**
- A library's name has at least two characters, so `C:/Pictures/team.jpg` is a file. `asset`, `blob`, `data`, `file`, `http`, `https`,
  `pkg`, `slide` and `var` are never libraries. In an `icon`, an icon set of the same id comes first.
- A name no library has draws the unavailable-image placeholder. The CLI's `validate` and every export report it as `picture-unknown`,
  with the nearest names. `picture-unloaded` means the library has the picture but could not be read.

Core bundles no library. The libraries named in the examples stand for the ones a host registers.

## Registering a library

A host registers libraries on a catalog, as `pictureLibraries`: each a record, or a function that loads one.

```js
import { convert } from "@openpresentation/opf";

const acme = {
  source: "https://brand.acme.com",
  pictureLibraries: {
    acme: {
      name: "Acme brand pictures",
      license: "Acme internal",
      pictures: {
        logo: { src: "https://brand.acme.com/logo.svg", png: "https://brand.acme.com/logo.png", alt: "Acme" },
      },
    },
    "acme-photos": async ({ pictures }) => fetchRecord(pictures), // only the names the deck uses
  },
};
await convert(deck, { format: "pptx", catalogs: [acme] });
```

| Field of a picture | Meaning |
|---|---|
| `src` | The file: an https address or a data URI. A library cannot name a file of the computer that draws the deck. |
| `png` | An SVG's PNG copy, for a host that cannot make one |
| `alt`, `title`, `credit` | What the picture shows, its title and whom to credit (`credit` can also stand on the library) |
| `appearance`, `focus` | `dark` or `light`, and the point to keep in view, for a background |
| `mediaType`, `width`, `height` | The file's type and its size in pixels |

A loader that returns only the pictures it was asked for lists every name in `names`, so a wrong name gets suggestions.

| Function | What it does |
|---|---|
| `resolvePicture(name, { catalogs })` | Looks up one name: address, PNG copy, description, credit and license. It does not read the picture. |
| `expandPictures(deck, { catalogs, raster?, remember? })` | Returns a copy of the deck in which each name is an entry of `assets`, with the pictures `used` and the names `missing`. `raster: true` takes the PNG copies. |

The Node file API, the CLI and `toPptx` call `expandPictures` themselves. A host that draws with `toSvg` calls it first and draws the
`document` it returns.

An editor that draws the deck as written answers a library's name in its `imageResolver`, and awaits
`expandPictures(deck, { catalogs, remember: true })` before it draws. The slides then take the library's `appearance` and `focus` for a
background, and draw an icon that names a library's SVG, as the export does. What is remembered is kept by name for the whole process,
so a server that draws the decks of several customers leaves `remember` out and draws the `document`.

An MCP server passes its libraries as `sources.pictureLibraries`; the viewer, which may load nothing from the web, then gets each picture
from the server ([Picture libraries for a hosted viewer](mcp.md#host-it)).

A PowerPoint file holds the picture itself, so an imported deck has the picture and not its library name.
