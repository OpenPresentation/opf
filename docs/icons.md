# Icons

An `icon` puts a small drawing on a chip beside a list entry, above a metric or at the top of a group, as Claude Design draws a feature
list or a "what we will cover" card (LH-14). Icons are decoration: they never cost text its size, and they are drawn only where the
author gave one. OPF never invents an icon.

```json
{
  "title": "What is new in the 5.0 release",
  "list": [
    { "text": "Offline mode", "description": "Keep working without a connection.", "icon": "lucide:wifi-off" },
    { "text": "Shared workspaces", "description": "One place for a team's files.", "icon": "lucide:users" }
  ]
}
```

## Where an icon goes

| Field | Drawn |
| --- | --- |
| `list[].icon` (a `ListItem` object) | On a chip in the marker column, in place of the bullet, centered on the entry's first line. Every entry of the list keeps the column, so the texts start at one edge; an entry without an icon keeps its bullet there, centered in the column (LH-174), unless `design.list.bullet` is `none`. First-level entries of an unnumbered list only; in a nested list (RR-105) the first-level entries draw their chips and a nested entry keeps its bullet, under its entry's text, with a nested list's 1.1 em hanging indent. A ruled list (`listStyle: "rows"`) sets the chips at the start of its labels. A short list that is the whole body draws as icon cards (below), numbered or not. |
| `metric.icon` | On a chip above the metric, at its alignment (centered, or at the start of a start-aligned metric). |
| `metric.gauge.icon` (OPF 0.40) | Repeated along a gauge whose `style` is `icons`, with no chip: filled up to the value in its color, the rest gray. A picture, or an icon in several colors, draws circles instead. |
| `chart.pictogram.icon` (OPF 0.40) | Repeated along each row of a `pictogram` chart, with no chip, in the row's color. A picture, or an icon in several colors, draws circles instead. |
| `icon` on a group (a block with `blocks`) | On a chip at the top start edge of the group, above its heading (its eyebrow), inside a group drawn on a card. A person drawn as a portrait card (LH-132) draws no chip; the icon is reported `icon-dropped`. |
| `icon` on a slide (FR-16) | The slide's mark, **without a chip** unless its icon's `chip` sets a `shape` (FR-12: then a one-color mark sits on that chip as a group's icon does, the fields its look leaves out from `design.icon`; without a `shape`, only the mark's own look applies: `icon: { "name": "lucide:compass", "color": "accent2", "size": 64 }` colors and sizes the glyph, and its `color` wins over its chip's), at the top of its heading group (above the tag, the title or the subtitle, whichever comes first), at the side the title is aligned to, in a box 48 reference px high (`HEADING_MARK_SIZE`, scaled with the slide; the mark's `icon.size` sets it). Its foot stands three quarters of a gap (18 reference px at the default gap) above the cap height of the next heading, so a large title stands as far under it as a tag. A one-color mark is drawn in the primary color (the text color where the primary is under 3:1 on the background); a multicolor SVG in its own colors, as wide as its aspect ratio gives (at most 4 times its height). It can be the organization's logo: `var:organization.logo.icon` (or another shape, or `var:organization.<id>.logo.icon`) draws that logo's SVG, its `onLight` or `onDark` file chosen for the slide's background, and the PowerPoint export tags the mark with the reference; a raster logo is not a mark (`opf/icon-invalid`). The mark moves with the heading group (a cover's centered headings, a title beside the body) and takes its room from the body; it is not a guarded rule, so it is always drawn. A slide with no tag, title or subtitle draws none and reports `icon-dropped`. A slide split onto continuation slides repeats it, as it repeats the title. |
| `icon` on a shape (an overlay shape in `shapes`, or a shape block) (FR-12) | Inside the shape, with no chip (the shape is its chip), in its color (`icon: { "name": "lucide:clock", "color": "accent2" }`): before its text, the two aligned as one group, or centered without text. Vertical text drops it (`icon-dropped`). It never moves other content and is not part of the size guard. |
| `icon` of a table cell (OPF 0.40) | In the cell with no chip, alone (with an `alt`) or before the cell's `value`, a little larger than the table's text. `{ "name", "color", "size" }` sets its look; `design.icon` does not apply. An icon that means no (`minus`, `x`) is gray. See [Table styles, icons and gaps](content-payloads.md#table-styles-icons-and-gaps). |

A list with icons is never drawn with step badges, numerals or check-mark tiles: its chips take the marker column those draw in.
`bullets` entries and nested entries take no icon.

### Icon cards (LH-165)

A slide whose whole body is one list of 2 to 8 first-level entries, each with an `icon` that resolves, a label of at most 48
characters and 7 words and at most a description of 160 characters, draws the list as a grid of equal cards that take the body's
height (or its layout region's), as Claude Design draws a set of features or an agenda:

- **Grid.** Two to four cards a row, every row full but the last, which is at most one card short and centered under the others
  (`cardGridColumns`: 4 cards as 2 x 2 or one row, 6 as 3 x 2 or 2 x 3, 8 as 4 x 2, 3 x 3 + 2 or 2 x 4). The cards keep the list's
  order, row by row from the start edge (the right in a right-to-left deck).
- **Card.** The theme's card surface and border (the card neutral, as LH-137's check-mark tiles), the chip at the top start, the label
  bold, the description under it at 0.82 of the label's size (as a ruled row's). The chip stands above the label, beside the label and
  its description, or beside the label with the description under both across the card, whichever lets the text be largest (then on
  the fewest lines). The chips on cards are solid in the primary with the glyph in the color that reads on it, on light and dark slides.
- **Numbers.** A numbered list, or an agenda's list (a `numbered` region such as `agenda`'s body), keeps its numbers as
  numerals in the accent at the top end of each card ("01", "02"); a numbered list's numerals carry the list number, so a PPTX import
  gives the list its `numbering` back.
- **Size.** The text starts at the size the list has and grows by steps of the type scale, up to LH-05's 56 px (one size on every
  card, the description always 0.82 of the label), while every card holds its text without a split word and either the tallest card's
  text takes at most 80% of its card or the text covers at most 60% of the body (LH-48's fill), so a row of cards fills its cards. A
  label never takes more lines than it has at the starting size, except that a label of three words or more may take two (a two-word
  label stays on one line). Icon cards never set text smaller: they are tried on top of the rules the guard kept and kept only when no
  block reads smaller than without them, and the settled slide without them (which LH-48 may grow) is compared too. When no grid holds
  the list at its size, it stays the list it was.
- **Direction.** The slide's direction chooses between the cards and the list: where the arrangement composition resolves for the
  list is a column (`composition.mode: "column"`; on a layout slide, the slide's own mode where it arranges the list's region), the
  list stays ruled rows (label and description side by side when the labels are short), each entry's chip at the start of its row
  (the end in a right-to-left deck), at the size the rows have without icons. A row, a grid (a grid of cards is a grid) and no
  direction draw the cards. A layout region's own `flow` is no direction here, so a layout's lone list keeps its cards unless the
  slide sets a column. Groups drawn as icon cards are not part of this choice.
- **Across the body.** A layout's lone list with icons (an agenda's list beside its title on an `agenda` slide with `design.title.position: "start"`) also tries its cards
  across the whole body under the heading, the slide composed as the automatic grid (LH-83's recomposition, `recomposed.cards`). That
  arrangement is kept when its text is at least as large as the layout's (with or without cards; LH-149's half steps count at the step
  under them), and the agenda keeps its numbers. Narrative n05 draws its four cards as a 2 x 2 grid under the title at the size the
  agenda had (37 px).

A set of 2 to 8 groups that is the whole body, each with an `icon` and one short label paragraph, optionally followed by one
description paragraph, draws the same cards; the label is bold in the card instead of the group's eyebrow, at the description's size.
A description that would wrap into a column under the minimum measure keeps the groups as they are.

Short paragraphs without icons draw as tiles (LH-162, see [Dynamic composition](dynamic-composition.md)).

## What an icon names

`icon` is one string, in one of three forms:

- **`<set>:<name>`**, an icon of a set: `lucide:truck`, `tabler:rocket`. The gallery (`@openpresentation/gallery`) bundles
  [Lucide](https://lucide.dev) (ISC, `lucide-static` 1.72.0, about 2,000 icons, the default set),
  [Tabler outline](https://tabler.io/icons) (MIT, `@tabler/icons` 3.60.0, about 5,700 icons),
  [Phosphor](https://phosphoricons.com) (MIT, `@phosphor-icons/core` 2.1.1, about 1,500 icons),
  [Material Symbols](https://fonts.google.com/icons) (Apache-2.0, `@material-symbols/svg-400` 0.51.0, about 3,900 icons, the outlined style)
  and [Health Icons](https://healthicons.org) (CC0, `healthicons` 3.1.0, 775 icons for medicine and public health). The last three
  come in two sets with the same names: `phosphor:rocket` is the outline and `phosphor-fill:rocket` the solid shape, and so for
  `material-symbols` and `health-icons`. Names have hyphens where a source writes underscores (`material-symbols:rocket-launch`).
  Material Symbols ships no keywords, so a search finds its icons by name only. The MCP's `search_icons` tool
  finds names by keyword (and by a former name: see below); never guess one.
  **Renamed icons.** A set renames icons between versions. OPF has one name for each icon, so an old name does not draw; the set lists its former names (`renamed`, from the aliases the pinned `lucide-static` and `@phosphor-icons/core` ship; Tabler's package ships none), so `opf/icon-unknown` for one says it was renamed and gives the new name with a fix, and `search_icons` finds the icon by it.
- **a bare name**, an icon of the deck's own `icons` map: an author's or an LLM's SVG, written once and named anywhere in the deck.
- **an SVG source**: `asset:<id>`, a file path (`./icon.svg`, `icons/truck.svg`, `/srv/icon.svg`), an HTTPS URL, a `data:image/svg+xml` URI or an SVG picture
  of a registered [picture library](pictures.md) (`circle-flags:jp`), as pictures accept. A file is read by
  the host (the CLI and the Node file API read it from the asset directory); nothing is fetched by core.

```json
{
  "icons": {
    "brand-mark": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 48 48\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\"><path d=\"M24 6 40 15v18L24 42 8 33V15z\"/><path d=\"M16 24l6 6 11-12\"/></svg>",
    "partner": "asset:partner-badge"
  },
  "slides": [{ "title": "Our commitments", "list": [{ "text": "Certified partners", "icon": "brand-mark" }] }]
}
```

## SVG intake

An icon's SVG is read, never run. A script, an event handler, `foreignObject`, a raster image, or an `href`, `url()` or `@import`
that is not a fragment makes it `opf/icon-invalid`, as does text that is not well-formed XML, has a DOCTYPE or has no size. Then:

- **One paint** (one color, or `currentColor`, at full opacity) in shapes core can read (`path`, `circle`, `ellipse`, `rect`,
  `line`, `polyline`, `polygon`, in groups with transforms): a **monochrome glyph**. Its shapes become path commands in a 0 0 24 24
  viewBox (its own viewBox is scaled to fit, centered) and are drawn in the accent: recolorable, and native in PowerPoint.
- **Anything else** (several colors, gradients, text, opacity): a **picture** with its own colors, drawn without a chip in the chip's
  square; a `chip` written for it gives the notice `icon-chip-adapted`.

## Colors

The chip is a light tint of the primary (the primary mixed with 75% white) with the glyph in the primary;
on a dark slide or the emphasis surface the inverse, a primary chip with the glyph in the scheme color that reads best on it. A glyph
under 3:1 against its chip takes the text color. Core computes the colors (`iconColors`); both engines draw core's.

A solid chip on a dark slide or on an icon card is measured against its ground (#1626,
`groundChipColors`): its default fill is the primary where it reads 3:1 against the slide's background (or the card), else the ground's
text color, so a chip on a background in the primary's own color does not vanish; its glyph is the primary where it reads 4.5:1
on the chip, else the scheme color that reads best there. Every default is a scheme slot (the export writes `accent1`, `tx1` or `bg1`); an
explicit `fill` or `color` is kept. The ground is a color: on a picture background without an overlay, set the chip's `fill`.

A list's number badge (`numbering[].chip`) is soft by default and matched to its ground, the slide's background or the card, group or
region behind the list (#1698, `numberBadgeColors`). On a light ground it is the pale tint above with the number in the primary, darkened
where it does not read 4.5:1. On a dark ground it is the primary, lightened or darkened to a muted tone a little lighter than the ground, with
a light number; on a ground of middle lightness, where no such tone holds a readable number, it is the pale tint.
Where neither stands off the ground it is the solid chip above. Tints and tones are the primary with luminance and saturation transforms
(a vivid primary is muted, so its badge does not glow), so they recolor with the theme. An explicit `fill` or `color` is kept.

## Chips (FR-12)

An icon's look is part of its `icon` (OPF 0.38, [IconStyle](schema-reference.md#iconstyle)): `{ "name", "color", "size", "chip" }`. The
string form `"lucide:truck"` is short for `{ "name": "lucide:truck" }`. `size` is the side of the chip (or of the glyph alone), `color`
the glyph's color, and `chip` the filled shape behind it ([Chip](schema-reference.md#chip)): a preset `shape` (default `ellipse`),
a solid `fill` and the glyph's `color` on it, or `"none"` (the glyph alone). `"none"` is short for `{ "shape": "none" }`: a nearer chip
draws one again only by setting `shape`. At one level the icon's `color` wins over its chip's.

```json
{ "design": { "icon": { "chip": { "shape": "roundedRectangle", "fill": { "color": "accent1", "lighten": 0.8 }, "color": "accent1" } } },
  "list": [{ "text": "Tool library", "icon": "lucide:wrench" }, { "text": "Seed swap", "icon": { "name": "lucide:sprout", "chip": { "fill": "accent2" } } }] }
```

`design.icon` (on the slide, the layout record, the deck or the theme, field by field in that order) is the default look of every icon
on a slide. An `icon` with no `name` on a list, a metric block or a group sets the look of the icons inside it; a list entry's or a
metric's own `icon` object sets that icon's. The nearest level wins field by field, the chip's fields one by one: the second entry keeps
the slide's `shape`. A glyph `color` under 3:1 on its `fill` is drawn as asked. A theme's own `fill` or `color`
under 3:1 on what it sits on (the slide, the card or the chip) takes the default color there instead, because a theme is written for every slide. A `size` the slide has no room for is drawn smaller
(`icon-chip-adapted`); icon cards draw it as written.

## Size and the size guard

A chip is a line of its text high (`ICON_CHIP_COMPACT`, 1.22 em) or, where the slide has room, 1.75 em (`ICON_CHIP`, a step badge's
size); the glyph is 55% of the chip. Both are guarded rules of composition (`icons`, `icon-chips`) and drawing rules: a slide keeps
the full chips, else the compact ones, else (FR-12) chips at the floor of 0.9 times the compact size (`icon-floor`). Icons may cost
a block at most one step of the type scale (30 to 28 px, 23 to 21 px) against the same slide without them, never below the floor size. A lone list grows to fill the
body as the same list without icons would (its chips do not count against the body it fills, as a badge list's badges do not), as
long as it still fits with them. When none fits, the slide is
drawn without its icons and each one gets `opf/icon-dropped`; the text is always drawn. The
finding names what bounds the block (its share of `composition.weights`, its region, or the slide), so the author knows what to give
more room. An icon on something icons do not mark (a nested or numbered entry) gets the same finding. Icons in blocks placed in cells
(`"region": "start"`, `"center+end"`, ...) are drawn and reported as any block's.

## Engines

- **Preview** (opf-render): the chip a circle (a slide's mark has none), the glyph SVG paths (filled, or stroked with round caps and joins at the set's width
  scaled to the chip), a picture an `<image>`.
- **PowerPoint** (opf-pptx): the chip an ellipse and each glyph part a native custom geometry (`a:custGeom`, editable points), filled
  or stroked with the theme's accent (`a:schemeClr val="accent1"`, with the chip's `lumMod`/`lumOff`), so a theme change recolors
  them. A slide's mark has no chip ellipse unless its icon's `chip` sets a shape. A picture is an SVG picture with its PNG fallback. Every shape carries an `OPF_ICON_V1` tag; import consumes the tagged shapes
  and gives each `icon` back to its entry, metric, group or slide. FR-12: a chip is its preset (`a:prstGeom`), and the tag carries the looks of the levels around the icon and the icon's object form,
  so import gives them back. A shape's icon is grouped with its shape (`p:grpSp`). The deck's `icons` map travels in the document provenance.

## Loading

Core is catalog-free. A host registers icon sets with its catalogs, as a catalog's `iconSets`: each set its record, or a function that
loads it. `ensureIcons(deck, { catalogs })` calls a loader with the icons the deck draws (`{ icons: ["truck", ...] }`), and a loader
may resolve with only those, as a record whose `names` lists every icon of the set (and whose `errors` may say, by name, why an icon
asked for could not be read); a loader that ignores the request resolves with the whole record. `gallery` itself names no icon set.

The gallery's sets are code only. Their data is plain static files in the gallery package, under `dist/icons/` (exported as
`@openpresentation/gallery/icons/*`), written by its build from `catalog/icon-sets/`:

| File | What it holds | Size (gzip) |
| --- | --- | --- |
| `<set>.json` | The index: the set's name, license, copyright, license text, version, viewBox, style and every icon name | Lucide 44 KB (12 KB), Tabler 90 KB (23 KB), each Phosphor set 24 KB (8 KB), Material Symbols 72 KB (22 KB), Health Icons 21 KB (8 KB) |
| `<set>/part-<n>.json` | The path data of 32 icons by name, in the order of the index: `part-0` holds the first 32 | about 5 KB (1.6 KB) in Lucide and Tabler, 13 KB (4 to 5 KB) in Phosphor and Material Symbols, 45 to 62 KB (14 to 20 KB) in Health Icons |
| `<set>.icons.json` | The whole set: the index and every icon's path data | Lucide 378 KB (103 KB), Tabler 1.1 MB (260 KB), Phosphor 662 KB (196 KB), Phosphor fill 583 KB (168 KB), Material Symbols 1.8 MB (620 KB), its fill set 1.5 MB (513 KB), Health Icons 1.6 MB (489 KB), its fill set 1.2 MB (352 KB) |
| `<set>.keywords.json` | Every icon's search keywords, read only by a search | Lucide 372 KB (62 KB), Tabler 697 KB (122 KB), each Phosphor set 139 KB (25 KB), each Health Icons set 72 KB (18 KB), Material Symbols none |

`<set>` is `lucide`, `tabler`, `phosphor`, `phosphor-fill`, `material-symbols`, `material-symbols-fill`, `health-icons` or `health-icons-fill`. The sizes of Material Symbols and Health Icons are for each of their two sets unless the row names both.

`galleryIconSets(load)` of `@openpresentation/gallery/icon-sets` registers the eight sets over those files: drawing a deck reads each
set's index once and the parts that hold the icons the deck names, so three icons cost at most three small files, and no bundler can
pull a set in. A batch of more than 40 icons of one set (an icon browser's page) reads the whole-set file instead, and so does a batch whose part
is missing (a 404, or the page a single-page host answers with): a host may serve only the 24 set-level files. `load(path)`
reads a file by its path under `dist/icons/`; leave it out where the package is installed.

### What each host does

| Host | What to write |
| --- | --- |
| Node, Bun or Deno (core's `convert`, `open`, `validate`, the CLI, the stdio MCP server, a script) | Nothing: core's Node defaults register `galleryIconSets()`, which reads the installed package. A script that registers its own catalogs writes `[gallery, galleryIconSets()]`. |
| A bundled Node server (esbuild, webpack, Next.js, ESM or CommonJS) | Nothing, when it is deployed with `@openpresentation/gallery` installed (its `node_modules`): the files are found next to the module, else as the package installed for the working directory. Keep `@openpresentation/opf-render` and `@openpresentation/opf-pptx` external, as any native dependency. A deploy that ships only traced files (Next.js standalone, a serverless function) must include `node_modules/@openpresentation/gallery/dist/icons/**` in the trace, or copy that folder next to the bundle as `icons/`. Without either, a set icon is `opf/icon-unknown` naming the folders it looked in and these remedies. |
| A server that wants a set inside its bundle | Import the whole-set file and pass it by id: `galleryIconSets({ lucide })` with `import lucide from "@openpresentation/gallery/icons/lucide.icons.json" with { type: "json" }`. Only the sets passed are registered, and nothing is read at run time (Lucide adds 378 KB to the bundle, Tabler 1.1 MB). |
| A browser page | `galleryIconSets(fetchIcons("/opf-icons/"))`, and its build copies the icon files to `/opf-icons/` (below). A relative URL resolves against the page. |
| A Worker (Cloudflare and the like) | `galleryIconSets(fetchIcons(new URL("/opf-icons/", request.url), env.ASSETS))` with the files in its static assets: `fetchIcons` takes a fetch function or an object with a `fetch` method (the `env.ASSETS` binding, called as `env.ASSETS.fetch(url)`), and the base must be absolute (there is no page). Or bundle a set, as above. `@openpresentation/mcp`'s `defaultSources()` registers no icon set in a Worker (there are no files to read), as the lean server does; pass `sources.iconSets` to give it one. |
| The MCP viewer (`show_deck`, `open_editor`) | Nothing in the page: it cannot fetch, so it reads each set icon a deck names from its server through the app-only tool `read_icons` (at most 100 icons a call; each set's index, with its license and copyright, once). The server needs icon sets: `opf-mcp` and the `.mcpb` read the installed files; a Worker passes `sources.iconSets` as in the row above, else the viewer draws the slide without the icon and says it could not be loaded. See [the OPF viewer](mcp.md#the-opf-viewer-show_deck). |
| The headless editor | `await loadIconSets(editor)`: it loads the icons the deck draws, so `composeSlide` draws them. After `setIcon`, `await change.ready` before the next `composeSlide` (the editor starts loading the one icon as part of the edit). The canvas, the workspace and the Studio wait for icons by themselves. |

```js
import { gallery } from "@openpresentation/gallery";
import { fetchIcons, galleryIconSets } from "@openpresentation/gallery/icon-sets";

const node = [gallery, galleryIconSets()]; // Node, Bun and Deno: the installed files (core's defaults already do this)
const page = [gallery, galleryIconSets(fetchIcons("/opf-icons/"))]; // a browser page
const worker = (request, env) => [gallery, galleryIconSets(fetchIcons(new URL("/opf-icons/", request.url), env.ASSETS))];
await ensureIcons(deck, { catalogs: page });
```

Copying the files for a page or a Worker (from the folder that has `node_modules/@openpresentation/gallery`):

```sh
# Everything (662 files, 19 MB): the fewest bytes per deck, a few small requests.
node -e "require('fs').cpSync('node_modules/@openpresentation/gallery/dist/icons', 'public/opf-icons', { recursive: true })"
# Or only the 24 set-level files (10.7 MB, 3.1 MB gzip): a deck reads each set it names whole, once.
node -e "const fs = require('fs'); fs.mkdirSync('public/opf-icons', { recursive: true }); for (const f of fs.readdirSync('node_modules/@openpresentation/gallery/dist/icons')) if (f.endsWith('.json')) fs.copyFileSync('node_modules/@openpresentation/gallery/dist/icons/' + f, 'public/opf-icons/' + f)"
```

An icon that cannot be loaded never blocks drawing. Its load is settled: the slide draws without it, `opf/icon-unknown` says which
icon could not be loaded and why ("The icon lucide:truck could not be loaded: https://example.com/opf-icons/lucide.json answered
404."), and nothing asks for it again, so a preview never waits on it in a loop. `ensureIcons(deck, { catalogs, retry: true })` asks
again (a host's "try again" after the files or the connection are back). What `ensureIcons` loads is shared by every copy of core in
a process, so a server that bundles core and keeps the engines external draws what its own copy loaded.

Before synchronous code reads a deck, a host awaits `ensureIcons(deck, { catalogs })`: opf-pptx's `toPptx` and the renderer's browser
fonts handle (`ensure`) do with the catalogs they are given; core's Node file API, the CLI and the MCP load the icons a deck names before
they check or draw it. A Node script that calls `toSvg` directly calls `ensureIcons` first; diagrams and shapes load the same way, and one
preload covers all three (see [Engines and icon sets that load on demand](how-opf-works.md#engines-and-icon-sets-that-load-on-demand)).
`validate` alone checks only the set ids and the sets the document embeds until the sets are loaded. `opf validate` reads the SVG files a deck's icons name from the folder `opf convert` reads them from (the deck's folder or `--asset-dir`, RR-105), so both report the same `opf/icon-dropped` findings. Search (the MCP's `search_icons`,
the editor's `searchIcons` and icon picker) reads the names and the keywords, and the picker reads the path data of the icons on the page
it shows.

`embedIcons(deck, { catalogs })` copies the set icons a deck uses (only those, with the set's license and copyright) into
`catalogs.default.iconSets`, so the deck draws them with no registered catalog. An icon set is a catalog kind
(`spec/schemas/icon-set.schema.json`); the gallery's records are generated from the pinned npm packages by
`packages/gallery/scripts/build-icon-sets.mjs`, and their licenses are in the package's `THIRD-PARTY-NOTICES.md`.

## Editing icons

The editor (`@openpresentation/opf-editor`) sets, changes and removes an `icon` on a list entry, a metric, a group and a slide (its heading mark: select the slide or its tag, title or subtitle), each as one undoable patch: `setIcon`, `removeIcon` and `setSvgIcon` of `@openpresentation/opf-editor/icon-options`, and an icon picker in the Content panel (`@openpresentation/opf-editor/icon-picker`). The picker searches the sets the host registered (the editor bundles none), lists the deck's own icons, and takes a pasted SVG, which it stores in the deck's `icons` under a name and references by that name; an SVG that cannot be an icon is refused with the `opf/icon-invalid` message. Removing the last use of a deck icon also removes it from `icons`. A set icon is read on demand: `setIcon` starts loading it and returns `ready`, which a headless host awaits before `composeSlide` (the canvas waits by itself); `await loadIconSets(editor)` loads every icon the deck draws. When a set cannot be read the picker says why instead of "no matches".

## Findings

| Rule | When |
| --- | --- |
| `opf/icon-unknown` | The set or the name is not found (the finding suggests the nearest names, or says the icon was renamed and gives the new name), or the icon could not be loaded (the finding says why). |
| `opf/icon-invalid` | The SVG cannot be an icon (see SVG intake). |
| `opf/icon-dropped` | The icon is not drawn: no room even on floor chips with its text one step of the type scale smaller, or nothing it can mark. |
| `opf/icon-chip-adapted` | A notice: a chip drawn otherwise than written (a smaller `size`, a color not in the deck, a full-color icon's chip). |
| `opf/chip-unused`, `opf/chip-unsupported-payload` | An `icon` with no name (a look) with no icon under it (a warning), or on a block with no list, metric or group. |
