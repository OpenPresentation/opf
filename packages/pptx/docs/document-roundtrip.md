# Document references and metadata round trips (FF-32)

PPTX has no native field for an OPF catalog reference such as `design.colorScheme: "boost"` or a slide `layout: "title-slide"`. It also has none for authoring metadata such as `narrative`, `tone`, `audience`, `purpose`, `language`, `organization` or `speaker`. Before FF-32, `fromPptx` rebuilt only what the native parts showed, so every reference and metadata value was dropped without a diagnostic. The pptx.gallery parity harness recorded that loss for all 900 gallery values.

## Storage: PresentationML customer-data tags

Export writes two kinds of standard [customer-data tags](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.presentation.customerdatatags?view=openxml-3.0.1). They use the same mechanism as the existing `OPF_CODE_V1`, `OPF_HEADING_V1` and `OPF_FURNITURE_V1` provenance tags.

| tag | location |
|---|---|
| `OPF_DOCUMENT_V1` | `p:presentation/p:custDataLst` → `ppt/tags/opfDocument.xml` |
| `OPF_SLIDE_V1` | `p:cSld/p:custDataLst` of each slide → `ppt/tags/opfSlideN.xml`, or the slide's existing furniture tag list |

Values are UTF-8 JSON encoded as uppercase hex, as for the other OPF tags, because PowerPoint's [Tags API](https://learn.microsoft.com/en-us/office/vba/api/powerpoint.tags) treats tags case-insensitively. `custDataLst` is placed in schema order: after `notesSz` and before `defaultTextStyle` in `presentation.xml`, and after `spTree` in a slide.

`CT_CustomerDataList` allows **one** `p:tags` per list. A slide that already has an `OPF_FURNITURE_V1` tag list therefore gets its `OPF_SLIDE_V1` tag in that same list, and furniture import ignores it when it checks for ambiguous identities. Other slide-level records, such as layout intent, must join `OPF_SLIDE_V1` or that list; they must never add a second `p:tags`.

Alternatives considered:

- **Custom document properties (`docProps/custom.xml`)** are visible and editable in File > Info > Properties. Office limits text property values to 255 characters, which is too small for inline catalog records. They are also deck-wide only, so they cannot follow a slide that is copied or reordered.
- **A `customXml` data-store part** needs its own item-properties part, a GUID and a schema namespace, and it is also deck-wide only. It would be a second provenance mechanism next to the tags the package already uses.
- **Tags** are not shown anywhere in PowerPoint's UI, and PowerPoint preserves them on save. It copies a slide's tags with the slide. Every other OPF provenance record already uses them, so import has one reader and one threat model.

## Catalogs in the tags (OPF 0.15, FA-23)

A document's `catalogs` are groups (`catalogs.<group>.<kind>.<id>`): `custom` holds the document's own records, `default`
the records of the catalog bare ids come from (it may be `false`: no catalog fallback), and any other name a named
catalog with its `source` (references `name:id`). Embedded records carry no `$schema` or `id`; the key is the id.
Reimport supplies the layouts schema's `$schema` and the key as `id` only to the layout validator, preserving the
authored record; a record that carries a wrong `$schema` of its own, or other invalid content, still produces the
per-record diagnostic and fallback.

- `OPF_DOCUMENT_V1.catalogs` is the document's groups pruned to the records the stored values reference, resolved as
  core resolves them (a theme's color and font schemes in the theme's own group first). Every group declaration stays
  (its `source`, and `"default": false`), because a `name:id` reference is only valid while its group is declared.
- `OPF_SLIDE_V1.layoutRecord` is `{group, id, source?, record}`: the catalogs group the slide's layout reference resolved
  in, the record's key, that group's source, and the embedded record. A layout that resolves only in a catalog the host
  registered (`toPptx(doc, {catalogs})`) is not embedded by the export and stores no record.
- Clean 0.15 shape, no compatibility: the 0.14 shapes (`catalogs.<kind>.records`, a `layoutRecord` that is the bare
  record with its own `id`) are not read. A 0.14 slide record therefore fails validation (`invalid-document-provenance`
  at `slides.N`), and 0.14 catalog records do not restore.

## What is embedded: `toPptx(document, {provenance})`

Only values the document states are stored; engine defaults are not. In `'full'` mode the document tag also lists the document-level defaults the document leaves to the engine (`absent`, below), so every `'full'` export carries `OPF_DOCUMENT_V1` and the slide tags. In `'references-only'` mode a document that states none of the values below gets no tags and its bytes are unchanged.

| field | `'full'` (default) | `'references-only'` | `false` |
|---|---|---|---|
| `design.theme`, `colorScheme`, `fontScheme`, `dimensions`, `background` | yes | yes, unless the value names an image, logo, file or URL | no tags at all |
| deck composition defaults (`titleAlignment`, `align` (stored as `align` since 0.38; a 0.37 file's stored `contentAlignment` is renamed on read), `surface` (written `contentBox` before OPF 0.38; an older file's value is renamed on import), `imageFit`, `listBullet`; a 0.34 file's `contentDirection` and `chartPrimary`, which OPF 0.35 removed, are not restored) | yes | yes | |
| `design.logo` (deck and slide design: a logo reference such as `var:organization.beta.logo`, or `false`; RR-71) | yes | no (a reference names an organization's logo, and `references-only` stores no organization; `false` is stored) | |
| `organization` with its `logo` (one asset, or `full`/`stacked`/`icon`/`wordmark`, each an asset or `{onLight, onDark}`; RR-71) | yes (a `data:` source drawn on a slide is an exported media part) | no | |
| `narrative` (a reference, `id` or `name:id`; FA-02), `tone`, `purpose`, `audience` | yes, any form | only as references (a string, or for `audience` an array of strings, that matches the reference pattern; free text is not stored) | |
| `language` (a BCP-47 tag, or a language object) | yes | only as a tag string | |
| `id` (the document id, CR 7: an opaque non-empty string of at most 1024 characters, a top-level key of the record like `author`, stored as written and never read as an asset reference; a longer id is omitted with `document-provenance-omitted`) | yes | yes (it is identity, not content) | no tag, so it is dropped and `toPptx` reports `document-provenance-omitted` at `id` |
| `organization`, `speaker`, `takeaway`, `duration`, `tags`, `variables`, `filename`, `extensions` | yes | no | |
| slide `id`, `section`, `extensions`, `language` (each slide's own language, or that it has none, in a deck where a slide has one) | yes | no | |
| slide `beat` (links to a beat of the narrative record), `layout`, `type`, `composition` (with a padding per side and `headingGap`, FR-16), slide design references and hints | yes | yes (design values without image/file/URL sources) | |
| slide `layoutRecord`: `{group, id, source?, record}`, the embedded record for the slide's `layout` (FF-29) | yes | yes, unless the record names an image, file or URL | |
| slide `content`: the content topology (groups, regions, root form, block ids and extensions, group composition, leaf boxes; below) | yes | no | |
| slide `entryIds` (OPF 0.37): the ids of list items, bullets, timeline events and table rows, with a fingerprint of each entry (never its words); absent when no entry has an id | yes | no | restored only while the entry is still recognizable, see below |
| the whole `assets` registry (referenced or not), one field per asset id | yes | no | |
| embedded `catalogs` records referenced by the stored values, in their groups, and every group declaration | yes | yes | |
| native evidence (hashes and theme values, below) | yes | yes | |
| `absent`: the unstated document-level defaults (RR-59, below) | yes | no | |
| `variant`: the deck's and each slide's stated `design.variant` where the color maps cannot carry it (I1, below), a top-level key of the document and slide records | yes | yes | the color maps alone (below) |

Slide `section` labels are additionally written as PowerPoint's native section list whatever the mode (below).

### Absent document defaults (RR-59)

Export bakes engine defaults into the package whatever the document states: the package title (`name`, else `filename`, else `OPF Presentation`), the canonical `$schema` the importer writes, the runs' `lang` (the engine default `en-US`), and the generated theme's color scheme, fonts and slide size. Without a record the import reads them back as authored values, so a deck that never set them gained `$schema`, `name`, `language`, `design.colorScheme` and `design.dimensions` (and a theme-only deck its theme's `colorScheme`). In `'full'` mode `OPF_DOCUMENT_V1.absent` lists, from `$schema`, `name`, `language`, `design.theme`, `design.colorScheme`, `design.fontScheme` and `design.dimensions`, the keys the document did not state. It is a top-level key, which every published importer ignores. Import leaves each listed key absent while the native value it would be read from is still the default the export wrote, so an untouched round trip is deep-equal to the source:

| listed key | left absent while |
|---|---|
| `$schema` | always (no native field holds it); an importer `schema` option still names it |
| `name` | `dc:title` still equals the title export wrote (the stored `filename`, else `OPF Presentation`) |
| `language` | the most common run `lang` is still the engine default |
| `design.theme` | the theme colors and fonts are unchanged |
| `design.colorScheme` | the theme colors are unchanged |
| `design.fontScheme` | the theme fonts are unchanged |
| `design.dimensions` | `p:sldSz` is unchanged |

A value edited in PowerPoint (a theme color, the slide size, the title, the run language) is imported as observed, without a diagnostic, since nothing the document stated was lost. The author and the deck background already return absent whenever the document tag exists (the default creator is dropped, and unchanged slides that inherited the engine background drop it). The export itself does not depend on whether these keys exist: apart from the tags, the package is byte-identical. Unknown paths in `absent` are ignored; a list that is not an array of at most 64 strings rejects the tag (`invalid-document-provenance`). A tag without `absent` (an older exporter) imports as before. `'references-only'` records no absence, because it leaves stated values out, so a missing key there proves nothing.

### Color variants (I1)

A variant is native: the deck's is the first slide master's `p:clrMap`, a slide's its `p:clrMapOvr` (RR-96). Import reads the master's map as `design.variant`, the default map included (`light1`): a light deck on a scheme whose engine default is dark (the default deck background is the `dark2` slot) used to come back dark, and text set dark on it vanished. A slide's override that differs from the master's map is the slide's `design.variant`. A variant the imported design gives anyway (a dark theme, a slide's own dark background, a layout's variant) is then dropped, so a deck that stated no variant gains none.

The records keep what the maps cannot say: `OPF_DOCUMENT_V1.variant` and `OPF_SLIDE_V1.variant` (top-level keys, which every published importer ignores) hold the authored value in either form, and only where the import would not get it back from the map the package writes for that deck or slide after the rule above (a variant the design implies, a slide variant equal to the deck's, which writes no override, or a form other than the map's). A variant the map carries is not recorded, so such a deck's tags are what they were before I1. A stated variant returns as written while the package's map for that deck or slide (a slide without an override has the master's) is still that variant, or while core resolves the imported deck or slide to it; this keeps a variant the design also implies (`dark2` on a deck that names no theme) and one a slide repeats from the deck (a message-only slide would otherwise take an accent surface, LH-164). A map changed in PowerPoint (Design > Variants) is imported as observed without a diagnostic. A stored value that is not a variant rejects its record (`invalid-document-provenance`). Checked by `test/import-variants.mjs` (which also reads the records: none for variants the maps carry, one for an implied `dark2` and for a slide repeating it) and `test/color-variants.mjs`.

### Custom geometry (I7)

A shape's `path` (a string, or `{d, viewBox}`) exports as `a:custGeom` with one `a:path`, and a free-form shape PowerPoint drew has one or more. Import reads every `a:path` in its command order (`a:moveTo`, `a:lnTo`, `a:cubicBezTo`, `a:quadBezTo`, `a:arcTo`, `a:close`), with every subpath; it used to read the commands grouped by kind (every move, then every line, then every curve), so an outline icon came back as a zigzag. The paths of one geometry join into one OPF `path` in document order. Each `a:path`'s own paint mode applies: `fill="none"` imports an outline (`fill: "none"`), `stroke="0"` a shape without one (`stroke: "none"`). When the paths of one geometry paint differently (one only filled, another only stroked) the joined path keeps the shape's own fill and line, and `shape-property-dropped` names `custom path fill or stroke mode`; a path that paints nothing (both off) is left out of the join. Shading fill modes (`lighten`, `darken` and their `Less` forms) and `extrusionOk` are reported the same way and the shape still imports. Checked by `test/import-custom-geometry.mjs` (an icon of two subpaths through export and import, and the PowerPoint form with two `a:path` elements, `quadBezTo`, `arcTo` and `close`).

### Picture sources (I4)

An imported picture resolves from the imported deck: it is its bytes, a `data:` URI, as a picture PowerPoint created always was. A picture OPF exported from a relative path used to come back as that path (the image tag's `src`, RR-94, and the document and slide records' asset, design and organization values), which resolves only beside the source deck, so a deck imported anywhere else rendered `render/unresolved-asset` (58 references in 28 decks of the study's second run). Now:

- The image tag (`OPF_IMAGE_V1`) and the embed tag (`OPF_EMBED_V1.preview`) record a source only when it is an http(s) URL, which names the same picture wherever the deck is and comes back as written while the picture's bytes are unchanged (RR-94). A relative path is not recorded, and one an earlier export recorded is not given back.
- The document and slide records store a relative source the export resolved (through the host's `imageResolver`, the CLI's `--asset-dir`) as the picture it resolved to: `{"$opfMedia": ...}` when the bytes are an exported media part, else the inline `data:` URI under the inline data rule below. An `assets` entry, a slide's `design.background` and an organization's logo then return as data URIs. A block that names `asset:<id>` imports as the asset's picture (its bytes and alt text), as it did before. A source the export did not read (an unused asset) is stored as written.

Checked by `test/import-picture-sources.mjs` and `test/pristine-reimport.mjs`.

### Compatibility with published importers (`supplement`)

Importers up to 0.11.6 reject an `OPF_DOCUMENT_V1` whose `design` or `metadata` holds a key they do not know, and an `OPF_SLIDE_V1` whose `design` does; the whole tag is then dropped. Keys added since P1 (`design.logo`, `filename`, `extensions`; slide `design.logo`; since 0.18 a logo reference or `false`) are therefore written under a top-level `supplement` container (`{design: {...}, metadata: {...}}`) that those importers ignore, and merged back into the legacy sections on read; a legacy section that carries a supplement key rejects the tag. Slide `section`, `extensions` and `content` are top-level slide fields, which every reader ignores when unknown. `test/provenance-interop.mjs` (the `test:packed` lane) imports an export of this build with the published 0.11.6 package and requires its design references, metadata and layout intent to survive. Every new design or metadata key must join the supplement lists, never the legacy sections. The document `id` (0.37) is a top-level key of the record, like `author` and `references`, so an importer from 0.36 or earlier reads a 0.37 file, ignores the id and keeps every other record; an `id` inside `metadata` or `supplement` rejects the tag (`invalid-document-provenance`). `test/document-id.mjs` checks the stored record against the 0.36.0 key list.

The default stays `'full'` for now; the owner will decide whether it changes. The tags hold what the source document states, including personal metadata such as speaker names and email addresses. Hosts that share PPTX files outside the authoring context should consider `'references-only'` or `false`.

**Open question for the root Office check:** whether PowerPoint's Document Inspector offers to remove presentation and slide tags. Record the observed behavior before changing the default.

### No embedded bytes

Video placeholders (`OPF_MEDIA_V1`) follow the same privacy choice. In `full`
mode, the frame stores the authored video and its referenced asset chain, up to
256 KiB total. Data URIs have no exported video part and are omitted, with
`media-provenance-omitted` at export and `invalid-media-provenance` at import.
In `references-only`, media tags contain only group identity, roles and caption
line indices; they store no authored URL, file source, title, description or
asset entry. Import derives a video from the current native web hyperlink and
caption. With `false`, no media tags are written and placeholders import as
ordinary shapes and caption text.

A full-mode video restores only while its source hyperlink and caption still
match. An edited web hyperlink imports the current URL and caption and reports
`media-source-changed`; old hidden metadata and assets are dropped. Removing a
web link cannot restore the old tagged source. A non-web source restores only
when the caption itself shows that source. Media identities follow slides
through reordering and copying; diagnostics use the current slide index.
Conflicting asset IDs recover the affected video's native URL and caption with
`media-asset-conflict`, rather than pointing it at another video's registry
entry. These are package conversion checks; native Office parity is separate.

A `data:` source whose bytes are identical to an exported media part (for example an asset-backed or inline picture background) is not duplicated: the tag stores `{"$opfMedia": "ppt/media/imageN.png", "prefix": "data:image/png;base64,"}` and import rebuilds the `data:` URI from the current media part.

Inline data rule (spec-gap P1, vetoable): any other `data:` source, one with no exported media part (a logo that is not drawn on any slide, a speaker photo, an unused asset, a WebP converted to PNG), is stored inline when its field stays under the 256 KiB limit. Otherwise the field is omitted and `toPptx` reports `document-provenance-omitted` at the field path, such as `assets.logo`, as before. A design reference whose asset could not be stored is omitted too, so import never restores a bare `asset:` reference without its registry entry. `references-only` stores no sources at all, so this rule never applies to it. The P2 logo picture (`OPF_LOGO_V1`) consumes the drawn cover logo, whose bytes then are a media part and take the `$opfMedia` form (an organization's `logo` shapes and tones that are drawn on some slide, as a cover logo or a header or footer image, are exported media parts); `design.logo` (a reference or `false`) and the organizations return from this record.

### Size limits

- Each stored field (design, metadata, asset or slide field) is limited to 256 KiB after media references.
- Referenced embedded catalogs are limited to 1 MiB.
- If a tag would still exceed the 16 MiB import limit, export removes catalogs, then assets, then the largest remaining field, until the tag fits.

Every omission is reported at export with `document-provenance-omitted` and recorded by path in the tag's `omitted` list. Import reports those paths again and keeps the observed values instead of treating the fields as unstated. For example, an omitted slide background is not removed as "inherited".

## Native evidence and restore rules

Each stored reference records the native values it produced. Those values are read from the final normalized package, after FF-24 writes the theme colors and FF-25 the background fills. Import restores a reference only while that evidence is unchanged. **Stored references win when the package still matches them. Otherwise the observed values stay, including FF-24's recovered theme and color scheme and FF-25's imported background, and a diagnostic names the reference.**

| reference | restored when unchanged | on change |
|---|---|---|
| `design.colorScheme` | theme `clrScheme` slot colors (`sysClr` by system name; `lastClr` is ignored) | `design-reference-changed` at `design.colorScheme`, naming the changed slots |
| `design.fontScheme` | theme major/minor `latin`/`ea`/`cs` typefaces | `design-reference-changed` at `design.fontScheme` |
| `design.theme` | theme colors and theme fonts | `design-reference-changed` at `design.theme` |
| `design.dimensions` | `p:sldSz` | `design-reference-changed`; the observed inches stay |
| `design.background` | the background of the slides that inherited it (image fills compared by target bytes): kept while at least one of them is unchanged, or when every slide overrides it | slides whose background changed keep a local override and report at `slides.N.design.background`; if all inheriting slides changed, the deck value is reported at `design.background` |
| slide `layout`, `type`, `composition`, slide composition hints | the slide's object kinds, positions, sizes, rotation and flips. Stacking order and table frame height (which viewers grow to fit text) are ignored | `layout-reference-changed` at `slides.N.layout`; `slide-reference-changed` / `design-reference-changed` for the others |
| slide `design.background` | that slide's `p:bg` | `design-reference-changed` at `slides.N.design.background` |
| slide `design.theme`/`colorScheme`/`fontScheme` | the set of typefaces and colors used on the slide | `design-reference-changed` |
| deck composition defaults | every slide present and structurally unchanged | `design-reference-changed` at `design.<key>` |

Authoring metadata (`filename` and `extensions` included), `design.logo`, slide `id`, `beat` and `extensions` have no native counterpart and are restored from the stored value; `design.logo` after its media and asset references resolve (a reference is not an asset, so it always resolves; the organization it names returns with the rest of the metadata).

- The organization's linked socials that current furniture shows win over the stored ones. A header or footer text such as `{{organization.name}}` is stored as authored and returns as the token while the stored metadata draws the words now on the slide; no furniture part shows the organization or the speaker any more (`{{organization.name}}` and `{{speaker.name}}` resolve to words before export), so both come entirely from the stored record.
- If slides disagree on the linked social profiles, the footer falls back to its current text with `invalid-furniture-provenance` and the stored organization is restored as stored.
- A metadata property whose `asset:` reference no longer resolves is left out, with `unresolved-asset-reference` at that path (for example `organization.logo`).
- A design reference that needs an unavailable asset or media part is not restored, with `unresolved-asset-reference`.
- When a duplicated slide carries a copied tag, its layout is restored and the repeated slide id is reported as `duplicate-slide-id`; a repeated block id as `duplicate-block-id` (the first occurrence keeps it; ids are unique across slides and blocks).
- The whole stored `assets` registry returns, one restore group per asset id; an id the import already provides (a media asset read from a video placeholder) keeps its observed value. Embedded catalog records return only for the references the restored document makes (every stored group declaration returns).

### PowerPoint rewrites that keep the evidence (I6)

A plain PowerPoint save rewrites parts of an export without changing what they show. The importer normalizes these rewrites before it compares the evidence with the records. It does this on import only, and each normalization is the identity on the exporter's own output, so no export byte, stored hash or sealed archive moves:

- **Line breaks in cached strings.** The export caches a category's line break as LF, a save as CR LF. The chart evidence reads CR LF as LF, so a highlight that names such a category returns.
- **Cache codes on series with hidden labels.** A save rewrites the cache code of a series that shows no value labels to `General` (and re-spells `$` as `\$`, opf#385). The code is on no slide: the exporter shows every number through its own `c:numFmt` with `sourceLinked="0"`. Before hashing, such a series' `General` code is replaced with the code that the record's own data gives its column, found by series name (`seriesCodesFromRecord`, `recordedSeriesCodes`). Every other code change still changes the hash and is reported as `chart-data-provenance-changed`. That covers a code changed to another code, `General` on a series whose labels show values, a series the record does not name, and a part with any `sourceLinked="1"`.
- **Shared table edges.** The export writes both lines of a shared cell edge: the left cell's `a:lnR` and the right cell's `a:lnL`, and likewise `a:lnB` and `a:lnT`. A save leaves each shared edge as one line, the left or upper cell's. Before hashing, a cell without its own line on a shared edge takes its neighbor's. This rebuilds the export's form where the two lines agree. A line drawn differently after the save is still `table-data-provenance-changed`.
- **Picture crops.** A save drops a crop's zero edges (`a:srcRect l="0" t="0" ...`), and the element when no edge is left. The slide's background evidence is also compared in two rebuilt forms. In one, every `a:srcRect` has its missing edges as `0`, which is a back picture's form: it always writes all four. In the other, a stretched picture fill without a crop gets the empty `a:srcRect` that an uncropped background fill writes.

Two cases stay open. Each needs an export change, which moves table or background exports and their sealed archives, so it is a reseal decision for the owner:

- **Whitespace inside a back picture.** The export writes whitespace inside a back picture's `p:pic` (an image background with alt text), and a save removes it. Import cannot rebuild it, so a saved back picture still reports `design-reference-changed`. The fix is an export that writes no whitespace there, or a later record version that hashes the background without it.
- **Two cells with different lines on a shared edge.** Where two neighboring cells' styles state different lines for the same edge, the export writes both. PowerPoint keeps one of them, while the preview draws both. Those cells report `table-data-provenance-changed` after a save. The exporter should write one agreeing line.

Checked by `test/import-powerpoint-rewrites.mjs`, which writes each rewrite by hand in PowerPoint's form, pins both open cases and pins the export bytes of its four decks.

### Content topology (spec-gap P1)

PowerPoint has no counterpart for OPF's content structure. Import rebuilds flat `blocks` from the native shapes in reading order, which loses nested groups, the blocks' `region` (layout region pins and the cells of the slide grid), the root payload form (and with it a valid `slide.type`), block ids and extensions, and group composition. In `full` mode each `OPF_SLIDE_V1` record therefore carries `content`:

```
Topology = {form: 'root', field, box?, lines?, wrap?}  // root payload on the slide (`text`, `items`, `chart` ...)
         | {form: 'blocks', blocks: Node[]}
         | {form: 'regions', regions: {[key]: Node}}   // written through 0.34: key = a slide key that named a cell (`start`, `top:start`, ...)
Node     = {t: 'group', id?, ext?, comp?, typed?, pin?, surf?, blocks: Node[]}
         | {t: 'leaf', k, id?, ext?, typed?, pin?, surf?, bullets?, box?, lines?, wrap?, size?}  // k = text|list|image|video|chart|table|code|metric|quote|timeline|shape; pin = the block's region; surf = its `surface`; size = a shape block's size (FR-21)
```

Leaf boxes are `[x, y, w, h]` in reference pixels (one decimal) from the same `composeSlide` geometry the export draws; `typed` records that the authored block spelled out its `type`; `bullets` is `true` when the authored list block used the `bullets` key (`{bullets: [...]}`, also beside `type: 'text'`, the only type `bullets` is valid with); `lines` (2 or more, `text` leaves and the root `text` field only) is the number of native line shapes a rich-text `text` payload exported as when the authored runs can be rebuilt exactly from those lines, and, whenever a line break was a hard break, `wrap` = `{lines: N, gaps}` (RR-09) replaces `lines` (an importer before RR-09 ignores `wrap` and keeps the flat blocks, rather than join the lines without their separators; pure soft wraps keep the `lines` form). `gaps` lists the N-1 separators between the lines: `''` for a soft wrap (no character deleted) or the whitespace the break held (a newline, CR LF, several newlines for a blank line, trimmed spaces), as a string, or as `[whitespace, k]` when the first k characters end the previous line's last run (the rest start the next one). Only whitespace is ever stored (each gap is at most 256 characters of space, tab, CR and LF), never a word. Leading or trailing whitespace outside the lines, a dropped or changed character, or a break that spans a differently styled run cannot be proven, so the leaf is left unmarked. A root shorthand with several payload fields (`{text, chart}`) composes one item per field and is stored as `{form: 'root', fields: [{field, box?}, ...]}`; each field returns as its own root property. A root or block `bullets` payload takes its key back on import (the importer names every list `items`; a payload with a list item description keeps `items`, which `bullets` cannot hold). Plain PPTX has no record, so its lists come back as `items`. The record holds structure, ids, extensions, composition and boxes only, never words, images or payload values. Core precedence applies: blocks over a root payload. A block's `region` (a layout region pin or, OPF 0.35, a cell of the slide grid) is its `pin`; a 0.34 file's `regions` form (its cells as slide keys) imports as blocks that name the cells, in the order 0.34 export walked them (the sorted keys, or a legacy record's own order), and on a slide with a layout as blocks without `region`. Ids are any schema string up to 256 characters (the empty string included); groups nested deeper than 3 levels, slides with more than 256 content nodes, or an id longer than 256 characters leave the slide's topology unstored (`document-provenance-omitted` at `slides.N.content`, recorded in the tag), and import rejects the same bounds.

Import, while the slide's arrangement is unchanged (the same structure hash as `layout`/`type`/`composition`): each imported block (its native bounds in inches × 96) is matched to the smallest stored leaf whose box contains it within 3 px and whose kind is compatible (`text` and `list` are both text kinds); a block contained by no box (content that overflowed its box under `overflow: 'warn'`, whose lines still start inside it) matches the smallest compatible box that contains its origin. Exactly one block per leaf; a leaf with no block is dropped (empty payloads export nothing), an empty group with it. Several list blocks on one `list` leaf rejoin that list (native list lines interleave in reading order when another list sits beside them). Rich-text lines carry no shape names or tags, so a `text` leaf with `lines: N` and exactly N imported text blocks in its box rejoins them top to bottom into the one authored payload: the runs concatenated in order with the recorded separator between them (none for a soft wrap, which deletes no character; the stored whitespace for a hard break), the two runs at each seam merged when they differ only in text. The words are the current native ones; a payload whose runs could not be proven to rebuild has no `lines`, so it keeps the `content-structure-changed` fallback. Hard breaks inside list items are recorded separately (see below). A block that fits no leaf, or several non-list blocks on one leaf, abort the rebuild for that slide: it keeps its flat blocks and reports `content-structure-changed` at `slides.N`. On success the authored form returns: `slide.text = ...` (and the stored `type` with it, as one restore group `slides.N.content`), `slide.blocks = [...]` with each block's `region`, nested groups with `composition`, `id`, `extensions`. A changed arrangement reports `slide-reference-changed` at `slides.N.content` and keeps the flat blocks. A damaged record (unknown form, kind or region key, bad box, too deep, too many nodes) rejects the slide tag as a whole (`invalid-document-provenance` at `slides.N`). Without the document tag, slide records still rebuild their content (a pasted slide keeps its groups).

### Ids of list items, bullets, timeline events and table rows (OPF 0.37)

PowerPoint has no field for them: a list line is a paragraph, a timeline event is a few shapes and a table row is a native row. In `full` mode the slide record stores them as `entryIds`, next to the block ids of the content topology:

```
entryIds = [[path, field, fingerprints, ids], ...]
  path          the payload relative to the slide: "" for the slide itself, else "blocks.1" or "blocks.0.blocks.2"
  field         "items" | "bullets" | "events" | "rows"
  fingerprints  one 8-digit hex hash per entry, in order: what the entry said when exported (no words are stored)
  ids           one per entry, in order: its id, or null
```

A deck with no entry id stores nothing and exports the bytes it always did; `references-only` provenance stores nothing either (an id is not a catalog reference), so an export with provenance off drops the ids.

Import restores an id only while the entry it belongs to is still recognizable, and only while the slide's native structure and content topology still match the export (a slide whose shapes moved, were added or removed restores no entry id, like its block ids). The stored fingerprints are aligned with the entries PowerPoint now shows: entries that still say what they said (a longest common subsequence) take their id; between two such anchors, as many entries as were exported as are now there are the same entries edited in place and take theirs by position. Entries added in PowerPoint come back without ids, the ids of removed entries are dropped, and ONE finding (`entry-ids-not-restored`, path `""`) says how many stored ids were not restored across the deck. A number, and text that is only a formatted number, count as one kind of cell, so a number format never changes which row a row is. An id already used elsewhere in the imported document (a duplicated slide copies the tag) is not restored a second time. A table that PowerPoint left unchanged returns whole from its data record (`authored`, stored with array rows); its row ids come back from `entryIds` like those of a list.

Older importers (measured with the released 0.36.0 importer on an export of a deck with ids on items, bullets, events and rows): it ignores `entryIds` (its slide-record validation has no allowlist for unknown top-level keys, and `entryIds` is not in the `supplement` section that throws on one) and restores everything else; the lists, bullets, timeline and table come back as authored, without ids, with no finding. The table needed one thing: the authored table in the table-data record (`OPF_DATA_V1`) is stored with ARRAY rows even where the document wrote `{ id, cells }`, because the 0.36.0 table schema has no row object and rejects the record as `invalid-data-provenance` (the table then falls back to styled native cells). Import puts the row objects back from `entryIds`. `test/fr-02-item-ids.mjs` pins both.

A native PowerPoint save test (the supervisor's pass) edits a saved export: change an item's text (the id stays), delete a row (one id lost, one finding), add a row (no id lost).

### Table color scale (OPF 0.37, FR-07)

A table with `colorScale` exports as a native, editable table: each shaded number cell has an sRGB fill (a theme color where the computed color is exactly one, such as the scale's own end) and a text color that reads on it; cells the scale does not shade are written as before. The scale is not stored inside the table the `OPF_DATA_V1` record keeps (a 0.36.0 importer validates that table and drops the record for a key it does not know). It is a top-level key of the record instead: `colorScale: { scale, evidence }`, where `scale` is the authored scale and `evidence` lists `[body row, column, fill hex, text hex]` for every cell it shaded. A dataset-backed table is stored without the scale in the same way.

Import restores `colorScale` while every recorded cell still has its recorded fill, and the shaded cells then carry no fill (or text color) of their own: the deck is the source and the next export computes the fills from the new colors. A cell refilled in PowerPoint, or a column the scale names that is gone, makes the table import its fills as plain cell fills (the native truth) with the diagnostic `table-color-scale-not-restored`. Fills a PowerPoint theme change leaves alone stay as exported; re-theme in OPF to recompute them.

Older importers (measured with the released 0.36.0 importer): it ignores the top-level `colorScale` key of the record and restores the authored table, with no scale and no cell fill; the deck is valid. The shaded cells' fills are in the file, so PowerPoint itself shows them.

### Embeds (OPF 0.37, FR-08)

PowerPoint has no live page, and OPF's engines never load `src`: an `embed` leaves as its static form, every part a click link to `src` (`a:hlinkClick`, one external hyperlink relationship per slide). With a `preview` it is one native picture named `OPF embed <path>` (`slides.0.embed`, `slides.2.blocks.1.embed`), the picture contained in the frame (a negative `a:srcRect` pads it) on a fill of the scheme's surface color, its description the embed's title (or the site name). Without one, or when the preview cannot be embedded (the export reports `unresolved-asset` and says it exports the card), it is the card: a rounded rectangle `OPF embed <path>`, an ellipse `... badge` and a right arrow turned 45 degrees `... arrow`, and the title (`... title line N`) and the site name (`... site line 0`) as text lines, written as one group `OPF embed <path> group` whose description is the title. The geometry is core's `embedCardLayout`, the preview's own: the block of badge, title and site name is centered in the panel and every text line is center-aligned in a box as wide as the panel's content area. A caption follows as for any captionable block and is tagged to the picture or the panel by name.

In `full` provenance the picture or the panel carries `OPF_EMBED_V1`:

```
OPF_EMBED_V1 = {v: 1, path, embed, written, preview?, evidence}
  path      the block's path, as in the object's name
  embed     the authored value without its preview: {src, title?, aspectRatio?}
  written   the title the object was written with (its description, or the card's heading)
  preview   the authored preview when it is a web address (I4); absent for a relative path, an asset: reference or a data URI
  evidence  {href: src, media?: the media key of the picture's bytes, text?: the card's title lines joined by "
"}
```

Import restores the embed (the string shorthand when it holds only an address) while its evidence holds: the object is still named for its path, its link still opens `src`, and its picture still has the exported bytes (or its card's title text is still the one written). The preview is the recorded web address, else the imported picture as a data URI (an `asset:` reference or a relative path does not come back, I4; the picture is the preview). The object's current description wins over `written` as the title when someone edited it. A replaced picture (Change Picture), a changed link, an edited card title or a renamed object imports as what is there (a picture, or shapes and linked text) and reports `embed-provenance-changed` with the reason. A file with no tag (provenance `references-only` or false, or one another app wrote) imports a picture as an image and the card as its shapes. The slide record's content topology stores an embed as an `image` leaf (and a slide's own embed as the root field `image`): the kind a 0.36.0 importer reads back from a picture, never an `embed` kind, which its record check would reject and drop the whole slide record for. Import reads an `embed` block into an `image` leaf.

Older importers (measured with the released 0.36.0 importer on exports of a slide with a preview, a card, an embed beside text with a caption and a row of cards): it skips the `OPF_EMBED_V1` tag it does not know (it is the only OPF tag on its object, so nothing is ambiguous), reads the topology (every kind is one it knows), and the deck is valid with no error. The picture comes back as an `image` with the title as its `alt` (an image has no link), and the card as text blocks (the title and the site name as runs that keep the link) and "PowerPoint shape: ..." text for the panel, the badge and the arrow; the findings are `grouped-text-reflow`, `caption-detached` (the caption becomes a text block) and `content-structure-changed`.

A native PowerPoint save test (the supervisor's pass): the picture and the card draw, each click opens `src` in a slide show, and after PowerPoint's own save each comes back as an `embed`.

### Translations and date names (OPF 0.37)

Nothing is stored. Content variables are resolved before the export, so each slide's text is in that slide's language (the translation its declared language selects, the date in that language's names) and a deck's header and footer variables are resolved for each slide; the document record keeps only the variables that remain after resolution (colors). Import returns each slide's resolved text as literals, as it does for any variable: a template's translations live in its OPF file, not in its PowerPoint export. The file carries no key for a translation, so nothing here depends on the importer's release. Checked in PowerPoint on 2026-11-25 with a German deck that has a French slide: after PowerPoint's own save, import returns each slide's text in that slide's language. A current date with month or weekday names in a language other than English is fixed text (`furniture-date-fixed`) unless PowerPoint has a date field that shows the same text in the language of that slide (see native-header-footer.md; PowerPoint's long forms per language are not in the field table yet, #1507).
### Bands and the bullet chart (OPF 0.37, FR-07)

A chart with `bands` exports one more chart group, written as ordinary series (workbook columns after the data, so Edit Data shows them) and rewritten as a stacked `c:barChart` (bar and column charts; gap width 0, overlap 100) or a stacked `c:areaChart` (line and area charts). The bands take the primary (visible) axis pair and every data group the secondary pair, deleted and fixed to the same `c:min`, `c:max` and orientation: PowerPoint draws chart types in a fixed order (area, bar, line, scatter) and, within a type, the primary group first, whatever the XML order, so this keeps the data in front of the bands (native check 2026-11-25). A labeled band's label is a data label of its series (`c:dLbl` on the point of the category composition chose, `c:showSerName`, a manual layout in edge mode at composition's box, the chart text size, the secondary text color where it reads at 4.5:1 on the band), and the band series have no legend entries; in composition's fallback (a label that does not fit) the band labels are the band group's legend entries, which PowerPoint lists first, as the preview does. The bands stack from 0: on an axis that starts at or above 0 the first band's value is its end and the rest their heights; below 0 a bar band is split at 0 (the parts below first, highest band first) and an area band list starts with an unfilled base series at the axis minimum. Each band series has its computed sRGB fill, no line, and an `opf:band` extension (`urn:openpresentation:chart-bands:v1`) with its band index, end, label, color and part; an unlabeled band's legend entry, and those of the helper parts, are deleted.

A bullet chart is a clustered horizontal `c:barChart` (gap width 200) of its measure on the secondary pair, its bands on the primary pair, and its target a `c:scatterChart` sharing the measure's pair (X its value axis, Y its reversed category axis, Y = the 1-based category position) with fixed Y error bars (both, a third of a row, no end caps, 2 reference pixels) in the text color and an `opf:target` extension; the target's legend entry (the last) is deleted. A third axis pair is rejected by PowerPoint, so the plot area keeps two. The plot area has the preview's plot as its inner manual layout.

Band labels beside the plot (FR-07d) are the same data labels, outside the plot area: the inner plot (`c:plotArea/c:layout`, layoutTarget inner) is narrower by the gutter or shorter by the row, each label is a manual layout in edge mode at composition's box, left-aligned in a gutter (right-aligned right to left) or centered (`algn="ctr"`) over a strip, in the secondary text color. PowerPoint keeps them where the file puts them (measured 2026-11-26: every label's left within 0.04 pt and top within 0.02 pt, the inner plot exact). A known difference: PowerPoint sizes a label box to the text in its own font, 0.1 to 4.6 pt narrower than OPF measured, anchored at the written top left, so a gutter label starts exactly where the preview's does and a label centered over a strip sits up to 2.2 pt off its center. The labels are generated: import restores the chart from its record and never returns a band label as content.

The chart's `OPF_DATA_V1` record holds the chart as authored: `bands` and `type: "bullet"` beside `data` and `mapping` (with `target`). Import restores them while the chart's cached data hashes as exported. After an edit in Edit Data the chart imports what PowerPoint holds, with `chart-data-provenance-changed`: the bands from the band series' current names and cached values (a band's color only from its extension), and a bullet's targets from the scatter's X cache, as a bullet chart whose target column follows its measure. The owned groups are set aside before the ordinary reader runs, and the data groups are pointed back at the visible axes. Nothing here is shaped for a 0.36.0 importer (owner, 2026-11-25: no backward compatibility is owed yet); such an importer sees the band series as extra columns.

### Surfaces (OPF 0.38, FR-14)

A block's, group's or layout region's `surface` is drawn behind its content as native shapes, as content-box cards are: a preset (`card`, `emphasis`) is one rounded rectangle named `OPF surface <path>`; a surface object is a shape (`OPF shape <path>.surface`: preset geometry, fill, line, effect), and with an `image` a `p:pic` (`OPF surface <path> picture`, cropped to the fit and focus) with its scrim as a separate `p:sp` above it (`OPF shape <path>.surface.scrim`). The text boxes on it stay ordinary editable shapes. Each surface shape carries one `OPF_SURFACE_V1` tag `{v: 1, path, role}` (role `card`, `emphasis`, `frame`, `scrim` or `picture`).

The surface value itself returns with the structure: a block's or group's `surface` is the topology node's `surf` (as authored, preset or object), a region's is in the layout record the slide embeds. Import consumes the tagged shapes as that drawing, not as content (no extra shape or image block), while the shape keeps the name the exporter gave its role and path and the tag is its only OPF tag; otherwise it imports as an ordinary shape with `invalid-surface-provenance`. A fill or frame edited in PowerPoint is not read back: the stored surface wins. An inline `data:` picture on a surface is stored as a reference to its media part and rebuilt from the current part on import. A file written before 0.38 stores `emph` (a block's `emphasis`) in its topology and `contentBox` in its composition hints: import writes `emph: true` as `surface: "emphasis"` and `emph: false` as `surface: "none"`, and renames `contentBox` with the same table as `opf fix`.

### Regular weight under a bold placeholder, and table headers (OPF 0.38)

A layout's Title placeholder is bold where the layout's sample text is (`b="1"` in every level of its list style), and the writer emits `b` only on a bold run. A run bound to such a placeholder that carries no weight of its own therefore writes `b="0"`, so a title the author set to `bold: false` (a whole title or some of its runs) is regular in PowerPoint as in the preview; the eyebrow, subtitle and other text boxes inherit no bold and say nothing. A table header cell whose style says `bold: false` is drawn regular in the preview and written `b="0"` on its runs (the header row keeps `firstRow="1"`), where it was drawn and written bold. Import reads `b="0"` back as `bold: false` only where it differs from what the text inherits: a title or header with no such run adds nothing, and the importer never marks every imported run.

### Hard line breaks inside list items (RR-09)

A list exports one native shape per line of every entry, named `OPF list <path> line N` (the entry's text lines, the first bulleted, then its description lines, numbered in that order; a blank line is a shape with no text). Import joins an entry's continuation lines without a separator and tells description lines from text lines by size, so a newline inside an item used to vanish and a blank line became an empty description. `OPF_SLIDE_V1.lists` = `[[path, [[line, gap], ...]], ...]` stores, per list path, the whitespace each hard break deleted keyed by the number of the line that follows it (a gap is whitespace or `[whitespace, keep]` as in `wrap`; soft wraps store nothing, and no word is stored). Import reads it before the shapes are merged into lists, while the slide's arrangement is unchanged (the structure hash), and joins the continuation line (a text line or a description line) with the recorded whitespace. A blank line's empty shape is skipped, so it never becomes a description (also without a record). A recorded line that is no longer a continuation reports `list-line-break-changed` at `slides.N`; a slide whose arrangement changed applies none. When the export cannot account for an item's characters exactly (leading or trailing whitespace outside the lines, changed characters), it reports `document-provenance-omitted` at the list path and import joins that list's lines as before. Plain PPTX has no record: it cannot tell a wrap from a break, so continuation lines still join without a separator. A damaged record (bad path, prototype key, non-whitespace or empty gap, unordered or out-of-range lines, more than 256 lists or 20000 breaks) rejects the slide tag (`invalid-document-provenance`).

### Import details (RR-08)

- **`author`.** `docProps/core.xml` `dc:creator` holds several authors joined by `; `. Import splits a creator on exactly that separator when every part is a non-empty name without outer whitespace (so the array joins back to the identical text) and never cuts a single name, a trailing `;` or a `;` without a space. In `full` mode `OPF_DOCUMENT_V1` also stores the authored `author` (`supplement.metadata.author`, ignored by older importers) when it is an array, a string that would read as a list or the literal default `OpenPresentation`, and the stored form returns while the PowerPoint field still equals it (an edited field wins with `metadata-reference-changed` at `author`). The exporter writes `OpenPresentation` when no author was authored; with the document tag present that default is not imported as an author. A plain PPTX whose creator is `OpenPresentation` keeps it (nothing says it was a default).
- **Run colors.** A `TextRun.color` that names a ColorRef (`var:brand`, a color-scheme slot such as `accent2`, a role such as `primary`) is written as the resolved color (or the theme slot that holds it, FF-24), so import used to return only hex. `OPF_SLIDE_V1.colors` = `{n, at: [[slot, name], ...]}` stores the names (no words): the slots are the text runs of the slide's content in a fixed order (text runs, then list item and description runs; regions by name, else blocks and groups in order, else the root payload) and `n` is how many the authored slide had. When the content structure was restored and the imported slide has exactly `n` runs, each stored name returns for its slot while it still resolves, in the imported document's own color resolution (its variables and color scheme, with slide overrides), to the run's current color; a color edited in PowerPoint keeps its edited value. A count mismatch reports `color-reference-changed` at `slides.N` and keeps the resolved colors. A slide with no OPF record (plain PPTX) maps a run painted with a bare `a:schemeClr` (no color transform) back to its slot (`accent2`, `dark1`, `light1`, `hyperlink`, ...), again only where the document's color scheme holds that exact color; variables and roles cannot be recovered there. Table cells and quote, metric, code and timeline text have no record: their cell and run colors come back as hex (a bare scheme color in a plain deck is mapped). A link run with no color of its own is written in `a:schemeClr hlink` (FA-05; the preview draws it in the scheme `hyperlink` color too), and a link whose color is the bare `hlink` slot imports as a link with no color. A link run that sets a color keeps it, with `hlinkClr=tx` so PowerPoint draws that color.
- **Slide links (FR-03).** A `slide:<id>` link on a text run, a shape block, an overlay shape or a table cell is PowerPoint's own slide jump: `a:hlinkClick` with `action="ppaction://hlinksldjump"` and a relationship (type `slide`, target `slideN.xml`, N the slide's position in the file; the export writes every slide, a hidden one too) to the target slide part. Import returns `slide:<id>`: the id the target slide's `OPF_SLIDE_V1` record stores, else `slide-<number>`, given only to the slides a jump names (a deck PowerPoint wrote). A jump with another action, or one to a part that is not a slide of the file, is dropped with `unsupported-body-link`. `as: "images"` writes pictures and no links. Checked by `test/fr-03-slide-links.mjs`. Older importers: a 0.36.0 importer does not know slide jumps. It drops each one with a finding (`unsupported-body-link`, `unsupported-table-link`, `shape-property-dropped` for a shape), a table whose cell holds a slide link falls back to its native cells (`invalid-data-provenance`), and the deck it returns is valid (measured with the released 0.36.0 packages on 2026-11-25).
- **Shape text sizes (E3).** Every run of a shape block or an overlay shape is written at the size the preview draws it: a size written on the run as written (under the 12 pt floor too), shrunk in proportion only when the drawn lines do not fit the shape (`opf/text-overflow` says so), and text without a written size at the size composition fitted. Table cells write their fragments' sizes as before, which now keep a written size. Import is unchanged: shape text comes back with its emphasis, links and colors and without run sizes (they are the composition's), so a written shape size does not return from the file. Checked by `test/e3-shape-text-size.mjs`.
- **List item descriptions** come back as the item's `description` (the small continuation lines of an `OPF list` shape group), in every container and in plain PPTX; checked by `test/import-details.mjs`.

### Native sections (spec-gap P1)

Slide `section` labels are PowerPoint's own sections. Export writes `p14:sectionLst` into `ppt/presentation.xml` (`p:extLst/p:ext uri="{521415D9-36F7-43E2-AB2F-B90AF26B5E84}"`, the last child of `p:presentation`, after the `p:custDataLst` the document tag adds before `p:defaultTextStyle`) whenever any slide has a non-blank `section`, whatever the `provenance` option. Each maximal run of consecutive slides with the same label is one `p14:section` listing its `p:sldId` ids; runs of slides without a label become a section named `Default Section`, PowerPoint's own default name (vetoable), so every slide is covered. Section ids are deterministic GUIDs (cyrb53 of the run index and name, formatted as a version-4 GUID). Decks without sections write no list and their presentation part is unchanged. A label is an XML attribute value: a character XML cannot carry (C0 controls other than tab/LF/CR, lone surrogates, U+FFFE/U+FFFF) fails the export with `invalid-text` at `slides.N.section`, exactly as a text run would; tab, LF and CR are written as spaces, since every XML reader normalizes them in an attribute, and labels are compared the same way on import, so a re-saved list never disagrees with the authored label (which returns from the stored tag).

Import reads the list: a slide in a section named exactly `Default Section` has no `section`, any other name is the slide's `section` (so an authored section literally named `Default Section` does not return, vetoable). The list is native data and wins over the stored `OPF_SLIDE_V1.section`; the one exception is that the stored label stands while the list still names it (tab, LF and CR come back from the list as spaces). A footer or header `{{slide.section}}` is only the token (FA-31): no furniture text names the section, so `section-reference-changed` is no longer reported. Without a list the stored value is the fallback. A malformed list counts as none. Native PowerPoint confirmation (sections pane names and membership, save/reopen keeping the list) is a separate gate: `scratchpad/spec-gaps-native/sections.pptx`.

### Per-field fallback

Restores are applied as independent groups, one per OPF field. The deck background group also removes background copies observed on unchanged inheriting slides. When the combined result does not validate, each group is tried on its own. Only a group that makes the document invalid is left out, with `invalid-document-provenance` at its path; all other restores still apply. A record that cannot be decoded, has an unknown version or names an unknown field is rejected as a whole and reported at `''` or `slides.N`.

## Decks written by a newer OPF (FR-04, data sources)

OPF 0.37 writes where a dataset came from in its own keys (`datasource`, `query`, `retrieved`, `version`, `sha256`, `generator`; core `docs/data-sources.md`). They travel inside the `OPF_DATASETS_V1` dataset record and the `OPF_DATA_V1` record of a chart with inline data. The root `datasources` map is a new tag, `OPF_DATASOURCES_V1`, beside `OPF_DATASETS_V1`.

What an importer of 0.36.0 and earlier does with such a file (read from `v0.36.0`: `readDatasetsTag`, `restoreChartData`, `restoreTableData`): answer (c), the record is rejected and the import falls back to the native values; it never restores the unknown keys, so the deck it returns is valid for 0.36.

- `OPF_DATASETS_V1`: it checks the map with its own core (`checkFormat`), whose `Dataset` is a closed object (title, description, columns, rows, source). One dataset with a new key makes the whole map invalid: `invalid-data-provenance` at `datasets`, and no dataset is restored, including those without new keys.
- A chart or table that referenced a dataset then imports the values it shows (`chart-dataset-unavailable`, `table-dataset-unavailable`): the native chart's own data, with the number formats core maps back from the native codes. The dataset reference is lost.
- A chart with inline data and a new key: the chart-data record does not validate there, so `invalid-data-provenance` and the chart imports the values it shows (its mapping and DataColumn names from the record are lost with it).
- `OPF_DATASOURCES_V1` is not read; it is ignored without a diagnostic.
- A deck without data sources and without the new keys writes the same bytes as before and a 0.36 importer restores it as before.

An importer of 0.37 reads all of it; `datasources` is read first, so a dataset that names a data source by id validates. The test `packages/pptx/test/fr-04-data-sources.mjs` pins where the keys are written.

## Typed dataset columns (FR-05)

OPF 0.37 lets a dataset column and an inline chart data column declare `type`, `role` and `unit` (core `docs/chart-table-data.md`, "Typed columns"). The keys stay inline in the column objects of the `OPF_DATASETS_V1` record and of a chart's `OPF_DATA_V1` record; there is no tag of their own. Nothing drawn changes: a deck with and without the keys writes the same slide and chart parts. They come back after a save and re-import with the rest of those records (the records are restored while the native evidence is unchanged, and a plain PowerPoint save keeps them).

A deck written with them is a 0.37 deck. An importer of 0.36.0 and earlier checks both records with its own closed `DataColumn`, so a record with a declared column does not validate there and is dropped whole (`invalid-data-provenance`): no dataset of that file is restored and the charts and tables import the values they show. The owner decided on 2026-11-25 that released importers need no compatibility work, so this was not shaped around and the 0.36.0 importer was not run on the file. `packages/pptx/test/fr-05-typed-columns.mjs` pins where the keys are written and that a deck without them writes only keys a 0.36 importer accepts.
## Metrics computed from data (FR-06)

A metric with `data` (a link to a dataset of the deck), `better` or `format` draws the same native shapes as a typed metric, carrying the computed text. Its `OPF_METRIC_V1` tag holds the metric **as drawn** as `value`: a plain 0.36 metric whose `value`, `delta`, `trend` and `sentiment` are what the slide shows (a computed number written with a column or metric number format is the text it shows, `"$4.4M"`). The 0.37 part is a separate top-level key of the tag, `link`:

```json
{ "v": 1, "group": "1", "role": "anchor", "value": { "label": "EMEA ARR", "value": "$4.4M", "delta": "+$0.2M", "trend": "up" },
  "link": { "data": { "dataset": "arr", "field": "ARR", "aggregate": "last", "delta": { "compare": "previous" } }, "derived": ["value", "delta", "trend"], "numbers": { "value": 4.4, "delta": 0.2 } }, "parts": [] }
```

`link` holds `data`, `better` and `format` as written, `derived` (the keys of the drawn metric that were computed, not typed: `value`, `delta`, `trend`, `sentiment`) and `numbers` (the numbers behind the text of the drawn `value` and `delta`). It is written with full provenance only (the datasets it links to are stored then too); with another mode the metric is exported as drawn and the export reports `metric-link-omitted`. A metric with none of the three keys has no `link` and exports byte for byte as before.

**Import (0.37).** While the native text of the value and the change is unchanged, import restores `data`, `better` and `format`, sets `value` and `delta` to the last computed numbers (`numbers`), and leaves out a `trend` or `sentiment` that `derived` lists, so it derives again. A value or change edited in PowerPoint is the author's: the edited text is imported as the written value or change, `data` is not restored, the arrow and color that were drawn stay as written, and the diagnostic is `metric-data-dropped`, which names what was edited ("The metric's value was edited in PowerPoint, so its data link was not restored."; likewise "change", or "value and change"). The number behind a text is used only while what wrote the text is back too. A `link` that is not of this shape, or that makes the metric invalid, is ignored: the metric is imported as drawn, with `invalid-metric-provenance`.

**Older importers.** The tag keeps the metric as drawn in `value` and the 0.37 part in `link`, so an importer that reads only the manifest's named keys (`v`, `group`, `role`, `part`, `line`, `value`, `parts`, as `importMetricGroups` and `validateManifest` of 0.36.0 do) never sees `link` and reads each metric as the plain one the slide shows. On 2026-11-25 (a builder run) the released `@openpresentation/opf-pptx@0.36.0`, with the 0.36.0 core, imported the FR-06 test deck as a valid deck with no finding and the same numbers on every slide. OPF does not keep records readable by older importers as a rule; this shape follows the design note and is kept because it was built and tested. `packages/pptx/test/fr-06-metric-data.mjs` pins the manifest's top-level keys, the keys of `value` and the 0.37 behavior above.

## Gauges (FR-07, part 3)

A metric with `gauge` draws its gauge as native, editable parts of the metric's group, each named `OPF metric <group> <part>` and tagged `OPF_METRIC_V1` with role `mark` and its part name (generated decoration, as the trend arrow is): `gauge band 1` to `gauge band 6`, `gauge track` (the arc where no band is, or the whole arc), `gauge value` (preset `blockArc` each, the square frame around the arc's circle, adj1 and adj2 the start and end angles in 60000ths of a degree clockwise from east, adj3 the thickness in 100000ths of the frame, a literal fill that the RR-96 pass writes as a theme color where it is one, no outline), `gauge target` (a `line` shape from the track's inner to its outer edge, 1.5 pt, the text color) and `gauge min` and `gauge max` (text boxes). The arcs come first in z order, so the text boxes are in front of them; the arcs draw nothing in the lower half of their frames. The structure is flat: no nested group. Selecting the text boxes under the arcs' frames by hand in PowerPoint was not tested (the 2026-11-26 native pass reads PowerPoint over COM without driving its window). The metric's text boxes carry the sizes composition chose from the arc (the value at up to 0.42 of the arc's outer radius in its bowl, the other fields by the metric's proportions); a second native pass on 2026-11-26 read every part's frame and every text box's size within 0.005 pt of the export.

The metric's manifest keeps the metric as authored, `gauge` inside `value` (the record of a metric with a gauge is not readable by a 0.36 importer, which no longer matters), and a top-level `gauge` key with the evidence of the parts: `arcs`, one `[part, preset, adj1, adj2, fill]` per arc, and `target`, the line's two end points in EMU. A metric has any number of marks; import tells them apart by part name (the trend arrow has none) and refuses a part named twice.

**Import.** The gauge is restored while every recorded arc is in the group with its preset, its angles (compared modulo a full turn: PowerPoint reports 270 degrees as -90) and its fill (read through the slide's theme), and the target has its end points (either way round, within 2 EMU). When an arc was edited, recolored, moved out of the group or deleted, the metric is restored without `gauge`, the diagnostic is `metric-gauge-not-restored`, and the remaining arcs and the target import as ordinary shapes of the slide; the end labels import as text. PowerPoint's own saves of the five native-check files (2026-11-26) import with every gauge back. `packages/pptx/test/fr-07-gauge.mjs` pins the parts, the manifest and the import; `fr-07-gauge-unchanged.mjs` pins that a metric without a gauge exports the bytes it did before.

## Chart colors (OPF 0.38, FR-20)

**Export.** Authored `chart.colors` and `highlight.color` are written as the preview draws them: as written by default, the 3:1 shade with `colorContrast: "adjust"`, computed against the background the preview uses (a gradient's blended color, not its first stop). `highlight.mutedColor` is the fill of the marks that are not highlighted. `colorBy: "category"` writes `c:varyColors val="1"` and a `c:dPt` per bar; a funnel with two or more `colors` entries writes a `cx:dataPt` per colored bar. A color with alpha (`#FFFFFF00`) keeps it as `<a:alpha>` on the series (or point) fill and line. A combo chart writes its composed value-axis scale (`c:min`, `c:max`, `c:majorUnit` on each `c:valAx`), as the other category charts already did. A number format's quoted text is an Excel quoted run (`$#,##0"m"`), and a line break in a category name is kept in the category text.

**Import.** A highlight returns whole (its colors included) from its record. Without a record, a one-series column or bar group with `c:varyColors` and point fills imports as `colorBy: "category"` with the point fills as `colors` (`#RRGGBB`, `#RRGGBBAA` for a fill with `<a:alpha>`, a bare theme color as its slot name); a softened theme color (LH-105) is no entry, so such a chart imports `colorBy` alone. Other series colors are not read back here: the general chart color import is the importer batch's (`codex/importer-roundtrip-1`, not merged when FR-20 was built). Excel literals in a format code (`"m"`, `\k`) import as the same NumberFormat literals.

## Untrusted input

Tags can be written by anyone who can edit the file. The hash is a change detector, not a signature. Tag values are size-limited and decoded as JSON. Only known fields are accepted, media references must name an existing `ppt/media/` part, and every restored field must pass core's `format` check (`validate(value, { only: ['format'] })`). Nothing in a tag is executed or fetched. A package whose tags were all stripped imports as an ordinary foreign deck without a diagnostic. When only `OPF_DOCUMENT_V1` is missing or unreadable, the slide tags still restore their layout intent (below).

## Layout intent (FF-29)

Layout intent is part of each slide's `OPF_SLIDE_V1` record, not a separate tag: the slide's `layout` reference, `type`, `composition` and composition hints (`design.titleAlignment`, `align`, `surface`, `imageFit`, `listBullet`), plus `layoutRecord`. `layoutRecord` is `{group, id, source?, record}`, the record the document embeds for that reference with the group it resolved in, stored with the slide as well as in the document's `catalogs`. A layout that resolves only in a registered host catalog carries no record. Geometry, text and images are never stored; composition re-derives placement from the restored intent, and native shapes supply every word and payload. The hints stored are the authored deck and slide values only. A layout record's own `design` is the lowest-precedence default of the same merge (slide, deck, layout), applied by composition in the preview and the export alike, so export never copies it into the deck or the slide and re-import restores nothing the document did not author. The package writes no per-record slide layouts: PowerPoint's layout and master parts hold the native footer placeholders only, and every paragraph's alignment comes from the composed item.

Neither mode stores the asset registry entries a layout record references; as before FF-29, catalog records never pull assets into the tags.

Import restores the intent while the slide's arrangement is unchanged (see the table above). Each layout reference resolves to exactly one record, in the order core resolves references (embedded records before registered ones); nothing is bundled:

1. the record the stored document catalogs embed (`OPF_DOCUMENT_V1`, FF-32);
2. a slide's own `layoutRecord`, embedded under its group (declared with its source when the document lacks the group). When the reference also resolves in a catalog registered with `fromPptx(bytes, {catalogs})`, a slide's record is used only when every restored slide with that reference carries the same one, so it never changes the layout of another slide;
3. a record of the catalogs registered with `fromPptx` (the imported document then references it without embedding it).

- A slide whose own `layoutRecord` disagrees with the chosen record keeps its content and composition hints without the layout reference and reports `layout-reference-changed` at `slides.N.layout`. Examples: a slide pasted from another deck whose `gallery-hero` record differs, or a pasted slide whose record overrides a registered id such as `title-subtitle` that the host's own slides use. The override is never added to the document.
- A pasted slide whose embedded-only reference the host lacks brings its own `layoutRecord`, which is added under its group (`catalogs.custom.layouts`, or `catalogs.acme` with its `source` for `acme:hero`). A record whose group the document declares with another source (or `"default": false`) is not added (`invalid-document-provenance` at `slides.N.layoutRecord`).
- A layout reference that resolves to no record (for example a deck exported before FF-29, whose slides carry no `layoutRecord`, after its document tag was stripped, or a registered-catalog layout imported without that catalog) is not restored, and `unresolved-reference` names the layout at `slides.N.layout`. The imported document therefore always renders.
- Without `OPF_DOCUMENT_V1`, or when it is unreadable (`invalid-document-provenance` at `''`), slide records still restore layout intent under these rules. Deck references, deck composition defaults, metadata, slide ids and beats need the document record and are not restored.
- A `layoutRecord` whose `id` or `group` does not match the slide's `layout` reference (its prefix, or `custom`/`default` for a bare id) is ignored and reported as `invalid-document-provenance` at `slides.N.layoutRecord`; a malformed one rejects the slide record (`slides.N`).
- Embedded layout records from both document and slide tags must also validate against the core layouts catalog schema after resolving packaged media. Invalid records are omitted with `invalid-document-provenance` at `catalogs.<group>.layouts.<id>` or `slides.N.layoutRecord`. A valid other copy can still supply the layout; otherwise an embedded-only reference is omitted with `unresolved-reference`. Native content and unrelated composition hints remain available.

Importers from before FF-29 ignore the `layoutRecord` field, as `OPF_SLIDE_V1` readers ignore unknown top-level fields.

## Bar chart plot areas (opf#1492)

A bar or column chart with a manual plot area is written with `layoutTarget inner` at the plot the preview draws, because Keynote reads a manual box as the inner plot whatever its target says. A 100% stacked horizontal bar chart is the one exception on one edge: when it is the only chart on its slide and no shape is attached to one of its points, its right edge is pulled in by what the "100%" axis label lacks (PowerPoint otherwise moves the whole plot about 2.3 px left to keep that label inside the frame, measured 2026-11-25), so the written box is about 2 px narrower than the preview's plot and starts on the same axis line. The plot is not part of the stored provenance; import reads the chart as before.

## Wrapped lines without their trailing whitespace (opf#1493)

Each wrapped line of a text block, a heading or a caption is its own native text box. A left-to-right line (no right-to-left character in it, in a left-to-right deck) is written without the whitespace that hangs at its soft wrap, in the box core laid it out in: PowerPoint counts a trailing space when it aligns a paragraph and Keynote does not, so a line that kept its space ended or centered a space off in one of them. The whitespace belongs to the line break, so the tag of such a line (`OPF_TEXT_V1`, `OPF_HEADING_V1`, `OPF_CAPTION_V1`, `OPF_FOOTNOTES_V1`) records it as its soft boundary's `separator` (`boundary: "soft"`, `separator: " "`), and import joins the lines with it: the paragraph comes back exactly as authored, a run that crossed the wrap is one run again, and a wrap after a hyphen or a no-break space (no separator) adds nothing. A soft boundary's separator may be inline whitespace only; a hard boundary's is still a line ending. Right-to-left lines, lines with any right-to-left character, the lines of a right-to-left deck, list lines, timelines, quotes, image callouts, furniture and the captions of media placeholders keep their whitespace in the run and their shifted box as before (their separator stays empty), and tags written before this change import as they did. An importer from before this change (0.36.0 and earlier) rejects a soft boundary with a separator as invalid provenance and keeps the lines as separate ordinary text.

## Media caption boundaries (FF-29)

Media import uses current native caption characters and the current frame hyperlink. A soft wrap adds no character. Full caption tags retain validated CR/LF/CRLF separators and emitted-line fingerprints; exact current text must also agree with the stored authored caption before the original video value is restored. Older full tags with an explicit soft/end boundary and no separator safely imply an empty separator; older hard boundaries remain conservative because their CR/LF spelling is unavailable. Edited captions and missing or invalid boundary evidence leave current native lines as separate ordinary text with `invalid-media-provenance`, following ordinary-import item ordering. That fallback does not reconstruct the original cross-shape source CRLF spelling.

References-only tags carry structural boundaries without authored separator bytes or fingerprints; hard breaks become semantic LF. Provenance-off writes no media tags. Neither limited mode promises original CRLF spelling. A cleared current caption cannot safely become a video with an empty title because the renderer displays the source for that authored value; import instead keeps the current URL as linked text and the cleared caption as empty text, with a diagnostic. Native formatting, geometry and general native-shape reading order are not reconstructed as authored OPF by these rules. Fallback caption shapes remain separate so unrelated or repositioned native items can retain their ordinary-import ordering; re-export can reflow them.

## Contract for layout-structure recovery (FF-29)

`restoreDocumentProvenance()` in `src/document-provenance.js` reads the tags without modifying the document, with or without `OPF_DOCUMENT_V1`. `fromPptx` keeps its per-slide result as `slideProvenance`:

```js
slideProvenance[i] = {
  layout,         // stored layout reference (`id` or `name:id`) or undefined
  structure,      // 'match' | 'changed' | 'untagged'
  record,         // validated OPF_SLIDE_V1 value without native evidence:
                  // {v, slide, id?, beat?, layout?, type?, composition?, design?, layoutRecord?, omitted?}
  catalogRecord   // the embedded layout record for `layout`, if any: the document's, else a slide's layoutRecord.record
                  // (none when the layout resolves only in a registered catalog)
};
```

With `structure: 'match'`, the layout id, composition and slide hints are already restored. With `'changed'`, they are reported and not restored, and layout-structure recovery may re-validate `layout`/`catalogRecord` against the observed arrangement. Layout intent needs no separate slide tag. New fields belong in `OPF_SLIDE_V1`, whose reader ignores unknown top-level fields, so they are added there rather than as a second `p:tags` in `custDataLst`, which the schema forbids.

## Block size (FR-21)

An image or shape block's `size` (core `docs/shapes.md`, "Sizing a block") exports its geometry only: the native picture or shape is written at core's sized frame, centered across the block's cell and at its region's anchor down it (the top by default), and nothing else in PowerPoint knows the size. It reads back where the provenance identifies the block:

- A picture: `size` is one of the image block's own fields (`IMAGE_TREATMENT_KEYS` in `src/image-provenance.js`), stored in its `OPF_IMAGE_V1` tag (and in `OPF_IMAGE_PLACEHOLDER_V1` for an unavailable picture) and restored while the picture keeps the geometry, blip fill and effects it was exported with. A moved or resized picture reads back as drawn, without a size.
- A shape block: the slide's content record stores `size` on the shape leaf, restored onto the shape block that the leaf's box matches while the slide's arrangement is unchanged (the structure hash above). The native shape keeps the preset's proportions, so import adds no `aspectRatio`.

An importer of 0.37 and earlier ignores both: its image tag reader picks only the fields it knows, and its content record reader does not read a leaf's `size`, so the block reads back without the key and, composed again, fills its cell. `packages/pptx/test/fr-21-block-size.mjs` pins the export geometry and the round trip.

## Follow-ups

- Keys that FF-24 theme recovery infers but the source never stated stay absent in a `'full'` round trip while the theme is unchanged (RR-59, above); a `'references-only'` or untagged package still gains them (a theme-only deck gains `design.colorScheme`).
- FF-24's `theme-unverified` diagnostic is suppressed when the stored `design.theme` is restored, because the two would contradict each other.
- An image block's own fields (`fit`, `focus`, treatments, `placement`) are not stored in the document tag; they and `design.watermark` are recovered from their own tagged native pictures (`OPF_IMAGE_V1`, `OPF_IMAGE_OVERLAY_V1`, `OPF_WATERMARK_V1`) while those are unchanged. An image block whose source was not embedded (the "Image unavailable" placeholder group, opf-pptx#221) is recovered in `full` mode from the `OPF_IMAGE_PLACEHOLDER_V1` tag on its panel, which stores the authored image value (its source and alt text, or an asset reference) and the block's own fields: the source was never embedded, so no picture can supply it. A diagram block or root `diagram` is recovered in `full` mode from the `OPF_DIAGRAM_V1` tag on its native SVG picture (or on its unavailable-diagram placeholder), which stores the authored diagram value, since the picture holds only the drawing; the picture must keep the geometry, blip fill and SVG bytes it was exported with, and its current description is the alt text. An edited or replaced picture, or an export without the tag, imports as an SVG image block. An image background is a design reference here (`design.background`, gated by the slide's native background); its alt-text picture and its overlay are tagged too, so an export with `provenance: false` still recovers it. `design.logo` and `extensions` are stored since spec-gap P1. The drawn cover logo is a tagged native picture (`OPF_LOGO_V1`): it is consumed on import, the organization's `logo` returns from the document record, and the picture's own image is the fallback only when nothing restored an organization logo. A header or footer image written as a logo reference (`var:organization.logo.icon`, RR-71) is an ordinary furniture picture; the furniture manifest lists its reference and the content key of the embedded bytes under `images`, outside `parts` and `definitions`, which released importers validate strictly. The reference returns only while the picture still embeds those bytes and the stored organization has a logo for it.
- A native PowerPoint save/reopen of a tagged deck, and Document Inspector behavior, are separate Office gates.

## Scope

`npm test` runs `test/document-provenance.mjs`, which covers:

- package shape, full round trip and re-export, and benign editor rewrites;
- theme color, font, size, arrangement and background edits;
- duplicated slides; stripped, damaged and invalid tags; per-field fallback;
- shared furniture tag lists;
- asset-backed backgrounds through media references, inline data sources, unresolved media and assets;
- size limits and omitted-field records, provenance modes, and the per-slide contract.

`test/content-topology.mjs` covers the content topology (nested groups, every region family, block ids and extensions, group composition, root payloads with slide type, side-by-side lists, edited geometry, box mismatches, damaged records, duplicated and pasted slides, modes) and `test/sections.mjs` the native section list (runs, Default Section, deterministic ids, schema order with the customer data, import from the list with and without tags, renamed and moved slides, the stored fallback, footer `{{slide.section}}` agreement, renames in PowerPoint's sections pane). `test/export-corpus.mjs` and `npm run test:determinism` stay green; the corpus diff of this change touches tag parts, `presentation.xml` (sections, and the customer data of decks that previously stated nothing) and the customer-data lines of slides that previously carried no tag.

`test/background-fills.mjs` checks that every FF-25 background returns authored, or observed when it is not stored. These are XML-level checks.

## Text alignment (FR-17)

`align` on a shape block or an overlay shape is written as `algn` on the shape's paragraphs (`l`, `ctr`, `r`; with `rtl="1"` on right-to-left paragraphs, where start is the right edge) and read back from them: the shape's own alignment becomes `align` (nothing is written back for the default, center), and a paragraph whose alignment differs from it comes back as a run `align` on that paragraph's first run. `align` on a text or metric block is written on its per-line text boxes. `align` on a group or on a text, quote or metric block is restored from the slide's stored record (`content`, field `al`); a file without the record returns none. A native body (`--body-text native`) writes one alignment for the whole body.
