---
name: opf-export
description: "Render OPF in a browser or export OPF to SVG, PNG, PDF, PPTX, a web page, and MP4; inspect PPTX imports. Use for font/asset fidelity, reproducible output, and distinguishing schema validity from visual/export parity."
license: MIT
---

# Preview and export OPF

**In a conversation with the OPF connector.** When the OPF MCP server is connected, the OPF viewer is the preview and the export: call `show_deck` with the validated deck, and the user exports PowerPoint, PDF, SVG or PNG from the viewer's Export menu on their own device. Point them to that menu in one line<!-- plugin:omit --> rather than describing the commands below<!-- /plugin:omit -->. To see the slides yourself, call `draw_slides` if the server lists it. The limits of an editable PPTX in the next section still apply, so state them when the user asks for an editable file. Where the viewer cannot save files, give the deck as a `.opf.json` file<!-- plugin:omit --> and the `opf convert` command<!-- /plugin:omit -->.

Start with a validated OPF document and the output formats the user requested. A deck that is not valid OPF is refused (`invalid-document`); <!-- plugin:omit -->when it was written for an earlier OPF release, run `opf fix deck.opf.json -i` (the safe fixes of renamed and removed keys and of stale embedded layouts), then `opf validate deck.opf.json`.<!-- /plugin:omit --><!-- plugin:text when it was written for an earlier OPF release, apply the safe fixes that `validate_deck` lists, then validate again. --> Preserve OPF as the editable source. Read [rendering and conversion](references/rendering.md) for the concrete local APIs and environment boundaries.

## Know the PPTX limits before you promise "editable"

By default, PPTX text is editable in measured boxes. <!-- plugin:omit -->`opf convert deck.opf.json deck.pptx`<!-- /plugin:omit --><!-- plugin:text The export --> normally writes one box per wrapped line; selected proofing-sensitive lines use separate source-bound word, number or script boxes. Editing a box does not reflow into adjacent boxes, so longer text can overlap them. In this measured mode, a wrapped title is several line boxes; a one-line title binds to the Title placeholder. State these editing limits wherever you offer "editable PPTX". For heavy text changes, edit the OPF source and export again.

Published packages also support `--body-text native` (`bodyText: 'native'`) for paragraph editing: eligible wrapped titles use the Title placeholder, and supported text or list regions use a body that the application re-wraps. Content native mode cannot carry remains measured and produces a `native-body-fallback` finding. The application and its installed fonts determine native wrapping; inspect the requested target.

Fonts are named in the PPTX, not embedded: a viewer without a named font substitutes one, and the report identifies those fonts (`pptx/typeface-not-office-safe`). `--typefaces safe` avoids that dependency, and `--as images` writes pictures instead of text (see [Fonts and pictures in a PPTX](#fonts-and-pictures-in-a-pptx)).

<!-- glossary:start -->
**Words these skills use**

- **Furniture**: the parts that repeat on slides outside the content: header, footer, logo, slide number. You set them once on the deck or a layout, not in `blocks`.
- **Composition**: the automatic layout step that turns a slide's content into boxes with a position, size and font size. On a slide without a layout, `composition.mode` (`auto`, `grid`, `row`, `column`), `columns` and `weights` steer it, and groups keep blocks together.
- **Layout** and **region**: a layout is a catalog record that divides the slide into named regions (the built-ins use `body`, `lead`, `aside`, `media`, `first`, `second`, `third`). Blocks bind to regions by kind; a block's `region` pins it to one.
- **Implicit blocks**: content fields written straight on the slide (`text`, `list`, `table`, ...) with no `blocks` list. Composition treats them as blocks, and editing can turn them into an explicit `blocks` list.
- **Cell**: on a slide without a layout, a block's `region` names a cell of the slide's 3×3 grid (`start`, `top:end`, `center+end`), used when relative position matters. Every block of the slide names a cell or none; blocks that name one cell stack in it.
- **Catalog record**: one named, reusable design entry (a theme, layout, color scheme, font scheme, ...) from the `@openpresentation/gallery` package or a deck's `catalogs`. A deck refers to it by id.
- **Reflow**: text wrapping again when its box or size changes. OPF computes preview line breaks. Default PPTX export uses measured boxes without reflow between boxes; selected proofing-sensitive lines use smaller source-bound fragments. Opt-in native paragraph export lets supported text re-wrap in the application, while fallback content stays measured.
- **Provenance**: tags that OPF writes into an exported PPTX to record where each shape came from, so a later import can map edits back to the OPF source.
<!-- glossary:end -->

## What every PPTX export guarantees

`test/native-conformance.mjs` in `@openpresentation/opf-pptx` checks these on every example deck, so you can rely on them without inspecting the XML:

- **Theme.** `ppt/theme/theme1.xml` names the deck's heading and body fonts (major and minor latin) and all twelve color slots. A color that comes from the scheme is `a:schemeClr`, so changing the theme in PowerPoint recolors the deck. Colors the author wrote as hex stay literal, and so do derived colors with no theme slot (syntax colors, emphasis, contrast and chrome mixes, gradients). That is about 16% of the color elements in the examples. A slide with its own color scheme is all literal.
- **Chart text.** Axes, data labels, legends and titles name the deck's own typeface, never PowerPoint's default Arial.
- **Accessibility.** Every text shape that is not a layout placeholder is a text box (`txBox="1"`), so screen readers announce text, not a graphic. Every shape has a descriptive name such as `OPF heading slides.0.title line 0` or `OPF card slides.2.chart`. A picture carries its OPF `alt` as its description; an image without `alt` gets none, so write `alt` for every meaningful image.
- **Insets.** Text boxes have explicit zero insets, because each box is already the composed text box. PowerPoint's default 0.1 in / 0.05 in padding never shifts text. Table cells have explicit margins.
- **Chart guards.** Stacked bars and columns never place data labels outside the end of a bar, which PowerPoint reports as a corrupt file. A combo with a secondary axis declares its own category and value axes.
- **Bullets.** List bullets and numbers are paragraph bullets (`a:buChar`, `a:buBlip`, `a:buAutoNum`), never a "•" typed into the text.

## Files: `convert`, from code or the shell

One call turns a file into another, the formats named by the file names. In a Node application or script use core's `@openpresentation/opf` (in a browser or worker `convert` and `open` take bytes and decks in memory, with the engines you pass; file names reject with `node-only`)<!-- plugin:omit -->; from a shell, `opf convert` runs the same code<!-- /plugin:omit -->:

```js
import * as opf from '@openpresentation/opf';

await opf.convert('deck.opf.md', 'deck.pdf');
await opf.convert('deck.opf.md', 'slides/deck.png', { slides: '1-3', scale: 2 }); // slides/deck-1.png, -2, -3
await opf.convert('deck.opf.md', 'deck.html');         // one page that presents itself, offline
await opf.convert('deck.opf.md', 'deck.mp4', { clickSeconds: 5 }); // needs an installed Chrome, Edge or Chromium
await opf.convert('deck.pptx', 'deck.opf.yaml');      // import; the result's findings say what the import could not keep
const deck = await opf.open('deck.opf.md');            // the presentation (a .pptx path or bytes is imported)
await opf.save(deck, 'deck.opf.yaml');
const { files, findings } = await opf.convert(deck, { format: 'pptx' }); // bytes, nothing written
```

<!-- plugin:omit -->
```sh
opf convert deck.opf.md deck.pdf
opf convert deck.pptx deck.opf.yaml
```

<!-- /plugin:omit -->
Inputs: `.pptx` (or its bytes), `.opf.md`, `.yaml`/`.yml`, `.json`, or a deck object. Outputs: `.pdf`, `.pptx`, `.png` and `.svg` (one file per slide beside the output: `slides/deck.png` gives `slides/deck-1.png`, `-2`, ..., zero-padded to the width of the largest slide number written, so `-01` from ten slides; one selected slide is written to the output itself; `{n}` in the output is the slide number, so `"slides/slide-{n}.png"` always numbers its files, even for one slide, and `--slides 2,5` gives `slide-2.png` and `slide-5.png`; any other placeholder in braces, or `{n}` in a `.pdf`, `.pptx`, `.zip` or deck-form output, is `invalid-option`), `.zip` (the slides, entries named like the plain files; `format: 'svg'` for SVG), and the deck forms. <!-- plugin:omit -->Options are the flags of `opf convert` in camel case:<!-- /plugin:omit --><!-- plugin:text Options: --> `slides`, `includeHidden`, `paginate` (`"blocks"`, the default: an overfull slide of sibling blocks of one kind is drawn as several slides, split between whole blocks, and reported as `slide-continued`; `true` splits every overflowing slide; `false` draws every slide as written), `scale`, `raster`, `text` (`fonts`, `system` or `paths`), `charts` (`auto`, `native` or `picture`), `diagrams` (`shapes`, the default, or `picture`), `provenance`, `images`, `bodyText` (`measured` or `native`), `slideNumbers` (`static` or `live`), `typefaces` (`selected` or `safe`), `reader` (`powerpoint` or `keynote`: the application the PPTX is for; see [Fonts and pictures in a PPTX](#fonts-and-pictures-in-a-pptx)), `as` (`native` or `images`), `date`, `catalogs`, `fonts` (a handle, or a folder or list of folders), `assetDir`, `signals`, `overwrite`, and for output without a path `zip` and `name`. It is deterministic: bundled open fonts (prepared once per process), no system fonts, no network, no clock (pass `date` for a date field); local images resolve next to the input file. Every file is produced before any is written, atomically; `convert` replaces an existing output (`overwrite: false` refuses), while the commands refuse one without `--force`. `@openpresentation/opf-render` and `@openpresentation/opf-pptx` are optional peers, installed as needed; a missing one throws `OPFExportError` or `OPFImportError` with `code` `peer-not-installed` and the install command (the command exits 2). Read `findings` (`import/`, `render/`, `pptx/`, `pdf/`, `fonts/` rules) as the evidence; an invalid deck throws `invalid-presentation` with located findings. Reference: [files in Node](references/rendering.md#files-in-node).

A deck with clips, views, slide timing or transitions plays in four outputs. `.html` is one file with the slideshow in it (for clips over 200 MB in all, use the package). `.zip` with `format: 'html'` is the offline package: that page, the deck, its media and an inventory with checksums. `.mp4` records the deck at its own times; a slide that waits for a click lasts `clickSeconds` (5 by default), and `fps` and `height` set the picture. `.pptx` keeps clips, timing and transitions as PowerPoint's own. In PowerPoint, a slide with both an autoplaying clip and a timed advance takes a second click to move on early. PDF, PNG and SVG show each clip's picture and the first view. `https:` pictures and clips are downloaded for an export, within size limits; `offline` turns that off.

PPTX paragraph editing is opt-in. By default, measured text normally uses one box per wrapped line, with separate source-bound boxes for selected proofing-sensitive word, number or script fragments. Edits do not flow between those boxes. <!-- plugin:omit -->`opf convert deck.opf.json deck.pptx --body-text native` (`bodyText: 'native'` in code)<!-- /plugin:omit --><!-- plugin:text The option `bodyText: 'native'` --> writes whole paragraphs instead: a wrapped title is the Title placeholder, and a text, bullets or numbered-list region is one body that the application re-wraps. Content native mode cannot carry stays measured and is reported as a `native-body-fallback` finding, and native wrapping depends on the application and installed fonts, so state the default's per-line behavior next to any "editable PPTX" claim. **Header & Footer.** A footer or header text such as `{{slide.number}} / {{deck.slideCount}}` exports its number as a live PowerPoint slide-number field by default (`--slide-numbers live`, `slideNumberFields: 'live'`; the first footer one is the Slide Number placeholder, so Insert > Header & Footer shows it checked and PowerPoint renumbers it when slides move). The slide count stays fixed text: export again after adding or removing slides. Use `--slide-numbers static` (`'static'`) for a deck opened in Keynote, which replaces the whole text of a shape that holds a field with the number. `--reader keynote` sets it together with the other options a file read in Keynote needs (see [Fonts and pictures in a PPTX](#fonts-and-pictures-in-a-pptx)). Keynote also leaves out reference-line labels, chart digits in the language's numerals, right-to-left table columns after the first and several effects; the Keynote row of `docs/compatibility-matrix.md` lists them.

<!-- plugin:omit -->
`opf convert` also reads stdin (`-`, with `--from` or JSON sniffed) and writes stdout (`-`, with `--to`); it prints the report `{ command, ok, input, outputs, findings, counts }`, and `--fail-on warning` fails on warnings. `opf render`, `opf export` and `opf import` were removed in CLI 0.18; `opf doctor` says which formats the install can write. Use the engine APIs below when you need your own fonts handle, a browser preview or an option `convert` does not expose.

<!-- /plugin:omit -->
## Establish the rendering inputs

Use matching versions of `@openpresentation/opf`, `opf-render`, and `opf-pptx` (all seven monorepo packages, including MCP, are released together at one version). The repository's preview tarballs can contain APIs absent from published packages. Determine the actual installed exports before using them.

Resolve design, dimensions, catalog records, assets, and required font faces. Pass the catalogs the host registered (`{ catalogs }`) to every engine, or embed the records first (`embed`); nothing fetches a catalog, and a strict export fails on a reference that resolves nowhere. SVG accepts embedded raster data or an explicit host image resolver; PPTX has a separate resolver contract and may require different handling. Resolve only the resources needed for the user's task. Do not treat a resource URL as authorization to upload the deck elsewhere.

Pass the same text measurement provider to preview and PPTX export. Use identical pinned font files in the browser and measurement engine. Rendering a named family without loading its bytes can silently substitute fonts and change line breaks.

<!-- plugin:omit -->
## Fonts for a deck in another script

`opf doctor` with no deck reports general readiness and says nothing about a deck's scripts; before CLI 0.34.1 it listed `svg` and `pdf` as `ready` even for a deck whose Arabic, Hebrew, CJK or Indic text has no font installed. The office pack covers Latin, Greek and Cyrillic; each other script is an optional `@expo-google-fonts/noto-*` package. To find a deck's: run `opf doctor deck.opf.json` (from 0.34.1 it lists `scriptFonts.missing` with versions and the install command), or run `opf convert deck.opf.json check.svg --force`, read the `fonts/script-font-not-installed` findings (package and version, such as `@expo-google-fonts/noto-naskh-arabic@0.4.5` and `@expo-google-fonts/noto-sans-arabic@0.4.3`), run `npm install` with those exact specifiers next to the CLI, and convert again; the report's `fonts.scripts.notInstalled` is then empty. A slide with its own Noto font scheme gets the same finding, and from 0.34.1 its error names the package; before that the error said only "No local font face for '<family>'": install that family's package. The fonts then come from the install, never from the system. Steps: docs/cli.md, "Fonts for a deck in another script".

<!-- /plugin:omit -->
## Fonts and pictures in a PPTX

`typefaces: 'safe'` (`--typefaces safe`) writes each Latin text family as an Office-safe one and lays the text out with it. A family is Office-safe when it ships with every Windows and macOS machine and OPF measures it exactly through a metric-compatible open face. The font policy table gives Arial, Courier New, Georgia and Times New Roman. A metric twin keeps its widths (Arimo and Liberation Sans become Arial, Tinos Times New Roman, Cousine Courier New, Gelasio Georgia). Any other family follows its font scheme's type: sans-serif becomes Arial, serif Georgia, monospace Courier New. Every viewer then breaks lines where the file does, but the lines follow the safe family, not the preview. East Asian and complex-script fonts and symbol, emoji and math families keep their names. Each replacement is reported as `pptx/typeface-replaced`. Offer it when the file goes to people whose machines you do not know and exact line breaks matter more than the brand font.

`reader: 'keynote'` (`--reader keynote`) is for a file that will be read in Keynote: it sets `typefaces: 'safe'` together with `slideNumbers: 'static'` and `smartArt: 'shapes'`, writes a see-through slide background as the solid color it shows on white (Keynote would lay it on black) and a tiled, faded or recolored background picture as one finished picture, puts a picture beside each live chart Keynote draws wrong (such as bands, reference lines, icons, rings, stacked lines, an area with labels or an axis in percent steps; PowerPoint keeps the live chart), keeps table icons off the words and right-to-left tables on the slide, and an option given beside it wins (`--reader keynote --typefaces selected` keeps the brand faces). A bare slide number stays live, and `bodyText: 'native'` is not in the set (Keynote widens a body placeholder past OPF's measured boxes), so add it only on request. It costs a PowerPoint reader of the same file: Arial, Georgia and Courier New replace the deck's faces, slide numbers with words around them are fixed text and there is no live SmartArt, so do not offer it as a generally safer export.

A deck's `comments` (review notes, sometimes with email addresses) stay out of every export, and `pptx/comments-omitted` says how many a PPTX left out. Pass `comments: true` (`--comments`) only when the user wants the file for reviewers: they become PowerPoint comments with their replies.

`as: 'images'` (`--as images`) is a fidelity fallback: one full-bleed PNG per slide, drawn like the PNG preview (`scale` 2 by default), with the speaker notes, hidden slides, sections, and the slide's text as each picture's alternative text. It looks identical everywhere and needs no fonts, but it has no editable text and does not import back as the deck. Say so whenever you offer it.

## What the PPTX export approximates

Some OPF features have no exact PowerPoint form. The export draws the nearest native form and reports `pptx/export-lossy` (info) with a `feature`, once per place. Read the findings before you promise that the PPTX looks like the preview, and look a feature up in [what the PPTX export approximates](references/pptx-approximations.md): shapes, SVG images, diagrams, chart types, SmartArt arrangements and fonts, each with its PPTX form and its finding.

## Keynote differences

A PPTX opened in Keynote is not drawn like OPF's preview or PowerPoint: footer slide numbers, right-to-left tables, extended charts, reference-line labels and several effects differ. If the deck will be read in Keynote, read [Keynote differences](references/keynote.md), say which rows apply to it, and consider the `keynote` reader option above.

## Ship fonts as pinned, licensed files

Font bytes come from pinned packages or vendored files with a recorded hash, never from a font CDN at runtime. A stylesheet, import or preconnect hint that points at Google Fonts, Typekit, Bunny Fonts or a similar service hands every viewer's IP address to a third party (a German court treated that as a privacy violation in 2022), and it ties previews and audits to the network and to whatever the CDN serves that day. A build step that downloads a font once and then serves it from your own origin is fine; confirm the built output makes no font requests.

Before bundling a family, open the license file that ships with the font files and confirm it grants exactly one of OFL-1.1, Apache-2.0, MIT or UFL-1.0. Refuse GPL-family, proprietary and unclear-provenance fonts, and do not trust the source site's label. For each bundled face record the SPDX id, any Reserved Font Name, the source URL, the package and exact version, and the sha256. A Reserved Font Name only stops a modified version (subset, instance, converted copy) from using the reserved name in its name. If the family or file name you would serve contains the reserved name, ship only the copyright holder's own unmodified file and record the pinned upstream URL and matching hash; if it does not (a subset named differently from the reserved name), a modified copy is fine. Read the font's upstream license file, since a package can omit the line, and treat a notice you cannot parse as a failure rather than as no reserved name.

## Verify what the user will receive

Collect path-specific diagnostics, inspect rendered slides, and check requested exports. Use explicit pagination before preview/export when needed, and export those exact pages. Shared geometry does not guarantee identical pixels in browsers and PowerPoint.

Do not describe successful serialization as complete fidelity. Rich-text shaping, advanced chart variants, video playback, automatic branding placement, and external assets have known limitations in the current ecosystem. Native PPTX font names and line breaks do not mean font binaries are embedded. Describe substitutions or unsupported visuals that affect the requested deck.

Font policy (owner decisions, 2026-09-29; canonical text in `docs/font-fidelity.md` of the OPF repository): the user's selected font is the source of truth, and license-restricted (proprietary) fonts are never bundled or embedded. Previews, SVG and the editor draw an open look-alike that should look similar and be metric-compatible, so text takes the same size and wraps as in PowerPoint (Calibri as Carlito). Aptos, Aptos Display, Aptos Narrow and Aptos Serif preview as Intos (metric-compatible, in the opf-render office pack). Where no metric-compatible replacement exists yet, a visual-only look-alike is a documented fallback and a known layout-fidelity gap, not the end state. PPTX export always writes the selected name (for example `typeface="Aptos"`), never the preview replacement, so PowerPoint opens the file and shows the actual font; only an explicit `typefaces: 'safe'` writes another family, and then an Office-safe one, never the preview face. Only open fonts may be embedded, through the explicit embed path. Published opf-pptx 0.10.0 and later write the selected name; 0.9.1 and earlier wrote the substitute. Native viewers still require the named font to be available or apply their own substitution.

A `slide:<id>` link leaves as PowerPoint's own slide jump (`ppaction://hlinksldjump`, a relationship to the target slide part) on text, shapes and table cells, a hidden target included, and import returns `slide:<id>` (the stored slide id, else `slide-<number>` for the slides a jump names). In a PDF it is a go-to-page link; a target slide that is not in the PDF leaves the text unlinked (`pdf-link-skipped`).

A `video` is a media placeholder and caption in preview and PPTX, not embedded playback. An HTTP(S) source is linked from the PPTX shapes; a local source stays a reference. Do not promise an embedded MP4/WebM or YouTube/Vimeo player.

PPTX import is a conversion with limitations, not an assurance of lossless round-trip for arbitrary Office files. Validate and inspect the imported OPF and retain the original when making a derivative artifact.

Shapes import too (`docs/shapes.md`, "Importing shapes from PowerPoint"). A deck this export wrote returns its shape blocks, overlay shapes and connectors as authored (the native name says which; the slide's stored record returns ids, `at` anchors and named sites while the slide is unedited), except that a value the theme style gives (an explicit `fill: "accent1"` on the default style) comes back absent. A deck PowerPoint wrote has its free-positioned shapes that draw something imported as overlay shapes placed by fractions of the slide, its connectors as connectors bound by id (a free end is a line shape), and its groups flattened with their transforms; a filled shape across the whole slide is not imported (`import/shape-not-imported`), and a shape drawn behind a text box or picture imports with `layer: "back"` (`import/shape-covers-content` only for one between two pieces of content). 3-D, preset shadows, fill overlay, wrap, columns and autofit, alternative text titles, hover links, locks, black-and-white mode and custom data are dropped and reported as `import/shape-property-dropped` with the property named: read those findings, and say so when a PowerPoint deck's shapes are not all kept.

SmartArt imports with its text (`docs/smartart.md`, "SmartArt PowerPoint users made"). A pyramid, matrix, cycle, chevron or process layout becomes a list on the matching arrangement layout, the list and process families a list on `list` or `process` (nested entries keep their `level`), the measured Organization Chart (orgChart1), Hierarchy (hierarchy1) and Basic Venn (venn1) a list on their matching layout (tree depths preserved), other hierarchies or trees with assistants/forests/labeled edges a Mermaid flowchart, and any other layout (other Venn, radial, target...) its drawing as overlay shapes with the outline as the first shape's alt text. Read `import/smartart-adapted` for the form chosen and `import/smartart-text-dropped`, `import/smartart-picture-dropped` and `import/smartart-formatting-dropped` for what was not kept; `import/smartart-connection-dropped` (an entry with several parents is imported once), `import/smartart-limited` (an outline past 64 levels or 10,000 entries is a flat list) and `import/smartart-unreadable` (a part that cannot be read) mark a malformed graphic.

Prefer new output paths while developing a conversion; follow the user's explicit overwrite preferences. Creating a local export does not include publishing or sending it.

Inverted pyramids (the `inverted-pyramid` layout, or a region with `arrangement: "inverted-pyramid"`) use editable native shapes from the shared geometry. The `pyramid3` live SmartArt domain is not qualified; keep that distinction in export claims. Imported Inverted Pyramid entries retain their widest-first order.
