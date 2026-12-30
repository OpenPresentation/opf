# Compatibility matrix

Published registry evidence for the coordinated Node 24 toolchain. This matrix
is the honest supported subset for [the developer quickstart](quickstart.md).
It is not universal Office parity and does not describe archived prototypes as
shipped.

Core, renderer, PPTX, editor, CLI, Gallery and MCP use one shared release.
`node scripts/registry-plan.mjs` prints the six-package consumer set (excluding
MCP) with each registry `gitHead`; the [release workflow](release-process.md)
verifies all seven packages. Retain the exact installed versions and lockfile.
The 2026-11-08 registry and quickstart receipts
record the genuine 0.33.0 set at release commit 26fd4de9. Earlier observations
retain their historical identities; source support below is separate from
registry publication and native Office acceptance.

## Published layout contract and the 0.20 engines

A layout record is a `direction` and one ordered `regions` list of regions and
splits, nested for two dimensions (FA-33: core 0.25.0 and Gallery 5.0.0, catalog
compatibility generation 4). `areas`, `columns`, `rows` and the `regions` map are
gone, and Gallery 3 and 4 records (generation 3, written as nested `areas`
arrays) no longer validate on core 0.25. Gallery owns every default record;
per-kind schema versions remain v2. Core 0.19 and later consume the Gallery
package and do not export `@openpresentation/opf/catalog` or ship a catalog
snapshot.

The 0.20 engines share measured quote allocation, the 32 reference pixel
starting size for lists without an authored size, neutral structural borders
and default right alignment for numeric table columns. Core and CLI forward
registered catalogs during PPTX import. PPTX preserves stretch images with
zero crop through native save/re-import. These published contracts do not
imply universal Office or full-catalog visual parity.

## Shared package contracts

| Package | Version | Dependency contract |
| --- | --- | --- |
| Core | Shared release | Matching Gallery; optional renderer/PPTX in the same release line |
| CLI | Shared release | Matching core/Gallery; optional renderer/PPTX in the same release line |
| Renderer | Shared release | Matching core; optional pinned font/converter peers |
| PPTX | Shared release | Matching core/Gallery; optional renderer in the same release line |
| Editor | Shared release | Matching core; optional renderer in the same release line |
| Gallery | Shared release | Owner of every default catalog record; use the catalog matching the installed release |
| MCP | Shared release | Matching core/Gallery; packaged deck viewer, with hosted availability determined separately |

## Current source inventory

This checkout's v0.34 source contains **185 JSON** example decks (101 gallery,
84 technical), **58 default layouts** and a **72-slide sampler** (58 layouts plus
14 dynamic compositions). Two Markdown decks and the quickstart fixture are
outside the JSON catalog. These counts describe source, not an already-published
v0.34 registry set. The recorded 0.33 release contains 137 JSON examples,
36 layouts and a 49-slide sampler; install a matching set rather than mixing
a source catalog with an older engine.

## Runtime

| Requirement | Status |
| --- | --- |
| Node.js | `engines.node` is `>=22` on every package below; **Node 24** is the coordinated toolchain these records are verified on (the 0.12.2 set and later are tested on Node 22, 24 and 26) |
| Package managers | npm for published installs; this repo uses pnpm 10.33.2 for core development |
| Account / model / hosted API | Not required |
| Operating systems | macOS, Linux, Windows for Node APIs; browser entrypoints are separate |

## Historical coordinated 0.18 published packages

| Package | Version | Depends on |
| --- | --- | --- |
| `@openpresentation/opf` | 0.18.4 | optional peers `@openpresentation/opf-render@^0.18.0` and `@openpresentation/opf-pptx@^0.18.0`, which the Node build loads for `convert`, `open` and `save` |
| `@openpresentation/cli` | 0.18.1 | `@openpresentation/opf@^0.18.3` (a regular dependency, no bundled copy); optional peers `@openpresentation/opf-render@^0.18.0` and `@openpresentation/opf-pptx@^0.18.0` |
| `@openpresentation/opf-render` | 0.18.2 | `@openpresentation/opf@^0.18.4`; optional peers (RR-63): the converters `sharp`, `@resvg/resvg-js` and `pdf-lib` and the `@expo-google-fonts/*` font packages, which a host installs for the formats and fonts it uses |
| `@openpresentation/opf-editor` | 0.18.2 | `@openpresentation/opf@^0.18.4`; optional peer `@openpresentation/opf-render@^0.18.2` |
| `@openpresentation/opf-pptx` | 0.18.2 | `@openpresentation/opf@^0.18.4`; optional peer `@openpresentation/opf-render@^0.18.2` |

The 0.18 set is the consistent-API release ([design](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/programs/release-readiness/0.18-consistent-api.md)), breaking:
- **One import (RR-70).** `import * as opf from "@openpresentation/opf"` works in every runtime through conditional
  exports, and `/node` is removed. `defaultCatalog` lives at `@openpresentation/opf/catalog` only.
- **Names (RR-73) and options (RR-74).**
  - `ingest` replaces `importData` (and `opf ingest` replaces `opf import-data`).
  - `toSvg`, `toPng`, `toPdf` and `toHtml` work on decks.
  - The editor exports with `convert`.
  - `convert` takes `text`, `raster`, `charts`, `images`, `fonts` and `name`.
- **Logos (RR-71).** Logos come from `organizations[].logo` (`full`, `stacked`, `icon`, `wordmark`, `onLight`/`onDark`),
  placed with `var:organization.logo.*`. `LogoSet` and zone `logo: true` are removed.
- **PowerPoint (RR-72).** Shared furniture is written once on the PPTX slide master or layout.
- **CLI (RR-75).** `opf convert` absorbs `render`, `export` and `import`. There is one output convention, plus
  `opf doctor` and a multi-file `validate`.

See the 0.18.0 and 0.18.1 entries of the [changelog](../CHANGELOG.md) and the 0.18.0 entry of the [CLI changelog](../packages/cli/CHANGELOG.md).

Core starts at **0.18.1**. `opf-v0.18.0` was tagged, but its publish run failed before `npm publish`: a core test
spawned the CLI, which the publish workflow had not built. So 0.18.1 is the first published 0.18 core.

The 0.17 set (core, editor and PPTX 0.17.0, renderer 0.17.1, CLI 0.17.1) was the lockstep minor after 0.16, also breaking:
- **Furniture variables (FA-31):** header and footer text uses the `{{slide.number}}`, `{{slide.section}}` and
  `{{deck.slideCount}}` variables, and the `HeaderFooterItem` flags are removed.
- **`@openpresentation/opf/node` (RR-62):** `convert`, `open` and `save` work from files and bytes. `parse` and
  `stringify` replace `readDeck` and `writeDeck`. `opf convert` is new, and `@openpresentation/cli/api` is removed.
- **Fixes and additions:**
  - deterministic data import;
  - `validate` and `paginate` that plan script faces (RR-59);
  - the Arabic and Latin preview fixes;
  - `renderSvg(deck, { textAsPaths: true })` (RR-64 phase 1);
  - the Windows CLI path fixes (RR-66).

See the 0.17.0 entries of the [changelog](../CHANGELOG.md) and the 0.17.1 entry of the
[CLI changelog](../packages/cli/CHANGELOG.md).

Renderer 0.17.1 is a patch on the 0.17 line: SVG never embeds a face whose OS/2 `fsType` forbids it (RR-76), embedded faces are cut to the glyphs a slide draws (RR-65, mean example slide 2.4 MB to 59 KB), and `textAsPaths` shapes with HarfBuzz and keeps an invisible text layer (RR-64 phases 2 and 3).

The CLI starts at **0.17.1**. `cli-v0.17.0` was tagged, but its publish run failed before `npm publish`, because the
release commit carried a stale generated gallery tracker. So 0.17.1 is the first published 0.17 CLI.

The 0.16 set (core, CLI, renderer and editor 0.16.0, PPTX 0.16.1) was the lockstep minor after 0.15 (owner decision 2026-10-08: no 0.15.x patch train). It adds nested
placeholder groups in layout records (FA-26), `Table.alt` (FA-27), the `opf/language-tag` warning (FA-29), Markdown
decks (`.opf.md`) in every command with core `readDeck`/`writeDeck` (RR-60), SVGs that embed only the faces they draw
(RR-61), the CLI's programmatic `@openpresentation/cli/api` (RR-62), a lighter renderer install with optional
converters and fonts and the `/png`, `/pdf` and `/html` subpaths (RR-63), and the developer-contract fixes (RR-59).
0.15 documents are 0.16 documents. See the 0.16.0 entries of the [changelog](../CHANGELOG.md) and the
[CLI changelog](../packages/cli/CHANGELOG.md).

The 0.15 set (core 0.15.1, CLI 0.15.0, renderer, PPTX and editor 0.15.0) was the breaking spec line (format audit wave C): catalogs group the records a document embeds by the catalog they
came from (`catalogs.default`, `catalogs.custom`, named groups, `name:id` references), core ships no built-in records
(the default catalog is the opt-in `@openpresentation/opf/catalog`, which a host registers with `{ catalogs }`), a
full-bleed photo is `design.background` and every content picture is an image block, and `language` is a BCP-47 tag.
See the 0.15.0 and 0.15.1 entries of the [changelog](../CHANGELOG.md).
Core 0.15 started at **0.15.1**: `opf-v0.15.0` was tagged, but its publish run failed before `npm publish` (the CLI tests
through the published renderer and PPTX ran in the core publish workflow before those 0.15 siblings existed), so 0.15.1
was the first published 0.15 core and the floor of every 0.15 sibling.

OPF 0.15 is a breaking spec line (format audit wave C): catalogs group the records a document embeds by the catalog they
came from (`catalogs.default`, `catalogs.custom`, named groups, `name:id` references), core ships no built-in records
(the default catalog is the opt-in `@openpresentation/opf/catalog`, which a host registers with `{ catalogs }`), a
full-bleed photo is `design.background` and every content picture is an image block, and `language` is a BCP-47 tag.
The 0.15 set reads and writes only 0.15 documents; see the 0.15.0 and 0.15.1 entries of the [changelog](../CHANGELOG.md).
Core starts at **0.15.1**: `opf-v0.15.0` was tagged, but its publish run failed before `npm publish` (the CLI tests
through the published renderer and PPTX ran in the core publish workflow before those 0.15 siblings existed), so 0.15.1
is the first published 0.15 core and the floor of every 0.15 sibling.

From CLI 0.16.0 the CLI depends on core (`@openpresentation/opf`, a regular dependency, not a bundled copy). CLI 0.16.0
exposed `@openpresentation/cli/api`, and 0.17 removes it in favor of core's `@openpresentation/opf/node`. The renderer
and PPTX stay optional peers. CLI 0.15.0 and earlier bundled their core.

Install the complete pinned set. A caret range starting at 0.10.1 does not
include 0.11.x; old consumers can install a second core and do not establish
ColorRef preview/export support. Install renderer, PPTX, editor, CLI and core from one completed shared release, using the dependency ranges recorded in that release’s manifests (CLI 0.25.0 and earlier accept only their own minor). Retain exact pins and verify one installed core so preview and export use the same composition.
Core 0.20.2 and later center metrics when alignment is omitted; explicit alignment remains
authoritative.

Shared header/footer geometry (`furniture-flow-v2`) is published. PPTX exports
editable slide shapes tagged `OPF_FURNITURE_V1` with provenance for controlled
reimport. Published PPTX through 0.11.8 draws every part that way, not as native
Office Header/Footer objects. PPTX 0.11.9 and later (RR-11) write the footer's
first text, date and slide number as native `ftr`, `dt` and `sldNum` placeholders
(with master/layout placeholders, `p:hf` flags and a notes-master flag) at the same
geometry and reads them back with or without provenance; the rest stays tagged
shapes. Native PowerPoint acceptance remains [issue 87](https://github.com/OpenPresentation/opf/issues/87).
PPTX 0.18 (RR-72) writes a tagged part that is the same on two or more slides once,
on the slide master or a shared layout (one per background tone for `onLight`/`onDark`
logos; a hidden footer uses a layout that hides the master's), and reads it back from
there ([rr-72-master-furniture.md](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/programs/release-readiness/rr-72-master-furniture.md)).

The Windows native-picture checkpoint
and accepted native B/C bundle
record finite picture/furniture edits, current-content provenance reimport and
safe fallback, production notes packaging and two controlled reordered-file
refusals. Core105 publishes that evidence; PPTX47 adds the tested harness, with
no new package version. UI image replacement changes geometry, longer header
text clips, and duplicated tagged headers overlap. Refused workers retain their
failed cleanup state separately from later empty-workspace observations.
This is not general native layout/reflow fidelity.

Accepted core106's tab and font checkpoint
records plain native tab target error **0.022655487060546875pt** and tab/literal
difference **0.022678375244140625pt**, both above the unchanged **0.02pt** gate.
Its bounded four-face Carlito edit/save/reopen control passes exact text/style
persistence, zero observed bounds drift, matching rasters and owned font cleanup.
Mixed-size table fidelity, physical glyph-font identity, fallback/synthesis and actual embedding remain
open; embedding was disabled for this control. The Windows supervisor retains sole
Office control. This documentation task reads evidence and makes no Office calls.

The later read-only font inventory
retains the four Carlito text styles but reports both Carlito and unexpected
Aptos in `Presentation.Fonts`. The native font allowlist fails, and no embedding
was attempted. The original parent report incorrectly fails cleanup because of
a Windows PowerShell 5.1 JSON-array parsing defect; raw stages and registration
rows establish one owned close and four removals in a separately labeled offline
audit. The raw failure remains intact. Collection names and flags do not identify
the physical font used for each glyph.

The read-only mixed-table observation
retains all 245 characters, one literal tab and five authored runs, with outer
geometry within 0.02pt and confirmed owned close/font cleanup. Native soft-line
boundaries are 92/194 versus the estimated preview's 78/172, and native default
tab spacing is 72pt. These finite content/style results do not pass table
edit/save/reopen, browser/native raster agreement or physical glyph identity.
The accepted nine-pair offline tab analysis
finds a 0.05pt-compatible pattern in the observed character starts, with finer saved
tab coordinates. These inputs do not distinguish relative versus absolute placement
or establish an internal engine cause. The 0.02pt native tab gate remains failed;
the separate 0.1px renderer gate is unchanged. Accepted core108 `9b277e1` and
core109 `b2711549` publish bounded evidence only. Windows-owned [core110](https://github.com/OpenPresentation/opf/pull/110)
is merged as `4f7a4bd494f1a873319eff897423d301d1cfc9d6`, from reviewed fc3c36e
with four required PR checks passing. [Renderer30](https://github.com/OpenPresentation/opf-render/pull/30) is now merged
as `c8d7d5ca1f67a7b39f70c7c4bd14577a865b175b`, with exact-head CI 35661051100
passing. The supervisor reports postmerge 35661504472 also passed. Its companion
source preserves rich-tab advances/spans; the [accepted Windows wrap-up](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/handoff/2026-09/handoff-windows-native-2026-09-21-wrap-up.md)
records bounded source-linked rendering/browser checks and the original missing-test
CI failure. These checks do not update the frozen registry consumer. Core111
`3c5048522714365a41d9b5b9ba81620affae718b` publishes the font-inventory evidence
above with both PR workflows green; its postmerge workflows were started at the
final notice, not recorded as passed. Package/lock/release/site pins, schema,
goldens and tolerances are unchanged. Native allowlist and physical-glyph/embedding
acceptance remain open; no new package train or broad native pass is inferred.

## Independently released packages

| Package | Version | Depends on |
| --- | --- | --- |
| `@openpresentation/gallery` | 1.0.0 to 5.0.0 (historical independent releases; current shared versions are listed above) | nothing (its `GalleryCatalog` type has the shape of `@openpresentation/opf`'s `Catalog`) |

Gallery 4.0.0 (published and independently verified 2026-10-19) adds theme `variants` and removes the `dark` theme; core 0.24 and its siblings depended on `^4.0.0`. It declares catalog compatibility generation 3. Gallery 5.0.0 (published and independently verified; layouts as one list of regions, catalog generation 4) was the range core 0.25.0 and CLI 0.25.0 depended on (`^5.0.0`) (CLI 0.24.1 and earlier, on Gallery `^4.0.0`, cannot read it).

The gallery (RR-78) is the package `packages/gallery` of this repository. Since 0.26.0 it is released with the OPF packages at one
shared version (`vX.Y.Z` tags, `npm-publish.yml`); until 0.25.0 it was released from its own repository on its own line, which
ended at 5.0.0 (Gallery 1.0.0 to 5.0.0 stay on npm). New catalog records go in any release; a removed id or a changed drawing needs a
minor release ([release process](release-process.md)). From OPF 0.19 core and the
CLI consume the Gallery package (Gallery 2 in OPF 0.19; Gallery 3 in OPF 0.20), and core has no `/catalog` subpath; up to 0.18 core ships the same records as
`@openpresentation/opf/catalog`.

## Current source capabilities

| Capability | How | Notes |
| --- | --- | --- |
| JSON authoring | `*.opf.json` plus CLI `opf create` | Local files only |
| Bundled examples catalog | `@openpresentation/opf/examples` | **185 JSON** decks in this source (101 gallery, 84 technical); published counts follow the installed release; two Markdown decks and quickstart JSON are outside this catalog |
| Validate | `validate` / `opf validate` | One read-only checker: format, references, policy, accessibility, layout and content findings ([guide](validate.md)); no network catalog fetch |
| Color references | `ColorRef`, `variables`, `resolveColorRef` | Core schema/resolution, renderer preview and PPTX resolved colors are shipped. Supported theme-slot colors write native `schemeClr` references; arbitrary native Office recoloring and full visual fidelity remain separately scoped. |
| Embed catalog records | `embed` / `opf embed` | Embeds every record a document references, in the group it resolves in, so it renders with no catalog registered; remote media and data remain explicit host concerns. |
| Offline fonts | `loadFonts` (`/fonts-node`) | Bundled Roboto pack (`pack: 'base'`) or the office pack; hashed files; the handle is passed as `{ fonts }` to every deck-level call |
| Composition | `composeSlide` | Includes shared headers/footers |
| Pagination | `paginate` / `opf paginate` | Returns mappings; preserves source |
| Edit + undo | `@openpresentation/opf-editor` `createEditorSession` | JSON Patch undo/redo |
| JSON Patch CLI | `opf edit` | No persistent CLI undo history |
| SVG preview | `toSvg(deck)` (every slide) / `toSvg(deck, n)` (slide n, counted from 1) (opf-render 0.18; `renderSvg` / `renderSlideSvg` before) | Local; the same `{ fonts }` as layout; `text: "paths"` draws the text as glyph outlines |
| Convert, export and import files from code | `convert`, `open` and `save` of `@openpresentation/opf` in Node (core 0.18.0 and later; core 0.17 had them at `@openpresentation/opf/node`; CLI 0.16.0 had `exportDeck` / `importDeck` in `@openpresentation/cli/api`) | PDF, PNG, SVG and PPTX out, PPTX in, deck forms both ways, with the bundled fonts, no network and no clock; calls opf-render and opf-pptx as optional peers and throws `OPFExportError` / `OPFImportError` with the install command when one is missing. `opf convert` runs the same engine (CLI 0.18; `opf render`, `opf export` and `opf import` before it) ([OPF files in Node](node.md)) |
| Read and write a deck in JSON, YAML or Markdown | `parse` / `stringify` (core 0.17.0 and later; `readDeck` / `writeDeck` in 0.16) | One entry point for the three text formats; `parse` throws `OPFValidationError` with located findings |
| PNG | `toPng` (opf-render 0.18; `svgToPng` before) | Node raster of a deck or of SVG slides |
| PDF | `toPdf` (opf-render 0.18; `svgToPdf` before) | opf-render 0.12.0 and later (RR-12, opf-render#90): **vector with selectable text by default** (embedded TrueType subsets of the supplied/bundled fonts, ToUnicode, links, metadata, tagged structure); `raster: true` keeps the image-per-slide output (`mode: "raster"` before 0.18). Renderers up to 0.11.9: raster-backed, not selectable text. Not a PDF/UA or PDF/A claim; see the renderer's `docs/evidence/rr-12-vector-pdf.md` for reader limits |
| Editable PPTX export | `toPptx` | OPF → PPTX serialization. Body text is one editable box per wrapped line, so edited text does not reflow in PowerPoint or Keynote; the opt-in `bodyText: "native"` mode (CLI `--body-text native`, from opf-pptx and CLI 0.22.0) writes whole paragraphs. Every slide title is the Title placeholder in both modes (opf-pptx 0.34.0, opf#1291): a wrapped title PowerPoint is shown to wrap at the preview's line breaks and line spacing (left to right, Latin, Greek or Cyrillic letters, in a face whose single-spaced line PowerPoint was measured on) is one native wrapped title; any other wrapped title (right-to-left, shaped and East Asian scripts, a font measured with a stand-in or not measured in PowerPoint, a tight wrap) is one title with the preview's lines fixed, one paragraph per line, which stays one editable title, keeps those lines when edited in PowerPoint and imports back as the same title; a two-line display title tighter than PowerPoint's single line (the 1.0 em display pitch) writes its second line at a line spacing under 100% corrected for the face (Aptos Display, Arial Black, Bookman Old Style, Impact, Montserrat, Roboto, measured in PowerPoint), and in another face keeps one box per line unless the error stays within 1 px. A title 0.33.0 wrote as text boxes (wrapped, or rich on one line) ends each paragraph in the body face, as those boxes did, so its first line sits where they put it; a plain one-line title is written as in 0.33.0 (its end mark faceless, the heading face), which can sit up to 3 px lower at 960 than a wrapped title of the same deck where heading and body faces differ. Only a title with a tab, citation marker, lines in two directions or right-to-left lines core placed more than 1 px apart keeps one box per line, reported as `native-body-fallback`. Text in the theme's heading or body family names the theme font (`+mj-lt`, `+mn-lt` and their East Asian and complex-script slots; opf-pptx 0.34.0, opf#1293) on slides, in tables and in SmartArt, so Design > Variants > Fonts restyles it; other families, bold faces written under their own names, chart text (which names the deck's body face itself) and an embedded chart workbook (its own Excel theme) stay literal. A deck whose theme heading and body fonts were changed in PowerPoint imports with those faces as its `design.fontScheme` and its slides as authored. Shared furniture is written on the master or layout; supported footer placeholders and tagged parts retain controlled re-import provenance. General native Office behavior remains separately scoped. An extended chart (histogram, Pareto, box and whisker, waterfall, funnel, treemap) is PowerPoint's native chart; an app that cannot draw extended charts, such as Keynote, shows a picture of OPF's preview of the chart instead, and a deck such an app saves back keeps the picture and loses the chart data |
| PPTX package properties | `toPptx` / `fromPptx` | File > Info shows the deck's `name`, `description` and `author`, its `keywords` as Tags (`cp:keywords`, joined with "; ") and an authored `language` (`dc:language`); the application is "OPF", and Company is the deck's primary organization name (none without one). Import reads keywords back as `tags` (tags edited in PowerPoint win over the stored ones); the language keeps coming from the runs. The workbook embedded in each chart (Chart Design > Edit Data > Edit in Excel > File > Info) names the deck's author, else "OPF", as its author and last editor, and "OPF" as its application; no exported part names a library OPF vendors. The notes page (View > Notes Page, printed notes) is the standard portrait 7.5 x 10 in page whatever the slide size |
| PPTX slide layouts | `toPptx` / `fromPptx` | Every reachable layout record is a slide layout named by the record (Home > Layout), "Title Only" for automatic slides ("Title and Text" with a native body), "Blank" for the base layout, and a numbered name ("Text 2") for a further variant of the same layout (furniture, native body, automatic grid). Import identifies a layout by its OPF_LAYOUT_V1 tag, never by its name; a layout without the tag maps by its type |
| PPTX alternative text | `toPptx` / `fromPptx` | A chart, table, picture or shape writes its authored `alt` as its description, and `""` as PowerPoint's decorative marker. Without an authored `alt`, a chart is described by its type, series and categories, a table by its column names and row count, an organization logo by the organization's name and a quote photo by its attribution (plain English around the document's own names). Import leaves a description equal to the generated one out of the document, and for charts and tables any description in the generated form (a stale one after a rename in PowerPoint); any other description imports as `alt` |
| Shapes and connectors | Shape blocks and overlays; shared preset geometry | 187 DrawingML presets, custom outlines, fills/lines/effects and connectors; renderer/editor/PPTX support is described per property in [shapes](shapes.md). |
| Diagrams | Mermaid, Graphviz DOT and PlantUML source, drawn through Pele | This source accepts all three syntax values; DOT/PlantUML are supported subsets read by OPF, without external renderer execution. Editable native shapes are conditional; unsupported drawings use an SVG/PNG picture and report the limit. See [diagrams](diagrams.md). |
| SmartArt and diagram layouts | Shared composition and qualified native export | Live SmartArt is limited to measured eligible instances. Other supported arrangements use editable shapes or the reported picture fallback; semantic import and native editing retain explicit limits. See [SmartArt](smartart.md). |
| Video | Plays in the web viewer, `deck.html` and `deck.mp4`; a native video in PowerPoint; its `preview` or a placeholder elsewhere | Clips are files beside the deck or at a public https address. No external player (YouTube, Vimeo) is promised; see [video references](content-payloads.md#video-references). |
| Embed | Live frame in a web presenter whose host allows the page; elsewhere a picture (the `preview`) or a card, linked to the page | The engines never load the page. PowerPoint gets the picture or the card as native parts with a hyperlink and restores the embed from `OPF_EMBED_V1` while its link and picture are unchanged; see [embed](content-payloads.md#embed). |
| 3D model | Turns live in `deck.html`, the web player and the editor's presenter; a real 3D model in PowerPoint; a still picture elsewhere | `.glb` files without Draco, Meshopt or Basis compression, up to 128 MB. PowerPoint takes a model apart only when each part has a bone. See [3D model](content-payloads.md#3d-model). |
| LibreOffice | Experimental compatibility checks | Font resolution and bounded saved-file evidence do not promote it to full-fidelity support. See [LibreOffice](libreoffice.md). |
| Keynote | PPTX export opened in Keynote 15.1.1 for Mac (RR-105 qualification, issue #1278) | Keynote replaces the whole text of a shape that holds a live slide number with the number ("Page 1 of 4" reads "1"): export with `--slide-numbers static` (`slideNumberFields: 'static'`) for a deck read in Keynote, or with `--reader keynote` (`reader: 'keynote'`), which sets it together with safe typefaces and SmartArt as shapes (a bare slide number stays live; native body text is not in the set, because Keynote lays a body placeholder out wider than OPF's measured boxes; a PowerPoint reader of the same file gets Arial, Georgia and Courier New, fixed slide numbers beside words and no live SmartArt). An extended chart shows its fallback picture of OPF's preview. Keynote does not draw reference-line labels (the legend names each line), per-point bar colors, the language's digits in charts (chart numbers stay Latin), a right-to-left chart's value axis on the right, a right-to-left table beyond its first column, inner shadow, glow, soft edge or blur, or curved connectors (drawn straight). The final pass on the 0.34.0 content (Keynote 15.1.1, macOS 26.6, 67 files, all opened without repair), and a re-check on 2026-11-23 against PowerPoint on Windows, measured more differences, listed with what to do in [Keynote differences](../skills/opf-export/references/keynote.md): sketched and compound lines drawn plain, a tiled picture background stretched as one tile, a different route for an elbow connector, a lines-only radar chart drawn filled, an area chart's gap bridged, a secondary axis showing only its first labels, stacked lines drawn unstacked, link footers in the theme's hyperlink color, chart titles centered, vertical text rotated, and a negative-value bar chart's category labels clipped (measured on 0.34.0). |
| Agent skills | `opf skills install` | Offline after the CLI is installed |
| Browser canvas | `@openpresentation/opf-editor/canvas` | Host must supply font bytes |

## Public sites

The current coordinated adoption is recorded in the final adoption note. The following source, CI and canonical production results are the historical September 21 checkpoint, recorded in the
font-readiness checkpoint,
prior Inspector actions checkpoint,
earlier publication checkpoint,
source-preservation checkpoint,
completion checkpoint,
earlier acceptance ledger and
[handoff](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/handoff/2026-09/handoff-2026-09-21.md). [Issue88](https://github.com/OpenPresentation/opf/issues/88)
remains open. Package adoption, deployed features and complete workflow
acceptance are separate claims.

| Surface | Deployed scope and acceptance | Source commit |
| --- | --- | --- |
| [openpresentation.org](https://www.openpresentation.org) | Current published guides, agent skills, JSON/preview workflow and downloads. Exact canonical deployment passes 321 checks across 11 pages and 18 raw resources, plus two browser flows for agent installation/navigation and JSON/SVG/PPTX downloads. Reviewed screenshots and output hashes match the accepted build. | `a85bcc77d899ce9ba1df659548be564142c16120` |
| [pptx.dev](https://www.pptx.dev) `/inspector` and `/author` | App54 merged/live on exact READY production. Premerge Linux/Windows pass 704 units, 13 standalone controls and 39/39 browsers. Full canonical acceptance **fails (34/39 passed)** at five no-POST assertions; the bounded audit does not establish an introduced upload regression. Postmerge Linux 39/39 passes, Windows 38/39 fails initial font readiness. Preset Undo all and broader source writers remain unresolved. | `8f54228a9e38a1dcc0bf8188bcdd519795b3799a` |
| [pptx.gallery](https://www.pptx.gallery) `/docs`, `/editor` and gallery pages | Published ColorRef/bundle guidance, Playground and Editor actions, and the canonical docs-to-editor flow are verified. | `f17e9ae5869669d5fbac3720f285652d0c37551c` |

The site uses documentation source `120a770`, whose tree matches accepted core
PR 98 commit `b1ff81db6f8714b0db1a98bde482ed8a64d0ccc9`. Core PR 93/97/98/99/100/102/103 passed
pre-merge and post-merge CI. Accepted core102 is
`578bcc6e0894129b00059258bd4ad1994a414baa`; its reviewed and accepted trees match,
and all four required pre/post-merge runs passed on their first attempts. The
core102 receipts
pin this documentation checkpoint without changing the site's older accepted
documentation snapshot. The site's complete guides and raw resources match
the reviewed source; binary evidence remains linked and downloadable without
being decoded into the AI-facing guide.
Core104 `3d301f1` preserves exact postmerge OPF success and coordinated cancellation;
it is not a complete green postmerge gate. Accepted descendant core105
`84e914710520a7b0e777fce30e5758ee64a64924` preserves all 60 core104 evidence blobs
and passes both exact-head workflows on their first attempts. Compact receipts
keep descendant acceptance separate from the canceled predecessor run.
Accepted core106 `3847f712ccb2379952bcc8ab7c9fdbaedfd0a4ce` also passes both
pre/postmerge workflows on their first attempts. Its compact receipt
binds the bounded native evidence above without completing general compatibility.
Accepted core107 `5bc0d3f89414b382b2ce48452c7e56e5d66aaf74` has reviewed tree
`ffdc678beadf0808bc717d67e7fc0a9ec4790127`. Both original postmerge push workflows
**35652360502 / 35652360551** passed on attempt 1 under Node24.20.0.
Compact receipts
retain earlier automatic premerge cancellations separately from the later automatic
successful pair; no rerun or accepted checkpoint relabels them.

App47 corrects the pre-app47
completion adapter's rejected layout choices while preserving unchanged source
tokens and undo history. Accepted commit `0f35352a1445f56ad4bb7c9f4c5609e01f2dd9ae`
has reviewed tree `203bdab509d05911f04f234d996f9c91f2b5e4f2`, green Linux/Windows
pre/post-merge CI and its exact READY canonical deployment. The historical App47 **23/24** production run passes all five new completion cases but still fails the existing
LF Author third-popup assertion. This does not establish complete public-surface
acceptance; the historical App47 report
and earlier failed app45/app46 results
retain their evidence and unresolved causes.

The source audit
identified Author canvas/Copy/export and Inspector JSON-download normalization.
Merged App53 at
`e40c287b64fcbcfb85fb4a8a50641aea8e3e54a8` has the identical reviewed b33dc18
tree and preserves those bounded raw-source
paths and corrects order-only reimport history. A public Suggest-action guard
addresses the observed stale Quick Input context competing with focused-editor
Ctrl+Space. Current local checks pass **627 unit tests and 29/29 browser cases
in 88.78 seconds**, zero retries. First-attempt Linux/Windows application CI
passed 627 unit tests and 29 browser cases per platform; artifact CI also passed.
The exact READY canonical run passes **29/29**, zero retries, with matching deployment receipts before and after. Postmerge application CI fails Linux **28/29** while Windows passes **29/29**; both pass 627 unit tests and separate artifact CI passes. The Linux failure stops before security assertions because five default-deck canvases remain after the shared-load toast. No rerun or canonical pass replaces that failed gate. The retained draft preview was READY but not browser-accepted.

The earlier **24/27** import-undo regression, **26/27** local popup failure and
old-head Windows **26/27** shared-load failure remain historical evidence.
The fresh successful Windows job retained its sanitized timing artifact, but
only Author timings survived; the Inspector pagehide snapshot is missing. This
does not explain or fix the old readiness delay. Phase4
captured no post-fix stale-context overlap, so causal stress is inconclusive.
The existing suggestion-details pane remains clipped; visibility is not legibility.
The postmerge trace diagnosis
proves wrong-document automatic share-hash publication during import.
App54 first corrected automatic
publication at `60c91f6`: authoritative source/format is checked before and after
encoding, load/navigation guards remain, and obsolete `import=hash:` is removed.
URL transfer preserves semantics, not raw spelling. Local 659-unit/31-browser
acceptance does not replace original first-attempt CI **35638158483**, which
passed Linux **31/31** but failed Windows **30/31** at the unchanged 45-second
Author readiness deadline. Both publication cases passed. The frozen diagnosis
retains bounded slow-delivery observations with unknown cause. Late assertions
are not an in-budget pass. Browser History tests permit prior accepted content
until first new publication; held-promise controls establish the narrower race guard.

The product correction was added at `57e5e59fddbc94346f142dc12d86a916228bf2ae`, tree
`d9c3aab543c6a886a85c6ec07dd55e5ab22590cd`. It guards current snapshots for
explicit Copy/JSON/Share/PPTX/PDF/Author/Deckchat actions. Pending public canvas
drafts commit before capture, pointer-blur rejection survives session recovery,
and newer source/load/navigation/unmount/action invalidates late results. Raw
Copy and accepted same-format JSON bytes are preserved; handoffs remain semantic.
Already-started clipboard/download effects cannot be retroactively canceled.
The integrated portable standalone startup verifies packaged runtime assets,
fonts and traced schema inputs without changing dependencies or published pins.

Local runtime checks pass **692 unit tests**, **7 standalone controls**, focused
**8/8** and full **39/39** browser cases, zero retries, with visual review. The
immutable 93-file app bundle
retains stale-draft negative evidence and the initial candidate **7/8** result.
The latter did not establish accepted pasted source before releasing mocked PDF 401;
final visible-code preconditions change no product bytes or budgets. PDF/Deckchat
are locally mocked. CRLF ingress normalized 279 to 274 LF bytes; subsequent exact
actions preserve the accepted buffer, not that ingress boundary.

**The original 57e packaging gate failed.** First-attempt CI **35645493900** failed Linux and
Windows typecheck on archived `.spec.ts` evidence copies after each platform
passed 692 units and 7 standalone controls. The exact-head preview failed with
`module_not_found`; precise Vercel compiler logs were unavailable. The first-attempt receipt
records skipped build/browser steps and no uploaded artifacts. The passing runtime build
predates those copies. A byte-identical `.ts.txt` archive correction produced captured App54 head
`6dfc2584698c1306505929a2bc3e427996d66563`, tree
`f3279495f7685945b7541c90d24f7239407639a0`. Its final-tree local typecheck passes
with all 305 product/test inputs unchanged. The corrected receipt
binds its 106-file evidence bundle. Exact-head CI 35646213757
passes 692 units, seven standalone controls, typechecks and build on both platforms;
Linux passes **39/39** browsers. Windows executes **zero browser tests** because
standalone startup fails with `EPERM` while statting its packaged React dependency
link. No timing or test-result artifacts were uploaded. The exact-head preview
is READY, which is metadata only; at that 6df checkpoint App54 was unmerged and undeployed to production.
The current ledger
retains the separate 60c readiness, 57e packaging and 6df startup failures. Production then remained App53 `e40c287`, with its original
failed Linux postmerge gate preserved separately from canonical **29/29**.
The startup-link correction at 4338e57
then reached all browser cases: Linux **39/39**, Windows **38/39** in first-attempt
CI **35649707689**, with 692 units and 13 standalone controls passing per platform.
The sole Windows failure was initial canvas-title visibility at five seconds,
before any edit/recovery operation; correct incoming source remained at loading
fonts. Late font acquisition and eleven incomplete responses at teardown do not
establish a permanent stall or a dominant cause. The failed gate
is preserved.

App54 font-preparation revision `a4eb88ab7aa585c9efb91de4c190c1f1c0c7d0eb`, tree
`031d893855a540fd2a4d2ec2162605817b8dde16`, overlaps font acquisition with converter
warmup while readiness still waits for both. The offline converter barrier and all
**33 faces / 9,317,044 bytes**, manifest, substitution/measurement policy and
`document.fonts.ready` gate remain unchanged. Fresh local Node24.21.0 checks pass
**704 units, 13 standalone controls and 39/39 browsers**, zero retries, including
unchanged offline export/reimport. Immutable app evidence
retains reviewed images, exact source/output bindings and the original failed run.

**The original a4eb gate failed:** first-attempt application **35654753237** passes
Linux **39/39** but fails Windows **38/39**; both pass 704 units, 13 standalone
controls, typecheck and build. The Open in Author URL assertion exceeds its existing
five-second deadline at `inspector-actions.spec.ts:176`; later source checks are
not reached. Original4338 font readiness passes in this run. No navigation cause
or data-loss finding is established. The frozen final audit
retains exact source/artifact bindings and the original failed trace; that failure remains preserved.
The Python artifact workflow is not applicable under its full-PR path filters,
not a fresh pass. Exact-head preview is READY metadata only; an
unauthenticated request redirects to sign-in, with no preview-browser acceptance.
At that a4eb capture App54 was unmerged and production remained App53
`e40c287`. The separate suggestion-details candidate remains unreleased and supplies
no acceptance here. No local/browser pass broadens native compatibility.
The bounded navigation diagnosis
records Loading Author and a delayed successful script response: 1490 bytes inferred
from ETag, 766 compressed bytes recorded, actual body absent. Later DOM does not
accept unreached assertions or identify a cause. App54 accepted merge
`8f54228a9e38a1dcc0bf8188bcdd519795b3799a` retains reviewed 79ba tree
`3639d3c14daec94d13711fa2b10f2b927df45eca`, preregisters `waitForURL(load)` before
the real action, matching `page.goto` within the unchanged 45-second test and default
five-second content budgets. It retains all oracles but deliberately removes the
incidental five-second navigation deadline. Fresh local **39/39**, zero retries,
passes in 112.780048s with reviewed source/images and prepared-tree build/typecheck.
The immutable app bundle
retains original failures. Units/standalone controls were not repeated locally;
fresh first-attempt application **35659187971 passes 704 units, 13 standalone
controls and 39/39 browsers on both Linux and Windows**. Exact-head preview was
READY/protected, not browser accepted. The identical reviewed tree is merged/live
at 8f on READY deployment `dpl_H1FtXx1QSuGxn3MwzJwWJpGtRg8b`, but full canonical
acceptance **fails (34/39 passed)** at five no-POST assertions observing Clerk environment
POSTs. The safe audit
records ten such requests, nine with HTTP200/zero-length bodies and one incomplete.
No fixture-content needle was detected in captured fields; uncaptured data remains
unknown. Three final action page-error assertions were not reached; the two share
cases passed theirs. The prior auth/config comparison is 28/29 identical, with only
package scripts changed. Production is kept without a rollback, test change or
rerun; the strict gate remains failed. Raw authentication-bearing diagnostics
remain private. Postmerge CI 35660464578
finishes failed: Linux 39/39 passes while Windows 38/39 fails, with 704 units/13 controls/typecheck/build
passing on each. Windows fails initial gallery-rail title visibility after 5,000ms
with correct source, clean schema and Loading slide fonts; later editing/export/
reimport checks were not reached. The final audit
preserves this separate failed gate without cause inference or a retry. No canonical
pass or general native/font acceptance is claimed. That September 21 checkpoint was paused; the user resumed work on September 29. See the [current source checkpoint](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/handoff/2026-09/handoff-runtime-2026-09-29.md) for ongoing repairs and release holds.

Separate local negative controls confirmed that preset Undo all discarded New run
and imported replacement documents. The guarded correction is now preserved in
draft app #58: independent
review and local Node 24 checks passed (716 units, 13 standalone controls and
49 browsers without retries). Original Linux/Windows CI could not start because
of the account payment/spending-limit restriction; no application CI or production
acceptance is claimed. Unbusy asynchronous account replacements still need a
synchronous invalidation guard and held-response control.
Other local source writers still require their separate preservation checks. These unresolved local findings and raw imported-file/account/agent/metadata boundaries remain outside
App53 and App54. See the App53 ledger
and its immutable application evidence links. Issue88 remains OPEN. Native/font
compatibility, required repair and release gates remain separate; geometry is
deferred as the coordinated set below. The unimplemented worker candidate remains in the [handoff](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/handoff/2026-09/handoff-2026-09-21.md).

The five coordinated geometry drafts (core94, renderer27, editor25, PPTX42,
site40) remain unmerged. In particular, site40 is not independently shipped.

## Explicitly not shipped

| Topic | Tracker | Do not describe as done |
| --- | --- | --- |
| Linux vs Chromium native-width residual at the 0.1px gate | [opf-render#24](https://github.com/OpenPresentation/opf-render/issues/24) | Rounding that fixes Linux but breaks macOS is rejected |
| General native PowerPoint fidelity beyond the supported footer placeholders | [opf#87](https://github.com/OpenPresentation/opf/issues/87) | Finite B/C and bounded Carlito edit controls above are accepted evidence, as is one finite mixed-size table edit/save/reopen (evidence). Tab tolerance, general mixed-size table layout and preview/native wrapping, physical glyph identity/fallback/synthesis, embedding and general layout/reflow fidelity remain open; supported native footer placeholders, self-import and tagged furniture do not certify arbitrary Office behavior |
| Public-surface acceptance checklist | [opf#88](https://github.com/OpenPresentation/opf/issues/88) | Shipping features does not establish every acceptance item; use the checklist and deployment receipts |
| HarfBuzz / prepared-glyph shaping | Archive branches `codex/archive-shaping-20260915` | Prototypes are preserved, not in npm |
| Selectable vector PDF | [pdf plan](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/plans/pdf-export.md) | Shipped in opf-render 0.12.0 (opf-render#90; the browser download entry `@openpresentation/opf-render/export-browser` ships there too); PDF/UA, PDF/A and viewer coverage beyond pdf.js, PDFium and poppler remain open |
| Mermaid, Graphviz DOT and PlantUML `diagram` as native editable PowerPoint shapes; canvas editing of diagram nodes | [diagrams](diagrams.md#native-shapes-in-powerpoint), [diagrams plan](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/plans/diagrams-svg.md) | Shipped: `diagram` payloads (Mermaid 12.1 via pele, plus OPF's bounded Graphviz DOT and PlantUML readers) in the SVG, PNG and PDF preview, and in PPTX (SH-07) by default as one group of native shapes, text and connectors (`diagrams: "shapes"`; `"picture"` gives the native SVG picture with a PNG fallback, `alt` as description; both round-trip through `fromPptx`). The shapes cover the 32 families of core `DIAGRAM_SHAPE_FAMILIES` as one group of native shapes, text and connectors from the preview's geometry, each family compared with the preview in PowerPoint 365 in five designs; straight edges without arrowheads are glued connectors, other edges exact freeforms (PowerPoint refuses freeform connectors). Not shipped: editing nodes on the canvas |
| Full visual editor / IME / bidi / repair loop | [developer adoption](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/plans/developer-adoption-20260915.md) | Schema support ≠ WYSIWYG coverage |

CLI 0.9.2 and earlier do not render or export PPTX; CLI 0.10.0 adds `opf render`, `opf export` and `opf import`
through the optional peers opf-render and opf-pptx ([CLI reference](cli.md)). The Node `toPng` / `toPdf`
(`svgToPng` / `svgToPdf` before 0.18) APIs stay Node-only; renderer 0.12.0 adds the separate `@openpresentation/opf-render/export-browser` entry for browsers.
Core's root resolves to a browser-safe build in a browser or a worker, with the same names: `open` and `convert` work on bytes
and decks in memory there, with the engines the caller passes, while a file name, `save`, HTML and MP4 are Node-only
([exports without a file system](node.md#exports-without-a-file-system)). The separate `@openpresentation/opf-render/export-edge`
entry draws PNG and PDF on an edge server.

## Predecessor notes

| Older set | Relationship |
| --- | --- |
| core 0.17.0, CLI 0.17.1, renderer 0.17.1, PPTX 0.17.0, editor 0.17.0 | Previous coordinated set (FA-31 furniture variables, `@openpresentation/opf/node`, `parse`/`stringify`, `opf convert`). The 0.18 set is breaking: one root import replaces `/node`, the `toSvg`/`ingest` names and `convert` options, organization logos, and the consolidated CLI. |
| core 0.16.0, CLI 0.16.0, renderer 0.16.0, PPTX 0.16.1, editor 0.16.0 | Previous coordinated set (Markdown decks, used-face SVG embedding, optional renderer converters, nested placeholder groups, `@openpresentation/cli/api`). The 0.17 set is breaking: header and footer flags become `{{slide.number}}`-style variables (FA-31), `readDeck`/`writeDeck` become `parse`/`stringify`, and `@openpresentation/cli/api` is replaced by `@openpresentation/opf/node`. |
| core 0.15.1, CLI 0.15.0, renderer 0.15.0, PPTX 0.15.0, editor 0.15.0 | Previous coordinated set (OPF 0.15, format audit wave C; CLI 0.15.0 bundles core 0.15.1). The 0.16 set is additive for documents; the renderer's converters and font packages became optional peers (RR-63), so a 0.16 host installs the ones it uses, and the CLI depends on core instead of bundling it (RR-62). |
| core 0.14.0, CLI 0.11.0, renderer 0.14.0, PPTX 0.14.0, editor 0.14.2 | Previous coordinated set (format audit waves A and B, RR-55 and RR-56; CLI 0.11.0 bundles core 0.13.0). The 0.15 set is breaking: a 0.14 document's catalog shape (`catalogs.<kind>.records`), catalog-id languages and `design.slideImage` are invalid in 0.15, and the 0.15 engines need the host to register the default catalog. |
| core 0.13.0, CLI 0.11.0, renderer 0.13.1, PPTX 0.13.2, editor 0.12.1 | Previous coordinated set (chart and table data, RR-54). |
| core 0.12.2, CLI 0.10.1, renderer 0.12.2, PPTX 0.12.4, editor 0.11.3 | Previous coordinated set (the first set whose `engines.node` is the open-ended `>=22`). The 0.13 set adds chart and table data (RR-54, [contract](chart-table-data.md)): strict chart numbers (a value is a finite number or a strict decimal string; `"12%"`, `"$5"` and `"Q1"` are a gap with a `chart-value-not-numeric` warning, never a guessed number), number formats (`DataColumn` `{ name, format }`), top-level `datasets` with `{ "dataset", "fields" }` references and `chart.mapping`, in core 0.13.0, previewed by renderer 0.13.0, exported and re-imported by PPTX 0.13.0 (`OPF_DATASETS_V1` and `OPF_DATA_V1` provenance), edited in the editor 0.12.x data grid and imported by CLI 0.11.0 (`opf import-data --dataset`). PPTX 0.13.0 also vendors pptxgenjs-plus 4.3.4 (was PptxGenJS 4.0.1) and PPTX 0.13.1 bundles for browsers again. Renderer 0.13.1 and PPTX 0.13.2 pin Sharp 0.35.5 (GHSA-wq5f-xc86-pv6w; output unchanged); editor 0.12.1 replaces 0.12.0, which was never published. Renderer, PPTX and editor raise their core floor to `^0.13.0` and the renderer peer to `^0.13.1` together. |
| core 0.12.1, CLI 0.10.0, renderer 0.12.0, PPTX 0.12.2, editor 0.11.2 | Previous coordinated set. PPTX 0.12.3 corrects the table range of a chart's embedded workbook (apostrophe-quoted sheet references and bubble-series references), which made Keynote drop category charts on import (opf-pptx#162, opf-pptx#163; every other part of the package is byte-identical). Core, renderer and editor are unchanged and keep the core floor `^0.12.0` and the renderer peer `^0.12.0`. |
| core 0.12.0, CLI 0.10.0, renderer 0.12.0, PPTX 0.12.2, editor 0.11.2 | Previous coordinated set. Core 0.12.1 deprecates the six plural audience ids (`executives`, `investors`, `customers`, `sales-team`, `marketing-team`, `regulators`) in favor of the singular ids: additive catalog data, validation warns and never errors, and no geometry moves, so renderer, PPTX and editor keep the core floor `^0.12.0`. |
| core 0.12.0, CLI 0.10.0, renderer 0.12.0, PPTX 0.12.1, editor 0.11.1 | Previous coordinated set (PowerPoint lists only the deck's fonts). PPTX 0.12.2 also names the deck's font in the theme's `Viet` (Vietnamese) and `Uigh` (Uyghur) per-language script entries, which PowerPoint applies to `vi-VN` and `ug` runs and which kept Office's Times New Roman and Arial for those two languages (RR-17; every other language is byte-identical). Editor 0.11.2 adds the `slide-sizes` and `purposes` switch dimensions, `SLIDE_SIZE_PRESETS` and the Slide size and Purpose selects in the Design panel (RR-41, additive API). Both keep the core floor `^0.12.0` and the renderer peer `^0.12.0`. |
| core 0.12.0, CLI 0.10.0, renderer 0.12.0, PPTX 0.12.0, editor 0.11.0 | Previous coordinated set (the 0.12.0 train). PPTX 0.12.1 writes the deck's fonts so that PowerPoint's font list shows only the fonts the deck uses (FF-05: schema-order `presentation.xml`, an own notes theme, no east-asian or complex-script font on runs, and a theme east-asian slot that is never empty); editor 0.11.1 stops the restore prompt showing a literal `null`. Both keep the core floor `^0.12.0` and the renderer peer `^0.12.0`. |
| core 0.11.4, CLI 0.9.2, renderer 0.11.9, PPTX 0.11.9, editor 0.10.6 | Previous coordinated set (native header/footer placeholders, SVG pictures, `fromPptx` import signals; the published 0.11.4 train measured in the font-fidelity program). Core 0.12.0 moves geometry (composed font sizes on PowerPoint's 0.01 pt grid, hanging wrap whitespace, promoted regions in reading order, right-to-left decks composed mirrored), so renderer 0.12.0, PPTX 0.12.0 and editor 0.11.0 raise their core floor to `^0.12.0` and the renderer peer of PPTX and editor to `^0.12.0` together; the set adds templates and variables, numbered lists, footnotes, citations and captions and chart options (additive schema), vector PDF with selectable text and the browser export entry, the `<opf-deck>` player, the editor's slide management, autosave, data grid, find and replace, image crop, Review panel and fill UI, and the shared JSON Patch module. CLI 0.10.0 bundles core 0.12.0 and adds `opf audit`, `from-md`, `to-md`, `diff`, `merge`, `format`, `render`, `export` and `import`. |
| core 0.11.4, CLI 0.9.2, renderer 0.11.9, PPTX 0.11.8, editor 0.10.6 | Previous coordinated set (PPTX 0.11.8 re-imports wrapped rich text as one authored payload; CLI 0.9.2 bundles core 0.11.4). PPTX 0.11.9 writes a deck footer's first text, date and slide number as native PowerPoint Header & Footer placeholders (every export also carries the footer placeholders on its master, layout and notes master, so Insert > Header & Footer works), exports an SVG image as a native SVG picture over a PNG fallback (rasterized in Node by the optional opf-render peer or `options.svgRasterizer`) and adds the opt-in `fromPptx(bytes, {signals: true})` import signals; core floor `^0.11.4` unchanged. |
| core 0.11.4, CLI 0.9.1, renderer 0.11.9, PPTX 0.11.7, editor 0.10.6 | Previous coordinated set (the design fields compose and export natively). PPTX 0.11.8 re-imports rich text that wraps over several native lines as one authored payload (the export records the line count; decks exported by 0.11.7 import as before) and keeps the core floor `^0.11.4`; CLI 0.9.2 bundles core 0.11.4 (CLI 0.9.1 bundled core 0.11.3) and still requires Node 24. |
| core 0.11.3, CLI 0.9.1, renderer 0.11.8, PPTX 0.11.6, editor 0.10.5 | Previous coordinated set (the native chartex export by default). Core 0.11.4 composes the design fields (logos on covers and section slides, `contentDirection`, `chartPrimary`, picture bullets, header and footer logos, the accent font), aligns a cover's tag and subtitle with its title, and sizes picture bullets and furniture images as PowerPoint does, so renderer, PPTX and editor raise their core floor to `^0.11.4` together; renderer 0.11.9 draws those fields and applies the tag contrast rule (FF-61: the tag draws in the text color when the scheme primary is under 4.5:1); PPTX 0.11.7 exports them natively, writes every chart's text at the preview's size (FF-62: 12 pt, not 9 pt), writes slide sections as PowerPoint's section list and restores the authored form of a fresh export on import (a root payload returns as `slides.N.text`, `.items`, `.chart` ... rather than one typed block); editor 0.10.6 is a floor bump. CLI 0.9.1 still bundles core 0.11.3. |
| core 0.11.3, CLI 0.9.1, renderer 0.11.8, PPTX 0.11.5, editor 0.10.5 | Previous coordinated set (the slide tag draws in the scheme primary color and PPTX writes it as `a:schemeClr accent1`; the playground loads its base faces through `extraLazyFonts`). PPTX 0.11.6 exports the treemap, histogram, pareto, box-and-whisker, waterfall and funnel charts as native chartex parts by default (`toPptx({chartex: 'auto'})`, confirmed in desktop PowerPoint; `world` stays a clustered column with `chart-data-adapted` because PowerPoint's map needs online geodata; pass `chartex: 'fallback'` for the previous output) and gives chartex text the deck's label color and font. |
| core 0.11.3, CLI 0.9.1, renderer 0.11.6, PPTX 0.11.4, editor 0.10.4 | Previous coordinated set (the 100-layout catalog and its geometry, category-axis label rotation, quote and slide image re-import). Renderer 0.11.7 adds the `extraLazyFonts` registry option and `splitStartupFaces` (a browser host can start with Roboto Regular alone and load its other base faces on demand); renderer 0.11.8 draws the slide tag in the scheme primary color; PPTX 0.11.5 writes the tag run as `a:schemeClr accent1` where the deck theme holds the primary (the color is unchanged); editor 0.10.5 loads its playground base faces through `extraLazyFonts`. |
| core 0.11.2, CLI 0.9.0, renderer 0.11.5, PPTX 0.11.3, editor 0.10.3 | Previous coordinated set (native classic and chartex chart previews, opt-in chartex export, face-level lazy fonts and the font gate's render options). Core 0.11.3 adds the pinned pptx.gallery default catalog and the 70 legacy gallery layout ids (layouts 30 to 100; 25 carry a `composition` or `contentBox` contract, which moves geometry, so renderer, PPTX and editor raise their core floor to `^0.11.3` together); renderer 0.11.6 rotates and skips dense category-axis labels; PPTX 0.11.4 re-imports quote and slide image payloads and writes theme `a:ea`/`a:cs` only where a script font is selected; editor 0.10.4 is a floor bump; CLI 0.9.1 bundles core 0.11.3. |
| core 0.11.2, CLI 0.9.0, renderer 0.11.1, PPTX 0.11.0, editor 0.10.0 | Previous coordinated set (lockstep floors, Intos and the open families, selected-name export). Renderer 0.11.2 adds script-face loading (`scripts: 'auto'`); PPTX 0.11.1 adds `design.watermark` export; editor 0.10.2 loads the fonts a document needs before every render (FF-41). Renderer 0.11.3 previews every kept classic chart type natively; PPTX 0.11.2 exports the native construct for each kept classic chart type (with `chart-data-adapted` diagnostics where data is adapted) and writes theme color references for table and text colors. Renderer 0.11.4 previews the seven chartex chart types natively (the world map as a non-geographic tile grid), keeps the Latin Noto Sans replacement for script schemes under `scripts: 'auto'`, shapes Noto Sans Mongolian, and bundles Raleway and Playfair Display (94 lazy faces); PPTX 0.11.3 adds the opt-in `toPptx({chartex: 'native'})` export of the chartex chart types (the default output is unchanged) and always imports chartex charts. |
| core 0.11.0, CLI 0.9.0, renderer 0.9.0, PPTX 0.9.1, editor 0.8.0 | Previous coordinated Node 24 set (ColorRef, shared furniture). Renderer and PPTX had different core floors from 0.10.x. |
| core 0.10.0, renderer/PPTX/CLI 0.8.0, editor 0.7.0 | Previous coordinated Node 24 baseline. Lint and furniture landed across 0.10.0/0.8.0 then layout-placeholder fixes in 0.10.1/0.8.1/0.7.1. |
| Node 20 | Not valid for these packages |
| Node 22 / 26 | Declared by the current set (`engines.node` `>=22`) and tested, but Node 24 is the toolchain the evidence runs on. Releases up to core 0.12.1, CLI 0.10.0, renderer 0.12.0, PPTX 0.12.3 and editor 0.11.2 declared `24.x`, so npm on Node 22 or 26 silently picked an older release |

Do not install sibling `../opf-render` dist folders when following the
quickstart. Packed and registry consumers must resolve `@openpresentation/*`
from npm.
