# gallery

The default catalog for Open Presentation: layouts, themes, color schemes and font schemes for OPF decks, published as
[`@openpresentation/gallery`](https://www.npmjs.com/package/@openpresentation/gallery) and previewed at
[pptx.gallery](https://www.pptx.gallery).

It holds every layout, theme, color scheme, font scheme, narrative, audience, purpose and tone that
[OPF](https://openpresentation.org) decks name by id (`layout: "pillars"`, `design: { theme: "night" }`). Engines
never fetch records: a host registers the catalogs it trusts, and this package is the catalog every OPF host registers by
default.

**2.x is the catalog of OPF 0.19.** Its layouts are the 30 OPF 0.19 layouts named by intent, written as templates
(`opf-layout/v1`). 1.x holds the 278 OPF 0.18 layouts. 2.0.0 changed the layouts with no migration path: see
[Layouts](#layouts) and the [changelog](CHANGELOG.md).

Gallery 5.x advances the overall catalog compatibility contract to `4`: a layout record is `direction` and one ordered
list of `regions`, nested for two dimensions, and `areas`, `columns`, `rows` and the `regions` map are gone (FA-33, no
migration path). Those versions predate the shared OPF release line. Every kind's record schema is version `1`, layouts
(`opf-layout/v1`) included; that number is distinct from the overall catalog contract.

## Use

```sh
npm install @openpresentation/gallery
```

```js
import { validate } from "@openpresentation/opf";
import { gallery } from "@openpresentation/gallery";

validate(deck, { catalogs: [gallery] });
```

Pass `catalogs: [gallery]` to every entry point that resolves references: core's `validate`, `paginate`, `embed` and
`resolveSlideContext`, and opf-render, opf-pptx and opf-editor, which pass the option through to core. The first
registered catalog is the default for bare ids. From OPF 0.19, `@openpresentation/opf` depends on this package and its
Node functions (and the `opf` command) register `gallery` when a call names no catalogs; a browser host registers it
itself. Save decks with their records embedded (`embed`), so they draw the same whichever gallery version a host
registers later.

| Export | What it is |
| --- | --- |
| `gallery` | The content records by kind and then by id, without `$schema`, `id` or `x-*` members, with `source: "https://www.pptx.gallery"` |
| `GALLERY_SOURCE` | `https://www.pptx.gallery`, the `source` of a document's `catalogs.default` |
| `CATALOG_SCHEMA` | The overall catalog compatibility contract (also `opf.catalogSchema` in `package.json`): `5` (OPF 0.40) requires font schemes that name `heading` and `body` (4 and earlier wrote `major` and `minor`) and layouts written as `direction` and an ordered `regions` list; every kind's record schema is version `1` |
| `catalogDisplay` | Display metadata for pickers: `chartTypes`, `languages` and `socialPlatforms` by id |
| `catalogIndexes` | Each kind's `index.json`: the record summaries and their content hash (a layout's entry also has its `summary` and `group`) |
| `catalogManifest` | The pptx.gallery commit the 1.x records were taken from, and a content hash per kind |

`@openpresentation/gallery/previews` exports two SVG previews per layout, keyed by the layout id: the layout's sample
slide on the default theme, `studio` (`layoutPreviews`, `layoutPreviewIndex`, `layoutPreviewSlugs`, `getLayoutPreview`,
`hasLayoutPreview`), and the same slide on the dark theme, `night` (`darkLayoutPreviews`, `darkLayoutPreviewIndex`,
`getLayoutPreview(id, "dark")`). Each is drawn by the pinned `@openpresentation/opf-render` with nothing set but the
theme and the layout, a self-contained `<svg>` with a 16:9 viewBox. The sample content is one invented subject (a trust
that keeps a coastal footpath open) written at the density of a designed slide. A preview of a layout with a picture
region embeds a small photograph (a JPEG data URI of at most 640 px); `layoutPreviewSamples` names the photographs of each
preview and [PHOTOS.md](PHOTOS.md) lists them with their author, source and license (CC0 or public domain). The
package has no dependency, not even for its types: `GalleryCatalog` has the shape of core's `Catalog`, so `gallery` is
assignable to it.

## Icon sets

`@openpresentation/gallery/icon-sets` exports `galleryIconSets(load?)`, a catalog of eight icon sets that decks name as `<set>:<name>` in an `icon` field: `lucide:truck` ([Lucide](https://lucide.dev), ISC, 2,052 icons, the default set), `tabler:rocket` ([Tabler outline](https://tabler.io/icons), MIT, 5,701 icons), `phosphor:truck` ([Phosphor](https://phosphoricons.com), MIT, 1,512 icons), `material-symbols:rocket-launch` ([Material Symbols](https://fonts.google.com/icons), Apache-2.0, 3,949 icons) and `health-icons:stethoscope` ([Health Icons](https://healthicons.org), CC0, 775 icons); the last three also as solid shapes under the same names, in `phosphor-fill`, `material-symbols-fill` and `health-icons-fill`. The icon data is plain static files under `dist/icons/`, exported as `@openpresentation/gallery/icons/*` (each set's index with its license and every name, one small file per icon, the whole set in one file, and the search keywords), read one icon at a time, so a host pays for the icons its decks draw and a bundle carries none of the data. Register it beside `gallery`:

```js
import { gallery } from "@openpresentation/gallery";
import { fetchIcons, galleryIconSets } from "@openpresentation/gallery/icon-sets";

const catalogs = [gallery, galleryIconSets()]; // Node, Bun and Deno: the installed files
const served = [gallery, galleryIconSets(fetchIcons("/opf-icons/"))]; // a browser page: dist/icons/ served at /opf-icons/
// A Worker: galleryIconSets(fetchIcons(new URL("/opf-icons/", request.url), env.ASSETS)).
// A server that bundles a set: galleryIconSets({ lucide }), with lucide imported from "@openpresentation/gallery/icons/lucide.icons.json".
```

A bundled Node server deployed with its `node_modules` needs nothing: the files are found as the installed package. A host may serve all of `dist/icons/` or only its 24 set-level `*.json` files (a set is then read whole, once). An icon that cannot be read is an `opf/icon-unknown` finding that says why, and the slide draws without it.

The licenses are in `THIRD-PARTY-NOTICES.md`. See [icons](https://github.com/OpenPresentation/opf/blob/main/docs/icons.md).

## Layouts

A slide names a layout by intent; its content flows into the layout's regions, so no layout fixes a block count.
Variants are design settings on the slide or the deck, not layout ids: cards (`design.surface`), title and content alignment (`design.title.align`, `align`), picture fit
(`image.fit`) and image bullets (`list.bullet`), which a theme can also set, and a mirrored side (`mirror`). A slide with no layout composes
automatically. A deck's own layouts are records of the same schema under `catalogs.custom.layouts`.

| Layout | When to use it |
| --- | --- |
| **Openers and closers** | |
| `cover` | The opening slide: title, subtitle and an optional picture. |
| `section` | A divider between parts: the section title and an optional subtitle. |
| `agenda` | What the talk covers: the parts, as one list that flows into columns when long. |
| `statement` | One message, large and alone. |
| `closing` | The last slide: thanks, the call to action and contact details. |
| **Text** | |
| `text` | Prose. Several blocks sit side by side when short and stack when long. |
| `list` | Bulleted or numbered points; one long list flows into columns. |
| `quote` | One or more quotations with attribution and photo. |
| `two-column` | Two independent columns of any content. |
| **Groups of items** | |
| `pillars` | Two to six ideas of equal weight, as cards. |
| `comparison` | Two options side by side (before and after, pros and cons, us and them), with an optional verdict. |
| `board` | Two to five columns of cards, each under its heading. |
| `process` | Steps in order, in one row. |
| `timeline` | Dated events or a roadmap along one axis, with optional notes. |
| `faq` | Questions with their answers. |
| `pyramid` | Levels that build on each other, as a pyramid, the first at the top. |
| `inverted-pyramid` | Levels that narrow to a point, with the widest first. Editable native shapes in PowerPoint. |
| `matrix` | Four parts of a whole, as the quadrants of a square beside the title. |
| `cycle` | Steps that repeat, as a loop of nodes with arrows beside the title. |
| `chevrons` | Stages in order, as a row of chevrons. |
| `vertical-process` | Steps in order, as boxes joined by arrows in a column beside the title. |
| **Numbers** | |
| `metrics` | One to six headline numbers, with an optional note. |
| `scorecard` | Metrics with commentary or status, as cards. |
| **Visuals** | |
| `image` | One picture edge to edge under an optional title. |
| `image-beside` | A picture or video beside text. |
| `gallery` | One to six framed pictures: a screenshot, a diagram, a photo set. |
| `chart` | One to six charts, with an optional note. |
| `chart-beside` | A chart with the takeaway beside it. |
| `table` | A table across the slide, with an optional note. |
| `table-beside` | A table with commentary beside it. |
| `code` | Source code with the explanation beside it. |
| **Mixed** | |
| `hero` | A lead message with a picture and supporting points. |
| `dashboard` | Headline numbers over charts. |
| `tiles` | One large tile and up to four smaller ones. |
| `team` | People: photo, name and role cards. |
| `logos` | Customer, partner or sponsor logos in a grid of up to 12. |

The 1.x ids `agenda`, `comparison`, `dashboard`, `faq`, `timeline` and `two-column` are 2.x layouts of the same id. Every
other 1.x layout id is gone, with no alias: a deck that names one finds no layout (`opf/unresolved-reference`) and its
slides compose automatically, unless the deck embeds the old record.

### The record

A layout record lays its content out with `direction` and an ordered `regions` list. `direction` (`"row"` or `"column"`,
default `"column"`) says whether the list runs side by side or top to bottom. Each entry is a **region** (`name`, an
optional `size`, and the rules `accepts`, `role`, `flow`, `max`, `bleed`, `anchor`, `empty`) or a **split**
(`direction`, `regions`, an optional `size`) that nests another list, up to four levels of lists (the record's own list is level 1). `size` is a weight (default 1):
siblings share their parent's length in proportion; `"auto"` is the height the content needs and is allowed only in a
column. `title` and `subtitle` are the heading regions and take only `size`. An `anchor` on the record or on a split
applies to every region under it unless the region sets its own, and an omitted `accepts` means every content kind.

```json
{
  "$schema": "https://openpresentation.org/schema/opf-layout/v1",
  "id": "hero",
  "name": "Hero",
  "direction": "column",
  "regions": [
    { "name": "title" },
    {
      "direction": "row",
      "size": 2,
      "regions": [
        { "name": "lead", "accepts": ["text", "quote", "metric"], "role": "primary", "max": 1 },
        { "name": "media", "accepts": ["image", "video"], "role": "media", "max": 1 }
      ]
    },
    { "name": "support", "size": 1, "accepts": ["text", "list", "metric", "group"], "role": "supporting", "flow": "grid" }
  ]
}
```

Core compiles the list to the grid its engine uses, so the same layout draws the same way it did as a grid.

## Versions

The gallery is released with the other OPF packages under one shared version (core, the CLI, the renderer, the PPTX exporter,
the editor and this package from 0.26.0, with MCP joining in 0.27.0). The gallery's earlier line (1.0.0 to 5.0.0) is not continued: those versions stay
on npm, and `latest` points at the shared line, so `^5` consumers keep 5.0.0 and get no further catalog fixes. While the
shared version is 0.x, a breaking change is a minor bump.

- **New records** are allowed in any release.
- **A drawing change** (an existing record draws differently, such as a color scheme with clearer chart colors) is allowed in
  any release too. It is declared in the changelog fragment for the gallery (`drawing: ["layouts:hero"]`), so the release notes
  name every record that looks different.
- **A removed or renamed id, or a new record schema (`CATALOG_SCHEMA`)** is declared the same way and makes the release a minor
  version, never a patch.
- **Text a drawing never shows** (a name, a summary, a tag), the package code and the declarations change no drawing and
  may ship in a patch.
- **From 1.0 on, named looks stay as they are.** Within a major version no id is removed, and the colors, fonts and settings of a
  published theme, color scheme or font scheme do not change, so a file keeps the look it was made with. The default look (`studio`, for
  a file that names no theme) is one of them. A new look is a new record. A layout changes only to fix a fault, declared in a
  `type: fixed` fragment.

The stability check enforces the rule (`pnpm check:stability`, `scripts/gallery-stability.mjs` at the repository root). It runs
on every pull request that touches the records or the engines. The baseline is the `latest` published release. For every
layout, theme, color scheme and font scheme both releases have, it draws a fixture deck with the workspace
`@openpresentation/opf-render`, once per release: for a layout, a slide with sample content in every region (three blocks in a
flowing region, one in a region of `max: 1`) and a slide with every region empty, which exercises collapse; for a design record, a
sample deck. SVG bytes are compared first; a mismatch is rasterized to count the pixels that differ. A changed drawing or a
removed id that no fragment declares fails; a declared id that did not change warns. New ids pass.

## Where the records come from

All records are written here, in `catalog/`, and reviewed as code:

- **Layouts** (`catalog/layouts/`): one short `opf-layout/v1` record per layout (`direction` and an ordered `regions` list).
- **Themes** carry `variants` (below), written with the theme records.
- **The other kinds** (color and font schemes, narratives, audiences, purposes, tones and the display kinds) began as a
  snapshot of the catalog pptx.gallery published at `https://www.pptx.gallery/<kind>/index.json`; the pptx.gallery commit is
  recorded in `catalog/manifest.json` as history. The one-way sync from pptx.gallery was retired with 2.0.0 and its script is
  gone; pptx.gallery consumes the published package.

## Theme variants

A theme record has a `variants` list: `{ "id", "name", "variant" }`, where `variant` is the value of `design.variant` (from
OPF core 0.23.0): a background slot (`"light1"`, `"light2"`, `"dark1"`, `"dark2"`) or `{ "background", "accents" }` with a
permutation of `accent1` to `accent6` to reorder the accents. A variant is a map over the theme's one color scheme, as
PowerPoint's color map is, never a second scheme: dark is the same twelve slots with the text and background roles swapped.
Every theme offers a light and a dark variant: `studio`, `night` and `gazette` name theirs for their grounds, and `minimal`,
`classic` and `bold` offer `light`, `light-alt`, `dark` and `dark-alt`; the variant whose background is the theme's own
`background` is the theme's look (Night's own is `dark1`, so its `dark` is `dark1`; Minimal's is `dark2`). A host applies a variant by writing its `variant`
value to `design.variant`. There is no separate dark theme: the `dark` theme of 3.x is the `dark` variant of any theme.

## Contributing a layout

1. Write the record in `catalog/layouts/<id>.json` (`$schema` `https://openpresentation.org/schema/opf-layout/v1`,
   `id`, `name`, `summary`, `keywords` with its group, `direction`, `regions` and any `design`; see [The record](#the-record)) and add its
   entry (`id`, `name`, `summary`, `group`, `file`) to `catalog/layouts/index.json` in picker order. A new layout gets a
   new id; an existing id never changes meaning.
2. `pnpm rehash` (the index and manifest hashes), write the layout's sample slide in `scripts/editorial-previews.mjs`, then `pnpm previews` (its two SVG previews).
3. Run `pnpm test` and `pnpm check:stability`. A new layout passes; if the check reports a changed record, restore it or
   declare it in the changelog fragment (a removed id needs a minor release).
4. Open a pull request with a `changes/<slug>.md` fragment (`packages: [gallery]`).

See [CONTRIBUTING.md](CONTRIBUTING.md) for the checks, the version rule and the license.

## License

[MIT](LICENSE). The records, the previews and the code are all under it; `pnpm check:license` checks it. The photographs some previews embed are not: each is CC0 or in the public domain, as [PHOTOS.md](PHOTOS.md) lists.

### Editorial layout defaults

Compact quote, headline-metric and image-side explanation regions opt into `anchor: { "y": "middle" }`. Long text, lists and analytical views retain top alignment. A pin still selects a named region; its anchor governs content placement within that region. Centering needs a core engine that measures the content kind; older engines may keep unsupported kinds at the top. Explicit deck and slide design continues to override catalog defaults.

The sample slides in `scripts/editorial-previews.mjs` use invented content (one subject for every layout) and are separate from the unchanged filled/empty stability fixtures. A sample names its layout and sets nothing else, so the preview shows what the layout and the theme give; FAQ samples pair questions with answers, and process samples show ordered actions. The photographs are small copies of pictures of `packages/photos`, written to `scripts/sample-photos/` by `node scripts/build-sample-photos.mjs` and committed.
