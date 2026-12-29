# How OPF Works

An OPF document is one JSON file that answers three questions about a presentation:

- **What does it say?** — `slides`, with content payloads and assets.
- **Who is it for and why?** — `audience`, `purpose`, `tone`, `language`, and `narrative`.
- **What should it look like?** — `design`, resolved through themes, color schemes, and font schemes.

The document records intent; an engine (a renderer, exporter, or editor) turns that intent into pixels or `.pptx` output. OPF deliberately stops at the format boundary: it never embeds OOXML, layout geometry, or renderer-specific state. You — or your agent — own the story, the data, and the ask; the format's job is to keep all of that readable, diffable, and out of `<p:sp>` tags.

## Anatomy of a document

```
Presentation
├── identity ...... id, name, description, organization, speaker, author
├── intent ........ audience, purpose, tone, language, narrative, takeaway, duration
├── content ....... slides[]
│                     ├── title / subtitle / tag / notes / section / beat / layout
│                     └── one content shape:
│                           root payload   (a single content kind)
│                           blocks[]       (ordered payloads, placement inferred,
│                                           or each in a cell of a 3x3 grid: "region")
├── design ........ theme, colorScheme, fontScheme, background, logo, header, footer
├── variables ..... named colors, referenced from content as "var:<id>"
├── catalogs ...... the records the document embeds, grouped by catalog: default, custom, named
└── assets ........ named media sources, referenced as "asset:<id>"; the last key of the file
```

Only `slides` is required. The smallest valid document:

```json
{
  "name": "Minimal OPF Deck",
  "slides": [
    { "title": "Minimal OPF Deck" },
    { "title": "Next Steps", "text": "Use this as a starting point." }
  ]
}
```

Everything else in the format is optional and additive.

### The document id

A deck has a name and a filename, and neither says "this is the same deck". The optional root `id` does:

```json
{
  "id": "0192f4c8-6b1e-7c3a-9d42-5e8f1a7b3c90",
  "name": "Q3 business review",
  "slides": [{ "title": "Summary" }]
}
```

- **An opaque string.** Any non-empty string is valid, so a host keeps the deck id it already has (`dk_5e8f1a7b3c909d426b1e7c3a` and a UUID are both fine). The docs recommend a UUID. Core never makes one, because core has no clock and no randomness: `opf create` and hosts (the editor's host, the MCP server's host, your product) mint it.
- **Same deck keeps it, a new deck gets a new one.** The id is kept on save, export, import and publish; a published copy is the same deck in another place. A duplicate, a fork and a deck filled from a template are new decks: the host gives them a new id. `opf create` mints one (for a starter and for a copied example), core's `fill` drops the template's id from every filled deck, and `opf fill` gives each deck its own new id when the template had one. `merge` never mints.
- **A claim, not a credential.** Anyone can type any id into a file. An imported file's id says what the file claims to be; it does not prove the file belongs to whoever uploaded it. A host must check ownership (match on owner and id) before an id selects a stored deck to replace; an upload that carries another customer's id should import as a new deck.
- **PowerPoint.** `toPptx` writes the id into the `OPF_DOCUMENT_V1` tag (also in `references-only` mode) and `fromPptx` restores it. An export with `provenance: false` drops it and reports `document-provenance-omitted` at `id`. A PPTX that was never exported by OPF has no id.
- **The MCP viewer** keys an editing session on the id when the deck has one, so two decks that are both called "Untitled" no longer share a session; a deck without an id still falls back to its name.
- **Editing, `diff` and `merge`.** Edits keep the id. `diff` reports a changed id as a metadata change at `/id`. `merge` treats `/id` like any other field: if both sides carry different ids that are not the base's id, it reports a `modify-modify` (or `add-add`) conflict at `/id` and keeps ours (or theirs with `prefer: "theirs"`); if only one side changed it, that change applies.

## The thinking stays with the deck

A slide shows the result of a lot of decisions: who it is for, what they should do next, which story gets them there. Most file formats lose that when the deck is saved. OPF has fields for it, beside the slides:

```json
{
  "name": "Q3 business review",
  "audience": "board",
  "purpose": { "id": "decide", "outcome": "The board approves the expanded rollout." },
  "narrative": "business-review",
  "takeaway": "The pilot paid for itself. Fund the next four sites.",
  "slides": [
    { "title": "The pilot paid for itself", "metric": { "value": "$1.9M", "label": "Savings found so far" }, "notes": "Pause here. This is the number they asked for." }
  ]
}
```

None of these fields is drawn on a slide. They are for whoever writes the next version, a person or an agent: a reviewer can check the slides against the takeaway, and an agent asked to update the deck can read what it was meant to do before it changes a word. Your own methodology fits too. A narrative, audience, purpose or tone can be a record from your company's catalog, so every deck starts from the way your team tells a story.

## Slides and content

A slide carries its content in one of three shapes. Pick the loosest shape that says what you mean — engines handle placement.

**1. Root payload** — one content kind directly on the slide. The kind is inferred from the field present (`text`, `list`, `chart`, `table`, `image`, `video`, `code`, `metric`, `quote`, `timeline`, `diagram`); see [`content-payloads.md`](./content-payloads.md) for the full table.

```json
{
  "title": "Operating Metric",
  "metric": { "value": "42%", "label": "Review cycle reduction", "trend": "up" }
}
```

Multiple kinds at the slide root (with no explicit `type` or `blocks`) are shorthand for the equivalent `blocks`:

```json
{
  "title": "Habitat",
  "text": "Jaguars are strongly associated with water and dense cover.",
  "list": ["Rainforests and flooded wetlands", "Large defended territories"]
}
```

**2. `blocks`** — an ordered list of payloads when a slide has several pieces of content but placement should stay renderer-inferred:

```json
{
  "title": "Customer Feedback",
  "blocks": [
    { "table": { "columns": ["Theme", "Mentions"], "rows": [["Speed", 42], ["Ease of use", 31]] } },
    { "quote": { "text": "The new workflow cut review time in half.", "attribution": "Operations Lead" } }
  ]
}
```

**3. Blocks in cells** — on a slide without a layout, each block names a cell of a 3×3 grid with `region` when position matters:

```
                  start                center                  end
         +--------------------+--------------------+--------------------+
   top   |  top:start         |  top:center        |  top:end           |
         +--------------------+--------------------+--------------------+
  middle |  middle:start      |  middle:center     |  middle:end        |
         +--------------------+--------------------+--------------------+
  bottom |  bottom:start      |  bottom:center     |  bottom:end        |
         +--------------------+--------------------+--------------------+

  A bare column ("start") spans all three rows.
  A bare row ("top") spans all three columns.
  Cells span neighbors with "+" and intersect rows with columns via ":".
```

The spans compose into the slide shapes you actually want:

```
  "start" + "center+end"              "top" + "middle+bottom"
  (sidebar + main)                    (headline band + body)
  +----------+------------------+     +-------------------------------+
  |          |                  |     |              top              |
  |          |                  |     +-------------------------------+
  |  start   |   center+end     |     |                               |
  |          |                  |     |         middle+bottom         |
  |          |                  |     |                               |
  +----------+------------------+     +-------------------------------+

  "top" + "middle+bottom:start" + "middle+bottom:center+end"
  (headline band, then sidebar + main)
  +---------------------------------------------+
  |                     top                     |
  +---------------+-----------------------------+
  |               |                             |
  | middle+bottom | middle+bottom:center+end    |
  | :start        |                             |
  |               |                             |
  +---------------+-----------------------------+
```

That last shape in JSON:

```json
{
  "title": "Adoption Doubled",
  "blocks": [
    { "region": "top", "text": "Adoption doubled while support load stayed flat." },
    { "region": "middle+bottom:start", "metric": { "value": "2.1x", "label": "Adoption" } },
    {
      "region": "middle+bottom:center+end",
      "chart": { "type": "line", "data": { "columns": ["Month", "Teams"], "rows": [["Jan", 12], ["Feb", 18]] } }
    }
  ]
}
```

And the two-column shape from the grid above:

```json
{
  "title": "Operating Snapshot",
  "blocks": [
    { "region": "start", "table": { "columns": ["Metric", "Value"], "rows": [["Revenue", "$4.2M"]] } },
    { "region": "center+end", "chart": { "type": "line", "data": { "columns": ["Month", "Revenue"], "rows": [["Jan", 3.4]] } } }
  ]
}
```

A slide places every block in a cell or none. Blocks that name the same cell stack in it in source order, as a group's blocks would; two different cells on one slide must not overlap. On a slide with a layout, `region` names one of the layout's regions instead (a cell word names none: `opf/region-unknown`). A deck written for OPF 0.34 named the cells another way: `opf fix deck.opf.json -i` moves its content into blocks with `region`. Slide-level strings `title`, `subtitle`, and `tag` sit alongside whichever content shape you use, and render into the title area of the resolved template.

## Layouts are hints, not contracts

`Slide.layout` optionally references a layout record. The layout's regions describe what the template *exposes* (a title region, chart regions, image treatment) — they do not constrain what the slide may contain. This loose coupling is intentional:

- A slide may use any payloads regardless of its declared layout. Validators do not error on a slide/layout mismatch.
- When `layout` is omitted, engines compose the slide automatically from its payload or blocks (in their cells, when they name cells); that is not a finding.
- A layout reference that resolves nowhere is the warning `opf/unresolved-reference`, and the slide composes automatically. Engines never substitute a different layout.

The principle, used throughout OPF: **slides are the source of truth**. Layouts, narratives, and design records guide rendering; they never invalidate content.

## Narrative is a plan; the deck holds a pointer

A narrative is a **plan**: a story arc, its ordered **beats** (labeled segments such as `hook`, `problem`, `evidence`, `ask`) and what each beat must do. A deck is the **product**. So the plan is a narrative record and the deck holds only a pointer: `narrative` is a reference, a bare id (`"classic-story"`, `"pitch-deck"`) or `name:id` for a record of a named catalog group. A beat carries its blueprint: `type` is the slide's `Slide.type`, `layout` is its `Slide.layout`, and `instructions` and `thoughtCues` guide the author. A record's `duration { min, max }` is the talk length in minutes it suits.

Slides link themselves to beats with `Slide.beat`. Nothing forces them to, and the preview and the PPTX export draw nothing from the narrative. `validate` warns about a `slides[].beat` id the narrative does not define (`opf/unknown-beat`) and about a root `duration` outside the narrative's range (`opf/duration-outside-narrative`), and reports a beat that no slide references (`opf/unused-beat`, info).

A narrative the document defines itself is a record in `catalogs.custom.narratives`, and `narrative` names its key. There is one shape, the record:

```json
{
  "name": "Schema Pitch",
  "narrative": "technical-proof",
  "duration": 12,
  "catalogs": {
    "custom": {
      "narratives": {
        "technical-proof": {
          "name": "Technical Proof",
          "duration": { "min": 8, "max": 20 },
          "beats": [
            { "id": "contract", "name": "Contract", "type": "text", "instructions": "State what stays stable." },
            { "id": "evidence", "name": "Evidence", "type": "chart" },
            { "id": "adoption", "name": "Adoption", "type": "list" }
          ]
        }
      }
    }
  },
  "slides": [
    { "beat": "contract", "title": "The Contract", "text": "Beats describe intent without constraining slides." },
    { "beat": ["evidence", "adoption"], "title": "Proof And Ask", "list": ["One slide may cover several beats."] }
  ]
}
```

The plan is also a skeleton deck: a planner emits slides that carry `beat`, `type`, `layout`, `title` and `notes`, which is a valid deck from the start. Deck-level concerns that are not part of the storyline (`audience`, `tone`, `takeaway`, `duration`) live as siblings on the presentation root.

## Catalog references and how they resolve

Reusable design and intent records live in **catalogs**: a layout, a theme, a color scheme, a font scheme, a narrative, an audience, a purpose or a tone. The referencing fields are `Slide.layout`, `design.theme`, `design.colorScheme`, `design.fontScheme` (and the same three on `Slide.design`), `narrative`, `audience`, `purpose` and `tone`, plus the `colorScheme` and `fontScheme` a theme record names and the font schemes of a `language` object.

A reference is a bare id (`"two-column"`) or `name:id` (`"acme:hero"`), where the prefix names a group of the document's `catalogs`. URLs and `pkg:` strings are not references. A document's `catalogs` groups the records it embeds by the catalog they came from:

```json
"catalogs": {
  "default": { "source": "https://www.pptx.gallery", "layouts": { "two-column": { "name": "Two column", "regions": [{ "name": "title" }, { "direction": "row", "regions": [{ "name": "first", "accepts": ["text"], "max": 1 }, { "name": "second", "accepts": ["text"], "max": 1 }] }] } } },
  "acme": { "source": "pkg:@acme/opf-catalog", "themes": { "brand": { "name": "Brand", "colorScheme": "ocean", "fontScheme": "inter" } } },
  "custom": { "layouts": { "q4-special": { "name": "Q4 special", "regions": [{ "name": "title" }, { "name": "chart", "accepts": ["chart"], "max": 1 }] } } }
}
```

- `default` is the catalog bare ids come from. Leave it out to use the host's default catalog; `"default": "none"` turns the fallback off, so every bare id must be embedded.
- `custom` holds the records the document defines itself. It has no source.
- Any other name is an extra catalog, identified by its `source` (an HTTPS URL or a `pkg:` reference), and is the prefix its references use.
- Embedded records carry no `$schema` or `id`: the key is the id.

Every reference resolves the same way, first match wins:

```
   "layout": "two-column"                       "layout": "acme:hero"
          |                                              |
          v                                              v
   1. catalogs.custom.layouts               1. catalogs.acme.layouts
          | miss                                         | miss
          v                                              v
   2. catalogs.default.layouts              2. the catalog the host registered
          | miss                                for catalogs.acme.source
          v                                              | miss
   3. the catalog the host registered                    v
      for catalogs.default.source           opf/unresolved-reference
      (the host default when default
      is omitted; nothing when false)
          | miss
          v
   opf/unresolved-reference
```

A reference written inside an embedded record resolves in that record's own group first: acme's `brand` theme finds acme's `ocean` color scheme before the default catalog's. A reference that resolves nowhere is the warning `opf/unresolved-reference`, which names the reference and the catalog's source; the slide composes automatically and the design uses the [engine defaults](../spec/reference/engine-defaults.json). A strict export fails instead. A prefix that names no group is a validation error.

Engines never fetch a catalog. Core ships no records in its main entry: a host registers the catalogs it trusts (`{ catalogs: [gallery, acmeCatalog] }`, where `gallery` comes from `@openpresentation/gallery`, the pptx.gallery catalog; in Node, core registers it when a call names none), and authoring tools embed every record a document uses when they save it (`embed`), so a saved document renders the same anywhere, offline. See [the default catalog](default-catalog.md).

Two reference forms are accepted:

- **A reference string** for the common case: `"narrative": "classic-story"`, `"theme": "acme:brand"`.
- **Object form** for overrides on a referenced record (color schemes, font schemes, audiences, purposes and tones): `{ "id": "cool-horizon", "accent1": "#0F4C81" }` resolves the record as a base, then inline fields win per key.

`chart.type`, the `language` tag and the platform keys of `socials` are **engine vocabularies**, not catalog references: the schema validates them directly, and their labels and descriptions are catalog display metadata.

A document can carry its own records, and take records from a company catalog by name:

```json
{
  "name": "Branded Deck",
  "design": { "colorScheme": "acme-brand" },
  "narrative": "acme:quarterly-arc",
  "catalogs": {
    "custom": {
      "colorSchemes": { "acme-brand": { "name": "Acme Brand", "accent1": "#0F4C81", "light1": "#FFFFFF", "dark1": "#0B1B2B" } }
    },
    "acme": {
      "source": "https://catalogs.example.com",
      "narratives": { "quarterly-arc": { "name": "Quarterly arc", "beats": [{ "id": "result", "name": "Result" }] } }
    }
  },
  "slides": [{ "title": "Branded Deck", "beat": "result" }]
}
```

## Design in one paragraph

`design` selects a `theme` (which bundles default color scheme, font scheme, background, and dimensions) and may override any of those directly; `Slide.design` overrides the deck design per slide. More specific always wins, field by field. A color scheme sets the 12 slots of a PowerPoint theme (`accent1`, `dark1`, …) and six named colors (`positive`, `highlight`, …); a font scheme names its `heading`, `body`, `accent` and `code` fonts. Content color fields (rich-text runs, styled table cells) reference the design system by name — a scheme slot (`accent2`), a role that stands for one (`text`), or a `var:<id>` entry from the top-level `variables` map — so styled content follows a re-theme instead of freezing hex values. The full precedence chain with worked examples is in [`design-resolution.md`](./design-resolution.md).

## Assets

Binary content lives in the top-level `assets` registry, keyed by id. Content payloads and design fields reference entries with `asset:<id>` strings; asset `src` values accept HTTPS URLs, data URIs, paths resolved against the OPF file location, and pictures of a library (`opf-maps:us-states`; see [Pictures](pictures.md)).

**Slides first, files last.** People and tools read an OPF file from the top, so keep the top readable:

1. Prefer a link or a relative path (`"./images/team.jpg"`). It is one short line.
2. When the file must stand alone, put the picture's data URI in `assets` once and name it `asset:<id>` wherever it is used, never inside a slide.
3. Write `assets` as the last key of the document.

```json
{
  "slides": [{ "title": "The team", "image": { "src": "asset:team", "alt": "The team at work" } }],
  "assets": { "team": { "src": "data:image/jpeg;base64,..." } }
}
```

`opf format`, the PowerPoint and ODP import and the editor's uploads write files this way. `opf validate` reports embedded data over 1,000 characters outside `assets` (`opf/embedded-data-inline`, a warning) and an `assets` that is not last (`opf/assets-not-last`, a note); `opf fix` corrects both, and no slide draws differently. Commands that change an existing file keep its key order. In code, `readableDocument(deck)` returns the tidied document and `moveToAssetsPatch(deck)` the JSON Patch.

## Engines and icon sets that load on demand

Three parts of a deck draw from code or data that a browser bundle or an edge Worker (Cloudflare Workers, Vercel Edge) loads only when a deck needs it: diagram types ([diagrams](diagrams.md#the-engine), the `#diagram-engine` import map), the preset shape geometry ([shapes](shapes.md#loading-in-browsers-and-edge-runtimes), `#shape-engine`) and icon sets ([icons](icons.md), the static files of `@openpresentation/gallery/icon-sets` that a host registers with its catalogs, read one icon at a time). Node, Bun and Deno load the engines with core; icons always load on demand. One preload covers all three, and a host awaits it before synchronous code (`validate`, `composeSlide`, `toSvg`) reads the deck:

```js
import { ensureDiagrams, ensureIcons, ensureShapes } from "@openpresentation/opf/composition";
await Promise.all([ensureDiagrams(deck), ensureShapes(deck, { catalogs }), ensureIcons(deck, { catalogs })]);
```

`diagramsPending(deck)`, `shapesPending(deck, { catalogs })` and `iconsPending(deck, { catalogs }).sets` list what each would load. The renderer's browser fonts handle loads all three in `ensure` (its `pending` lists `diagram:<type>`, `shapes` and `icons:<set>`), so `<opf-deck>`, the player, browser export and the editor wait for them as they wait for fonts; `toPptx` loads them itself, and the CLI, the MCP and core's Node file API load them before they check or draw a deck. Until a part is loaded it draws a placeholder that is not a finding: a "Loading diagram" box, a shape's frame and text with no outline (a picture mask beyond the four built-in ones as a rectangle), and no icon chip.

## A complete small deck

Everything above, together — intent metadata, a catalog-backed narrative with beats, design, an organization and speaker, an asset-backed chart, regions, notes, and sections:

```json
{
  "$schema": "https://openpresentation.org/schema/opf/v1",
  "name": "Q3 Business Review",
  "description": "Quarterly review for the executive team.",
  "audience": "executive",
  "purpose": "decide",
  "tone": "formal",
  "language": "en-US",
  "narrative": "qbr",
  "takeaway": "Approve the expanded rollout budget.",
  "duration": 20,
  "organization": {
    "id": "acme",
    "name": "Acme Corp",
    "domain": "acme.com",
    "socials": { "linkedin": "acme" }
  },
  "speaker": { "id": "alice", "name": "Alice Chen", "role": "VP Operations", "organization": "acme" },
  "design": {
    "theme": "studio",
    "colorScheme": "forest-green",
    "footer": { "start": { "text": "{{organization.name}}" }, "end": { "text": "{{slide.number}}" } }
  },
  "slides": [
    {
      "layout": "cover",
      "beat": "objectives",
      "title": "Q3 Business Review",
      "subtitle": "Operations — October 2025"
    },
    {
      "beat": "performance-headline",
      "title": "Adoption Doubled",
      "blocks": [
        { "region": "start", "metric": { "value": "2.1x", "label": "Quarter-over-quarter adoption", "trend": "up" } },
        {
          "region": "center+end",
          "chart": { "type": "line", "data": { "columns": ["Month", "Active Teams"], "rows": [["Jul", 8], ["Aug", 12], ["Sep", 17]], "datasource": { "src": "asset:adoption-csv" } } }
        }
      ],
      "notes": "Pause here; this is the slide the decision hangs on."
    },
    {
      "beat": "risks",
      "section": "Decision",
      "title": "What Could Go Wrong",
      "list": [
        "Capacity: two regions are at 85% utilization.",
        {
          "text": "Churn risk in the legacy tier.",
          "description": "Mitigation: migration incentives ship in November."
        }
      ]
    },
    {
      "beat": "asks",
      "title": "The Ask",
      "text": "Approve $1.2M to expand the rollout to all regions in Q4."
    }
  ],
  "assets": {
    "adoption-csv": { "src": "./data/adoption.csv", "alt": "Monthly adoption data" }
  }
}
```

The beat ids (`objectives`, `performance-headline`, `risks`, `asks`) come from the `qbr` narrative record; the theme, color scheme and layout resolve in the default catalog the host registers (or in the records the saved deck embeds), and the chart type is an engine vocabulary. For a fixture that exercises the full surface in one file, see [`examples/technical/full-feature-tour.opf.json`](../examples/technical/full-feature-tour.opf.json).

## Validation philosophy

Two layers, with a deliberate split:

- **Schema errors** for structural problems: wrong types, overlapping cells, a block in a cell beside one in none, payloads mixing incompatible content kinds, a payload missing concrete content, duplicate slide or payload ids.
- **Warnings** for advisory drift: references that resolve nowhere (`opf/unresolved-reference`), unknown `var:` variable references and unrecognized run colors, narrative/slide mismatches. These never make a document invalid.

`validate` from `@openpresentation/opf` applies both layers locally and, beyond them, checks references, accessibility, layout and content ([validate](validate.md)).

## Where to go next

- [`schema-reference.md`](./schema-reference.md) — every field of every object in the presentation schema.
- [`catalog-schema-reference.md`](./catalog-schema-reference.md) — every field of every catalog record schema.
- [`content-payloads.md`](./content-payloads.md) — payload shapes and inference rules with examples.
- [`diagrams.md`](./diagrams.md) — Mermaid diagrams: when to use one, supported families, styling, sizing and export.
- [`design-resolution.md`](./design-resolution.md) — the design precedence algorithm.
- [`examples.md`](./examples.md) — guide to the example decks under `examples/`.

Then write a deck, commit it, revise it, and read the diff. A two-line diff for a two-word change is the whole argument for the format.
