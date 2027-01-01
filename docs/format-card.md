# OPF format card

A self-contained authoring reference for agents and humans writing `*.opf.json` documents, sized for pasting into a model's context. The canonical contract is the JSON Schema (`https://openpresentation.org/schema/opf/v1`, in [`spec/schemas/opf.schema.json`](../spec/schemas/opf.schema.json)); this card compresses it. Validate with `validate` from `@openpresentation/opf` or `opf validate <file>` ([validate](validate.md)); treat the deck as done only when `opf validate <file> --fail-on warning` passes, since an unknown layout id is only a warning. `v1` in the schema id is the pre-1.0 line, which changes across 0.x releases ([schema versioning](schema-versioning.md)).

## Document shape

A presentation is one JSON object; only `slides` is required.

```json
{ "name": "Minimal Deck", "slides": [{ "title": "Minimal Deck" }] }
```

Optional top-level fields, grouped:

- Version: `opf` (an optional hint, never required; the version of the format the file is written for, as text such as `"1.0"`; see [schema versioning](schema-versioning.md#the-version-a-file-names)).
- Identity: `id` (the document id: an opaque non-empty string, a UUID recommended; core never makes one, `opf create` and hosts do; it is a claim, not a credential, see [the document id](how-opf-works.md#the-document-id)), `name`, `description`, `filename`, `author`, `organization`, `speaker`, `keywords`. An `organization` (an object, or an array for hosts and partners) and a `speaker` each need both an `id` and a `name`: `"organization": { "id": "acme", "name": "Acme Corp" }`. The `id` (letters, digits, `-`, `_`, unique) is how `speaker.organization` and `{{organization.<id>.name}}` find the entry, and how the editor and the PPTX round trip tell entries apart; the footer's `{{organization.name}}` reads the primary one.
- Intent (used by AI generation): `audience`, `purpose`, `tone`, `language`, `narrative`, `takeaway`, `duration`.
- Appearance: `design` (`theme`, `colorScheme`, `fontScheme`, `dimensions`, `background`, `variant` (from core 0.23.0: `"dark1"` or `{ background, accents }`, a map over the one color scheme), `logo` override, `watermark`, `decoration` (shapes and pictures behind every slide; `[]` on a slide hides them), `header`, `footer`, alignment hints), `variables`; logos themselves live on `organization`.
- Resources: `assets` (registry referenced as `asset:<id>`; a picture is also an https address, a file path, or a library's `<library>:<picture>`; write `assets` as the last key, and put embedded base64 only here, never inside a slide), `datasets` (shared data tables that charts and tables name with `dataset`), `datasources` (the places data comes from, named by a dataset's `datasource`), `icons` (deck-local SVG icons named by `icon`), `references` (the sources text runs `cite`), `comments` (review notes on a `block`, a `slide` or the deck; not drawn, and left out of exports; [comments](comments.md)), `catalogs` (the records the document embeds, grouped by catalog: `default`, `custom` and named groups with a `source`; a theme, color scheme or font scheme there can build on another one with `extends`: [records that build on a record](extends.md)).
- Templates: `template: true` marks an incomplete deck whose `variables` are filled later.
- Machine state: `extensions` (preserved, never rendered).

## Slides and content

A slide carries `title` / `subtitle` / `tag` / `notes` / `section` / `beat` / `layout` / `id` / `language` (when it differs from the deck's) / `hidden` / `extensions` plus content in one of three shapes — pick the loosest that says what you mean:

1. **Root payload** — content-kind fields directly on the slide. The kind is inferred from the field: `text`, `list` (list), `bullets`, `image`, `video`, `model` (a 3D model from a `.glb` file), `chart`, `table`, `code`, `metric`, `quote`, `timeline`, `diagram` (Mermaid, Graphviz DOT or PlantUML source), `math` (an equation in LaTeX). Several kinds at the root are shorthand for `blocks`.
2. **`blocks`** — an ordered array of payloads when placement should stay engine-inferred. A block is a leaf payload or a **group**: `{ "type": "group", "blocks": [...], "composition": { ... } }`. Groups nest (hard cap 32; stay ≤ 3 in practice) and cannot mix `blocks` with leaf fields.
3. **Blocks in cells** — on a slide without a layout, each block names a cell of a 3×3 grid with `region` when position matters. Rows `top|middle|bottom`, columns `start|center|end`, spans with `+`, intersections with `:` — `"start"`, `"center+end"`, `"top:start"`, `"middle+bottom:center+end"`. Every block of the slide names a cell or none; blocks that name the same cell stack in it; different cells must not overlap. (OPF 0.35 removed the 0.34 slide keys `"top:start": { ... }`; `opf validate` moves them into blocks.)

Direction: layout words are logical. `start` and `end` (cell columns, `design.title.align` and `design.align`, a block's, run's, caption's or table cell's `align`, header and footer zones, image `placement.edge`, `overlay.edge`, shape anchors, an overlay shape's `x`) follow the deck's direction: `start` is the left edge in a left-to-right deck and the right edge in a right-to-left deck. Coordinates and sides that name pixels of a picture or parts of a plot are physical in every language: image `focus` and `callouts`, chart `legend` and `dataLabels.position`, and the `left` and `right` sides of cell `borders` and `padding` and of a shape's `padding`.

`composition` (on a slide or group) arranges children: `{ "mode": "auto|grid|row|column", "columns": 1-12, "weights": [..], "gap": 0-0.1, "padding": 0-0.2, "minFontSize": 6-24, "maxFontSize": 6-150, "overflow": "warn|error" }`. Weights are relative track sizes; gap/padding are fractions of the canvas short edge; the font sizes are points. Engines own the placement of content: a block has no x/y.

Only what is drawn over the composed slide is positioned. A slide's `shapes` holds overlay shapes and connectors: `{ "shape": "ellipse", "x": -0.06, "y": -0.1, "width": 0.22, "height": 0.39 }` (signed fractions of the slide, never percents or pixels, up to 8 slides wide or tall; a shape may hang over an edge, and one with nothing on the slide is the warning `opf/shape-off-slide`) or `{ "shape": "rectangleCallout", "text": "New", "at": { "block": "<id>", "edge": "top" } }` (it follows the block; sized by `width`/`height` as fractions of the block or `widthPx`/`heightPx` in reference pixels; a corner such as `"top-end"` carries the shape's center, `column` and `row` follow part of a table, `clip: true` cuts the shape at the block's edges). Entries with the same `group` name are one object, and `shape.textCurve` (`circle`, `arch-up`, `arch-down`, `wave`) runs a shape's text along a curve. An image object takes a `shadow` and `callouts`, text panels placed by fractions of the picture.

Payload notes: chart (never the Chart.js shape with values in `categories`/`series`/`labels`/`datasets`; the first column holds the labels, each further column is one series) is `{ "type": "<chart-type id>", "data": { "columns": [...], "rows": [...] } }` or `{ "data": { "dataset": "<id>" } }`, with optional `legend`, `dataLabels`, `axes` (`{ "value": { "title": "Revenue", "min": 0, "max": 30 } }`), `series` (looks by column name, for a combo chart `[{ "name": "Margin", "draw": "line", "axis": "secondary" }]`), `colors`, `highlight` and explicit `referenceLines` (`[{ "value": 0.25, "label": "Target 25%" }]`, with `"span": "plot"` across the whole plot, on a column, bar, line, area or combo chart; on a stacked one the value is a total, on a 100% stacked one a share such as `0.5`; another type is the error `opf/chart-reference-unsupported-type`; a title never creates one); table rows may hold scalars, `TextRun[]`, or styled cells `{ "value", "style": { "fill", "color", "align", "borders", ... }, "colSpan", "rowSpan" }`; `table.colorScale` (`{ "columns": ["Q1", "Q2"], "colors"?: [two or three names], "center"?, "min"?, "max"? }`, scheme color names only) shades the number cells of the named columns by value; `metric`/`quote`/`code` accept string shorthand; list nesting uses `level` on items, not nested payloads.

## Rich text and color references

`text`, titles, list items, bullets, table cells, every text of a quote, a metric's `label` and `description`, and a timeline's `what` and `description` accept `TextRun[]`: strings or `{ "text", "bold", "italic", "underline", "strikethrough", "color", "fontSize", "fontFamily", "code", "language", "link", "superscript", "subscript", "cite", "footnote", "fontWeight", "letterSpacing", "caps" }` (`fontWeight` 100 to 900 in steps of 100 wins over `bold`; `letterSpacing` in em; `caps` `all`, `small` or `none`; the three also set a text block's, list's, shape's or overlay's default, `lineHeight` and `paragraphSpacing` the spacing of a block with `text`, a shape or an overlay, and `design.tag` styles every slide tag). `fontSize` is in points (12 points is 16 reference pixels), the one size in OPF that is not in reference pixels; an unknown key in a run is an error. An equation in the line is the run `{ "math": "c = \\frac{1}{50}" }`, which takes only `color` and `fontSize` ([equations](math.md)).

Every content color field (`TextRun.color`, table cell `style.fill` / `style.color`, cell border `color`) accepts four forms:

- Literal hex: `"#0F172A"`, `"#B42318CC"`.
- A color-scheme name, resolved through the effective scheme: slots `accent1`–`accent6`, `dark1`, `dark2`, `light1`, `light2`, `hyperlink`, `followedHyperlink`, or roles `primary`, `secondary`, `accent`, `background`, `surface`, `surfaceAlt`, `text`, `textSecondary`, or the named colors `positive`, `negative`, `neutral`, `highlight`, `muted` (a scheme sets each to a hex or a slot or role; defaults `accent5`, `accent4`, `accent6`, `accent1`, and for `muted` a quiet tint of the text color through the color map).
- A color made lighter or darker: `{ "color": "accent1", "lighten": 0.4 }` or `{ "color": "#1E40AF", "darken": 0.25 }`.
- A variable reference `var:<id>` into the top-level map: `"variables": { "risk": "#B42318" }` (or `{ "type": "color", "value": "#B42318", "description": "..." }`).

Prefer names and variables over hex — they survive re-theming. Unknown `var:` ids warn, never error. The styled cell and border color fields enforce these forms at the schema level; run colors tolerate any string (unrecognized values warn and renderers fall back to the theme), so imported decks keep validating.

## Ids and extensions

`id` is optional on slides, on any content payload (including groups) and (OPF 0.37) on a list item, a bullet, a timeline event and a table row (`rows: [{ "id": "r1", "cells": [...] }, [...]]`); every id is unique document-wide, in one namespace. Use ids when something outside the document must address content across edits — patch edits, comments, review state. A string item stays a string until it needs an id; dataset rows and chart data rows have none. `extensions` objects at document, slide, and payload scope carry machine state; engines ignore and preserve them.

## Catalog references

Reusable records live in catalogs; a reference is a bare id or `name:id`: `narrative`, `tone`, `purpose`, `audience`, `design.theme`, `design.colorScheme`, `design.fontScheme`, `Slide.layout`. `catalogs` holds the records a document embeds, grouped by catalog: `default` (with its `source`), `custom` (the document's own) and named groups (`"acme": { "source": "pkg:@acme/opf-catalog", ... }`, referenced as `acme:hero`). Resolution: `custom` → embedded `default` → the catalog the host registered for its source; nothing is fetched. Object form overrides a record per key: `{ "id": "cool-horizon", "accent1": "#0F4C81" }`. A reference that resolves nowhere warns (`opf/unresolved-reference`), never errors. `opf embed <in> <out>` embeds every record a document uses so it renders with no catalog registered. `language` (a BCP-47 tag), `Chart.type` and the socials keys are engine vocabularies, not references.

## Design in three lines

`design.theme` bundles scheme + fonts + background + dimensions (a deck that names none draws as `studio`: off-white, ink text, one sea-green accent, Figtree); `design.colorScheme` / `fontScheme` override it; `slides[].design` overrides per slide; resolution is per field, most specific wins. Backgrounds accept slot names (`"light1"`) or hex. `"none"` suppresses inherited `watermark` / `header` / `footer`. A header or footer zone (`start` / `center` / `end`) takes `image`, `text`, `socials`, `date`, laid out side by side in that order; generated values are variables in `text`: `"{{slide.number}} / {{deck.slideCount}}"`, `"{{slide.section}}"`, `"{{organization.name}}"` (the slide-scoped `{{slide.number}}`, `{{slide.section}}`, `{{deck.slideCount}}` also work in body text). Logos live on `organization.logo` (one path, or `full` / `stacked` / `icon` / `wordmark`, each a path or `{ onLight, onDark }`); place one with `"image": "var:organization.logo.icon"`; covers draw the full logo, and `design.logo` is only an override reference or `"none"`.

## What the brief says comes first

Write every word of the deck in the person's language and set `language` to match (`"de-DE"`, `"ar-SA"`, `"zh-CN"`). Keep the slide count, outline, colors, fonts, layouts and chart types they ask for; those win over every default here. Say what you could not do.

## Prefer / never

Prefer: string shorthands; bare ids for default-catalog records; inference over explicit `type`; cells only when position matters; groups only when `blocks` ordering is not enough; names/`var:` over hex in color fields; `list` for lists and `bullets` only for plain talking points (never both in one block; see [content payloads](content-payloads.md#list-versus-bullets)).

Never: loose chart or table fields directly on a slide; a block in a cell beside one in none; overlapping cells; a slide key such as `"start"` or `"top:start"` (a block's `region` names the cell); `blocks` mixed with leaf fields on one payload; duplicate ids; x/y or pixel geometry on a block (only overlay `shapes` and image `callouts` are positioned, by fractions); a percent or a pixel where a fraction belongs (`"x": 20`).

## Two canonical slides

```json
{
  "id": "headline",
  "title": "Adoption Doubled",
  "blocks": [
    { "id": "kpi", "region": "start", "metric": { "value": "2.1x", "label": "Adoption", "trend": "up" } },
    { "region": "center+end", "chart": { "type": "line", "data": { "columns": ["Month", "Teams"], "rows": [["Jan", 12], ["Feb", 18]] } } }
  ]
}
```

```json
{
  "id": "risks",
  "title": "What Could Go Wrong",
  "composition": { "mode": "column" },
  "blocks": [
    { "list": [["Two regions at ", { "text": "85% utilization", "color": "var:risk", "bold": true }]] },
    { "quote": { "text": "Exceptions became visible before they became escalations.", "attribution": "VP Operations" } }
  ],
  "extensions": { "authoring": { "locked": true } }
}
```
