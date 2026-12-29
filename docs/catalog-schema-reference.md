# OPF Catalog Schema Reference

Catalog records are reusable presets that OPF documents reference by id. This page summarizes every catalog companion schema in `spec/schemas/`. The top-level presentation schema has its own [schema reference](schema-reference.md), and the report format every tool shares has the [validation results reference](finding-schema-reference.md).

OPF documents usually reference these records with string ids such as `design.theme = "studio"`, `tone = "formal"`, or `chart.type = "line"`. Dense examples may also embed catalog sources or inline records under `catalogs`.

## Audience

- File: `spec/schemas/audience.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-audience/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`
- Purpose: Schema for audience records. Each record names an audience archetype (e.g. 'executive', 'engineering-team', 'investor') and carries seniority, technical-fluency, decision-power, and attention-budget hints used by AI-driven generation. Documents reference an audience from 'audience', which also accepts free-form text. A document references a record as a bare id or 'name:id' and resolves it in its own catalogs groups first, then in the catalog the host registered for the group's source; engines...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-audience/v1"` | Identifies a published record file as a audience record. Required in a published file; an embedded copy omits it. |
| `id` | yes | `string` | The audience's id in its catalog, lowercase kebab-case. Required in a published record file; a document references the record by it (a bare id, or 'name:id' for a named group) and embeds it keyed by it, without this f... |
| `name` | yes | `string` | Human-readable audience name shown in pickers. |
| `summary` | no | `string` | One-sentence positioning of the audience who they are and what they care about. |
| `description` | no | `string` | Longer prose describing the audience archetype and how to address them. |
| `seniority` | no | `enum:ic \| manager \| director \| vp \| c-suite \| mixed` | Typical seniority level of the audience. Engines use this as a hint for default depth and pacing. |
| `technicalFluency` | no | `enum:low \| medium \| high \| mixed` | Typical technical fluency of the audience. AI generation uses this to decide whether to expand or assume technical terminology. |
| `decisionPower` | no | `enum:informational \| advisory \| decision-maker` | Whether the audience is expected to be informed, to advise, or to actually decide. Shapes the strength of the closing ask. |
| `attentionBudgetMinutes` | no | `number` | Realistic upper bound on this audience's focused attention for a single presentation, in minutes. Used as a hint when comparing against duration and the resolved narrative's duration range. |
| `recommendedNarratives` | no | `array<string>` | Soft cross-link: ids of narratives in the same catalog that work well for this audience. Used by picker UIs to suggest narratives once an audience is chosen. Never resolved, embedded or validated as references. |
| `recommendedTones` | no | `array<string>` | Soft cross-link: ids of tones in the same catalog that work well for this audience. Never resolved, embedded or validated as references. |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |
| `preview` | no | `object` | Visual previews of the record, used by picker UIs and inline rendering. All sub-fields are optional. |

## Catalog Index

- File: `spec/schemas/catalog-index.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-catalog-index/v1`
- Type: `object`
- Required fields: `$schema`, `version`, `description`, `records`
- Purpose: Generic shape shared by every `<kind>/index.json` file of the @openpresentation/gallery package (packages/gallery/catalog in the OPF repo) and by the default-catalog index that pptx.gallery publishes at `https://www.pptx.gallery/<kind>/index.json` (the gallery package is a pinned snapshot of that catalog; see docs/default-catalog.md). An index is a lightweight, ordered summary of the full-record JSON files that live alongside it: each entry names the record's stable id, a human-readable name,...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-catalog-index/v1"` |  |
| `kind` | no | `enum:audiences \| chart-types \| color-schemes \| font-schemes \| icon-sets \| languages \| layouts \| narratives \| purposes \| social-platforms \| themes \| tones` | Catalog kind, as the URL segment of the default catalog (`https://www.pptx.gallery/<kind>`) and the `packages/gallery/catalog/<kind>` directory name. |
| `version` | yes | `string` | Index format version, as a string. |
| `description` | yes | `string` | Human-readable description of what this catalog kind holds and how entries are ordered. |
| `contentSha256` | no | `string` | SHA-256 (lowercase hex) of the canonical JSON of the full records this index lists, in index order, with every top-level `x-*` member removed. Canonical JSON sorts object keys and has no insignificant whitespace. Lets... |
| `records` | yes | `array<ref:IndexRecord>` | Ordered list of lightweight record summaries. Order defines the catalog's canonical/display order; full record data lives in the sibling JSON file named by `file`. |

### Nested Types

#### IndexRecord

- Type: `object`
- Required fields: `id`, `name`, `file`
- Purpose: Lightweight summary of one catalog record. Additional per-kind fields (e.g. `summary`, `keywords`, `bcp47`, `duration`, `group`, `label`) are allowed and vary by catalog kind.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | `string` | Stable identifier, matching the `id` field inside the record file named by `file`. Lowercase kebab-case; chart-type ids may start with a digit (e.g. '100pct-stacked-bar'). |
| `name` | yes | `string` | Human-readable name shown in pickers. |
| `file` | yes | `string` | Filename of the full record, relative to this index file's directory. |
| `deprecated` | no | `const:true` | Present on the entry of a record that carries `deprecation`. Pickers and default listings hide deprecated entries; the id keeps resolving. |
| `replacedBy` | no | `string` | The deprecated record's `deprecation.replacedBy`, repeated so a picker can offer the replacement without loading the record. |

## Catalog Snapshot Manifest

- File: `spec/schemas/catalog-manifest.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-catalog-manifest/v1`
- Type: `object`
- Required fields: `$schema`, `description`, `publisher`, `source`, `kinds`
- Purpose: Shape of the `manifest.json` of the @openpresentation/gallery package (packages/gallery/catalog/manifest.json), which pins the snapshot of the default OPF catalog published by pptx.gallery. It records the gallery commit the snapshot came from and, per kind, how the snapshot relates to the published catalog plus a content hash of the bundled records. Written by scripts/sync-gallery-catalog.mjs and checked by scripts/check-spec-integrity.mjs; see docs/default-catalog.md. This schema describes a...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-catalog-manifest/v1"` |  |
| `description` | yes | `string` |  |
| `publisher` | yes | `string` | Base URL of the default-catalog publisher. Each kind is published at `<publisher>/<kind>/index.json`. |
| `source` | yes | `object` | The published catalog files the snapshot was taken from. |
| `kinds` | yes | `object` | One entry per catalog kind, keyed by the kind's URL segment. |

### Nested Types

#### KindEntry

- Type: `object`
- Required fields: `mode`, `records`, `contentSha256`, `gallery`

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `mode` | yes | `enum:mirror` | Always 'mirror': the snapshot holds every record the publisher serves for the kind (OPF 0.15). |
| `records` | yes | `integer` | Number of records bundled for this kind. |
| `contentSha256` | yes | `string` | contentSha256 of the bundled records, as defined by the catalog index schema. |
| `gallery` | yes | `object` | The published catalog for this kind at the pinned commit. |

## Chart Type

- File: `spec/schemas/chart-type.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-chart-type/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`, `mappings`
- Purpose: Schema for chart-type records: display metadata for chart pickers (name, group, expected series, complexity) and the Open XML mapping a picker can describe. One record per chart type that OPF supports natively in its preview and PPTX export, plus the column-and-line combination 'combo'. A document's chart.type is an engine vocabulary validated directly; engines never look a chart-type record up. pptx.gallery publishes these records and @openpresentation/gallery ships them as catalogDisplay.ch...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-chart-type/v1"` | Identifies this record as a chart type in the open presentation catalog. |
| `id` | yes | `string` | The chart-type value (`chart.type`) this record describes. Lowercase kebab-case; it may start with a digit (e.g., '100pct-stacked-column') to mirror conventional chart naming. |
| `name` | yes | `string` | Human-readable name of the chart type, as a chart picker shows it. |
| `summary` | no | `string` | One-sentence positioning: when to reach for this chart variant. |
| `description` | no | `string` | Longer prose describing the chart and ideal use cases. |
| `mappings` | yes | `ref:ChartTypeMappings` | Canonical and optional renderer-specific mappings used by engines to render this chart type. |
| `group` | no | `string` | Top-level grouping in the chart picker. |
| `groupSort` | no | `integer` | Display ordering hint within the chart group. |
| `complexity` | no | `enum:simple \| calculated \| hierarchical \| normalized` | Shape of the underlying data: a flat series ('simple'), one with engine-side calculation ('calculated'), parent-child rows ('hierarchical'), or pre-normalized rows ('normalized'). The editor offers only 'simple' types... |
| `series` | no | `integer` | Number of data series this chart type expects: exactly that many, except that a stacked or percent-stacked type and a combination (composition 'mixed', such as combo) expect at least that many. The editor offers a typ... |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |
| `preview` | no | `object` | Visual previews of the record, used by picker UIs and inline rendering. All sub-fields are optional; engines fall back gracefully when previews aren't available. |

### Nested Types

#### ChartTypeMappings

- Type: `object`
- Required fields: `openxml`

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `openxml` | yes | `ref:OpenXmlChartMapping` | Canonical mapping to Open XML chart structures. |
| `renderers` | no | `object` | Optional renderer-specific mappings. Keys are renderer ids; values are intentionally opaque to OPF. The bundled catalog records carry none. |

#### OpenXmlChartMapping

- Type: `object`
- Required fields: none

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `element` | no | `string` | Primary Open XML chart element or extension chart element, such as 'barChart', 'lineChart', 'pieChart', 'treemapChart', or 'waterfallChart'. |
| `barDir` | no | `enum:bar \| col` | Bar direction for Open XML barChart mappings. |
| `grouping` | no | `enum:standard \| clustered \| stacked \| percentStacked` | Open XML chart grouping value when the chart family supports grouping. |
| `marker` | no | `boolean` | Whether the chart type expects visible data markers. |
| `radarStyle` | no | `enum:standard \| marker \| filled` | Open XML radarStyle value for radarChart mappings. |
| `scatterStyle` | no | `enum:line \| lineMarker \| marker \| smooth \| smoothMarker` | Open XML scatterStyle value for scatterChart mappings. |
| `pictureFormat` | no | `enum:stretch \| stack \| stackScale` | Open XML c:pictureFormat value of a barChart whose bars are filled with pictures, such as the 'stackScale' of a pictogram. |
| `ringOf` | no | `enum:series \| category` | What one ring of a doughnutChart stands for: a series (the default) or a category, as in a radial bar chart. |
| `composition` | no | `enum:single \| mixed \| extension` | Whether the chart maps to one standard chart element, multiple combined chart elements, or an Open XML extension chart. |
| `extension` | no | `string` | Optional Open XML extension namespace or element hint for extension charts. |
| `series` | no | `array<ref:OpenXmlChartMapping>` | Open XML chart elements used by mixed/composite chart types. |
| `notes` | no | `string` | Short implementation note for mappings that need renderer interpretation. |

## Color Scheme

- File: `spec/schemas/color-scheme.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-color-scheme/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`
- Purpose: Schema for color-scheme records. Each scheme is a named palette with the twelve PowerPoint color slots (six accents, two darks, two lights, plus hyperlink and followed-hyperlink), suitable for being mapped directly into OOXML theme XML, and six optional named colors beside them (positive, negative, neutral, highlight, related, muted) that say what a color means. A named color is a hex color or the slot or role it takes; one the record leaves out takes its default, described on each key (and o...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-color-scheme/v1"` | Identifies a published record file as a color scheme record. Required in a published file; an embedded copy omits it. |
| `id` | yes | `string` | The color scheme's id in its catalog, lowercase kebab-case. Required in a published record file; a document references the record by it (a bare id, or 'name:id' for a named group) and embeds it keyed by it, without th... |
| `name` | yes | `string` | Human-readable scheme name shown in pickers. |
| `summary` | no | `string` | One-sentence positioning of the palette what mood it evokes and where to use it. |
| `description` | no | `string` | Longer prose describing the palette and its intended use. |
| `extends` | no | `string` | The color scheme this one builds on: a reference (a bare id or 'name:id'), resolved in this record's own catalogs group first. This record then writes only what differs, and takes every other color from there. A value... |
| `version` | no | `integer` | A number the publisher raises with every change to this color scheme. A tool compares it with the catalog's, so that it can say that a deck has version 3 of a color scheme that is now at 4 and offer the update. No too... |
| `accent1` | no | `ref:HexColor` | Accent 1 color (hex). Mirrors the OOXML accent1 slot. |
| `accent2` | no | `ref:HexColor` | Accent 2 color (hex). Mirrors the OOXML accent2 slot. |
| `accent3` | no | `ref:HexColor` | Accent 3 color (hex). Mirrors the OOXML accent3 slot. |
| `accent4` | no | `ref:HexColor` | Accent 4 color (hex). Mirrors the OOXML accent4 slot. |
| `accent5` | no | `ref:HexColor` | Accent 5 color (hex). Mirrors the OOXML accent5 slot. |
| `accent6` | no | `ref:HexColor` | Accent 6 color (hex). Mirrors the OOXML accent6 slot. |
| `dark1` | no | `ref:HexColor` | Dark 1 color (hex). Typically the deepest neutral; OOXML dark1. |
| `dark2` | no | `ref:HexColor` | Dark 2 color (hex). Secondary dark; OOXML dark2. |
| `light1` | no | `ref:HexColor` | Light 1 color (hex). Typically the slide canvas; OOXML lt1. |
| `light2` | no | `ref:HexColor` | Light 2 color (hex). Secondary light surface; OOXML lt2. |
| `hyperlink` | no | `ref:HexColor` | Hyperlink color (hex). OOXML hlink. |
| `followedHyperlink` | no | `ref:HexColor` | Followed-hyperlink color (hex). OOXML folHlink. |
| `positive` | no | `ref:NamedColorValue` | Named color for good news (a gain, a target met), whatever the sign of the number: a hex color, or the slot or role it takes. A positive metric sentiment draws in it. Default: the engine's green, the color a positive... |
| `negative` | no | `ref:NamedColorValue` | Named color for bad news (a loss, a missed target, a risk), whatever the sign of the number: a hex color, or the slot or role it takes. A negative metric sentiment draws in it. Default: the engine's red, the color a n... |
| `neutral` | no | `ref:NamedColorValue` | Named color for a value that is neither good nor bad, such as an unchanged metric or a baseline series: a hex color, or the slot or role it takes. Default: textSecondary, the secondary text color, which is legible as... |
| `highlight` | no | `ref:NamedColorValue` | Named color for the one thing to look at (a callout, a word to stress): a hex color, or the slot or role it takes. Default: primary, the slide's primary color (accent1 unless the slide's variant reorders the accents).... |
| `related` | no | `ref:NamedColorValue` | Named color for the things that belong with the highlight: a hex color, or the slot or role it takes. Default: derived, the highlight color mixed halfway towards the slide background; in a chart, the chart's own highl... |
| `muted` | no | `ref:NamedColorValue` | Named color for context that steps back, as a fill (the bars around a highlighted one, a quiet band): a hex color, or the slot or role it takes. Default: a gray made from the slide, light on a light slide and dim on a... |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |
| `preview` | no | `object` | Visual previews of the record, used by picker UIs and inline rendering. All sub-fields are optional; engines fall back gracefully when previews aren't available. |

### Nested Types

#### HexColor

- Type: `string`
- Required fields: none
- Purpose: Hex color: '#RGB', '#RRGGBB' or '#RRGGBBAA'. The same definition as HexColor in opf.schema.json.

_No named properties._

#### NamedColorValue

- Type: `anyOf:ref:HexColor / ref:SlotOrRoleName`
- Required fields: none
- Purpose: The value of a named color (positive, negative, neutral, highlight, related, muted): a hex color, or the name of a color-scheme slot or role it takes. The same definition as NamedColorValue in opf.schema.json.

_No named properties._

## Font Scheme

- File: `spec/schemas/font-scheme.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-font-scheme/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`
- Purpose: Schema for font-scheme records. Each scheme pairs a heading and a body font family, the two fonts of a PowerPoint theme, scoped to a target app (powerpoint or google-slides) and a language family (Latin, East Asian, or Complex Script). Documents reference a scheme from design.fontScheme (or design.fontScheme.id), from a theme's fontScheme and from a language's fontScheme / googleFontScheme. A record and an inline design.fontScheme have the same fields; what the deck writes beside 'id' takes p...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-font-scheme/v1"` | Identifies a published record file as a font scheme record. Required in a published file; an embedded copy omits it. |
| `id` | yes | `string` | The font scheme's id in its catalog, lowercase kebab-case. Required in a published record file; a document references the record by it (a bare id, or 'name:id' for a named group) and embeds it keyed by it, without thi... |
| `name` | yes | `string` | Human-readable scheme name shown in pickers. |
| `extends` | no | `string` | The font scheme this one builds on: a reference (a bare id or 'name:id'), resolved in this record's own catalogs group first. This record then writes only what differs, and takes every other font from there. A value w... |
| `version` | no | `integer` | A number the publisher raises with every change to this font scheme. A tool compares it with the catalog's, so that it can say that a deck has version 3 of a font scheme that is now at 4 and offer the update. No tool... |
| `heading` | no | `string` | Font family of titles and headings: the heading font of a PowerPoint theme (majorFont). |
| `body` | no | `string` | Font family of body text: the body font of a PowerPoint theme (minorFont). |
| `accent` | no | `string` | Optional font family of accent text: the slide tag (eyebrow) and the quote body use it instead of the body and heading families. A PowerPoint theme has no accent font, so exporters write it on those runs. |
| `code` | no | `string` | Optional monospaced font family name for code blocks and for inline code runs (TextRun.code). It has the same shape as the OPF FontScheme 'code' role, so a record and an inline design.fontScheme override are interchan... |
| `eastAsian` | no | `object` | East Asian script fonts. PowerPoint's a:ea fonts, in the theme and on runs. When set, they fill the eastAsian slot for every language; when omitted, the slot comes from this scheme's own heading and body families when... |
| `complexScript` | no | `object` | Complex-script fonts (for example Arabic, Hebrew, Indic and Thai). PowerPoint's a:cs fonts, in the theme and on runs. When set, they fill the complexScript slot for every language; when omitted, the slot comes from th... |
| `type` | no | `enum:sans-serif \| serif \| monospace` | High-level typographic class of the scheme. |
| `app` | no | `enum:powerpoint \| google-slides` | Target application this font pairing is intended for. Metadata for pickers and catalog filters: no engine changes its output by it. |
| `scriptGroup` | no | `enum:latin \| eastAsian \| complexScript` | The script group this scheme is intended for: 'latin' for Latin-script content and every script outside the other two groups (Cyrillic and Greek too), 'eastAsian' for East Asian scripts, 'complexScript' for Complex Sc... |
| `languages` | no | `array<string>` | Optional list of BCP-47 language tags this scheme is curated for. Useful for picker UIs that group fonts by language coverage. As the design font scheme, an 'ea' or 'cs' scheme fills its script slot only when this lis... |
| `textSample` | no | `string` | Short specimen string used by picker UIs to preview the scheme. |
| `summary` | no | `string` | One-sentence positioning of the font pairing. |
| `description` | no | `string` | Longer prose describing the font scheme and where it shines. |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |
| `preview` | no | `object` | Visual previews of the record, used by picker UIs and inline rendering. All sub-fields are optional; engines fall back gracefully when previews aren't available. |

## Icon Set

- File: `spec/schemas/icon-set.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-icon-set/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`, `license`, `copyright`, `viewBox`, `style`, `icons`
- Purpose: Schema for icon-set records: one set of icons that share a viewBox and a style, each icon as SVG path data. An OPF `icon` names one as `<set>:<name>` (docs/icons.md). @openpresentation/gallery ships Lucide, Tabler outline, Phosphor, Material Symbols and Health Icons, generated from their npm packages; a host registers them as `galleryIconSets()` of `@openpresentation/gallery/icon-sets` and loads only the icons a deck uses, and a document embeds only the icons it uses under `catalogs.<group>.i...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-icon-set/v1"` | Identifies this record as an icon set. |
| `id` | yes | `string` | The set's id, the part of an icon reference before the colon. `asset` is not a set id: `asset:<id>` is an asset reference. |
| `name` | yes | `string` | Human-readable set name shown in pickers. |
| `summary` | no | `string` | One line on what the set looks like. |
| `version` | no | `string` | The version of the source the icons were taken from, such as the npm package version. |
| `package` | no | `string` | The npm package the icons were generated from. |
| `homepage` | no | `string` | Where the set is published. |
| `license` | yes | `string` | The SPDX license id of the icons. |
| `copyright` | yes | `string` | The copyright notice the license asks every copy to keep. |
| `licenseText` | no | `string` | The full license text, as the source package ships it. |
| `viewBox` | yes | `array<unknown>` | The one viewBox every icon of the set is drawn in: min-x, min-y, width, height. |
| `style` | yes | `enum:stroke \| fill` | How a string icon draws: `stroke` strokes its path at `strokeWidth` with no fill, `fill` fills it (nonzero rule). |
| `strokeWidth` | no | `number` | The stroke width in viewBox units (stroke sets). Default 2. |
| `strokeLinecap` | no | `enum:butt \| round \| square` | The stroke's line caps. Default round. |
| `strokeLinejoin` | no | `enum:miter \| round \| bevel` | The stroke's line joins. Default round. |
| `icons` | yes | `object` | The icons by name. A string is the icon's path data, drawn as `style` says; an object separates the parts a stroke set strokes (`stroke`) from those it fills (`fill`). Every icon is one color: the engines draw it in t... |
| `renamed` | no | `object` | Former icon names by current name, from the source package's aliases. Only a finding and an icon search read it; an old name is never an icon. |
| `keywords` | no | `object` | Search keywords by icon name, from the source package: what an icon search (the MCP's search_icons, pptx.gallery) matches besides the name. |

## Language

- File: `spec/schemas/language.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-language/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`, `bcp47`
- Purpose: Schema for language records: display metadata for the language pickers of authoring tools (name, ISO code, the default font schemes a picker suggests). The document's 'language' is an engine vocabulary, a BCP-47 tag validated directly; engines never look a language record up, and their script, direction, OOXML tag and default script fonts come from spec/reference/engine-vocabularies.json. pptx.gallery publishes these records and @openpresentation/gallery ships them as catalogDisplay.languages.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-language/v1"` | Identifies this record as a language in the openpresentation.org catalog. |
| `id` | yes | `string` | The record's id in the gallery's language catalog, lowercase kebab-case. Documents name a language by its BCP-47 tag ('bcp47'), never by this id. |
| `name` | yes | `string` | Human-readable language name. |
| `code` | no | `string` | ISO 639-3 (or 639-2) three-letter language code. Carried for engines that prefer ISO codes. |
| `bcp47` | yes | `string` | BCP-47 language tag for this record. Use 'en-GB' for UK English; 'en-UK' is not a valid BCP-47 region form. |
| `ooxmlLang` | no | `string` | Curated culture tag for OOXML text-run language attributes (a:rPr/@lang, a:endParaRPr/@lang), in the language-[Script-]REGION form Office recognizes (e.g. 'ja-JP', 'ar-SA', 'ms-MY', 'nb-NO', 'fil-PH', 'zh-CN'). Engine... |
| `direction` | no | `enum:ltr \| rtl` | Base text direction for the language. When omitted, engines derive it from the script: Arabic (Arab), Hebrew (Hebr), Syriac (Syrc), Thaana (Thaa), N'Ko (Nkoo), Adlam (Adlm), Samaritan (Samr), Mandaic (Mand) and Hanifi... |
| `script` | no | `string` | ISO 15924 script code of the language's writing system. The script selects the OOXML font slot the language's text uses: East Asian scripts (Hans, Hant, Hani, Jpan, Kore, Hang, Hira, Kana, Bopo, Yiii) use the eastAsia... |
| `fontScheme` | no | `string` | The font-scheme id a picker suggests for this language when targeting PowerPoint output. Display metadata: engines take a language's default script fonts from their own vocabulary. |
| `googleFontScheme` | no | `string` | The font-scheme id a picker suggests for this language when targeting Google Slides output. Display metadata. |
| `summary` | no | `string` | One-sentence note about coverage or font defaults. |
| `description` | no | `string` | Longer prose describing the language record and any font-pairing rationale. |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |
| `preview` | no | `object` | Visual previews of the record, used by picker UIs and inline rendering. All sub-fields are optional; engines fall back gracefully when previews aren't available. |

## Layout Preview Index

- File: `spec/schemas/layout-preview-index.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-layout-preview-index/v1`
- Type: `object`
- Required fields: `$schema`, `version`, `description`, `records`
- Purpose: Shape of previews/layouts/index.json in @openpresentation/gallery 2: one self-contained SVG preview per v2 intent layout, keyed by the matching catalog layout id. Each record names its SVG file and exact UTF-8 byte length. The gallery package owns the files; this checkout materializes ignored copies under packages/gallery/previews/layouts/. This internal index schema is excluded from the package's published/typed schema surface.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-layout-preview-index/v1"` |  |
| `version` | yes | `const:"2"` | Index format version, as a string. |
| `description` | yes | `string` | Human-readable description of the preview gallery and its rendering conventions. |
| `records` | yes | `array<ref:PreviewRecord>` | One entry per v2 layout and its SVG preview. |

### Nested Types

#### PreviewRecord

- Type: `object`
- Required fields: `id`, `file`, `bytes`
- Purpose: One layout template preview.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | `string` | The matching layout record id, such as cover, chart or two-column. |
| `file` | yes | `string` | SVG filename, relative to this index directory, using the matching layout id. |
| `bytes` | yes | `integer` | Exact UTF-8 byte length of the referenced SVG file. |

## Slide Layout

- File: `spec/schemas/layout.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-layout/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`, `regions`
- Purpose: Schema for slide-layout records. A layout is one ordered list of regions, declared once, in reading order: 'direction' says whether the record's 'regions' sit side by side (row) or are stacked (column), and each region says which content kinds it takes and how several blocks share it. A split is an entry that nests a second list the other way, which is how a layout gets two dimensions. 'title' and 'subtitle' are reserved heading regions. Engines compile the list into a grid of tracks (the gui...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-layout/v1"` | Identifies a published record file as a layout template. Required in a published file; an embedded copy omits it. |
| `id` | yes | `string` | The layout's id in its catalog, lowercase kebab-case. Required in a published record file; a document references the record by it (a bare id, or 'name:id' for a named group) and embeds it keyed by it, without this field. |
| `name` | yes | `string` | Human-readable layout name, shown in layout pickers and as the PowerPoint layout name. |
| `summary` | no | `string` | One-sentence positioning of the layout when to reach for it. |
| `description` | no | `string` | Longer prose describing the layout structure and ideal use cases. |
| `type` | no | `enum:title \| section \| titleOnly \| content` | OPF 0.38: the kind of slide the layout makes, in PowerPoint's words. 'title' (a cover, a closing) and 'section' (a divider) are title slides: on them each level's design.titleSlide comes before its design.title and de... |
| `design` | no | `ref:DesignHints` | The layout's design defaults, with the same keys and values as the deck's design and a slide's design (a slide overrides exactly what its layout sets, by the same name). An absent key means the layout has no opinion.... |
| `direction` | no | `enum:row \| column` | How the record's 'regions' are laid out: 'row' places them side by side from the start edge in reading order (left to right; right to left in a right-to-left deck); 'column' stacks them top to bottom. Default 'column'. |
| `anchor` | no | `ref:Anchor` | Where the content of every body region sits when it is smaller than the region: y up and down (top, middle, bottom; stretch fills the region: a lone body takes its whole height, a stack of blocks shares it), x side to... |
| `regions` | yes | `array<ref:RegionEntry>` | The record's regions in reading order: 1 to 12 entries, each a region ({ name, size?, ...rules }) or a split ({ direction, regions, size?, anchor? }). Every region is declared once, here, with its content rules; a blo... |
| `overflowRegion` | no | `string` | The region where content that no region accepts goes, whatever its 'accepts', while it has room; content beyond every region's room is drawn there too, with the warning opf/layout-unplaced. Omitted: the first primary... |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |
| `preview` | no | `object` | Visual previews of the record, used by picker UIs and inline rendering. All sub-fields are optional; engines fall back gracefully when previews aren't available. |
| `composition` | no | `ref:Composition` | Only 'gap', 'padding', 'headingGap', 'minFontSize' and 'overflow'. A template's regions replace composition.mode, columns and weights. |

### Nested Types

#### RegionEntry

- Type: `oneOf:ref:HeadingRegion / ref:Region / ref:Split`
- Required fields: none
- Purpose: One entry of a regions list: a heading region, a body region or a split.

_No named properties._

#### RegionSize

- Type: `oneOf:number / const:"auto"`
- Required fields: none
- Purpose: The region's or split's share along its parent's direction: a number above 0 and up to 100 that siblings share in proportion (the gap is taken out first), default 1; or 'auto', the length the content needs at the starting text size (up to the space the heading rows and the content of the numeric rows leave; auto rows that do not all fit shrink together, each giving up the same fraction of what it can give up above...

_No named properties._

#### HeadingRegion

- Type: `object`
- Required fields: `name`
- Purpose: A reserved heading region: 'title' holds the slide's heading group (tag, title and subtitle, stacked) and 'subtitle' takes the subtitle out of it. A heading region takes a size and an anchor; the content rules belong on body regions, and the title's rule is the record's design.title.rule (or design.titleSlide.title.rule) (OPF 0.38; the region's boolean rule is gone). At most one of each; a 'subtitle' needs a 'title'.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `name` | yes | `enum:title \| subtitle` | 'title' or 'subtitle'. |
| `size` | no | `ref:RegionSize` |  |
| `anchor` | no | `object` | Where the heading group sits in its area when the area is sized (a number), y up and down; side to side its lines follow design.title.align: 'middle' (default) centers it, 'bottom' sets it at the foot of the area, as... |

#### Split

- Type: `object`
- Required fields: `direction`, `regions`
- Purpose: A split nests a list of regions the other way inside one cell of its parent: a row of regions inside a column, or a column inside a row. It has no name; its regions are declared in reading order like the record's own. Region lists nest at most four levels: the record's own list is level 1, so splits nest at most three deep.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `direction` | yes | `enum:row \| column` | How the split's 'regions' are laid out: 'row' side by side, 'column' stacked. |
| `regions` | yes | `array<ref:RegionEntry>` | The split's regions in reading order: 1 to 12 regions and splits. |
| `size` | no | `ref:RegionSize` |  |
| `anchor` | no | `ref:Anchor` | Where the content of every body region under this split sits, as the record's anchor, unless the region sets its own. Each direction is inherited by itself: a region that sets only y keeps the x of the split or the re... |

#### Region

- Type: `object`
- Required fields: `name`
- Purpose: One body region of a layout: its name, its share of the space and the rules for which content it takes and how several blocks share it.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `name` | yes | `string` | The region's name, lowercase kebab-case, unique across the whole record. A block targets it with 'region': '<name>'. It may not be 'title' (those are heading regions), 'tag', 'auto' or one of the cell words of a slide... |
| `size` | no | `ref:RegionSize` |  |
| `accepts` | no | `array<enum:text \| list \| image \| video \| embed \| chart \| table \| code \| metric \| quote \| timeline \| diagram \| shape \| group>` | Content kinds the region takes: the body content kinds, and 'group' for a content group of any content. A region that takes 'image' also takes a shape block, and one that takes 'video' also takes an embed. A group is... |
| `role` | no | `enum:primary \| media \| supporting` | Which content the region wants first. Binding gives a picture (image, video) to a media region first, then primary, supporting; every other kind to a primary region first, then supporting, media; of two equal regions... |
| `flow` | no | `enum:auto \| grid \| row \| column` | How several blocks share the region, in the words of composition.mode: 'auto' a grid when every block is short and a column when any block is long (more than 6 estimated lines in its grid cell at the starting size); '... |
| `max` | no | `integer` | Blocks the region holds on one slide. Default 6. 1 makes a single-block region: its block fills it, and blocks no region had room for still join it, up to 6, arranged by its flow (as 'none' did before OPF 0.35); a sin... |
| `bleed` | no | `boolean` | The region's outer edges that lie on the content box's edge extend to the slide edge, as a placed image does. A bled region is never drawn as a card and takes no surface. Default false. |
| `metrics` | no | `enum:stack \| tile` | How a metric block in the region is laid out. 'stack' (default): value, unit, label and the rest as one block at the region's anchor and content alignment. 'tile': the metric fills its cell (its card when the layout d... |
| `arrangement` | no | `enum:steps \| numbered \| pyramid \| inverted-pyramid \| matrix \| cycle \| chevrons \| process \| vertical-process \| org-chart \| hierarchy \| venn \| stairs \| hub \| nested-circles \| linked-rings \| converging \| honeycomb \| path \| funnel` | What the region draws its content as. 'steps' and 'numbered' draw a sequence; the other values draw a lone list of one level as a diagram (docs/smartart.md). Absent: the region's content draws as any other. 'steps': t... |
| `anchor` | no | `ref:Anchor` | Where the region's content sits when it is smaller than the region: y up and down when it is shorter, x side to side for a picture shown whole (fit 'contain') and a video, whose 16:9 frame is the largest that fits the... |
| `surface` | no | `ref:Surface` | The surface the region is drawn on: its whole cell, behind its content, which is inset by the surface's padding, as a block's surface. 'card' one card for the whole region, 'emphasis' the slide's emphasis surface (a r... |
| `empty` | no | `enum:collapse \| keep` | What the region does on a slide that gives it no content: 'collapse' (default) joins its cells to a neighboring area that shares the full length of one of its edges and is not itself empty; 'keep' leaves the space. |

#### DesignHints

- Type: `object`
- Required fields: none
- Purpose: Design hints a layout carries. The keys and lowercase values are those of the deck's design and a slide's design in opf.schema.json (Design), so a slide overrides a layout by the same name and layout.design can be copied into slide.design unchanged. An absent key means the layout has no opinion. Only the keys the layout sets are stored. scripts/check-spec-integrity.mjs verifies that every key here has the same typ...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `title` | no | `ref:TitleStyle` | As design.title of a deck, for the slides that use this layout: the title's size, weight, color, letter spacing, capitals, alignment, position and rule, each field on its own. A layout record ranks after the slide and... |
| `titleSlide` | no | `ref:TitleSlideStyle` | As design.titleSlide of a deck, for the slides that use this layout when the record's type is title or section: the title slide's title and subtitle, each field on its own. A layout record ranks after the slide and be... |
| `subtitle` | no | `ref:SubtitleStyle` | As design.subtitle of a deck, for the slides that use this layout: the subtitle's size, weight, color, letter spacing, capitals, alignment and rule. Its rule ranks last, as the title's does. |
| `align` | no | `enum:start \| center \| end` | Horizontal alignment of the body text in the body regions (not the title). Logical, as design.align of a deck: 'start' is the edge a paragraph starts on. |
| `surface` | no | `enum:card \| none` | The surface of the body blocks, as design.surface of a deck: 'card' draws each body block on a card, 'none' on the slide. A region's own surface replaces it in that region. |
| `card` | no | `ref:CardStyle` | As design.card of a deck: what a card looks like on the slides using this layout, each field on its own, below the slide's design.card and above the deck's and the theme's. |
| `image` | no | `ref:DesignImage` | As design.image of a deck: fit is the default fit of the slide's image blocks: 'cover' fills the frame and crops around focus, 'contain' shows the whole picture, 'stretch' scales it to the frame, 'auto' covers when th... |
| `table` | no | `ref:TableStyle` | As design.table of a deck: how the tables of the slides using this layout are drawn, below the slide's design.table and above the deck's and the theme's. |
| `advance` | no | `ref:Advance` | As design.advance of a deck. |
| `transition` | no | `ref:Transition` | As design.transition of a deck. |
| `list` | no | `ref:DesignList` | As design.list of a deck: the lists of the slides using this layout. style is 'stack' or 'rows' (ruled rows); bullet is the marker, a type or the object form of opf.schema.json's ListBullet (character, color, size): '... |
| `timeline` | no | `ref:DesignTimeline` | As design.timeline of a deck. |
| `icon` | no | `ref:DesignIcon` | As design.icon of a deck: the default color, size and chip of the icons of the slides using this layout, field by field below the slide's design.icon and above the deck's and the theme's. |
| `mirror` | no | `boolean` | Draw the layout mirrored: each row's cells and the column sizes reversed, so a 'beside' layout puts its picture, chart or table at the end. Logical: a right-to-left deck mirrors on top. Binding and reading order do no... |
| `tag` | no | `ref:TagStyle` | As design.tag of a deck: the look of the slide tag on slides using this layout (fontSize, fontWeight, color, letterSpacing, caps, chip), each field on its own. |
| `header` | no | `oneOf:const:"none" / ref:HeaderFooterStyle` | The look of the header text on slides using this layout (fontSize, fontWeight, color, letterSpacing, caps), each field on its own, below the slide's design.header and above the deck's and the theme's. Use 'none' to hi... |
| `footer` | no | `oneOf:const:"none" / ref:HeaderFooterStyle` | The look of the footer text on slides using this layout (fontSize, fontWeight, color, letterSpacing, caps), each field on its own, below the slide's design.footer and above the deck's and the theme's. Use 'none' to hi... |
| `decoration` | no | `array<ref:DecorationShape>` | As design.decoration of a deck, for the slides that use this layout: shapes and pictures drawn behind the slide's content. It replaces the deck's list; the slide's own replaces it. |
| `variant` | no | `oneOf:ref:ColorVariantSlot / ref:ColorVariant / ref:LayoutVariantRole` | The color variant slides on this layout draw on: a background slot ('accent1', 'dark1', ...) or the ColorVariant object, as design.variant, or a value relative to the deck's own variant (LayoutVariantRole: 'surface',... |

#### LayoutVariantRole

- Type: `enum:surface | brand`
- Required fields: none
- Purpose: A layout variant relative to the deck's own variant. 'surface' is the deck's secondary surface on its own side: light2 on a light deck and dark2 on a dark one (light1 or dark1 where the deck is already on light2 or dark2), so a statement stands off the deck without changing its tone. 'brand' is the scheme's brand dark, dark2 (dark1 where the deck is already on dark2), with light text: a closing slide's strong surf...

_No named properties._

#### CompositionPadding

- Type: `ref:CompositionPadding`
- Required fields: none
- Purpose: The definition of the presentation schema, kept under this name for schemas that refer to it here.

_No named properties._

#### Composition

- Type: `object`
- Required fields: none
- Purpose: A template's composition: only gap, padding, headingGap, minFontSize and overflow. A slide's composition overrides them (a slide's per-side padding overrides the sides it names); a slide's composition.mode, columns and weights arrange its first primary flowing region.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `gap` | no | `number` | Space between cells as a fraction of the container short edge (canvas at slide root). Default 0.03333333333333333. |
| `padding` | no | `anyOf:number / ref:CompositionPadding` | Inset as a fraction of the slide's short edge: one number for every side, or { top, bottom, start, end } (CompositionPadding). Default 0.08. |
| `headingGap` | no | `number` | The space between the heading group and the body under it, as a fraction of the slide's short edge, from 0 to 0.2. Default: the slide's gap. On a layout whose heading rows also hold other regions, or with no title reg... |
| `minFontSize` | no | `number` | Smallest text size in points, as every font size, on a slide 7.5 inches (720 reference pixels) on its short edge. Default 12. Overflow is diagnosed when text cannot fit at this size. |
| `overflow` | no | `enum:warn \| error` | warn returns diagnostics for content that does not fit; error rejects layout. Content is never silently removed. Default warn. |

## Narrative Template

- File: `spec/schemas/narrative.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-narrative/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`, `beats`
- Purpose: Schema for narrative records. A narrative is a plan: a named story arc (e.g. 'problem-solution', 'scqa') as an ordered list of beats, each saying what its slide must do. A document points at one with the string 'narrative' and links its slides to beats with 'slides[].beat'; a narrative the document defines itself is a record in catalogs.custom.narratives. Core validate warns about a 'slides[].beat' id the resolved narrative does not define (opf/unknown-beat) and about a root 'duration' outsid...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-narrative/v1"` | Identifies a published record file as a narrative record. Required in a published file; an embedded copy omits it. |
| `id` | yes | `string` | The narrative's id in its catalog, lowercase kebab-case. Required in a published record file; a document references the record by it (a bare id, or 'name:id' for a named group) and embeds it keyed by it, without this... |
| `name` | yes | `string` | Human-readable template name, e.g. 'Problem Solution'. |
| `summary` | no | `string` | One-sentence description of when and why to use this narrative. |
| `description` | no | `string` | Longer prose describing the narrative arc and ideal use cases. Used by AI-driven generation to seed deck-level direction. |
| `audienceFit` | no | `array<string>` | Audiences this narrative works well for, e.g. ['executive', 'investor', 'customer']. |
| `duration` | no | `object` | Typical talk length this narrative suits, as a range in minutes. A deck's own target is the root 'duration' (one number); core validate warns when that target lies outside this range, and when 'min' is greater than 'm... |
| `keywords` | no | `array<string>` | Search words, for filtering and search, e.g. ['business', 'pitch', 'internal']. |
| `preview` | no | `object` | Visual previews of the record, used by picker UIs and inline rendering. All sub-fields are optional; engines fall back gracefully when previews aren't available. |
| `beats` | yes | `array<ref:Beat>` | Ordered list of beats that make up the narrative arc. |

### Nested Types

#### Beat

- Type: `object`
- Required fields: `id`, `name`
- Purpose: A single narrative beat a labeled segment of the story arc with a specific dramatic purpose. One beat is one slide: 'type' is that slide's Slide.type and 'layout' is its Slide.layout, so a planner copies them straight into a skeleton deck. Split a heavy beat into several beats rather than giving it several slides.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | `string` | Stable slug used by Slide.beat to reference this beat. Lowercase kebab-case. |
| `name` | yes | `string` | Human-readable beat name, e.g. 'The Problem'. |
| `description` | no | `string` | Curator-written prose that explains what this beat should accomplish. |
| `instructions` | no | `string` | Short author-facing instruction for the beat typically one phrase. Complements 'description' with a concise directive. |
| `type` | no | `enum:text \| list \| image \| video \| embed \| chart \| table \| code \| metric \| quote \| timeline \| diagram` | Default content kind for the beat's slide: the same values as Slide.type. Helps engines and planners choose a layout when only the beat is known. |
| `layout` | no | `string` | Suggested layout id for the beat's slide, e.g. 'section', 'cover', 'two-column'. Resolves the same way as Slide.layout against catalogs.layouts and the default catalog at https://www.pptx.gallery/layouts. |
| `thoughtCues` | no | `array<string>` | Optional speaker or thinking cues for the beat: questions the slide should answer. A planner or author turns them into the slide's notes; no engine copies them there on its own. |

## Purpose

- File: `spec/schemas/purpose.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-purpose/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`
- Purpose: Schema for purpose records. Each record names a presentation objective such as informing, aligning, persuading, driving a decision, or selling. Documents reference a purpose from 'purpose', which also accepts free-form text and inline Purpose objects. A document references a record as a bare id or 'name:id' and resolves it in its own catalogs groups first, then in the catalog the host registered for the group's source; engines never fetch a catalog. A published record file carries '$schema' a...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-purpose/v1"` | Identifies a published record file as a purpose record. Required in a published file; an embedded copy omits it. |
| `id` | yes | `string` | The purpose's id in its catalog, lowercase kebab-case. Required in a published record file; a document references the record by it (a bare id, or 'name:id' for a named group) and embeds it keyed by it, without this fi... |
| `name` | yes | `string` | Human-readable purpose name shown in pickers. |
| `summary` | no | `string` | One-sentence positioning of the purpose what this deck is trying to accomplish. |
| `description` | no | `string` | Longer prose describing when to use this purpose and how it should shape a deck. |
| `outcome` | no | `string` | Desired audience outcome after the presentation. |
| `successCriteria` | no | `array<string>` | Observable signals that the deck accomplished this purpose. |
| `recommendedNarratives` | no | `array<string>` | Soft cross-link: ids of narratives in the same catalog that work well for this purpose. Never resolved, embedded or validated as references. |
| `recommendedTones` | no | `array<string>` | Soft cross-link: ids of tones in the same catalog that work well for this purpose. Never resolved, embedded or validated as references. |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |
| `preview` | no | `object` | Visual previews of the record, used by picker UIs and inline rendering. All sub-fields are optional. |

## Social Platform

- File: `spec/schemas/social-platform.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-social-platform/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`
- Purpose: Schema for social-platform records: display metadata for authoring UIs (name, brand color, handle example) alongside the URL patterns. The keys of a Socials object are an engine vocabulary validated directly; engines link a handle with the patterns in spec/reference/engine-vocabularies.json and never look a social-platform record up. pptx.gallery publishes these records and @openpresentation/gallery ships them as catalogDisplay.socialPlatforms.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-social-platform/v1"` | Identifies this record as a social-platform entry in the openpresentation.org catalog. |
| `id` | yes | `string` | The social platform's key, as written in a Socials object. Lowercase kebab-case. |
| `name` | yes | `string` | Human-readable platform name shown in pickers and footers. |
| `summary` | no | `string` | One-sentence positioning of the platform what it's used for and who's on it. |
| `description` | no | `string` | Longer prose describing the platform and any rendering conventions (e.g., handle prefixes, distributed instances). |
| `baseUrl` | no | `string` | Canonical base URL of the platform used as the prefix when normalizing handles to full URLs. |
| `profileUrlPattern` | no | `string` | URL pattern for individual member profiles. Use '{handle}' as the placeholder for the handle (with the prefix already stripped). |
| `companyUrlPattern` | no | `string` | Optional URL pattern for organization / company pages, when the platform distinguishes them from member profiles. Use '{handle}' as the placeholder. |
| `handlePrefix` | no | `string` | Conventional prefix character displayed before the handle (e.g. '@' for X / Mastodon / Threads / TikTok). Empty string when no prefix is used. Renderers strip it before substituting into URL patterns. |
| `handleExample` | no | `string` | Example handle in its conventional rendered form, used by picker UIs and validation hints. |
| `brandColor` | no | `string` | Brand color (hex) for branded icon chips, link styling, or section accents in authoring UIs. Catalog metadata: engines do not draw it. |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |
| `preview` | no | `object` | Visual previews of the record, used by picker UIs and inline rendering. All sub-fields are optional; engines fall back gracefully when previews aren't available. |

## Theme

- File: `spec/schemas/theme.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-theme/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`
- Purpose: Schema for theme records. Each theme is a small, named bundle that pairs a color scheme, a font scheme, a default theme-controlled background, and a slide size. Documents reference a theme from design.theme; design.colorScheme, design.fontScheme, design.background and design.dimensions take precedence over the resolved theme. The theme's own colorScheme and fontScheme references resolve in the theme's group first, so a catalog's theme finds that catalog's schemes. A document references a reco...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-theme/v1"` | Identifies a published record file as a theme record. Required in a published file; an embedded copy omits it. |
| `id` | yes | `string` | The theme's id in its catalog, lowercase kebab-case. Required in a published record file; a document references the record by it (a bare id, or 'name:id' for a named group) and embeds it keyed by it, without this field. |
| `name` | yes | `string` | Human-readable theme name shown in pickers. |
| `summary` | no | `string` | One-sentence positioning of the theme when to reach for it. |
| `description` | no | `string` | Longer prose describing what the theme looks and feels like and the kinds of decks it suits. |
| `extends` | no | `string` | The theme this one builds on: a reference (a bare id or 'name:id'), resolved in this record's own catalogs group first. This record then writes only what differs, and takes its schemes, background, size, variants and... |
| `version` | no | `integer` | A number the publisher raises with every change to this theme. A tool compares it with the catalog's, so that it can say that a deck has version 3 of a theme that is now at 4 and offer the update. No tool updates a de... |
| `colorScheme` | no | `string` | The theme's default color scheme: a reference (a bare id or 'name:id') resolved like design.colorScheme, but in the theme's own catalogs group first. |
| `fontScheme` | no | `string` | The theme's default font scheme: a reference (a bare id or 'name:id') resolved like design.fontScheme, but in the theme's own catalogs group first. |
| `background` | no | `ref:ThemeBackground` |  |
| `backgrounds` | no | `ref:ThemeBackgrounds` |  |
| `variants` | no | `array<ref:ThemeVariant>` | The color variants the theme offers (OPF 0.23), for example light, light-alt, dark and dark-alt: named values of design.variant over the theme's one color scheme, so a dark deck is a variant of a theme and not a theme... |
| `dimensions` | no | `enum:16:9 \| 4:3 \| 16:10 \| 1:1 \| 4:5 \| 9:16 \| letter \| a4 \| widescreen \| standard` | Default slide size for this theme. Accepts the same preset values as design.dimensions.preset. |
| `design` | no | `object` | The theme's design defaults (OPF 0.19), so a house style such as boxed content or centered titles is set once: the keys and values of the deck's design for title, subtitle, tag, titleSlide, align, surface, image and l... |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |
| `preview` | no | `object` | Visual previews of the record, used by picker UIs and inline rendering. All sub-fields are optional; engines fall back gracefully when previews aren't available. |

### Nested Types

#### ThemeBackgrounds

- Type: `object`
- Required fields: none
- Purpose: The background of a kind of slide (OPF 0.40), so a theme sets covers, sections, quotes and closings apart from its content slides. The layout decides the kind. Each value is what design.variant takes: a scheme slot, or a color variant. It replaces the variant that the slide's layout record sets and ranks where that does: a background or variant of the slide wins, and so does a background of the deck or the theme t...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `cover` | no | `ref:ThemeKindBackground` | Covers: a layout named cover, or one whose type is title. |
| `section` | no | `ref:ThemeKindBackground` | Section openers: a layout named section, or one whose type is section. |
| `quote` | no | `ref:ThemeKindBackground` | Quotes and statements: a layout named quote, or one whose variant is 'surface'. |
| `closing` | no | `ref:ThemeKindBackground` | Closing slides: a layout named closing. |

#### ThemeKindBackground

- Type: `oneOf:ref:ColorVariantSlot / ref:ColorVariant`
- Required fields: none
- Purpose: A background slot or a color variant, as design.variant takes it.

_No named properties._

#### ThemeVariant

- Type: `object`
- Required fields: `id`, `name`, `variant`
- Purpose: One named color variant of a theme.

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `id` | yes | `string` | The variant's id within the theme, lowercase kebab-case. |
| `name` | yes | `string` | Human-readable variant name shown in pickers. |
| `variant` | yes | `oneOf:ref:ColorVariantSlot / ref:ColorVariant` | The value design.variant takes when the variant is chosen: a background slot ('light1', 'light2', 'dark1', 'dark2', or an accent 'accent1' to 'accent6'; the same as { background: slot }) or the ColorVariant object of... |

#### ThemeBackgroundSlot

- Type: `enum:light1 | light2 | dark1 | dark2`
- Required fields: none
- Purpose: PowerPoint theme-controlled slide background slot from the active color scheme. These are slots, not assumptions about actual colors: light1 is usually white and dark1 is usually black by convention, but the color scheme controls the real values.

_No named properties._

#### ThemeBackground

- Type: `anyOf:ref:ThemeBackgroundSlot / object`
- Required fields: none
- Purpose: The theme's slide background: one of the color scheme's four background slots, or { color, opacity } to make it translucent. A slot follows the color scheme, and PowerPoint keeps it as its own background choice.

_No named properties._

## Tone

- File: `spec/schemas/tone.schema.json`
- Schema id: `https://openpresentation.org/schema/opf-tone/v1`
- Type: `object`
- Required fields: `$schema`, `id`, `name`
- Purpose: Schema for tone records. Each record names a presentation tone (e.g. 'formal', 'casual', 'inspirational') and carries voice cues, anti-patterns, and sample phrases that AI-driven generation uses to shape output. Documents reference a tone from 'tone'. A document references a record as a bare id or 'name:id' and resolves it in its own catalogs groups first, then in the catalog the host registered for the group's source; engines never fetch a catalog. A published record file carries '$schema' a...

| Field | Required | Type | Notes |
| --- | --- | --- | --- |
| `$schema` | yes | `const:"https://openpresentation.org/schema/opf-tone/v1"` | Identifies a published record file as a tone record. Required in a published file; an embedded copy omits it. |
| `id` | yes | `string` | The tone's id in its catalog, lowercase kebab-case. Required in a published record file; a document references the record by it (a bare id, or 'name:id' for a named group) and embeds it keyed by it, without this field. |
| `name` | yes | `string` | Human-readable tone name shown in pickers. |
| `summary` | no | `string` | One-sentence positioning of the tone when to reach for it. |
| `description` | no | `string` | Longer prose describing the tone and the kinds of decks it suits. |
| `voiceCues` | no | `array<string>` | Short directives that shape AI generation toward this tone. Phrased as imperatives, e.g. 'use second-person', 'favor short sentences', 'lead with the recommendation'. |
| `avoid` | no | `array<string>` | Anti-patterns that AI generation should not produce when this tone is active. |
| `samplePhrases` | no | `array<string>` | Short example phrases that exemplify this tone. Used by picker UIs and as few-shot examples for AI generation. |
| `recommendedNarratives` | no | `array<string>` | Soft cross-link: ids of narratives in the same catalog this tone pairs well with. Used by picker UIs to suggest narratives once a tone is chosen. Never resolved, embedded or validated as references. |
| `keywords` | no | `array<string>` | Search words, for filtering and search. |
| `preview` | no | `object` | Visual previews of the record, used by picker UIs and inline rendering. All sub-fields are optional. |
