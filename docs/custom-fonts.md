# Your own fonts

A deck names its fonts. Your app decides which font files it can load and what to draw when one is missing. This page covers both, with
every option there is today.

| You want | Use |
| --- | --- |
| A deck in your brand's font | [a font scheme](#choose-fonts-in-a-deck) that names it, and the files |
| The same font files for every deck | [a font profile](#a-font-profile), or a folder of files |
| Another font drawn when one is missing | `aliases` in the profile |
| Proof of what was drawn | [the font report](#see-what-was-drawn) |

Nothing here reads the fonts installed on the machine, and a deck can never load a font file by itself.

## Choose fonts in a deck

`fontScheme` takes a font family for headings (`major`), body text (`minor`) and code. One run of text can name its own.

```json
{
  "design": { "fontScheme": { "heading": "Acme Sans", "body": "Acme Sans", "code": "Roboto Mono" } },
  "slides": [{ "title": "Quarterly review", "text": [{ "text": "Signed, " }, { "text": "the board", "fontFamily": "Acme Script" }] }]
}
```

To use one scheme in many decks, put it in a catalog of your own: `{ source: "pkg:@acme/opf-catalog", fontSchemes: { brand: { ... } } }`, passed
as `catalogs` beside `gallery`. The deck then says `"fontScheme": "acme:brand"`. A scheme only names fonts. It holds no files.

## A font profile

A font profile is one JSON file with what your app loads for every deck. Keep it beside the font files.

```json
{
  "format": "opf-font-profile/v1",
  "name": "Acme brand",
  "faces": [
    { "file": "fonts/AcmeSans-Regular.ttf", "family": "Acme Sans" },
    { "file": "fonts/AcmeSans-Bold.ttf", "family": "Acme Sans", "weight": 700 }
  ],
  "aliases": { "Old Acme Sans": "Acme Sans" }
}
```

| Key | What it does |
| --- | --- |
| `format` | Always `"opf-font-profile/v1"`. |
| `name` | A label for people. |
| `faces` | The font files: `file` (a `.ttf` or `.otf` in the profile's folder or below it), `family`, and `weight` (400), `italic` (false), `sha256` and `license` when they apply. With `sha256`, another file under the same name is refused. |
| `aliases` | For a family you do not have, the family to draw instead: one of your faces, or a font OPF ships. |
| `substitutionPolicy` | What OPF's own replacements may do for the rest: `"visual"` (the default), `"metric"` (only fonts with the same widths, such as Arimo for Arial) or `"none"`. |
| `fallbackFamily` | Drawn when nothing else serves a family. |

A font is looked for in this order: your files and the fonts OPF ships, then `aliases`, then OPF's replacements, then `fallbackFamily`.

The profile is checked as a whole before anything is drawn. A misspelled key, a file outside the folder, a missing or changed file, the same
style twice, or an alias that leads nowhere is an error that says where it is.

Give the file wherever a font folder goes:

```sh
opf convert deck.opf.md deck.pdf --fonts brand.opf-fonts.json
```

```js
await opf.convert("deck.opf.md", "deck.pptx", { fonts: "brand.opf-fonts.json" });
```

For a fonts handle you keep, or on a server or page without files, turn the profile into the options of `loadFonts`:

```js
import { fontProfileOptions } from "@openpresentation/opf-render/font-profile";
import { loadFonts } from "@openpresentation/opf-render/fonts-node";

const options = await fontProfileOptions(profile, { read: (file) => brandFiles.get(file) }); // bytes
const fonts = await loadFonts({ pack: "office", ...options });
// In a page or on an edge server: loadPreviewFonts(root, { registryOptions: options })
```

Two apps, or two customers of one app, each load their own handle. Neither sees the other's files, even when the family names are the same.

## Files without a profile

- `--fonts <folder>` and `fonts: "folder"` load every `.ttf` and `.otf` file of a folder. The names come from the files.
- `loadFonts({ faces, aliases, substitutionPolicy, fallbackFamily })` takes the same settings in code, with `faces` as `{ path }` or `{ data }`.

## See what was drawn

`opf doctor` prints one line per font and style: what the deck asks for, what is drawn, why, and on which slides.

```sh
opf doctor deck.opf.md --fonts brand.opf-fonts.json --format text
```

```text
Fonts this deck asks for, and what is drawn:
  Acme Sans 700      Acme Sans 700  itself                    slide 1
  Aptos 700          Intos 700      replacement (same widths)  slide 2
  Old Acme Sans 400  Acme Sans 400  your alias                slides 1, 2
```

The JSON report has the same rows under `deckFonts.drawn`, and `fontReport(deck, { fonts, catalogs })` of `/font-profile` gives them in code.
`opf convert` also reports each replaced font as a `fonts/font-substituted` finding.

## What a replacement changes

- **Preview, PNG, PDF and SVG** show the font that was drawn.
- **PowerPoint** keeps the name the deck chose, so the deck looks right wherever that font is installed. To write another name, change the
  deck's `fontScheme`, or export with `--typefaces safe`.
- **Embedding.** A PowerPoint file carries the openly licensed fonts OPF knows, not your private ones: whoever opens it needs them installed. A
  PDF carries the letters it draws when the font file allows it. `license` in a profile is a note for you. It gives no right to share a font.

How close each replacement is, and why, is in [measured fonts and reproducible previews](font-fidelity.md).
