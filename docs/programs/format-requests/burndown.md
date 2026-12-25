# Format requests: burndown

Goal and boundary: [README.md](README.md). Decisions: [decisions.md](decisions.md). Status values: `todo`, `in-progress`, `done`,
`partial`, `descoped`. Whoever changes an item's state edits its row and appends a line to its progress log in the same pull request.
Every item also meets the definition of done in the README; the acceptance column lists what is particular to the item.

| ID | Item | Acceptance | Status |
| --- | --- | --- | --- |
| FR-01 | CR 7: an `id` on the document | [Below](#fr-01-the-document-id-cr-7) | done |
| FR-02 | CR 6: ids on list items, bullets, timeline events and table rows | [Below](#fr-02-ids-inside-a-deck-cr-6) | done |
| FR-03 | opf#1297: links to a slide of the same deck, `slide:<id>` | [Below](#fr-03-links-to-a-slide-opf1297) | done |
| FR-04 | CR 1 with CR 3: data sources and a flat dataset | [Below](#fr-04-data-sources-and-a-flat-dataset-cr-1-with-cr-3) | done |
| FR-05 | CR 2: typed dataset columns | [Below](#fr-05-typed-columns-cr-2) | done |
| FR-06 | CR 4: a metric computed from data, with its change | [Below](#fr-06-a-metric-computed-from-data-cr-4) | done |
| FR-07 | CR 5: table color scale, bands with the bullet chart, and the gauge | [Below](#fr-07-table-color-scale-bands-with-the-bullet-chart-and-the-gauge-cr-5) | done |
| FR-08 | CR 11: embed | [Below](#fr-08-embed-cr-11) | done |
| FR-09 | CR 14: limits on a variable's value | [Below](#fr-09-limits-on-a-variables-value-cr-14) | done |
| FR-10 | CR 15: translations and localized date names | [Below](#fr-10-translations-and-localized-date-names-cr-15) | done |
| FR-11 | What a validator says about a key it does not know | [Below](#fr-11-what-a-validator-says-about-a-key-it-does-not-know) | done |
| FR-12 | F4: Markers and icon chips; icons on shapes; numbering per level | [Below](#fr-12-markers-and-icon-chips-f4) | done (#1626; the eyebrow chip is `design.tag.chip` in #1690) |
| FR-13 | F5: Typography keys (letter spacing, caps, weight, line and paragraph spacing) and the eyebrow style `design.tag` | [Below](#fr-13-typography-keys-and-the-eyebrow-style-f5) | done (keys and `design.tag` #1690; `type`, `titleSlide`, `lineHeight`, header and footer text styles and the native body settings in #1803) |
| FR-14 | F1: A surface on any block, group or layout region; renames `emphasis` and `design.contentBox` to `surface` | [Below](#fr-14-a-surface-on-any-block-group-or-region-f1) | done (`surface` #1622; `design.card` #1800; row alignment #1803; one card per group, a card in a variant, the label and padding fixes #1802). Follow-up #1781 in review |
| FR-15 | F11: One `anchor: { x, y }` for placement (compositions, blocks, shapes, layout records), `verticalAlign` for text in shapes, overlays and cells, `composition.distribute: between`, `composition.tracks: shared`; spans and stagger in phase 2 | [Below](#fr-15-block-anchor-alignment-and-distribution-f11) | done (`anchor`, `verticalAlign` and `opf fix` #1693; a lone written anchor and the placement fixes #1803; the placement guide with its pictures #1770) |
| FR-16 | F19: Heading placement: per-side `composition.padding`, `composition.headingGap`, a mark in the heading group | [Below](#fr-16-heading-placement-f19) | done (#1611) |
| FR-17 | F2: Horizontal text alignment on blocks, shape blocks and overlays | [Below](#fr-17-horizontal-text-alignment-f2) | done (#1601) |
| FR-18 | F6: Rules under the heading and between blocks (`HeadingRegion.rule` boolean becomes an enum or object, `design.titleRule`, `rule` on a block). Breaking | [Below](#fr-18-rules-under-the-heading-and-between-blocks-f6) | done (block rule #1617; title rule in #1690) |
| FR-19 | F3: Display titles keep their asked size (a behavior change of `Slide.title` fitting; `design.titleSize`) | [Below](#fr-19-display-titles-keep-their-asked-size-f3) | done (title keys #1690; `titleSlide` rename, layout `type`, key cleanup A and B #1803) |
| FR-20 | F8: Chart colors: author colors drawn as written by default, `colorBy`, highlight colors, export equals preview. A default change | [Below](#fr-20-chart-colors-as-written-f8) | done (chart colors as written #1627; contrast fixes, info severity and gradient and picture checks #1800) |
| FR-21 | F25: A size on picture and shape blocks in a composed slide | [Below](#fr-21-a-size-on-picture-and-shape-blocks-f25) | done (#1613; sized-block anchor follow-up #1803) |
| FR-22 | F9: Chart axes, gridlines, data labels and chart title. Phase 2 (0.39.0) | [Below](#fr-22-chart-axes-gridlines-data-labels-and-chart-title-f9) | todo |
| FR-23 | F7: Metric value color, label place, ring and bar gauges. Phase 2 (0.39.0) | [Below](#fr-23-metric-value-color-label-place-and-gauges-f7) | todo |
| FR-24 | F10: Pictures on the overlay layer and per-side picture inset (breaking: `inset` boolean to number or object). Phase 2 (0.39.0) | [Below](#fr-24-pictures-on-the-overlay-layer-and-per-side-inset-f10) | in progress (0.38.2: pictures on the overlay; 0.39.0: per-side inset) |
| FR-25 | F13: Tables: table style, column widths, row height, icon cells, featured column. Phase 2 (0.39.0) | [Below](#fr-25-tables-style-widths-row-height-icon-cells-featured-column-f13) | todo |
| FR-26 | F20: Deck-level decoration (shapes on every slide, written on the slide master). 0.38.2 | [Below](#fr-26-deck-level-decoration-f20) | in progress |
| FR-27 | F23: Pictogram chart. Phase 2 (0.39.0) | [Below](#fr-27-pictogram-chart-f23) | todo |
| FR-28 | F22: Series style: dash, outline-only and translucent fills, stacked combo, emphasized doughnut slice. Phase 2 (0.39.0) | [Below](#fr-28-series-style-f22) | todo |
| FR-29 | F14: Overlay anchors: corners, outset, clip to a block, table cells, a picture's drawn frame. Phase 3 | `OverlayAnchor.edge` gains the four corners; `at.outset`, `at.clip` and `at.cell` anchor, offset, clip and attach to table cells. | todo |
| FR-30 | F12: Bubble chart, labeled scatter with quadrant lines, radial bar chart. Phase 3 | `type: bubble` with `mapping.size`, `type: radial-bar`, scatter labels and quadrant lines. | todo |
| FR-31 | F16: Quote marks, frame and attribution mark. Phase 3 | `quote.marks`, `quote.frame`, `quote.mark` and `quote.attributionPlacement`. | todo |
| FR-32 | F21: Chart annotations between two points (bracket, change label). Phase 3 | An annotation anchored to two chart points draws a bracket and a change label, native in PowerPoint. | todo |

FR-12 to FR-32 are the items of 0.38.0, from Report 1 of the decks study (private, outside this repository); the letter and number before each item (F4, F5 ...) is the study's. Phase 1 is 0.38.0 and phases 2 and 3 are 0.39.0 and later. Their order of landing is in the README, "0.38.0: Report 1 of the decks study". The status of a phase 2 or 3 item is `todo` until its phase starts.

Order of landing: FR-01 to FR-03 (ids), FR-04 to FR-07 (data), FR-08 (embed), FR-09 and FR-10 (variables). The tracks do not depend on
each other, so an item lands when it is ready and each later branch merges `main` first; FR-09 was the first to land. Nothing is cut
(owner, 2026-11-25): 0.37.0 ships when every item here is done. Each item adds an example deck and validation rules that the same count
lines track, so the pull requests merge one at a time.

## FR-01: the document id (CR 7)

A deck has a name and a filename, and neither says "this is the same deck". The root takes an optional `id`, kept when the deck is saved,
exported, imported and published, so a re-imported deck updates the stored one and a host can tell a new version from a copy. The MCP
viewer keys its editing session on it, which ends the collision of two decks both named "Untitled".

Acceptance:

- The root `id` is an optional opaque string. The schema enforces no form (no UUID, no URL); core never mints one.
- An id is kept on save, export, import and publish, and is new on duplicate, fork and fill from a template (the host, or `opf create` and
  `opf fill`, mints it).
- The docs call the id a claim, not a credential: a host checks ownership before an id selects a stored deck.
- The PowerPoint document tag carries the id and it survives a save in PowerPoint; an export with provenance turned off drops it, and
  the export report says so. A deck with no id exports the same bytes as before.
- The MCP viewer keys its session on the id and falls back to the name only when there is none.
- Conformance: a valid deck with an id and a valid deck with an id in the form a host uses (`dk_...`); a Markdown and YAML round trip
  keeps it. The editor and `opf edit` keep it through every patch.

Progress log:

- 2026-11-25: done, opf#1465. The PowerPoint document record carries the id as a top-level key, not inside its validated metadata: a
  released 0.36.0 importer ignores an unknown top-level key but drops a whole record that has one inside a validated section. Checked
  in PowerPoint: the id comes back from the export and from PowerPoint's own save, with full provenance and with references only; with
  provenance off there is none. The MCP's bundled documentation limit went up to 1,482,000 bytes.

## FR-02: ids inside a deck (CR 6)

A comment or a live edit can name a slide or a block, but inside a list or a table it can only say "the second item", which points at
the wrong thing as soon as an item is inserted above. Items, bullets, timeline events and table rows may carry an id. Diff, merge and
the `@id` path token already match any array element by id; only the schema forbids it.

Acceptance:

- A list item, a bullet and a timeline event may be a string (unchanged) or an object with an `id` and its text; a table row may be an
  array (unchanged) or an object `{ id, cells }`. One core helper hands engines a single form of a row. Dataset and chart data rows get
  no ids.
- An id is unique in the whole deck, one namespace with slide and block ids. A duplicate item or row id is an error, with a conformance
  case.
- Ids stay optional: a deck with none is valid and is addressed by position. A deck with no item or row ids exports the same PowerPoint
  bytes as 0.36.0.
- `assignIds` adds item ids only when asked (`{ items: true }`); it numbers in order by default (`block-1`, `it-5`), and a host passes
  `generate` for random ids where people co-edit. The spec says what a co-editing writer must do and gives a recipe.
- Edit, move and reorder keep the id. A copy inside a deck gets a new id; a split keeps the id on the first part; a join keeps the first
  id; a paste from another deck keeps an id that is free and replaces one that is taken. The editor does all of this.
- A list or table split across pages keeps each item's id; only the continued block takes the existing `--2` suffix.
- The PowerPoint tags carry the ids and they survive a save in PowerPoint (one native save test); import reads them back.
- The `@id` path token reaches an item and a row (`/slides/@kpis/blocks/@wins/items/@it-7f3k/text`).
- Comment anchors, which consume these ids, are designed alongside this item as a note in the cloud-editor program; no anchor code ships
  here.
- Conformance: valid decks with item and row ids, an invalid deck with a duplicate id (the same id on two items, and an item id that
  equals a slide id). A Markdown and YAML round trip keeps the ids and does not turn a string item into an object (the known loss of
  comments on rewrite, opf#1274, is not made worse).

Progress log:

- 2026-11-25: done, opf#1462 and opf#1464. Checked in PowerPoint with eight edit cases: retyping an item, typing into a cell and adding
  a row or a paragraph keep the ids; a moved, added or removed shape drops that slide's entry ids with one `entry-ids-not-restored`
  finding, because the slide's native structure no longer matches the stored one (the limit block ids already have). opf#1464 stores
  the authored table with array rows, so a released 0.36.0 importer still restores a table whose rows carry ids.

## FR-03: links to a slide (opf#1297)

A link can go to a web page, a mail address or a phone number, but not to another slide, so an agenda cannot jump to its sections. The
`link` of a text run and of a shape accepts `slide:<id>`, the same `kind:id` spelling as `asset:<id>` and `var:<id>`.

Acceptance:

- The schema accepts `slide:<id>` on a text run's `link` and on a shape's `link`. An unknown slide id is an error in the validator.
- The preview, the presenter, the player and the MCP viewer jump to the slide instead of opening a tab. The PDF writes a go-to-page link
  that counts hidden slides and slides split across pages. PowerPoint exports a native jump to the slide and imports it back as
  `slide:<id>`.
- The editor has a slide picker beside the URL field.
- The presenter's double action (a click on a link opens the page and also changes slides, found by reading the code) is fixed first, in
  its own small pull request with a test, before `slide:` links build on the presenter's click handling.
- Comments are not exported to PowerPoint; that waits for comment anchors.
- Conformance: a valid deck with a `slide:` link and an invalid deck whose link names no slide. The export check is a native PowerPoint
  run of the jump.

Progress log:

- 2026-11-25: done, opf#1463. In PowerPoint every `slide:` link is a slide jump to the right slide, on text, a shape and a table cell,
  and comes back from PowerPoint's own save. A link to a hidden slide is valid: PowerPoint and the editor's presenter follow it, the
  web player does not. The slide manager refuses to delete a slide that other slides link to. Open, from the owner's note of 2026-11-25
  ("do the links work in our preview/viewer components in the opf repo? ideally yes"): the read-only slide view of the MCP viewer and
  of the editor follows slide links and opens web links through its host; a follow-up pull request under this item.

## FR-04: data sources and a flat dataset (CR 1 with CR 3)

Round 3 of the review. A dataset says where it came from in its own keys. A new root map `datasources` describes each place data lives
once (a warehouse, a workbook, an API); a dataset names it and records what was taken, when and by whom. The nested `source` object goes
away entirely: OPF adds no aliases before 1.0, and `opf fix` rewrites an older `source`. This is the one breaking change of the release.

Acceptance:

- The root `datasources` is a map of data sources. A data source takes `title`, `description`, `connector`, `src`, `license`, `refreshEvery`
  (an ISO 8601 duration that no engine acts on) and `extensions`. A data source never holds credentials.
- A dataset takes, beside `columns` and `rows`: `datasource` (a string that is always the id of an entry in `datasources`, or an inline
  data source object of the same shape), `query` (the selection in the data source's own language, which replaces `sheet` and `range`),
  `retrieved` (a date or a date-time), `version` (a free string the source gives its snapshot), `sha256` (the hash of the source file's
  bytes as retrieved) and `generator` (`{ type: "human" | "model", name }`). `source.fields` is dropped and so are `queryLanguage` and any
  transform hash.
- Inline chart data (`chart.data` with columns and rows) takes the same keys, and a chart that references a dataset reports the
  dataset's.
- Errors: `datasource-unknown` (an unknown data source id). Warnings: `datasource-credentials` (a `src` with a user and password, or a
  query parameter named like a key or token) and `dataset-stale` (with a date passed, `retrieved` older than the data source's `refreshEvery`).
- A 0.35 or 0.36 document with `source` fails validation until `opf fix` rewrites it: `src` becomes `datasource: { src }`, `retrieved` and
  the rest move up, `sheet` and `range` fold into `query` (`"FY26!A1:C13"`), `fields` is dropped. The release notes say it. The gallery
  examples use no `source`, so only four docs pages and the skills change.
- Engines never read, fetch or refresh a data source. The keys travel through editing and the PowerPoint document tag unchanged.
- Docs, with one worked example where a caption cites the same source, and an example deck.
- Conformance: valid decks with a data source by id and inline, and invalid decks with an unknown data source and a leftover `source`.

Progress log:

- 2026-11-25: done, in the pull request that adds this line. Checked in PowerPoint twice, the second time after merging `main`: the
  root `datasources` and every data source key of a dataset and of inline chart data come back the same from the export and from
  PowerPoint's own save. A released 0.36.0 importer reads the file as a valid deck but restores no shared dataset; charts and tables
  import the values they show (accepted for the one breaking change). `query` is optional, as the owner asked: a CSV file or rows typed
  into the deck need none. Two key names changed in a follow-up (FR-04b, the owner's picks from the key-names study): `generator.kind` is now
  `generator.type` and a data source's `refresh` is now `refreshEvery`. Nothing was released with the old names: no alias, no `opf fix` rewrite.

## FR-05: typed columns (CR 2)

A column is a name and an optional number format, so a tool has to guess whether "Month" is time and whether "Revenue" can be summed. A
column may say what it holds.

Acceptance:

- A dataset column takes `type` (`text`, `number`, `date` or `boolean`, the kinds of value a cell holds), `role`
  (`dimension` or `measure`; time is `type: "date"` with `role: "dimension"`, so there is no third value and no invalid combination) and
  `unit` (a label such as `"USD"`).
- `unit` is a label engines never print; `format` alone decides how a number is drawn.
- A cell that does not match its column's type is a warning. Core's time-order guess reads the declared type first, and data ingest
  fills the three keys in.
- The data link of FR-06 can refuse to sum a text column.
- Conformance: valid decks with typed columns; the warning has no conformance case. A Markdown and YAML round trip keeps the keys.

Progress log:

- 2026-11-25: done, in the pull request that adds this line. Checked in PowerPoint: the typed dataset columns, the rows, the chart's and
  the table's dataset references and the inline chart columns all come back unchanged from the export and from PowerPoint's own save;
  nothing draws differently. `datasetColumnDeclaration` is the function FR-06's data link reads a column's type from.

## FR-06: a metric computed from data (CR 4)

A KPI on a slide is a typed number, so it disagrees with the table beside it when the data changes. A metric gets a `data` link that
computes its value and, optionally, its change from rows embedded in the deck. The change is part of the metric, and it is optional.

Acceptance:

- `metric.data` takes `dataset`, `field`, `aggregate` (`sum`, `mean`, `min`, `max`, `count`, `first`, `last`), an optional `filter` (a
  list of `{ field, op, value }` with `=`, `!=`, `<`, `<=`, `>`, `>=` and `in`; nothing is parsed or evaluated) and an optional `delta`.
- `delta` computes the change by `compare: "previous"` (the same aggregate over the rows before the last one, in dataset order), by
  `compare: { filter }` (the same aggregate under another filter) or by `field` (a column that already holds the change), with `as`
  (`difference` or `percent`) and a `format` with sign sections.
- A new `metric.better` (`up` or `down`) says which direction is good, so the color follows the data after a refresh. An explicit
  `sentiment` still wins. With a computed change and no typed `trend`, the arrow follows the sign (positive up, negative down, zero flat).
- The literals `value` and `delta` stay as the last computed numbers, so an older reader and PowerPoint still draw a number. A typed value
  or delta that differs from the computed one is a warning with a safe fix.
- Core computes from the rows in the deck and never fetches. A data link to an unknown dataset or field is an error. A link to a text
  column refuses `sum` (see FR-05).
- The link is one shared definition (`{ dataset, field, aggregate, filter }`), so a variable can use it if CR 13 returns.
- Conformance: valid decks with a computed metric (value only, with `previous`, with a baseline filter, with a delta column); invalid
  decks with an unknown dataset and an unknown field.

Progress log:

- 2026-11-26: done, in the pull request that adds this line. Built as accepted, with the owner's fourth way of computing the change (a
  fixed number, `compare: { value }`) and what was decided while building (in the decision log): `metric.format`, the warnings when a
  link gives no number, `opf/metric-unit-repeated`. A column's declared type (FR-05) decides what an aggregate may read. PowerPoint
  (COM, seven slides): the preview's value, change, arrow and color; the link comes back from the export and from PowerPoint's own
  save; a retyped value or change drops it with `metric-data-dropped`, a retyped label or title keeps it.

## FR-07: table color scale, bands with the bullet chart, and the gauge (CR 5)

Redone on OPF's own terms, not on the requesting tool's shapes. `chart.type` lists only what the preview and PowerPoint draw as native charts, so a heatmap
is a table option, the bullet is a chart type with value-axis bands, and the gauge is a way to draw a metric. Built in this order:
the table color scale, then bands with the bullet chart, then the gauge. Each part is its own pull request with its own PowerPoint check.

Acceptance:

- **Table color scale.** `table.colorScale` (`columns`, `colors`: two or three scheme names, `center`, `min`, `max`) shades the named columns'
  number cells between scheme colors; the text color follows each cell for contrast. It exports as a native table with cell fills.
- **Bands and the bullet chart.** `chart.bands` shades value ranges (`{ to, label }`, from scheme neutrals) on the value axis of bar,
  column, line and area charts, filling the slot `referenceLines` reserves; in PowerPoint they are series drawn behind the data. A new
  chart type `bullet` is a bar chart with a target marker per category (`mapping.target`) and bands, thin bars by default; it exports as
  a native bar chart with the target as a marker series. A gallery chart-type record and previews are added for it.
- **Gauge.** A metric with a `scale` (`min`, `max`, `bands`) draws its value on an arc with its bands, and exports as native `blockArc`
  preset shapes with the value as text, so it stays editable. It binds to data like any metric (FR-06). Built last.
- Colors come from the color scheme, never as raw colors. The sentence that every chart type is native in PowerPoint stays true.
- Each part: the preview path, the PowerPoint export and import, goldens by the `golden.yml` workflow, and a native acceptance run
  (Windows and Mac where the part is drawn). A part that fails its run is fixed before the release; nothing is cut.
- Conformance: valid decks for each part; an invalid deck for a band or color scale that names no column or has no data.

Progress log:

- 2026-11-25: part 1, the table color scale, built (bands with the bullet chart and the gauge are still to build, so the row stays
  in-progress). `table.colorScale` with `colors` (two or three scheme names), `center`, `min` and `max`; OKLab mixing; a diverging scale with no
  pinned end is symmetric around its center; the text on a shaded cell is the scheme text color, else the background color, else black
  or white (4.5:1). Core computes the fills, the preview, PNG and PDF draw them, and a table split across slides keeps one range. The
  PowerPoint export writes native cell fills and text colors and records the scale beside the stored table; import restores it while
  every shaded cell keeps its fill, else every shaded cell comes back with its native fill and `table-color-scale-not-restored` is
  reported. A dataset column declared as another type than `number` is never shaded. Rules: the error
  `table-color-scale-unknown-column`, the warnings `table-color-scale-no-data` and `table-color-scale-range`. Checked in PowerPoint
  (fills and text colors match the preview; the saved copy, a retyped number and a refilled cell import as designed).
- 2026-11-26: all three parts are merged, so the row is done: the table color scale (opf#1520), bands behind a chart's data with the
  bullet chart (opf#1521) and a metric drawn as a gauge (opf#1526). Two follow-ups merged the same day: band labels beside the plot are
  placed before the legend and a stacked chart's series names start past the plot (opf#1532), and a gauge's arc sets the size of its
  text (opf#1533).
- 2026-11-27: released in 0.37.0. The row still said in-progress on that day; this entry corrects it.

## FR-08: embed (CR 11)

A content kind for something live shown in a web presenter, such as a dashboard or a prototype: a picture everywhere else. Today the only
ways to point at one are a link in a text run or a video placeholder used for something that is not a video.

Acceptance:

- A new content kind `embed` with `src` (an https URL; engines never load it), `title` (the accessible name; without it the site name),
  `aspectRatio` (default 16:9) and `preview` (an optional picture, `asset:<id>`). The shorthand string `{ "embed": "https://..." }` means
  `{ src }`, as for an image.
- A web presenter may show it in a sandboxed frame when its host allows; the host decides which sites. PDF, PNG, PowerPoint and print
  draw `preview`, or without it a card with the title, the site name and a link icon, linked to `src`. PowerPoint export is a linked
  picture.
- It is a separate kind from `video` (video plays media, embed shows a page).
- The editor, the composition and the gallery layouts that accept a content kind handle it; none of the gallery narratives gains a finding.
- Conformance: valid decks with the full form and the shorthand; invalid decks with an `http:` URL and with no `src`.

Progress log:

- 2026-11-25: done, in the pull request that adds this line. Checked in PowerPoint on three decks (classic light, classic dark, bold):
  the picture and the card draw where the preview draws them, every part of a card opens the embed's address, and each embed comes
  back from the export and from PowerPoint's own save. A link changed or a card title retyped in PowerPoint imports what is there, with
  `embed-provenance-changed`. Not run: a slide show click, Change Picture and the Accessibility Checker (PowerPoint's window is not
  driven). The card's drawing is with the owner; a version with the badge and title centered and growing with the card follows as its
  own change.

## FR-09: limits on a variable's value (CR 14)

A template has a headline slot sized for a short line, and a longer value is found only at render time. A variable's declaration may say
how much room it has, in any deck that has variables; deck templates (`template: true`, filled by `opf fill`) already use them, so this
does not wait for slide templates.

Acceptance:

- A variable takes `maxLength` (counted in characters as a reader sees them: grapheme clusters), `maxLines` (for a text variable) and
  `maxItems` (for a list variable).
- `variable-overflow` is a warning. `maxLength` and `maxItems` are checked on the value by the validator; `maxLines` is checked by
  composition at each place the variable is drawn, reported with the layout findings and naming the slide, because the line count depends
  on the width of the box.
- A fill form and a model filling a template can read the limits before writing.
- Conformance: none (a warning). A Markdown and YAML round trip keeps the keys. Docs, the author skill and an example deck template.

Progress log:

- 2026-11-25: done, opf#1460. The rule is `opf/variable-overflow` (category `layout`); `opf fill` reports an overflow per record and
  still writes; a limit on the wrong kind of variable is a schema error, with one invalid conformance case. Nothing is written to a
  PowerPoint file, so there was no native check. The lean MCP Worker's unminified and minified size ceilings came back to 3% above the
  measured size in this change.

## FR-10: translations and localized date names (CR 15)

A template for a German team needs German text in its blanks and German dates. Numbers already follow the deck's language; dates do not.

Acceptance:

- A variable takes `translations`, a map from a language tag to `{ value }`. The language that selects it is the language where the
  variable is drawn (the slide's, else the deck's), falling back from `de-AT` to `de` to the plain value. There is no `locale` field; a
  subtag on `language` already says it.
- Month and weekday names in a date's `format` follow that language, from a generated table for the languages the gallery lists, measured
  before it is committed against the edge bundle, the MCP viewer and the site's size limits. A German deck prints "5. März 2026".
- Both parts ship in 0.37.0 (owner, 2026-11-25). They are committed separately, translations first, and the translations pass their
  tests without the date names.
- Conformance: valid decks with translations; a Markdown and YAML round trip keeps them. Docs and an example deck in two languages.

Progress log:

- 2026-11-25: done, in the pull request that adds this line. The name table covers 88 languages (ICU 78.3, CLDR 48.0) and costs about
  14 KB gzipped in each of the ten entries that draw dates; their budgets moved by that amount. Checked in PowerPoint: a translated deck
  footer and its dates show the same text as the preview on a German and a French slide, and import returns each slide's text. Found
  and fixed there: a date field on a slide whose language differs from the deck's was looked up in the deck's language and written in
  the slide's, so PowerPoint showed another format than the preview. Open as opf#1507: a named current date in a non-English deck is
  fixed text, because the date field table has no long forms per language.

## FR-11: what a validator says about a key it does not know

Objects have been closed since 0.34, so a reader of one release rejects a key a later release adds, and says only that the key is
unknown. The review's answer (decision R8) was a table of "this key needs release N". A released validator cannot know the keys of a
later release, so the table only helps if it ships in a patch of the older line.

Acceptance:

- The `opf/schema` finding for an unknown key names the validator's own version and says that a later OPF release may define the key:
  its help ends with `This validator is OPF 0.37.0; a later OPF release may define "locked".`, and its parameters carry the version as
  `validatorVersion`. A key the validator can suggest a correction for keeps its suggestion and gets no such sentence.
- The docs say what to do: update the package, or check the key against the schema of the release that wrote the document.
- No version field in documents. A table of the keys 0.37.0 adds, shipped in a 0.36.x patch so that 0.36 readers can name the release,
  is built only if the owner asks for it (he planned no 0.36.1).

Progress log:

- 2026-11-25: done, in the pull request that adds this line. The owner confirmed the approach the same day (decision R8). The
  version comes from core's own package version at build time, so a release needs no edit. One sealed editor fixture
  (`source-read-text.golden.json`) was regenerated with its generator on the owner's word; it stores the version as `{{version}}`,
  so a version bump does not move it.

## FR-12: markers and icon chips (F4)

Lists, groups and shapes cannot say a chipless, larger or differently colored icon, a colored bullet, or a numbered first level over bulleted sub-items, so the study's recreations pasted icon path data into free shapes. One `chip` definition and a richer bullet and numbering vocabulary say all of it.

Acceptance:

- `chip: { shape: ShapePreset | none, fill, color, size }` or `"none"` (size in reference pixels at a 720-pixel short edge) on a list or group as the default and on `items[]` as an override, beside `icon`; colors are `ColorRef`. Built with two additions (decisions.md, FR-12): `chip` on a metric too, and the slide-wide default as `design.chip` on the slide, a layout record, the deck and the theme (field by field in that order); `chip` beside a slide's `icon` styles its mark.
- `icon` on overlay shapes and shape blocks, centered in the text rectangle or before the text (glyph and text aligned as one group).
- `design.listBullet` takes an object form `{ character, color, size }`; the string forms stay. Built without `type` (decisions.md, FR-12).
- `Numbering` gains `chip` (a number chip behind the digit; named `marker` until the schema review of 2026-12-05), `color`, `suffix: none` and a level entry `none`, so a numbered first level can sit over bulleted sub-items.
- The eyebrow's `chip` (F5): left to the title PR (opf#1690), which adds `design.tag.chip` (decisions.md, FR-12; vetoable).
- PowerPoint: chips are an `ellipse` or another preset plus a glyph shape; bullet color `a:buClr`, size `a:buSzPts` (not `a:buSzPct`, decisions.md, FR-12), numbering `a:buAutoNum` per level; the importer reads them back.
- Built in this item too: E4 of the study's engine items, the floor chip (decisions.md, FR-12).

Progress log:

- 2026-12-05: in review, opf#1626 (branch `codex/fr-12-chips`). The schema review of 2026-12-05 renamed `numbering[].marker` to `chip` (`NumberChip`, kept apart from `IconChip`), moved the slide's `chip` to `design.chip`, added `chip: "none"`, required `icon` beside an entry's or metric's `chip` and a shape's `iconColor`, scoped a block's `chip` to lists, metrics and groups (`opf/chip-unsupported-payload`) and added `opf/chip-unused` and the notice `icon-chip-adapted`. A level's `color` is its chip's default color; a region that draws its own step badges reports a level's `chip` or `color` (`numbering-adapted`). The picture review of the same day: the example and the coverage slide use `▪` at size 1.5 (`■` is in Intos and not in Aptos, so PowerPoint drew it 7 px smaller at 1280; the export fallback is a follow-up), a level without a marker under a chip level keeps its own hanging indent, a shape's glyph and its text are aligned as one group, and the number chip stands 0.5 em from its text. E4 holds icons to at most one step of the type scale.
- 2026-12-16: refreshed on main. `design.chip` resolves field by field on the single cascade (slide, layout record, deck, theme); a layout record takes `chip`; `design.listBullet`'s object merges field by field in the old level order until opf#1690; `slide.chip` styles the slide's mark; the tag chip is left to opf#1690.
- 2026-12-19: merged in opf#1626 (the eyebrow chip came with the title keys in opf#1690). Status done.

## FR-13: typography keys and the eyebrow style (F5)

Tracked capitals, light and semibold weights and loose or tight leading are the commonest typographic asks of the study. The keys go on runs and as block defaults, and the eyebrow gets a style.

Acceptance:

- On `TextRun` and as block defaults: `fontWeight` (100 to 900), `letterSpacing` (em), `caps: all | small | none`; on text blocks, shape blocks and overlays: `lineSpacing` (multiple) and `paragraphSpacing`.
- `design.tag: { fontSize, fontWeight, color, letterSpacing, caps }` (a run's keys; `fontSize` in points) styles the eyebrow; its `chip` (F5) is `design.tag.chip`, added by the title PR (opf#1690).
- `fontWeight` draws the nearest face the pack has and reports a substitution (decisions.md), so the pack's new cuts (design defaults DD-03) work with no further change.
- PowerPoint: `spc` and `cap` on every run; `a:lnSpc` and `a:spcBef` on a shape's and an overlay's text (a text block's lines are placed one by one); a weight other than regular or bold is written as the face name where one exists (for example "Roboto Light"), else reported as `export-lossy`; the importer reads them back.
- Neutral by default: a deck without the keys draws exactly as before; the themes of the design defaults program decide any default look.
- Open, not FR-13: a deck-wide title weight (an eventual `design.title` style); a title run's `fontWeight` is the way today.

Progress log:

- 2026-12-05: built in opf#1635 (in review). The five keys on runs and as block defaults, `design.tag` resolved per field with `fontSize` in points, the warnings `run-weight-bold`, `text-option-ignored` and `tag-size-raised`, the preview's `font-weight-substituted` and the export's `export-lossy`. The picture review's fixes (a light title writes `b="0"`, small capitals in PNG, a shape block's `a:spcBef`, the trailing letter spacing in the fit, the example in Raleway and Source Sans 3 with their Light, Medium and Semibold faces) and the schema review's (the rename to `fontWeight`, the tag size unit, letter spacing dropped on joined scripts and stacked text, `cap` and `spc` at every run site including table cells) are in. The chip waits for FR-12.
- 2026-12-16: the letter spacing key is `letterSpacing` (definition `LetterSpacing`), renamed from the working name before merge with no alias and no `opf fix` rule (no release carried it); decided by Codex on the owner's delegation, "per the recommendations, with letterSpacing" ([decisions](decisions.md)). FR-13 lands through the title-keys pull request opf#1690.
- 2026-12-16: opf#1635 is folded into the title keys PR opf#1690 (draft), which carries it whole: `design.tag` on the one order (slide, layout record, deck, theme) and its `chip` (F5), modeled on `NumberChip` (decisions, "Title keys").
- 2026-12-19: merged through opf#1690 (the five keys on runs, `design.tag` with its `chip`, on the one cascade). Still open for 0.38.0: the `titleSlide` rename, title rules and the typography export; the row stays in-progress until they land.

## FR-14: a surface on any block, group or region (F1)

Cards, tinted tiles and text over a picture were drawn as back-layer overlays and spacer regions. A `surface` on any block, group or layout region says it, and text colors and the contrast check follow it.

Acceptance:

- `surface` on a content block (leaf or group) and on a layout `Region`: the shape-block vocabulary (`shape`, `adjust`, `fill`, `stroke`, `opacity`, `shadow`), `padding`, `variant` (a scheme slot, so text colors follow) and `image` (an `ImagePayload` with `fit`, `focus`, `overlay`); the string presets `card`, `emphasis`, `none`.
- Breaking, no aliases: `emphasis: true` becomes `surface: emphasis` and `design.contentBox: true` becomes `design.surface: card`; `opf fix` rewrites them and every caller in the repository moves together; the fragment names both removed keys the way `pnpm run check:breaking` prints them.
- The contrast check reads the surface (with V1, which lands as an ordinary issue).
- PowerPoint: a shape or picture behind the group, as card groups are written today; the importer reads card groups back as surfaces, which also ends most `import/content-card-reflow` findings.
- The editor gets one surface control on block, group and region.

Progress log:

- 2026-12-05: opf#1622 (branch `codex/fr-14-surface`) has the key, the rename with `opf fix`, the contrast check, the PowerPoint export and import and the editor control. The schema review of 2026-12-05 is answered with its recommendations (decisions.md, "0.38.0", FR-14): `"none"` is no surface at every level, honest contrast on translucent, gradient and picture surfaces, `opf/surface-ignored`, `preset: "card"`, logical `BoxPadding`, region emphasis counted, chart colors on the surface. Q1 and Q7 wait for the owner's pictures; the merge waits for the owner and the reseal of the reference route (stage 18, behind FR-18).
- 2026-12-19: opf#1622 merged (`surface`, the `emphasis` and `design.contentBox` rewrite by `opf fix`, contrast check, PowerPoint, editor). Still open for 0.38.0: `design.card`, row alignment and card fixes.

- 2026-12-23: Follow-up opf#1781 keeps matching cards aligned when another card arranges its own blocks. The four-card regression covers anchors, distribution, weights, rows and grids. Explicit tracks are unchanged.

## FR-15: block anchor, alignment and distribution (F11)

Content centered beside a picture, entries spread over the height, and tracks shared across a row of groups were all done by measuring and padding.

Acceptance (option C, decisions.md, 2026-12-16):

- `anchor: { x: start | center | end | stretch, y: top | middle | bottom | stretch }` places objects: on a slide or group `Composition` (its blocks; along their direction together, across it each in its own cell), on a block or group (in its own cell, a shape block like a picture), on a layout record, split and region (inherited one direction at a time); a heading region keeps `anchor: { y }`. `composition.distribute: between` and `composition.tracks: shared` as before.
- `verticalAlign: top | middle | bottom` places text up and down in a shape block, an overlay shape and a table cell's `style` (`a:bodyPr`/`a:tcPr` `anchor`); `align` is text side to side (FR-17). `TextAnchor` and the `k-anchor` rename go.
- `opf fix` rewrites a 0.37 string `anchor` by context (`verticalAlign` on a shape, overlay or cell; `{ y }` on a record, split or region), drawing the same in SVG and PPTX, idempotent; the importers write `verticalAlign`.
- An explicit grid `y` top, middle or bottom moves the rows together (content height, the grid's gap, leftover on the other side); unanchored grids do not change; the anchor never changes the slide's type size.
- `validate` warns where a key has no effect (`opf/anchor-ignored`, including an anchor on a shape whose box fills its cell; `opf/distribute-ignored`, `opf/tracks-ignored`), each naming the key that would work.
- Phase 2 (0.39.0, same item): grid `span: { columns, rows }` and `composition.stagger`.

Progress log:

- 2026-12-04: opf#1609 open. The keys `composition.place`, a block `place`, `composition.distribute` and `composition.tracks: shared` (`$defs/BlockPlace`, `BlockDistribute`, `BlockTracks`), the example deck `block-place-distribute`, the coverage slides `block-place` and `block-distribute`, and the three warnings (127 rules). The schema review's ten findings are applied: the names stay, layouts take none of the keys (decisions, 0.38.0).
- 2026-12-16: option C on `codex/fr-15-anchor` (Codex's decisions on the owner's delegation, decisions.md): one `anchor` for placement, `verticalAlign` for text, the context-aware `opf fix`, grid rows moved together and `opf/anchor-ignored` for a shape that fills its cell. The pull request carries opf#1609's commits and supersedes it.
- 2026-12-19: opf#1693 merged (option C: `anchor`, `verticalAlign`, the context-aware `opf fix`, `opf/anchor-ignored`). Still open for 0.38.0: the placement docs page and a finding for stretch and distribute.
- 2026-12-19: placement guide pictures added (D1–D14), #1770. Status done.

## FR-16: heading placement (F19)

One padding value for all sides cannot match the margins designs use, and the heading cannot be set apart from the body. The default inset itself is a design question for the owner, decided from before and after sheets.

Acceptance:

- `composition.padding` takes `{ top, bottom, start, end }` beside a number: logical sides that mirror in a right-to-left deck (decisions.md); zero on a side lets composed tiles run to the edge, and 0 is a choice `opf/tight-spacing` does not report.
- `composition.headingGap` (a fraction of the short edge, 0 to 0.2) sets the space between the heading group and the body; where it moves nothing, `opf/heading-gap-ignored` says why. There is no deck-wide value in 0.38.0.
- `icon` on a slide draws a mark (an icon, an SVG, or the organization's logo by `var:organization.logo.icon`) at the top of the heading group, before the tag. It has no chip and a fixed size until FR-12 (decisions.md).
- Not breaking (padding gains a form). The default inset stays as it is unless the owner decides otherwise from the sheets.
- PowerPoint: geometry needs no change; the mark is a picture or a glyph shape.

Progress log:

- 2026-12-04: opf#1611 on `codex/fr-16-heading`: the three keys in core, the preview, the PowerPoint export and import and the editor, the example `technical/heading-placement` and conformance cases. The schema review (approve with changes) is applied: logical padding sides, `opf/heading-gap-ignored`, the number 0 as a choice, the organization's logo as the mark, a shorter `slide.icon` description. The picture review is applied: the mark's space measured to the cap height of the next heading, slide 5's cards 0.03 above the edge, the example SVG cropped to its artwork. The merge waits for the owner.
- 2026-12-19: opf#1611 merged (per-side `composition.padding`, `composition.headingGap`, the heading mark). Status done.

## FR-17: horizontal text alignment (F2)

The most repeated workaround of the study was measuring each line and sizing a centered box so that it reads start-aligned.

Acceptance:

- `align: start | center | end` (the values of `TableCellStyle.align` and `Caption.align`) on content blocks and `OverlayShape`; on a text paragraph for mixed alignment in one shape.
- PowerPoint: `a:pPr algn`; the importer reads it back.
- A deck without the key draws exactly as before.

Progress log:

- 2026-12-04: in-progress, PR opf#1601 (text, metric and shape blocks, overlay shapes and a run for its paragraph; render, PPTX export and import, the editor's shape control). The schema review of the same day is applied: lists, bullets and quotes get no `align` yet, the warnings `opf/run-align-ignored` and `opf/run-align-conflict`, and the opf-author skill teaches it.
- 2026-12-13: owner: 'Yes, just align'. One word on design, group, block and run; `design.contentAlignment` renamed `design.align` (no alias, `opf fix`); quotes and groups take it; a list's own align stays an error.
- 2026-12-16: the final schema review (Fable) said merge with fixes; applied in opf#1601: the engine default is named (start for text and quotes, a metric centered or start-aligned beside other blocks), `opf/run-align-ignored` names the place it is in, `align` at a slide's root points to `design.align`, `left` and `right` are answered with `start` and `end`, and the PowerPoint tags store the current form (`align`).
- 2026-12-19: opf#1601 merged (`align` on blocks, shape blocks, overlays and runs; `design.align`). Status done.

## FR-18: rules under the heading and between blocks (F6)

A rule under a title or between blocks was drawn as a line shape at a measured position. Today `HeadingRegion.rule` is a boolean meaning above.

Acceptance:

- `HeadingRegion.rule: above | below | none | { position, width, color, gap }` and the same as `design.titleRule`; `rule: above | below` on a block draws a hairline in the gap before or after it.
- Breaking, no alias: the boolean becomes the enum (`true` is `above`); `opf fix` rewrites layout records, decks, examples and docs; the fragment names the changed definition the way `pnpm run check:breaking` prints it.
- PowerPoint: a native line shape; the importer reads it back.

Progress log:

- 2026-12-16: the title rule moves to opf#1690 (draft) as the `rule` field of `design.title`, `design.subtitle` and `design.titleSlide` (no flat `titleRule`; the title region's `rule` is removed, `true` moved to the record's `design.title.rule: "above"`); the block rules and `opf/rule-not-drawn` stay in opf#1617, which lands after opf#1690. The reconcile is in the PR.
- 2026-12-17: opf#1617 refreshed on main 23e930a90 (the title keys, opf#1690): it now adds only the block rule (`ContentPayload.rule`, `$defs/BlockRule`), its native line in PowerPoint, the editor's Rule menu and `opf/rule-not-drawn`, which also reports a slide's own `design.title.rule` that cannot draw. The reference export is unchanged (stage 21).
- 2026-12-19: opf#1617 merged (block rule, `opf/rule-not-drawn`); the title rule landed in opf#1690. Status done.

## FR-19: display titles keep their asked size (F3)

A 109 pt title run drew at about 60 px in the study, because the heading box capped it. Covers and statements had to be text blocks for this reason.

Acceptance:

- A run `fontSize` on `Slide.title` is honored: the heading box grows to hold it on as many lines as the words take, the body composes in the rest, and the fit shrinks only when the slide cannot hold it (reported by `opf/text-shrunk`).
- `design.titleSize: auto | display | <points>` for decks and themes.
- A behavior change of title fitting, not a rename: decks that set a run size on a title draw differently. Goldens move only through the `golden.yml` workflow; stop and report any that move.
- The design defaults program waits on this item.

Progress log:

- 2026-12-04: opf#1607 (`codex/fr-19-display-titles`) implements it, with the schema review applied (`opf/title-size-display-ignored`, `TextRun.fontSize` maximum 4000, "requested" wording) and the exported fixed-break title box sized to its lines. Follow-up, not in this item: the gap between a display title and its subtitle stays the role gap; let it grow with the title size, so a 96 pt cover title does not sit as close to its subtitle as a 54 pt one.
- 2026-12-16: opf#1607 is folded into opf#1690 (draft): `design.titleSize` is `design.title.fontSize`, `display` is `design.titleSlide.title.fontSize: 56.25`, `displayTitle` is `design.titleSlide` (title slides by the record's `titleSlide: true`), `opf/title-size-display-ignored` is `opf/title-slide-style-ignored`.
- 2026-12-19: display title sizes landed through opf#1690 (`design.title.fontSize`, the opener style later named `design.titleSlide`); opf#1607 was closed without merging. The `titleSlide` rename and title rules landed in 0.38.0 batch 3 (opf#1803).

## FR-20: chart colors as written (F8)

The engine darkened pale author colors until muddy, replaced one author color two ways in sibling charts, and the export computed against another background than the preview.

Acceptance:

- Default change: colors written in `chart.colors` or `highlight.color` are drawn as written; `opf/chart-colors-adjusted` stays a warning that names the contrast; colors the engine picks still meet 3:1; `chart.colorContrast: adjust` asks for today's behavior.
- The export computes against the same background as the preview, and against the surface the chart sits on (FR-14).
- `colorBy: series | category` (written as `c:varyColors` and `c:dPt`); `highlight.color` and `highlight.mutedColor`.
- The importer reads `c:dPt` and colors back (the chart color part of NT's import item).

Progress log:

- 2026-12-05: in review, opf#1627. Colors are drawn as written by default (`colorContrast: as-written | adjust`), with `colorBy`, `highlight.color` and `highlight.mutedColor` (alpha kept), and the export computes against the background the preview uses. The warning is renamed `opf/chart-color-contrast`: it measures against the card the chart sits in, else the slide background under the chart through the backdrop sources of DD-26 (a gradient at its least contrasting point), and holds a muted color to 1.6:1; an unresolved color is `opf/chart-color-unresolved`. The E5 chart defects of the study are fixed in the same pull request, except E5 #8 (the reference line), which moves sealed native-acceptance archives and is opf#1630. Open: the measurement of a `surface` of FR-14 (opf#1622) is closed in whichever of the two pull requests lands second; `opf/chart-color-only` still judges against the slide background (it is a structure-cost rule); the editor has no control for `colorBy` or `colorContrast` yet.
- 2026-12-16: opf#1627 refreshed on main (studio default, DD-13 corpus, DD-27 rules); contrast is measured against the ground the chart is drawn on, with tests for a dark-variant slide and a chart in a card (FR-14 surfaces when it lands second); under `adjust` the warning is reported only where the chart stands on more than one color (release operator decision, vetoable); `colorContrast` declares its default; the evidence page has A/B pictures on light, dark and stress grounds and a PowerPoint sheet (all 32 bars match on 8 slides). Final schema review: merge with fixes, applied.
- 2026-12-19: opf#1627 merged (colors as written, `colorBy`, highlight colors, six chart defects, the combo axis scale). Still open for 0.38.0: the chart-contrast fixes (info severity, gradient and picture checks).

## FR-21: a size on picture and shape blocks (F25)

Small pictures in groups were steered with group padding at its maximum or with spacer shape blocks.

Acceptance:

- `size: { width, height, widthPx, heightPx }` on picture and shape blocks (the names `OverlayAnchor` uses): fractions of the cell or reference px. Composition keeps the rest of the cell empty and draws the block centered across its cell and at its region's `anchor` down it (default top). The position is one function (`sizedBlockOffset`), so a two-direction anchor feeds it later without other changes.
- PowerPoint: the picture or shape is exported at its sized frame. The importer reads `size` back while the block is unchanged: a picture from its image tag, a shape block from the slide's content record.

Progress log:

- 2026-12-04: in progress, opf#1613. Built in core, PowerPoint export and import, and the editor, with docs, an example deck, conformance cases and a coverage slide. The picture review and the schema review (both Fable 5.2) asked for changes; they are in the same pull request. The calls are under 0.38.0 in [decisions.md](decisions.md). The merge waits for the owner.
- 2026-12-19: opf#1613 merged. Open for 0.38.0 as a follow-up: the sized-block x position and Q5.

## FR-22: chart axes, gridlines, data labels and chart title (F9)

`chart.axes.value` and `chart.axes.category` (`min`, `max`, `step`, `labels`, `line`, `gridlines`, `labelSize`), `chart.title`, `chart.textColor`, outside doughnut labels with `content`, `separator` and `sizes`, a badge label frame, `smooth`, `markers`, `holeSize`, `firstSliceAngle`, `gapWidth`, `barRadius`.

Acceptance:

- Native `c:scaling`, `c:majorGridlines`, `c:title`; the axis scale the preview chose is written (NT's shape text size and axis scale item); the importer reads them back.

Progress log:

## FR-23: metric value color, label place and gauges (F7)

`metric.color`, `metric.labelPosition: below | above`, `metric.divider`, and `metric.gauge.shape: arc | ring | bar` with `thickness` and `track`.

Acceptance:

- A ring is the preset the half gauge already uses; a bar is rectangle shapes; the importer reads them back.

Progress log:

## FR-24: pictures on the overlay layer and per-side inset (F10)

`image` on `OverlayShape` (front or back layer, placed by fractions or `at`, with the overlay shape as the mask), and `ImagePlacement.inset` as a number or `{ top, right, bottom, left }`.

Acceptance:

- Breaking, no alias: `inset: true` becomes a number; `opf fix` rewrites it; native `p:pic` with a preset geometry; a free `p:pic` imports as an overlay picture.

Progress log:

- 2026-12-23: split by Michael's choice: `image` on `OverlayShape` ships in 0.38.2 (additive), built with preview, PowerPoint export and import, editor, docs, example and tests. `ImagePlacement.inset` as a number or per side is breaking and stays in 0.39.0.

## FR-25: tables: style, widths, row height, icon cells, featured column (F13)

`table.style: { header, body, banded }`, `columns[].width`, `rowHeight`, `cellSpacing`, a cell value `{ icon }`, `table.featured`, and paragraphs with their own alignment in a cell.

Acceptance:

- Native `a:gridCol w` and `a:tr h`; icon cells are a picture kept with the table in a group; a real table style where PowerPoint has one.

Progress log:

## FR-26: deck-level decoration (F20)

`design.decoration: [OverlayShape]` on a deck, theme or layout, drawn behind every slide's content, turned off by a slide's empty list; footer items take `height` and a backing `chip`.

Acceptance:

- Shapes in the slide master or layout `p:spTree`, native and editable once; master shapes import back as decoration, not dropped.

Progress log:

- 2026-12-23: moved to 0.38.2 by Michael's choice. `design.decoration` on a deck, slide, theme and layout record: composition, preview, PowerPoint export on the slide master or layouts, import of what a master and its layouts draw, editor, docs, example and tests. Not in it: `height` and `chip` on footer items.

## FR-27: pictogram chart (F23)

`metric.pictogram: { icon, count, columns }` for one value and `chart.type: pictogram` for several rows.

Acceptance:

- A group of glyph shapes in PowerPoint (the data lives only in OPF); the importer reads the group back.

Progress log:

## FR-28: series style (F22)

`chart.series: [{ name, dash, fill, stroke, opacity, from }]`, `chart.columnGrouping: stacked` on a combo chart, and an emphasized slice.

Acceptance:

- Native `a:prstDash`, `a:noFill`, alpha and per-point `c:dPt`; a slice with a larger radius has no DrawingML element and is drawn or left out.

Progress log:
