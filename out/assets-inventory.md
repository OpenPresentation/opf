# Assets inventory: what OPF 0.37.0 has today for defaults, samples, examples and docs

Written 2026-11-27 for the second report (quality of defaults). Read-only study of the repository checkout at the 0.37.0 release commit (`<opf-checkout>`, called REPO). Marks: **measured** = a command or script produced it (named); **seen** = I looked at a file or page; **inferred** = my reading. No slide was rendered for this inventory: the study's install lacks the optional font packages, so `opf convert x.png` fails with `font-resource-unavailable` (measured), and I therefore make no claim about how any default slide looks, only about what the records and code say.

Scripts used: `tools/ex_usage.mjs` (walks all `*.opf.json` under `examples/`; output `out/ex_usage.json`), `tools/build_inventory.mjs` (tables below), `opf catalogs`, `opf catalog examples`, `node` reads of `packages/gallery/catalog/**`, `font-tracker.json`, `BUNDLED_FONT_MANIFEST`.

## 0. Headline table

| Thing | Number | How measured |
| --- | ---: | --- |
| Catalog record kinds (gallery package) | 12 directories, 8 design/intent kinds + 3 display kinds + icon sets | `ls packages/gallery/catalog` |
| Layouts / themes / color schemes / font schemes | 38 / 3 / 14 / 93 | `opf catalogs`; counts of `catalog/<kind>/*.json` minus `index.json` |
| Narratives / audiences / purposes / tones | 50 / 16 / 9 / 7 | same |
| Chart types / languages / social platforms / icon sets | 28 / 93 / 10 / 2 (lucide, tabler) | same |
| Layout previews in the package | 38 (one SVG per layout) | `ls packages/gallery/previews/layouts` |
| Example decks (`*.opf.json`) | 161 (101 gallery + 60 technical), plus 3 `.md` decks | `find examples -name '*.opf.json'`; `opf catalog examples` also lists 161 |
| Slides in all examples | 1,017 | sum of `slides.length`, `ex_usage.json` |
| Gallery decks sharing one skeleton | 100 of 101 have the same slide 2 ("Why This Matters"); layouts cover/text/list/chart on all | script over `examples/gallery` |
| Example decks with at least one picture in slide content | 34 of 161 (21 of 101 gallery, 13 of 60 technical) | `ex_usage.json`, heuristic: image payload or `asset:` ref to an image asset inside a slide |
| Pictures in examples that are photographs | 0 (all are abstract generated artwork or SVG drawings, MIT) | `examples/gallery/README.md`, asset `description` fields; **seen** in text, not checked pixel by pixel |
| Bundled font families / faces / licenses | 66 packages, 197 faces, all OFL-1.1; 22 vendored dirs (28 MB) | `BUNDLED_FONT_MANIFEST`; `du -sh packages/render/fonts` |
| Font schemes that name only open families (draw as themselves) | 30 of 93; the other 63 draw through an open look-alike | `font-tracker.json` classes joined to scheme faces |
| Layout-harvest items | 199 rows (6 built-list + 193 catalog); 171 done | `docs/programs/layout-harvest/burndown.md` parsed |
| Site checkouts on this Mac | 3 (pptx-gallery at v0.34.1, openpresentation-site, pptx-dev) plus an old `gallery` | `ls ~/Source` |

Note on the supervisor's "152 decks": the repository, the installed CLI and `docs/examples.md` all give 161 `*.opf.json`. The MCP server connected in this session (`list_examples`) returned 149, so it is an older or filtered build; I could not tell which.

## 1. Default catalog

### 1.1 Kinds and counts (measured: `opf catalogs`, `ls`)

| Kind | Records | Role | Preview in package |
| --- | ---: | --- | --- |
| layouts | 38 | region templates (`opf-layout/v2`) | yes, 38 SVG (`previews/layouts/<id>.svg` + `index.json`) |
| themes | 3 | minimal, classic, bold | no |
| colorSchemes | 14 | 12-slot palettes | no |
| fontSchemes | 93 | heading/body pairs | no |
| narratives | 50 | story structures with beats | no |
| audiences / purposes / tones | 16 / 9 / 7 | intent vocab | no |
| chartTypes | 28 | display metadata for an engine enum | no |
| languages | 93 | display metadata for BCP-47 tags | no |
| socialPlatforms | 10 | display metadata | no |
| iconSets | 2 | lucide, tabler path data (`catalog/icon-sets`) | no |
| examples | 161 | bundled example decks (a kind of `opf catalogs`, files live in `examples/`) | none stored; pptx.gallery draws its own |

Where records are authored and released (read from `docs/default-catalog.md`, `packages/gallery/README.md`, `CONTRIBUTING.md`; **seen**): by pull request in `packages/gallery` (`catalog/<kind>/<id>.json` + `index.json` entry + preview); one shared version for all seven packages (0.37.0); `scripts/render-previews.mjs` draws the layout previews from authored illustrative slides (`scripts/editorial-previews.mjs`) with the workspace renderer and `check:previews` fails if they drift; `manifest.json` holds a content hash per kind and the commit of a one-time 1.x snapshot from pptx.gallery (never re-synced). pptx.gallery presents the published package plus its own overlay. A deck embeds the records it uses (`opf embed`), so a record change does not silently restyle old decks. Engine defaults when nothing is named: `spec/reference/engine-defaults.json` = the drawing fields of `minimal` + `cool-horizon` + `aptos`.

### 1.2 Layouts: all 38 (measured: records; last column from `ex_usage.json`)

| id | group | what it is for (catalog summary) | regions (accepted kinds) | layout-level design keys | examples using it (decks / slides) |
| --- | --- | --- | --- | --- | --- |
| agenda | Openers and closers | What the talk covers: the parts, as one list that flows into columns when long. | title, body(list/text) | - | 1 / 1 |
| chart-beside | Visuals | A chart with the takeaway beside it. | title, [row: body(chart/diagram), aside(text/list/metric/quote/chart)] | - | 22 / 22 |
| chart | Visuals | One to six charts, with an optional note. | title, body(chart/group/diagram), aside(text) | - | 101 / 101 |
| chevrons | Groups of items | Stages in order, as a row of chevrons. | title, body(list) | - | 2 / 2 |
| closing | Openers and closers | The last slide: thanks, the call to action and contact details. | title, body(text/list/image) | titleAlignment, contentAlignment, imageFit, variant | 1 / 1 |
| code | Visuals | Source code with the explanation beside it. | title, [row: body(code), aside(text/list)] | - | 41 / 41 |
| comparison | Groups of items | Two options side by side (before and after, pros and cons, us and them), with an optional verdict. | title, [row: first(text/list/metric/image/chart/table/group/diagram), second(text/list/metric/image/chart/table/group/diagram)], aside(text) | contentBox | 1 / 1 |
| cover | Openers and closers | The opening slide: title, subtitle and an optional picture. | title, media(image/video) | titleAlignment, contentAlignment | 102 / 102 |
| cycle | Groups of items | Steps that repeat, as a loop of nodes with arrows beside the title. | title, body(list) | titlePosition | 2 / 2 |
| dashboard | Mixed | Headline numbers over charts. | title, lead(metric), body(chart/table) | contentBox | 21 / 21 |
| faq | Groups of items | Questions with their answers. | title, body(list/text/group) | contentBox, listBullet | 1 / 1 |
| gallery | Visuals | One to six framed pictures: a screenshot, a diagram, a photo set. | title, body(image/video/group) | - | 1 / 1 |
| hero | Mixed | A lead message and its supporting points beside a full-height picture. | [column: title, lead(text/quote/metric), body(text/list/metric/group)], media(image/video/diagram) | - | 1 / 1 |
| hierarchy | Groups of items | A single-root hierarchy drawn as connected pairs of rounded cards. | title, body(list) | - | 2 / 2 |
| image-beside | Visuals | A picture or video beside text. | title, [row: media(image/video/diagram), body(text/list/metric/quote/group)] | imageFit | 21 / 21 |
| image | Visuals | One picture, filling the slide or shown whole, under an optional title. | title, media(image/video/diagram) | imageFit | 17 / 17 |
| inverted-pyramid | Groups of items | Levels that narrow to a point, with the widest first. | title, body(list) | - | 2 / 4 |
| list | Text | Bulleted or numbered points; one long list flows into columns. | title, body(list/text/group) | - | 102 / 102 |
| logos | Mixed | Customer, partner or sponsor logos in a grid of up to 12. | title, body(image/text/group) | imageFit | 1 / 1 |
| matrix | Groups of items | Four parts of a whole, as the quadrants of a square beside the title. | title, body(list) | titlePosition | 2 / 2 |
| metrics | Numbers | One to six headline numbers, with an optional note. | title, body(metric/group), aside(text/list) | contentAlignment | 1 / 1 |
| org-chart | Groups of items | A single-root team structure, with reporting lines and child depths. | title, body(list) | - | 2 / 3 |
| pillars | Groups of items | Related ideas arranged in equal columns. | title, body(text/list/metric/image/group) | contentBox, listBullet | 1 / 1 |
| process | Groups of items | Steps in order, in one row. | title, body(timeline/list/text/metric/group/diagram) | contentBox | 2 / 2 |
| pyramid | Groups of items | Levels that build on each other, as a pyramid, the first at the top. | title, body(list) | - | 2 / 2 |
| quote | Text | One or more quotations with attribution and photo. | title, body(quote/group) | variant | 1 / 1 |
| scorecard | Numbers | Headline measures with their targets and status. | title, body(metric/text/list/group) | contentBox | 1 / 1 |
| section | Openers and closers | A divider between parts: the section title and an optional subtitle. | title | titleAlignment, contentAlignment, variant | 1 / 1 |
| statement | Openers and closers | One message, large and alone. | title, body(text/quote/metric) | titleAlignment, contentAlignment, variant | 1 / 1 |
| table-beside | Visuals | A table with commentary beside it. | title, [row: body(table), aside(text/list/metric/quote)] | - | 81 / 81 |
| table | Visuals | A table across the slide, with an optional note. | title, body(table), aside(text) | - | 1 / 1 |
| team | Mixed | People: photo, name and role cards. | title, body(group/image/text/quote/list) | listBullet, contentBox | 1 / 1 |
| text | Text | Prose. Several blocks sit side by side when short and stack when long. | title, body(text/list/quote/code/group) | - | 102 / 102 |
| three-column | Text | Three independent columns of any content. | title, [row: first(text/list/quote/code/image/shape/video/chart/table/metric/timeline/group/diagram), second(text/list/quote/code/image/shape/video/chart/table/metric/timeline/group/diagram), third(text/list/quote/code/image/shape/video/chart/table/metric/timeline/group/diagram)] | imageFit, contentBox | 1 / 1 |
| timeline | Groups of items | Dated events or a roadmap along one axis, with optional notes. | title, lead(text), body(timeline/diagram), aside(text/list/metric) | - | 82 / 82 |
| two-column | Text | Two independent columns of any content. | title, [row: first(text/list/quote/code/image/shape/video/chart/table/metric/timeline/group/diagram), second(text/list/quote/code/image/shape/video/chart/table/metric/timeline/group/diagram)] | imageFit, contentBox | 1 / 1 |
| venn | Groups of items | One to seven overlapping sets, with one short label per set. | title, body(list) | - | 2 / 3 |
| vertical-process | Groups of items | Steps in order, as boxes joined by arrows in a column beside the title. | title, body(list) | titlePosition | 2 / 2 |

Every catalog layout is used by at least one example, but 17 are used **only** by `examples/technical/layout-sampler.opf.json` (agenda, closing, comparison, faq, gallery, hero, logos, metrics, pillars, quote, scorecard, section, statement, table, team, three-column, two-column) and 10 more by a single deck besides the sampler (the arrangements: chevrons, cycle, hierarchy, inverted-pyramid, matrix, org-chart, process, pyramid, venn, vertical-process). The other 11 appear in the 101 gallery decks. `code-and-rule` is named in `table-and-code.opf.json` but is not a catalog layout (a deck-local record, **inferred**). The 39 layout files total 1,709 lines (`wc -l`, includes the index).

### 1.3 Themes: all 3 (measured: `catalog/themes/*.json`)

A default theme record has only these design fields: a background (`type: theme`, a slot), a `colorScheme` id, a `fontScheme` id, `dimensions: widescreen`, and four `variants` (light, light-alt, dark, dark-alt; `variant` is a slot or `{background, accents[]}` that reorders the six accents). The theme schema (`spec/schemas/theme.schema.json`, measured by reading its `properties`) also allows a `design` object (titleAlignment, titlePosition, contentAlignment, contentBox, imageFit, listBullet, listStyle), but none of the three default themes sets it (`grep '"design"'` over `catalog/themes`: no match), so the three themes differ only in background slot, palette and font pair.

| id | background slot | color scheme | font scheme (heading/body) | what it is |
| --- | --- | --- | --- | --- |
| minimal (engine default) | dark2 (`#011842` navy under cool-horizon) | cool-horizon | aptos (Aptos Display / Aptos; previewed by metric-compatible Intos) | "clean, minimalistic" |
| classic | light1 (white) | cool-horizon | tenorite (Tenorite Display / Tenorite; previewed by Figtree, visual look-alike) | "timeless, balanced contrast" |
| bold | light1 (white) | burnt-orange | impact (Impact / Grandview; previewed by Anton and Barlow) | "vibrant, high-energy" |

Consequence (measured with `toSvg` on a title-only deck with no design): the default draws a `#011842` background, `#FFFFFF` text, font-family "Aptos Display". So a deck with no `design` is a white-on-navy deck. The CLI registers the gallery, so `theme: classic` gives a white background.

The theme schema has **no** field for radii, spacing, type sizes, card style, line weights, margins or shadows (its properties: id, name, summary, description, colorScheme, fontScheme, background, variants, dimensions, design, tags, preview).

### 1.4 Color schemes: all 14 (measured: records)

| id | accent1..6 | dark1 / dark2 / light1 / light2 | mood tags | used by examples (by id) |
| --- | --- | --- | --- | --- |
| black-and-white | #939393 #424242 #616161 #757575 #939393 #2F2F2F | #000000 / #000000 / #FFFFFF / #F2F2F2 | minimal, formal, neutral, high-contrast, restrained | 8 |
| bold-red | #AF231B #2693A1 #EFA517 #E86D1F #324472 #D5D0A1 | #000000 / #232323 / #FFFFFF / #DCDCDC | bold, urgent, energetic, decisive, impactful | 8 |
| boost | #FD3223 #0308DB #4F4955 #A1DB30 #0682FE #FC03BE | #000000 / #2C2C2C / #FFFFFF / #EFEFEF | digital, bold, high-energy, modern, technical | 7 |
| burnt-orange | #E97200 #D62828 #003049 #FCBF49 #DBCF92 #BFBFBF | #000000 / #341B00 / #FFFFFF / #FFF3E6 | warm, energetic, approachable, commercial, attention-grabbing | 7 |
| cool-horizon | #2874A6 #1B4F72 #5499C7 #7BDBB2 #3AC67A #24A89E | #000000 / #011842 / #FFFFFF / #F0F0F0 | professional, trustworthy, calm, technical, versatile | 8 |
| corporate-blue | #015DFE #0100A6 #02ACFF #94A1B2 #C0D0DD #5A82FC | #000000 / #011842 / #FFFFFF / #F3F7FF | corporate, stable, trustworthy, conservative, professional | 8 |
| deep-purple | #7F35B2 #7B1FA2 #8E24AA #9C27B0 #AB47BC #4A148C | #000000 / #2B0B3E / #FFFFFF / #F8F2FC | innovative, creative, premium, distinctive, modern | 7 |
| forest-green | #4A7C59 #68B0AB #8FC0A9 #C8D5B9 #DACDA6 #BFBFBF | #000000 / #263F2E / #FFFFFF / #EEF5F0 | organic, healthy, sustainable, fresh, balanced | 10 |
| golden-yellow | #BD8B00 #5EC4C4 #3E506B #E23A59 #0F5E8C #D5D0A1 | #000000 / #3D2E02 / #FFFFFF / #F9F3DC | optimistic, bright, friendly, creative, visible | 7 |
| luxury | #997929 #C15937 #951233 #1D483F #4B6977 #639391 | #000000 / #2C2C2C / #FFFFFF / #EFEFEF | luxury, premium, sophisticated, grounded, exclusive | 7 |
| pastel-red | #DD756F #E6B89C #E4CCA7 #9CAFB7 #4281A4 #BFBFBF | #000000 / #0C6268 / #FFFFFF / #FFEFEE | warm, friendly, soft, approachable, human | 7 |
| slate-gray | #939393 #424242 #616161 #757575 #939393 #2F2F2F | #000000 / #1B1B1B / #FFFFFF / #F8F8F8 | neutral, minimal, mature, analytical, restrained | 7 |
| steel-blue | #4A66AC #629DD1 #297FD5 #7F8FA9 #5AA2AE #9D90A0 | #000000 / #182238 / #FFFFFF / #EAEDF6 | calm, precise, measured, professional, analytical | 8 |
| vibes | #5230F2 #B8E109 #95928C #E48A1B #9E1BE4 #1BE4A1 | #000000 / #2C2C2C / #FFFFFF / #EFEFEF | creative, playful, vibrant, expressive, distinctive | 7 |

Two entries are the same six accents: black-and-white and slate-gray both use `#939393 #424242 #616161 #757575 #939393 #2F2F2F` (differ only in dark2/light2). Charts take their series from the six accents, with checks for lightness steps (`CHART_SERIES_MIN_LIGHTNESS_STEP`, `color.ts`). A scheme has no named heading/body/neutral roles: those are derived by the engine (section 1.7).

### 1.5 Font schemes: all 93 (measured: records joined to `font-tracker.json`)

Split by script group: latin 29, complexScript 48, eastAsian 16. By kind: sans-serif 75, serif 16, monospace 2. By target app: powerpoint 63, google-slides 30. "Preview route" = the bundled face the renderer draws with; "self" = the family itself is bundled (open license). The exported PPTX always writes the scheme's own names, never the replacement.

| id | heading / body | kind | script group | target app | preview route (heading/body) | examples naming it |
| --- | --- | --- | --- | --- | --- | --- |
| angsana-new | Angsana New / Angsana New | sans-serif | complexScript | powerpoint | Noto Sans Thai/Noto Sans Thai | 0 |
| aparajita | Aparajita / Aparajita | sans-serif | complexScript | powerpoint | Noto Sans Devanagari/Noto Sans Devanagari | 0 |
| aptos | Aptos Display / Aptos | sans-serif | latin | powerpoint | Intos Display/Intos | 13 |
| arabic-typesetting | Arabic Typesetting / Arabic Typesetting | serif | complexScript | powerpoint | Noto Naskh Arabic/Noto Naskh Arabic | 0 |
| arial | Arial Black / Arial | sans-serif | latin | powerpoint | Montserrat/Arimo | 7 |
| batang | BatangChe / Batang | serif | eastAsian | powerpoint | Noto Sans KR/Noto Sans KR | 0 |
| bookman | Bookman Old Style / Bookman Old Style | serif | latin | powerpoint | Libre Caslon Text/Libre Caslon Text | 5 |
| calibri | Calibri / Calibri | sans-serif | latin | powerpoint | Carlito/Carlito | 6 |
| century-schoolbook | Century Schoolbook / Century Schoolbook | serif | latin | powerpoint | Gelasio/Gelasio | 4 |
| consolas | Consolas / Consolas | monospace | latin | powerpoint | Cousine/Cousine | 5 |
| constantia | Constantia / Constantia | serif | latin | powerpoint | PT Serif/PT Serif | 3 |
| courier-new | Courier New / Courier New | monospace | latin | powerpoint | Cousine/Cousine | 3 |
| daunpenh | DaunPenh / DaunPenh | sans-serif | complexScript | powerpoint | Noto Sans Khmer/Noto Sans Khmer | 0 |
| david | David / David | serif | complexScript | powerpoint | Noto Serif Hebrew/Noto Serif Hebrew | 0 |
| dilleniaupc | DilleniaUPC / DilleniaUPC | sans-serif | complexScript | powerpoint | Noto Sans Thai/Noto Sans Thai | 0 |
| ebrima | Ebrima / Ebrima | sans-serif | complexScript | powerpoint | Noto Sans/Noto Sans | 0 |
| fangsong | FangSong / FangSong | serif | eastAsian | powerpoint | Noto Sans SC/Noto Sans SC | 0 |
| garamond | Garamond / Garamond | serif | latin | powerpoint | EB Garamond/EB Garamond | 2 |
| gautami | Gautami / Gautami | sans-serif | complexScript | powerpoint | Noto Sans Telugu/Noto Sans Telugu | 0 |
| georgia | Georgia / Georgia | serif | latin | powerpoint | Gelasio/Gelasio | 3 |
| gisha | Gisha / Gisha | sans-serif | complexScript | powerpoint | Noto Sans Hebrew/Noto Sans Hebrew | 0 |
| grandview | Grandview Display / Grandview | sans-serif | latin | powerpoint | Barlow/Barlow | 2 |
| gungsuh | GungsuhChe / Gungsuh | serif | eastAsian | powerpoint | Noto Sans KR/Noto Sans KR | 0 |
| impact | Impact / Grandview | sans-serif | latin | powerpoint | Anton/Barlow | 2 |
| kalinga | Kalinga / Kalinga | sans-serif | complexScript | powerpoint | Noto Sans Oriya/Noto Sans Oriya | 0 |
| kartika | Kartika / Kartika | sans-serif | complexScript | powerpoint | Noto Sans Malayalam/Noto Sans Malayalam | 0 |
| khmer-ui | Khmer UI / Khmer UI | sans-serif | complexScript | powerpoint | Noto Sans Khmer/Noto Sans Khmer | 0 |
| latha | Latha / Latha | sans-serif | complexScript | powerpoint | Noto Sans Tamil/Noto Sans Tamil | 0 |
| leelawadee-ui | Leelawadee UI / Leelawadee UI | sans-serif | complexScript | powerpoint | Noto Sans Thai/Noto Sans Thai | 0 |
| lucida-sans | Lucida Sans / Lucida Sans | sans-serif | latin | powerpoint | Work Sans/Work Sans | 3 |
| malgun-gothic | Malgun Gothic / Malgun Gothic | sans-serif | eastAsian | powerpoint | Noto Sans KR/Noto Sans KR | 0 |
| mangal | Mangal / Mangal | sans-serif | complexScript | powerpoint | Noto Sans Devanagari/Noto Sans Devanagari | 0 |
| meiryo | Meiryo / Meiryo | sans-serif | eastAsian | powerpoint | Noto Sans JP/Noto Sans JP | 0 |
| microsoft-jhenghei | Microsoft JhengHei / Microsoft JhengHei | sans-serif | eastAsian | powerpoint | Noto Sans TC/Noto Sans TC | 0 |
| microsoft-yahei | Microsoft YaHei / Microsoft YaHei | sans-serif | eastAsian | powerpoint | Noto Sans SC/Noto Sans SC | 0 |
| mingliu | MingLiU / MingLiU | serif | eastAsian | powerpoint | Noto Sans TC/Noto Sans TC | 0 |
| miriam | Miriam / Miriam | sans-serif | complexScript | powerpoint | Noto Sans Hebrew/Noto Sans Hebrew | 0 |
| montserrat | Montserrat / Montserrat | sans-serif | latin | google-slides | self/self | 4 |
| ms-mincho | MS Mincho / MS Mincho | serif | eastAsian | powerpoint | Noto Sans JP/Noto Sans JP | 0 |
| nirmala-ui | Nirmala UI / Nirmala UI | sans-serif | complexScript | powerpoint | Noto Sans Devanagari/Noto Sans Devanagari | 0 |
| noto-naskh-arabic | Noto Naskh Arabic / Noto Naskh Arabic | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-nastaliq-urdu | Noto Nastaliq Urdu / Noto Nastaliq Urdu | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-arabic | Noto Naskh Arabic / Noto Naskh Arabic | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-armenian | Noto Sans Armenian / Noto Sans Armenian | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-bengali | Noto Sans Bengali / Noto Sans Bengali | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-devanagari | Noto Sans Devanagari / Noto Sans Devanagari | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-ethiopic | Noto Sans Ethiopic / Noto Sans Ethiopic | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-georgian | Noto Sans Georgian / Noto Sans Georgian | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-gujarati | Noto Sans Gujarati / Noto Sans Gujarati | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-gurmukhi | Noto Sans Gurmukhi / Noto Sans Gurmukhi | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-hebrew | Noto Sans Hebrew / Noto Sans Hebrew | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-jp | Noto Sans JP / Noto Sans JP | sans-serif | eastAsian | google-slides | self/self | 0 |
| noto-sans-kannada | Noto Sans Kannada / Noto Sans Kannada | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-khmer | Noto Sans Khmer / Noto Sans Khmer | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-kr | Noto Sans KR / Noto Sans KR | sans-serif | eastAsian | google-slides | self/self | 0 |
| noto-sans-malayalam | Noto Sans Malayalam / Noto Sans Malayalam | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-mongolian | Noto Sans Mongolian / Noto Sans Mongolian | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-oriya | Noto Sans Oriya / Noto Sans Oriya | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-sc | Noto Sans SC / Noto Sans SC | sans-serif | eastAsian | google-slides | self/self | 0 |
| noto-sans-tamil | Noto Sans Tamil / Noto Sans Tamil | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-tc | Noto Sans TC / Noto Sans TC | sans-serif | eastAsian | google-slides | self/self | 0 |
| noto-sans-telugu | Noto Sans Telugu / Noto Sans Telugu | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans-thai | Noto Sans Thai / Noto Sans Thai | sans-serif | complexScript | google-slides | self/self | 0 |
| noto-sans | Noto Sans / Noto Sans | sans-serif | complexScript | google-slides | self/self | 0 |
| nyala | Nyala / Nyala | sans-serif | complexScript | powerpoint | Noto Sans Ethiopic/Noto Sans Ethiopic | 0 |
| open-sans | Open Sans / Open Sans | sans-serif | latin | google-slides | self/self | 4 |
| pmingliu | PMingLiU / PMingLiU | serif | eastAsian | powerpoint | Noto Sans TC/Noto Sans TC | 0 |
| poppins | Poppins / Poppins | sans-serif | latin | google-slides | self/self | 3 |
| pt-serif | PT Serif / PT Serif | sans-serif | latin | google-slides | self/self | 2 |
| raavi | Raavi / Raavi | sans-serif | complexScript | powerpoint | Noto Sans Gurmukhi/Noto Sans Gurmukhi | 0 |
| raleway | Raleway / Raleway | sans-serif | latin | google-slides | self/self | 4 |
| roboto | Roboto / Roboto | sans-serif | latin | google-slides | self/self | 8 |
| rockwell | Rockwell / Rockwell | serif | latin | powerpoint | Bitter/Bitter | 4 |
| sakkal-majalla | Sakkal Majalla / Sakkal Majalla | sans-serif | complexScript | powerpoint | Noto Naskh Arabic/Noto Naskh Arabic | 0 |
| seaford | Seaford Display / Seaford | sans-serif | latin | powerpoint | Source Sans 3/Source Sans 3 | 2 |
| segoe-ui-light | Segoe UI Semilight / Segoe UI Light | sans-serif | latin | powerpoint | Red Hat Display/Red Hat Display | 2 |
| segoe-ui-regular | Segoe UI / Segoe UI | sans-serif | complexScript | powerpoint | Red Hat Display/Red Hat Display | 0 |
| segoe-ui | Segoe UI Semibold / Segoe UI | sans-serif | latin | powerpoint | Red Hat Display/Red Hat Display | 4 |
| shonar-bangla | Shonar Bangla / Shonar Bangla | sans-serif | complexScript | powerpoint | Noto Sans Bengali/Noto Sans Bengali | 0 |
| shruti | Shruti / Shruti | sans-serif | complexScript | powerpoint | Noto Sans Gujarati/Noto Sans Gujarati | 0 |
| simsun | SimSun / SimSun | serif | eastAsian | powerpoint | Noto Sans SC/Noto Sans SC | 0 |
| skeena | Skeena Display / Skeena | sans-serif | latin | powerpoint | Open Sans/Open Sans | 3 |
| sylfaen | Sylfaen / Sylfaen | sans-serif | complexScript | powerpoint | Noto Sans/Noto Sans | 0 |
| tahoma | Tahoma / Tahoma | sans-serif | latin | powerpoint | Red Hat Text/Red Hat Text | 3 |
| tenorite | Tenorite Display / Tenorite | sans-serif | latin | powerpoint | Figtree/Figtree | 4 |
| times-new-roman-arial | Times New Roman / Arial | sans-serif | complexScript | powerpoint | Tinos/Arimo | 0 |
| times-new-roman | Times New Roman / Times New Roman | serif | latin | powerpoint | Tinos/Tinos | 3 |
| traditional-arabic | Traditional Arabic / Traditional Arabic | sans-serif | complexScript | powerpoint | Noto Naskh Arabic/Noto Naskh Arabic | 0 |
| trebuchet-ms | Trebuchet MS / Trebuchet MS | sans-serif | latin | powerpoint | Figtree/Figtree | 3 |
| tunga | Tunga / Tunga | sans-serif | complexScript | powerpoint | Noto Sans Kannada/Noto Sans Kannada | 0 |
| verdana | Verdana / Verdana | sans-serif | latin | powerpoint | Montserrat/Montserrat | 3 |
| vrinda | Vrinda / Vrinda | sans-serif | complexScript | powerpoint | Noto Sans Bengali/Noto Sans Bengali | 0 |
| yu-gothic | Yu Gothic / Yu Gothic | sans-serif | eastAsian | powerpoint | Noto Sans JP/Noto Sans JP | 0 |

How many rely on bundled faces only: **all 93** route to a bundled face (tracker: 169 of 169 families have a route, 0 without). Of these, 30 schemes name only open families (drawn as themselves), 63 contain at least one proprietary family drawn through a look-alike (metric-compatible for Aptos via Intos and Calibri via Carlito; visual-only for most others, with documented line-break differences). Tracker `asOf` is 2026-10-02, seven weeks older than the release (the tracker is regenerated after merge; I did not rerun it).

### 1.6 Which records no example uses (measured)

| Kind | In catalog | Named by at least one example (by id) | Not named by any example |
| --- | ---: | ---: | --- |
| layouts | 38 | 38 | none (but 17 only by the sampler) |
| themes | 3 | 3 (classic 58 decks, minimal 32, bold 25; 45 decks name none) | none |
| color schemes | 14 | 14 | none |
| font schemes | 93 | 29 (all 29 are Latin) | 64: all 48 complexScript and all 16 eastAsian schemes (computed set difference) |

**Important caveat (measured):** 80 of the 81 gallery decks that set a `colorScheme` object use a catalog `id` but override every slot with their own hex values (16 distinct `primary` colors), and 80 of 81 font-scheme objects keep the `id` but set heading/body to "Aptos Display"/"Aptos". So id counts overstate variety: the faces actually drawn in 80 gallery decks are one family (Aptos, previewed by Intos), whatever the id says. In `research-findings-report` the id is `corporate-blue` but `primary` is `#7EB3CF` on a `#0F172A` background (the catalog's corporate-blue accent1 is `#015DFE`).

### 1.7 What is decided by a theme and what is hard-coded (measured: grep of `packages/javascript/src`, `packages/render/src`)

The engine decides almost everything visual. Reference pixels below are on a 1280 x 720 canvas (core scales by `min(w,h)/720`).

| Design decision | Where it lives | Value (file:line) |
| --- | --- | --- |
| Type roles (body sizes) | `packages/javascript/src/composition.ts:1824-1828` | prose 28, list 32, lead 32, table 25, diagram 32, quote 40, code 22 px; floor `minFontSizePx` 16 px (`:1647`) |
| Type scale | `composition.ts:2852` | ratio (28/16)^(1/4) between steps |
| Display sizes | `composition.ts:2170, 2332, 6268` | cover/section/closing title 75, subtitle 37, statement 56; lone figure 232 px |
| Title fitting | `composition.ts:7285` | titles step down 1, 11/12, 10/12, 9/12 to stay on one line |
| Line pitch / tracking | `composition.ts:2244` | body 1.22, display 1.0, display tracking -1.5% |
| Eyebrow tag | `composition.ts:186-202` | 22 px, share/min/max 0.6/20/24 |
| Title accent rule | `composition.ts:2338` | 80 x 5 px bar |
| Card inset, radius, gap | `composition.ts:1833-1842` | inset up to 24 px (a sixteenth of the shorter side, min 12), radius 8 px, fill spacing 0.5 gap |
| Card border / neutrals | `packages/javascript/src/color.ts:422, 598` | on a dark card the border mixes 12% toward the text color; neutrals (card and table borders, gridlines, axis lines and axis text at 20/15/25/65% of the text color over the background, per `skills/opf-presets/references/design.md:53`) are derived from scheme and variant |
| Metric sizes | `composition.ts:2877-2910` | one metric 120-160, two 90-120, tiers 80-128 |
| Arrangement text margins, pill sizes | `packages/javascript/src/arrangements.ts:44, 64`; `composition.ts:1844` | per-shape fractions; pill text 20 px |
| Chart series colors | `color.ts:760-819` | accents in order, lightness-step rules, tiers of 6 |
| Slide margins and gaps | not found as one named constant (computed per layout) | **not determined** |
| Drawing of each element | `packages/render/src/svg.js` (2,797 lines), `charts.js` (1,960), `shapes.js`, `effects.js` | reads core's composed boxes; paints cards/rects with core's radius |
| Layout structure | `packages/gallery/catalog/layouts/*.json` | regions, anchors, `bleed`, `rule`, `role`; a layout may set `titleAlignment`, `contentAlignment`, `contentBox`, `listBullet`, `imageFit`, `variant`, `titlePosition` |

Code comments in `composition.ts` cite an external AI design tool as the reference for several of these numbers (title size, card inset, 80 x 5 rule; the harvest program, section 5). **inferred**: the defaults were tuned against that tool, not against a dataset like this one.

## 2. Examples

### 2.1 Groups (measured: `ex_usage.json`; grouping of the 60 technical decks is mine, from file names and the README)

| Group | Decks | Slides | Typical (median) slides | Max slides | Decks with a picture |
| --- | ---: | ---: | ---: | ---: | ---: |
| gallery / business-functions | 25 | 190 | 6 | 10 | 6 |
| gallery / industries | 25 | 170 | 6 | 10 | 4 |
| gallery / education | 15 | 98 | 6 | 10 | 2 |
| gallery / government | 15 | 118 | 10 | 10 | 4 |
| gallery / presentation-types | 10 | 72 | 6 | 10 | 2 |
| gallery / design-and-media | 6 | 62 | 10 | 16 | 3 |
| gallery / international (English tagged en-JP, en-IN, en-BR, en-DE, en-AE) | 5 | 26 | 6 | 6 | 0 |
| technical: tour, sampler, minimal | 3 | 66 | 11 | 52 | 2 |
| technical: charts and data visualization | 12 | 44 | 3 | 8 | 0 |
| technical: tables, code, rich text | 4 | 17 | 3 | 9 | 0 |
| technical: diagrams, shapes, arrangements | 10 | 57 | 6 | 10 | 2 |
| technical: layout and composition | 9 | 30 | 3 | 11 | 1 |
| technical: design, theme, catalog | 8 | 29 | 4 | 7 | 3 |
| technical: languages | 3 | 6 | 1 | 4 | 0 |
| technical: data, templates, ids, links, embeds | 8 | 25 | 3 | 4 | 2 |
| technical: images, assets, media | 3 | 7 | 2 | 4 | 3 |
| **Total** | **161** | **1,017** | | | **34** |

Markdown decks (`examples/markdown`: `quarterly-review.opf.md`, `diagrams.opf.md`, `outline.md`) are outside the 161.

Gallery decks are **generated from one skeleton** (measured): slide-count distribution is 4 slides x 20 decks, 6 x 40, 10 x 40, 16 x 1 (the hand-authored `data-story-academy-corporate-programs`). Layout use across the 736 gallery slides: cover 100, text 100, chart 100, list 100, table-beside 80, timeline 80, no layout 61, code 40, dashboard 20, chart-beside 20, image-beside 20, image 15. The text is formulaic ("should focus the next cycle on ..."), the same sentence in 100 decks (**seen** in `presentation-types/*` and `design-and-media/photo-essay-portfolio`). 176 of 736 slides have speaker notes. Only the pathway across 4, 6 or 10 slides varies.

### 2.2 Usage of catalog records across all 161 examples (measured)

| Theme | Decks | Color scheme (by id, top) | Decks | Font scheme (by id, top) | Decks |
| --- | ---: | --- | ---: | --- | ---: |
| classic | 58 | forest-green | 10 | aptos | 13 |
| (none named) | 45 | cool-horizon | 8 | roboto | 8 |
| minimal | 32 | black-and-white, steel-blue, corporate-blue, bold-red | 8 each | arial | 7 |
| bold | 25 | deep-purple, slate-gray, burnt-orange, boost, pastel-red, vibes, luxury, golden-yellow | 7 each | calibri | 6 |
| deck-local fixture theme | 1 | (none named) | 53 | (none named) | 45 |

Other fields: `variant` set in 9 decks (light1 8, dark1 1). Layout usage by number of decks (technical + gallery, from `ex_usage.json`): cover 102, text 102, list 102, chart 101, timeline 82, table-beside 81, code 41, chart-beside 22, dashboard 21, image-beside 21, image 17, inverted-pyramid 2, org-chart 2, venn 2, 2 decks each for the 10 arrangement layouts (chevrons, cycle, hierarchy, inverted-pyramid, matrix, org-chart, process, pyramid, venn, vertical-process: the sampler plus one deck) and 1 deck (the sampler) for 17 layouts. Full per-layout counts are in the table in 1.2. Font scheme ids used: 29 of 93 (64 unused, 1.6).

### 2.3 What a newcomer is pointed to (seen: README, docs, CLI, MCP)

| Surface | What it shows first |
| --- | --- |
| `README.md` (212 lines) | no slide picture at all (only badges); points to `examples/technical/` and `examples/gallery/` (lines 196-197) and `docs/examples.md` (188) |
| `docs/examples.md` | names the two layers; the runnable first deck is `docs/first-deck/`; the quickstart deck is `docs/quickstart/developer-quickstart.opf.json` |
| `examples/technical/README.md` | "Start with `full-feature-tour.opf.json`" (11 slides, self-contained, all content kinds) and `layout-sampler.opf.json` (52 slides: 38 layouts + 14 dynamic compositions on one fictional pilot story) |
| `opf create` | one slide, title only, no design: `Untitled presentation` (measured). `opf create --example <slug>` copies a bundled example; `opf catalog examples` lists them in folder order, first is `compliance-readiness-review` (10 slides, gallery/business-functions) |
| `docs/first-deck/` | 6 slides, "Harbor Light Coffee": cover, bullets, metric + bullets, column chart, styled table, image beside bullets; theme classic, font scheme roboto; one SVG drawn for the doc (`roastery.svg`) |
| MCP `start_here` | no deck: 8 steps; examples suggested: full-feature-tour, columns, rows-chart; layouts two-column, chart; themes minimal, classic (measured by calling it) |
| MCP `list_examples` | 149 entries in this session's server (gallery first, alphabetical by folder: business-functions first) |
| openpresentation.org checkout | `/examples` puts `minimal.opf.json` first ("Small starter"), then technical fixtures grouped, then scenario galleries; `public/showcase` holds one example deck with svg and pptx |

### 2.4 Pictures in examples (measured, with the heuristic stated in section 0)

- 34 of 161 decks put a picture in slide content (gallery 21: image-beside 20 decks, image 15 decks, plus cover artwork; technical 13). 90 decks carry at least one image asset (logo, icon, watermark) that may only appear in header/footer; 0 of the 101 gallery decks use a photograph.
- Sources and licenses: gallery decks embed PNG data URIs (brand mark, header icon, watermark, cover artwork, "supporting photo" = an abstract landscape) generated by `scripts/gallery-artwork.mjs`; technical decks use files in `examples/technical/assets` (alice.png, context-photo.png, cover-image.png, cover.png, product-shot.png, watermark.png, 7 SVGs) written by `scripts/generate-technical-example-assets.mjs`; `docs/first-deck/assets/roastery.svg` and `examples/markdown/assets/release-gate.png` also drawn in-repo. All are stated as original MIT-licensed abstract artwork, no third-party photos or logos (`examples/gallery/README.md`, `examples/technical/README.md`, asset `description` fields; seen). I did not verify each file by eye.
- One hand-authored showpiece: `design-and-media/data-story-academy-corporate-programs` (16 slides; vector panels, squiggles, cards embedded as SVG assets; sections, notes, highlighted charts, blocks on image backgrounds). It is the only gallery deck not made by the generator.

## 3. Docs and skills

### 3.1 Slide pictures in docs (measured: `git ls-files docs`)

`README.md`: 0 slide pictures. `docs/`: 17 SVGs in `docs/images/diagrams` (Mermaid, DOT and PlantUML renderings: flowcharts, sequence, mind map, timeline and three `style-*` samples for classic, bold, minimal, dark), 1 SVG in `docs/first-deck/assets`, 4 brand SVGs, and 7 files in `docs/demos/partner-2026-09-14` (5 slide PNGs and 2 pptx, a September 2026 partner demo, historical). No document shows a rendered gallery deck. The only deck pictures a reader sees are on the sites.

### 3.2 Design guidance an author is given (seen; file:line)

| Topic | What it says | Where |
| --- | --- | --- |
| Hierarchy and density | "A slide carries one message ... If a slide needs two of these, it is two slides." | `skills/opf-author/references/storyline.md:31-52`; `skills/opf-author/SKILL.md:61` |
| Density numbers | "about 10 one-line list entries, 6 two-line entries, 6 entries with a description, 10 table rows or 4 paragraphs keep the engine's full text size"; for a talk "aim well under it (about 6 entries, 8 table rows, 3 paragraphs)" | `skills/opf-layout/SKILL.md:45` |
| Type | body "about 19 pt, next to 24 pt bullets"; table shrinks together toward `minFontSizePx` (16 px floor); do not size cells yourself | `skills/opf-author/references/content.md:86`; engine in 1.7 |
| Type and spacing starting values | titles 36-44 pt, body 24-28 pt, labels 18-22 pt; margins 5-6% of width and 6-8% of height; spacing 1/2/3-4 units; one font family, regular and semibold; neutral background and text plus one accent | `docs/slide-design-principles.md:52-60` |
| Display type | statement up to ~16% of the short edge, 11% for up to 60 characters, 12% for a short quote | `docs/slide-design-principles.md:56` |
| Color | prefer scheme names to hex so the table survives a theme change; text keeps 4.5:1; one block per slide may carry `emphasis` on a contrasting card | `content.md:134`; `opf-layout/SKILL.md:44` (4.5:1) |
| Pictures | only mechanics: `fit` (cover, contain, auto), captions, `alt`, callouts, a picture beside blocks takes a full-height cover-cropped track; the criterion "images that contribute to the message, with adequate resolution and deliberate crops" is in the principles table | `content.md:142-148`; `opf-layout/SKILL.md:46`; `slide-design-principles.md:41` |
| Review loop | judge rendered result in context, state observation/consequence/cause/fix, exercise short and long content | `docs/slide-design-principles.md:64-77` |

No skill tells an author how to choose or source photographs, which layout rhythm a whole deck should have (an opener, section dividers, a closing), how many layouts a deck should mix, or how to treat a brand. The 6 skills total 1,579 lines with references (`wc -l`). `skills/opf-author/assets` has two starters: decision-brief (2 slides) and roadmap-status (1 slide), both classic + roboto.

## 4. MCP starter material (measured: `start_here`, `list_examples` called; `docs/mcp.md`, `packages/mcp/src/server.ts:1237-1320`)

| Surface | Hands a new user |
| --- | --- |
| `start_here` | a path of 8 steps (format card, opf-author skill, how OPF works, open an example, choose layouts and theme, schema lookup, write and validate with `failOn: warning`, show or convert); no sample deck text |
| prompts (4) | `learn_opf` (orientation + format card), `author_deck` (brief, audience?, slides?; includes format card and opf-author skill; "invent none"), `fix_validation_findings`, `choose_layout` |
| `list_examples` | slug, name, category, slide count; categories gallery and technical only |
| `show_deck` | opens the OPF viewer (preview, source, both) for a deck the model wrote; falls back to a text outline where MCP Apps are absent |
| `open_editor` | with no argument opens a two-slide starter ("Untitled deck") or a bundled example |
| design guidance in the prompt | none beyond the skills named above (no type, color or picture rules in the prompt text; the model gets the format card and opf-author skill, which carry structure rules but not the design standard of 3.2) |

`docs/mcp.md` notes that a plain "make a pitch deck" in Claude may be answered by its own slide feature, so the first request must name OPF and the viewer.

## 5. Layout harvest program (`docs/programs/layout-harvest/README.md`, `burndown.md`)

**Goal (seen):** "Default OPF slides look as good as" the same content made by an external AI design tool, compared slide by slide; build what generalizes into the engine, layouts and authoring skills; also apply that tool's design and export guidance. **Method:** (1) send only a slide's words, numbers, pictures and the deck's colors/fonts to the tool, with no layout names; (2) render the same content in OPF with default layouts; (3) compare side by side at slide-HTML and visual level; (4) build an idea only when it holds for every count, content kind, canvas and language, tested on `layout-harvest.test.mjs` and the composition goldens (30 layouts x 1-6 blocks x short and long content). Corpus: `layout-sampler` plus about 1,000 varied slides in about 20 batches (LH-27; the generator writes 1,035 slides in 22 batches, 2026-11-19). **Invariants:** content is never lost; drawing changes declared in a changelog fragment; goldens only from the workflow; the document stays the source of truth.

**Status (measured, parsing `burndown.md`):** 193 catalog rows: done 171, in progress 8, implemented and awaiting qualification 5, review 2, open 2, decided-no-change 2, reopened 1, proposed 1, descoped 1. Built list adds 6 (LH-21 to LH-26: sampler, full-height cards, hero, card inset, monospace measure, preview footers). Still open: LH-10 (prose measure, reopened), LH-16 and LH-34 (review), LH-41, LH-101, LH-144, LH-159, LH-167, LH-188, LH-189, LH-178 (in progress), LH-106, LH-110, LH-121, LH-177, LH-183 (implemented, awaiting qualification), LH-190 and LH-191 (open), LH-192 (proposal for the owner: PowerPoint's shrink-on-overflow as an opt-in export option). Latest entry: 2026-11-24 owner approved the six groups of the layout sweep's fixes.

Observation (**inferred**): this program compares against one tool's output on a corpus of generated example content. It is a layout-engine program; none of its 193 items is about default theme, color, font pairing, picture or deck-level rhythm choices, except LH-01 (layout background variants), LH-02 (scrim), LH-24 (card inset) and LH-188/189 (display growth and tracking).

### 5.1 All items

6 built (LH-21 to LH-26, see above) and the 193 catalog rows (priority P1 to P3):

| id | item | prio | state |
| --- | --- | --- | --- |
| LH-01 | Layout background variants: section on accent, statement and quote on light2, closing dark | P1 | done |
| LH-02 | Automatic scrim under text on a picture background | P1 | done |
| LH-03 | Small charts of one or two series: direct value labels, the last point (or the named one) in the accent, no va | P1 | done |
| LH-04 | Top-anchored cards hug their content, then comparison draws on cards without dense options falling under 20 px | P1 | done |
| LH-05 | Compact grids: short text cells hug instead of spreading over the body | P2 | done |
| LH-06 | Emphasis surface: one block or group on a dark or accent card or band (on dark, accent fill with dark text); a | P2 | done |
| LH-07 | Numbered step badges and a connector for process and agenda; one-word item lists as an arrowed flow | P2 | done |
| LH-08 | Ruled rows: label and description side by side, and list entries as ruled rows | P2 | done |
| LH-09 | Statement message at display size, lead paragraph in text, decorative quote mark | P2 | done |
| LH-10 | Prose reading measure at retained or grown type | P2 | reopened for latest owner direction; retained-size actual-li |
| LH-11 | No line break between a number and its unit or %, or before a closing quotation mark or `. , ; : )` | P2 | done |
| LH-12 | PPTX audit: theme slots and scheme colors, chart text in theme fonts, `txBox` and shape names, zero insets whe | P1 | done |
| LH-13 | Skill updates: outline titles first, a content-to-structure table, vertical budget, placeholders for missing f | P2 | done |
| LH-14 | Optional named icons on items, metrics and group headings | P3 | done |
| LH-15 | Horizontal metric for wide, short tiles; hairline rule style for metrics | P3 | done |
| LH-16 | Duration-proportional timeline for ranged events | P3 | review — numeric periods and readable native/SVG ranges; der |
| LH-17 | Deck type scale: fits step down a 4 to 5 size scale | P3 | done |
| LH-18 | Matrix alignment: sibling groups share row tracks | P3 | done |
| LH-19 | Info findings: text shrunk far below its role size, four or more identical layouts in a row, straight quotes,  | P3 | done |
| LH-20 | Pictures-only PPTX export for fidelity | P3 | done |
| LH-27 | Compare about 1000 varied slides with Claude Design and catalog what generalizes | P1 | done |
| LH-28 | Safe-fonts PPTX export mode | P3 | done |
| LH-29 | Lossy export findings for borders, shadows, SVG and images | P3 | done |
| LH-30 | An optional template group whose variables are all unfilled collapses whole | P3 | done |
| LH-31 | Gap and margin audit over composed boxes | P3 | done |
| LH-32 | Tag as an eyebrow: caps, tracking, accent color; descriptions in the secondary tone | P2 | done |
| LH-33 | Sibling charts of one unit share axis maximum and plot height | P3 | done |
| LH-34 | Image callouts: labels as real text over a picture | P3 | review — image-only callouts |
| LH-35 | Color never alone: sentiment and trend carry a sign and text; series colors differ in lightness | P3 | done |
| LH-36 | Gallery palette discipline check | P3 | done |
| LH-37 | Gallery review checklist against slide-design clichés (title underline bars, side stripes, default gradients) | P3 | done |
| LH-38 | Header and footer sit about half a content margin from the slide edge | P3 | done |
| LH-39 | Metric proportions: value about 4× its label, line-height 1, never wraps | P3 | done |
| LH-40 | Dense code, quote and metric blocks degrade with a finding instead of failing the export | P1 | done |
| LH-41 | Timelines count their label bands: several stack as bands one gap apart; 4 or more draw as compact horizontal  | P1 | in progress |
| LH-42 | Lists stay whole: `listColumns: auto` never splits a list of 6 or fewer entries; 2 or more list blocks in a re | P1 | done |
| LH-43 | One fitted size per sibling set: blocks of one kind and role in a region share the smallest fitted size | P1 | done |
| LH-44 | Tables: a row floor (line height plus insets), a column at least its longest word, natural width in automatic  | P1 | done |
| LH-45 | Nothing draws outside its box silently: code, tables and timelines fit at the floor or report `opf/layout-over | P1 | done |
| LH-46 | Extra blocks in fixed regions join the grid at the sibling size: image 2–6 (a row, then lead plus mosaic, cove | P2 | done |
| LH-47 | Balanced grid counts with no lone last cell (7 → 4 + 3, 9 → 3 × 3), the cells of a short last row stretched to | P2 | done |
| LH-48 | Short content scales up: a lone metric, quote, code or text, or any body under half full, steps up its role sc | P2 | done |
| LH-49 | Charts get the filling track and a minimum plot size (the larger of 120 px and 22% of the body; aspect at most | P2 | done |
| LH-50 | A short label (3 words or fewer, no full stop) next to a longer text becomes that text's eyebrow or tag | P3 | done |
| LH-51 | One-line titles first: a title steps down up to 25% before it wraps | P2 | done |
| LH-52 | Panels stretch and text centers when a two-part split fills under 55% of the body | P2 | done |
| LH-53 | Metric unit at 60% of the value on its baseline; delta and trend on one line | P3 | done |
| LH-54 | Cards on dark backgrounds are filled: a surface about 7% toward light1, with a 1 px stroke at about 12% white | P1 | done |
| LH-55 | Dark chart palette: every series at 4.5:1 or more against the plot, with a lightness step of at least 20 betwe | P1 | done |
| LH-56 | Labels inside marks (treemap, funnel, pie, tiles) take a color per fill at 4.5:1 | P2 | done |
| LH-57 | On dark, a metric value takes the text color and the accent moves to its label | P3 | done |
| LH-58 | Repeating pairs: a block sequence that repeats a pair (metric + text, chart + text, table + text, image + text | P3 | done |
| LH-59 | Chart correctness: horizontal bars list categories top to bottom in data order; a waterfall end equal to the r | P1 | done |
| LH-60 | Chart fallbacks: a world chart over non-geographic categories draws as columns; one value per box-and-whisker  | P2 | done |
| LH-61 | Dashboard with one KPI and one chart sits side by side; a pie's legend sits beside the pie | P3 | done |
| LH-62 | A middle-anchored layout keeps its title at the top margin (quote layout) | P3 | decided |
| LH-63 | A text whose first line is 40 characters or fewer draws that line as a run-in heading | P3 | done |
| LH-64 | Text-only cards do not foot-anchor: when every card in a row holds only body text filling under 45% of it, the | P1 | done |
| LH-65 | Under-filled layouts: an empty region gives way and the rest split evenly (2 blocks in three-column draw 1:1); | P2 | done |
| LH-66 | Minimum prose measure: a text track is at least 28 average characters wide; beside media, text gets at least 4 | P2 | done |
| LH-67 | Lead plus stack: of 3–5 sibling texts or quotes, one at least 2.5× the others takes a lead cell about 55% wide | P3 | done |
| LH-68 | Scorecard metric sized from its tile: value about 25% of the tile height (1× to 2× the role size), top-left wi | P2 | done |
| LH-69 | A lone short text (4 words or fewer) in a placed region draws as a tile heading or at display size | P3 | done |
| LH-70 | Sibling paragraphs of similar length (3–6 texts of 100–240 characters) become a column grid at a 45–65 charact | P2 | done |
| LH-71 | Two or three automatic blocks try a row and a column and keep the one that fills more, with no block under 120 | P2 | done |
| LH-72 | Centered layouts center only short text: a text over 2 lines or 120 characters is left-aligned in a measure-ca | P2 | done |
| LH-73 | A grid of mostly metrics keeps only metrics; an extra text goes to the note region or becomes a caption | P3 | done |
| LH-74 | A picture or logo alone on a card fills the card to its edges, clipped to the radius, with no inset or stroke | P2 | done |
| LH-75 | Table layout: a short table (under half the body) and a note of 2 or more lines go side by side, 70:30 | P3 | done |
| LH-76 | Colon title split: a "Topic: qualifier" title that still wraps after LH-51 splits at the colon, the qualifier  | P2 | done |
| LH-77 | A one-entry described list draws as a heading (bold, one step up) over its description at text size, with no b | P1 | done |
| LH-78 | A quote beside other blocks takes lead size on a card with a quote mark, fitting in 4 lines; display size only | P2 | done |
| LH-79 | Code panel surface from the theme: dark2 on a light deck when dark1 is near-black; on a dark deck a surface ab | P2 | done |
| LH-80 | Pictures in automatic composition take a full-height side track of 35–50% of the width, cover-cropped and bled | P2 | done |
| LH-81 | Chart header row: an untitled chart draws its caption ("<series> by <category>") and up to four legend swatche | P2 | done |
| LH-82 | Group by kind when pairs do not match: interleaved blocks of unequal counts form a grid of the majority kind ( | P2 | done |
| LH-83 | Recomposition triggered by the floor: when a layout's best fit puts a role under 12 px, compose the blocks as  | P1 | done |
| LH-84 | Portrait crop focus: a picture of aspect under 1 cover-cropped into a wider frame defaults to focus y 0.3 | P2 | done |
| LH-85 | Nested-list markers never draw as missing glyphs: level 1 and 2 markers (◦ ▪) draw as shapes or fall back to • | P1 | done |
| LH-86 | Long texts as full-width rows: three or fewer body-text cards whose texts are each at least 80 characters draw | P2 | done |
| LH-87 | Color schemes pass line 7 of the review checklist: accent1 at 3:1 on light1 and dark1, no accent under 1.5:1,  | P2 | done |
| LH-88 | Generated gallery examples start-align list and paragraph bodies: the generator sets no deck-level `contentAli | P2 | done |
| LH-89 | A nested group's default gap comes from the slide's gap (0.25 in at 16:9), capped by the group size, not 1/30  | P2 | done |
| LH-90 | Overfull slides of N sibling timelines paginate or split per timeline group in the default export instead of d | P1 | done |
| LH-91 | A slide recomposed at the floor (`composition.recomposed`) maps the automatic grid to a native placeholder, so | P3 | done |
| LH-92 | Nested-ring pies and doughnuts name which ring is which series (a leader or inner label, or a series key), in  | P2 | done |
| LH-93 | Sibling charts share their plot height: a plot inset from core, written as a manual plot-area layout in PPTX ( | P2 | done |
| LH-94 | Neighboring chart series at least 11 L* apart in every default scheme, coordinated with LH-55's series ramp (d | P3 | done |
| LH-95 | Small-chart emphasis in every scheme: a stronger shade of the chosen point (darker on light, lighter on dark)  | P2 | done |
| LH-96 | PowerPoint's own slide layouts for section, statement, quote and closing (New Slide, Change Layout) carry the  | P3 | done |
| LH-97 | The editor's variant picker offers accent1 to accent6 and shows the layout's effective variant (`surface`, `br | P3 | done |
| LH-98 | Native bodies keep core's line pitch: write the measured pitch as exact points (as native titles do) and core' | P2 | done |
| LH-99 | Hosts that draw slide by slide (player, `<opf-deck>`, editor, site previews) show LH-90's continuation, or a p | P2 | done |
| LH-100 | The editor's chart options panel reads a small chart's effective data labels from core's chart layer, so "Data | P2 | done |
| LH-101 | A lone metric grows to its display size and a lone code panel takes the body height (LH-48 stops both at the 6 | P2 | in progress |
| LH-102 | A faq of plain lists composes as the list layout (needs a decision on what `listBullet: none` means on faq, pi | P3 | done |
| LH-103 | A fixed deck background beats a layout's variant: a hex or `var:` color, a gradient, a pattern or a picture th | P1 | done |
| LH-104 | `fit: "auto"` (and `design.imageFit: "auto"`): cover when the crop keeps at least 85% of the picture along the | P2 | done |
| LH-105 | Chart defaults follow Few: no chart panel, soft series colors (HSL theme transforms, written as `schemeClr` in | P2 | done |
| LH-106 | A slide-level `language`, so a deck can hold a right-to-left slide among left-to-right ones (direction, quote  | P3 | implemented for integration |
| LH-107 | Waterfall defaults: totals in the strong color, gains in the accent, losses in neutral gray, signed labels (+9 | P2 | done |
| LH-108 | Pie and doughnut value list beside the chart (swatch, category, value right-aligned, the focused row bold) whe | P2 | done |
| LH-109 | Stacked column and area: values inside segments when they fit, series names beside the last column or band ins | P3 | done |
| LH-110 | Explicit reference lines with value, optional label, own-axis bounds and independent stroke; remove title-deri | P3 | implemented |
| LH-111 | Small-chart value labels follow fit (labels no wider than the mark spacing at the chart text size, up to about | P2 | done |
| LH-112 | A metric sharing the body with one or two blocks of other kinds is drawn at display size (one metric from 120  | P1 | done |
| LH-113 | Shared emphasis across kinds: `table.highlight: {rows}` on an accent tint, and a focus found from the title, s | P2 | done |
| LH-114 | A quote of at most 140 characters sharing the body with a table, a list of 3 or more entries, or 2 other block | P2 | done |
| LH-115 | Rows shared across kinds: a bar chart beside a table of the same keys takes the table's rows; a timeline whose | P2 | done |
| LH-116 | An automatic picture track spans the title band only when the title fits one line beside it; otherwise the tit | P2 | done |
| LH-117 | Table columns align by appearance: a column whose cells read as numbers (75% or more, with currency, percent,  | P1 | done |
| LH-118 | Bidi-safe numbers: a signed, currency or percent number in right-to-left text reads left to right in both engi | P1 | done |
| LH-119 | A line with direct labels and a hidden value axis drops zero when its minimum is at least 0.75 of its maximum | P3 | done |
| LH-120 | Bar category labels wrap to two lines before an ellipsis; a bar chart in a row of three blocks takes 40% of th | P2 | done |
| LH-121 | A timeline with `status` draws its connector in the primary color up to the current event and a status word un | P3 | implemented |
| LH-122 | A text written before the timeline in the timeline layout is a lead row under the title | P3 | done |
| LH-123 | The trend arrow is a click target on the canvas that opens the trend field (LH-53 left no drawn word to edit i | P2 | done |
| LH-124 | A list with one entry per bar category, in the same order, becomes the bar labels at the chart text size (need | P3 | descoped |
| LH-125 | Chart marks follow-ups: horizontal stacked bars get segment values and series names; a stacked area runs edge  | P3 | done |
| LH-126 | The editor's image fit select shows the fit `auto` resolved to ("Auto (cover)"), from the composed `image.auto | P3 | done |
| LH-127 | A display-size metric places its unit after the measured value line, with a gap of 0.12 em of the value (at le | P3 | done |
| LH-128 | Pagination ends a page at a sentence end and moves a sentence that does not fit whole to the next page, so no  | P3 | done |
| LH-129 | Layout templates grow their type to fill the slide, as LH-48 does for automatic composition | P1 | done |
| LH-130 | Cover and section draw the title at display size, start-aligned and anchored low, with the section number as a | P2 | done |
| LH-131 | Automatic emphasis of the featured card in a pair or set (the second of problem and solution or before and aft | P2 | done |
| LH-132 | Team portraits fill the card top at card width (4 people) or sit at 40% of the card height beside the text (6  | P2 | done |
| LH-133 | FAQ and glossary as two-column ruled rows (the question or term at the start, the term in the accent); 6 or mo | P2 | done |
| LH-134 | An ordered list of 5 or fewer takeaways draws display-size numerals in the accent beside ruled rows; an agenda | P3 | done |
| LH-135 | Pricing tiers as equal cards, the tier name as an eyebrow and the price at display size, top-aligned at one he | P2 | done |
| LH-136 | Pillars whose titles are one word draw the word at display size over an accent rule, without a card | P3 | done |
| LH-137 | A metric's delta draws as a pill above or beside the value with its trend arrow; dark summary bullets of decis | P3 | done |
| LH-138 | Closing contact details in one row with icons; picture captions split into a bold name and its detail at the f | P3 | done |
| LH-139 | A deck with a fixed hex, gradient or picture background writes it on the master and its layouts, so a slide ad | P3 | done |
| LH-140 | Template layouts' subtitle and body placeholders carry no master bullet where the layout's text is not a list | P3 | done |
| LH-141 | Chart value labels, the doughnut hole value and metric values of 4 or more integer digits group thousands by t | P3 | done |
| LH-142 | A horizontal stacked bar chart whose every segment is labeled drops its value axis and gridlines | P3 | done |
| LH-143 | A stacked bar chart whose side legend is too wide for its header draws the legend in the same place, with the  | P3 | done |
| LH-144 | The pages of one paginated slide share their type sizes, so a last page with a lone timeline does not read lar | P3 | in-progress |
| LH-145 | An async `measurePictures(deck)` in render decodes pictures once and returns the `pictureLuminance` sampler, w | P2 | done |
| LH-146 | Step-badge numerals on a right-to-left slide are written as en-US runs, so PowerPoint draws them in the bold b | P3 | done |
| LH-147 | An under-filled body centered alone (LH-48, LH-102) sits well below its subtitle; evaluate centering heading a | P3 | decided |
| LH-148 | A heading grown by LH-129 keeps WI-4's balanced breaks | P2 | done |
| LH-149 | Jointly sized siblings lose at most half a type-scale step | P3 | done |
| LH-150 | A ratio such as "4.6 / 5" never breaks at its slash | P3 | done |
| LH-151 | `opf/text-contrast` judges a metric value in the color the engines draw | P2 | done |
| LH-152 | A short label before a list or a group is its eyebrow | P3 | done |
| LH-153 | Thousands grouping for waterfall, funnel, treemap, histogram and pareto labels; explicit `#,##0` formats local | P3 | done |
| LH-154 | On a horizontal stacked bar with a value-axis title, the title no longer overlaps the tick labels | P3 | done |
| LH-155 | The closing layout takes LH-130's treatment (title start-aligned, anchored low, accent rule; contact links in  | P3 | done |
| LH-156 | LH-07's flow chips look up citation markers per entry, as LH-137's tiles do | P3 | done |
| LH-157 | LH-43's shared-size refit includes metrics with an inline unit, so a row of metrics shares one value size | P3 | done |
| LH-158 | On a picture background, the cover or section heading group goes where the measured picture lets it read (top, | P3 | done |
| LH-159 | pptx.gallery browses and searches the bundled icon sets (set, name, tags, license) with copy-to-clipboard `set | P2 | in progress |
| LH-160 | A histogram of many bins labels every nth bin or the bin edges, and drops per-bar value labels past about 12 b | P3 | done |
| LH-161 | LH-94's 11 L* step also for the pie's wrap pair (the last slice beside the first) without moving most palette  | P3 | done |
| LH-162 | A root grid of 4 to 8 short texts draws as tiles (cards with a small accent marker) that take the body's heigh | P2 | done |
| LH-163 | Author emphasis in a display message on a dark or accent surface draws in a lighter tint of the primary that r | P3 | done |
| LH-164 | A content slide whose whole body is one short message may take the layout's accent surface | P3 | done |
| LH-165 | Icon cards: a list or set of groups of 2 to 8 entries, each with an icon and a short label, draws as equal car | P1 | done |
| LH-166 | The editor edits `icon`: pick from the registered sets with search, or paste an SVG into the deck's `icons` ma | P3 | done |
| LH-167 | openpresentation.org, pptx.dev and pptx.gallery register `galleryIconSets` so decks with icons draw there; ppt | P2 | in progress |
| LH-168 | A `process` layout of numbered steps draws as a stepper (badges on a connector, label bold under the badge, de | P2 | done |
| LH-169 | A list whose entries each lead with a short figure and carry a description draws as a metric row | P2 | done |
| LH-170 | A lone short note that closes a body (a `verdict` region, or the paragraph after a row of figures) draws as a  | P3 | done |
| LH-171 | Sibling columns share one list form: when one column of a comparison falls back from ruled rows (LH-133) to a  | P3 | done |
| LH-172 | Sibling groups of a heading text over a body block (not a single-entry heading list) share row tracks like LH- | P3 | done |
| LH-173 | A stepper or column label never splits a word across lines ("Researc/h" in a six-step row, also on main); the  | P3 | done |
| LH-174 | A list where only some entries have an `icon` keeps a consistent marker: entries without an icon keep their bu | P3 | done |
| LH-175 | A two-series Pareto chart draws the same series in the preview and in PPTX | P2 | done |
| LH-176 | Native column and bar charts write their gap width, overlap and axis scale, so PowerPoint draws the preview's  | P2 | done |
| LH-177 | The preview draws Segoe UI Light and Semilight as PowerPoint does, not heavier | P3 | implemented |
| LH-178 | An Arabic slide in an English deck declares its complex-script font, so PowerPoint does not fall back to Arabi | P3 | in-progress with LH-106 |
| LH-179 | The editor browser test servers read the file before writing their status, and the clipboard tests accept CRLF | P3 | done |
| LH-180 | A one-message slide in Arabic, or whose runs use a symbol font's private-use codes, takes the same surface in  | P2 | done |
| LH-181 | While a text drawn with a run-in heading (LH-63) is being edited in the editor, a double click selects the wor | P2 | done |
| LH-182 | The gallery's decorative tile motif does not show through a doughnut chart's hole: the motif sits outside char | P2 | done |
| LH-183 | Japanese text in Yu Gothic draws visibly lighter in PowerPoint than the preview's stand-in face (SH-07's Japan | P2 | implemented |
| LH-184 | `columns: "auto"` keeps the largest text: when no count fits at the starting size, it takes the count (1, 2 or | P1 | done |
| LH-185 | A diagram turns before it is scaled below the floor | P1 | done |
| LH-186 | Change the layout before shrinking text: a paragraph, list or table set more than one step of the type scale u | P1 | done |
| LH-187 | A team of five or six people with side portraits (LH-132) fills its rows: the cards take the row height and th | P3 | done |
| LH-188 | One-message slides grow by message length: a statement, a quote's body and a lone figure take length-keyed cei | P1 | in-progress |
| LH-189 | Display leading and tracking where they pay: display text at twice the body size or more tracks -1.5% on one l | P1 | in-progress |
| LH-190 | Shrinking is visible: `opf/text-shrunk` reports a body set one full step of the type scale or more under its r | P2 | open |
| LH-191 | Tests pin the two size promises the audit found untested: an arrangement's node text stays between the list's  | P3 | open |
| LH-192 | Proposal for the owner, not to be built unasked: PowerPoint's shrink-on-overflow as an opt-in export option. ` | P3 | proposed; waits for the owner |
| LH-193 | Proposal for the owner, not to be built unasked: a short statement alone beside a chart grows and is centered  | P2 | done |
| LH-194 | Automatic composition places short blocks in the middle of their space: a block in a full-height cell, text be | P1 | done |
| LH-195 | Layout records anchor and size their content: pillars and team cards centered, the aside of chart-beside and c | P1 | done |
| LH-196 | Tables and charts use their space: a table and its note or aside grow, a short table beside any chart grows on | P1 | done |
| LH-197 | Short bodies grow: a short lone list past the list display size, a quote slide's lone quote to its length-keye | P1 | done |
| LH-198 | Diagrams fill their region: a lone timeline grows in proportion (labels up to 56 px), chevrons as OPF's own fi | P1 | done |
| LH-199 | Like content keeps its arrangement: a comparison keeps the author's order and gives a long option the wider sh | P1 | done |

## 6. The sites (measured by `ls`; no live fetch; no secrets or security configuration read)

Checkouts on this Mac under `~/Source`: `pptx-gallery` (HEAD v0.34.1, 2026-11-14, branch main, clean except an untracked `.pnpm-store`), `openpresentation-site` (HEAD 2026-11-16), `pptx-dev` (HEAD v0.34.1, 2026-11-14, branch master) and an old `gallery` (2026-10-16, the archived repo). They are three releases behind the repo (0.37.0), so site numbers below describe the **0.34.1-era** site, not the present one.

### pptx.gallery (`~/Source/pptx-gallery`), seen and measured

Routes (`find app -name page.tsx`): home, layouts, themes, color-schemes (alias colors), font-schemes (alias typography), narratives, audiences, purposes, tones, languages, social-platforms (alias socials), charts, diagrams, backgrounds, blocks, headers-footers, image-treatments, icons, shapes, how-to, docs, spec, editor, plus registry and llms.txt endpoints. The home page order is: hero, themes, color schemes, type, layouts, narratives, catalog, agents.

| Kind | Records on the site | Source |
| --- | ---: | --- |
| layouts | 40 (package has 38: the site still lists `agenda-split`, `flow`, `vertical-flow`, and lacks `vertical-process`) | `data/layouts.json`, 0.34.1 package |
| themes / color schemes | 3 / 14 | data files |
| font schemes | 89 (package 93) | `data/font-schemes.json` |
| narratives / audiences / purposes / tones | 48 / 16 / 9 / 7 | data files |
| languages / charts / diagrams | 93 / 27 / 18 | data files |
| site-only overlay kinds | backgrounds 6, content blocks 32 (pre-composed OPF sections), headers-footers 10, image treatments 15, how-to articles 78 | `data/*.json`, `content/how-to` |
| previews | layout previews 41 (SVG), chart previews 28, diagram previews 19, 40 per-layout example OPF documents (`data/layout-examples.json`, "all people and figures are illustrative"), layout-example images (`data/layout-example-image.json`) | `public/*` |

Previews are produced by scripts (`build-layout-previews.mjs`, `sync-package-previews.mjs`, `sync-layout-examples.mjs`, `build-chart-previews.mjs`, `build-diagram-previews.mjs`) from the package's SVGs and the site's own example documents. The site's own overlay contains presentation fields only (label, master, zones, category, tags); `docs/opf-catalog.md` says it writes no records. Theme cards on the home page use a `theme-slide-mock.tsx` component (a drawn mock, **seen** in file names; not inspected further). The site has no real-photo gallery of decks: its example imagery is the generated previews and two image-treatment samples (`public/samples`).

### openpresentation.org (`~/Source/openpresentation-site`) and pptx.dev

Pages (`ls app`): about, agents, blog, catalogs, changelog, docs, examples, layout-studio, learn, playground, schema, spec. `public/showcase` has one deck (`example.opf.json`, `.pptx`, `.svg`), `public/homepage-details` has content, design, layout and theme-classic/minimal demo decks with SVGs. I did not read pptx.dev beyond its top-level folder listing.

## 7. Fonts (measured: `BUNDLED_FONT_MANIFEST`, `font-tracker.json`)

| Pack | Packages | Faces | What |
| --- | ---: | ---: | --- |
| base | 2 | 9 | Roboto, Roboto Mono (the default pack) |
| office | 7 | 40 | Carlito (Calibri), Caladea, Arimo, Tinos, Cousine, Gelasio, Intos x4 (Aptos family, 16 faces) |
| open | 20 | 78 | open families the font schemes select, plus open replacements: Open Sans, Montserrat, Poppins, Bebas Neue, PT Serif, Lora, Merriweather Sans, Source Sans 3, Red Hat Display and Text, Raleway, Playfair Display, Barlow, Anton, Figtree, Work Sans, EB Garamond, Archivo Narrow, Libre Caslon Text, Bitter |
| scripts | 37 | 70 | Noto faces for complex-script and East Asian schemes |
| **Total** | **66** | **197** | all OFL-1.1 |

22 of the packages are vendored in `packages/render/fonts` (28 MB); the rest are optional peer npm packages (`@expo-google-fonts/*`) the user must install, which is why a bare `opf` install fails to draw PNG until they are added (measured in this study). Tracker (as of 2026-10-02): 169 families, 71 open (67 drawn as themselves, 4 aliases), 98 proprietary with a route found (9 metric-compatible, 44 visual look-alike, 42 script face, 3 special code-table). Metric-compatible means the same widths (tracker, `previewRoute.tier = metric`): the Aptos family (Intos), Arial (Arimo), Calibri (Carlito), Courier New (Cousine), Georgia (Gelasio), Times New Roman (Tinos), and the Liberation aliases. Everything else is a look-alike and can reflow against the real font in PowerPoint.

## What a newcomer sees first

1. **The default theme.** A deck with no `design` draws white text on `#011842` navy, in Aptos (previewed by Intos), with the cool-horizon accents (measured). `opf create` makes exactly such a deck, one slide holding only a title.
2. **The starter deck.** `opf create`: 1 slide, title only. MCP `open_editor`: 2 slides ("Untitled deck"). `docs/first-deck`: 6 slides on a fictional coffee roaster (cover, bullets, metric, chart, table, picture) on theme classic with Roboto. The quickstart deck has 4 slides on theme minimal. Skill starters: decision-brief (2), roadmap-status (1).
3. **The first example.** By catalog order `compliance-readiness-review` (gallery/business-functions, 10 slides: cover, text, list, chart, table-beside, timeline, ...), a formulaic generated deck on theme classic with Aptos. By the docs' own advice, `full-feature-tour` (11 slides) or `layout-sampler` (52 slides). openpresentation.org's examples page starts with the 3-slide `minimal` fixture.
4. **The first gallery page.** pptx.gallery home: hero, then themes (a drawn mock using the minimal theme's colors), color schemes, type, layouts, narratives. `/layouts` shows SVG layout previews on fictional "pilot" content.

Every sample is fictional, generated or abstract; none carries a photograph, a brand, or real data; the docs and README show no rendered slide at all.

## Things I could not determine

- How any default or example slide actually looks: nothing was rendered (font packages missing in the study install, and I did not install anything).
- Whether the 34-deck picture count is exact (heuristic walk; a picture used only in a header or as a background is not counted).
- Which build the connected MCP server is (149 examples against 161).
- Slide margins and the base title size as named constants: layout-dependent, not found in one place.
- What the current sites show: only 0.34.1-era checkouts exist; live sites were not fetched.
- Whether the font tracker (as of 2026-10-02) still matches 0.37.0.
- Theme-card appearance on the pptx.gallery home page and the hosted viewer.
