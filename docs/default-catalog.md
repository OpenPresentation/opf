# Catalogs and the gallery package

OPF 0.15 keeps catalogs out of the engine. A document embeds every record it uses, hosts register the catalogs they
trust, and core ships no records. The **default catalog** is the npm package **`@openpresentation/gallery`**, authored in
`packages/gallery` of this repository (RR-78, moved in by MR-23) and released with the other packages under one shared version;
pptx.gallery presents it and consumes the published package. Core and the CLI
depend on it and register it in Node; core has no `/catalog` subpath (removed in 0.19, with no alias).

This page is the contract: the document shape, the one resolution rule, how hosts register catalogs, the authoring
helpers, the diagnostics, and who authors and releases the gallery package. The design behind it is
[0.15-design.md](programs/format-audit/0.15-design.md).

## Catalogs in a document

`catalogs` groups the records a document embeds by the catalog they came from. Inside a group, records are keyed by
kind and then by id:

```json
"catalogs": {
  "default": {
    "source": "https://www.pptx.gallery",
    "layouts": { "two-column": { "name": "Two column", "regions": [{ "name": "title" }, { "direction": "row", "regions": [{ "name": "first", "accepts": ["text"], "flow": "auto" }, { "name": "second", "accepts": ["text"], "flow": "auto" }] }] } },
    "themes": { "studio": { "name": "Studio", "colorScheme": "studio", "fontScheme": "figtree" } }
  },
  "acme": { "source": "pkg:@acme/opf-catalog", "layouts": { "hero": { "name": "Hero", "regions": [{ "name": "title" }, { "name": "media", "accepts": ["image"], "max": 1 }] } } },
  "custom": { "layouts": { "q4-special": { "name": "Q4 special", "regions": [{ "name": "title" }, { "name": "chart", "accepts": ["chart"], "max": 1 }] } } }
}
```

- **`default`** is the catalog bare ids come from. It needs a `source` when it holds records. Omitted: bare ids fall
  back to the host's default catalog. `"default": "none"`: no catalog fallback at all, so every bare id must be embedded.
- **`custom`** holds the records the document defines itself. It has no source. Forking a catalog record copies it here
  under a new id, so the change of ownership is visible.
- **Any other name** (lowercase kebab-case) is an extra catalog, identified by its `source`: an HTTPS URL or a `pkg:`
  package reference. The name is the prefix its references use (`acme:hero`).
- The kinds are `layouts`, `themes`, `colorSchemes`, `fontSchemes`, `narratives`, `audiences`, `purposes` and `tones`.
- An embedded record has the fields of its kind's companion schema without `$schema` and `id` (the key is the id), and
  without the catalog's `x-*` display metadata. `validate` checks each one against the companion schema
  (`opf/catalog-record`).

## References

Every content reference is a bare `id` or `name:id`, and every prefix must name a group (`opf/undeclared-catalog`
otherwise, a format error that engines reject at their format check). URLs and `pkg:` strings are not references; a named group replaces them. The references are
`Slide.layout`, `design.theme`, `design.colorScheme` (or its `id`), `design.fontScheme` (or its `id`), the same three on
`Slide.design`, `narrative`, `audience`, `purpose` and `tone` (a string or an object's `id`), a theme record's
`colorScheme` and `fontScheme`, the `extends` of a theme, color scheme or font scheme ([Records that build on a
record](extends.md)), and a `language` object's `fontScheme` and `googleFontScheme`. An `audience` or
`purpose` string that is not an id (it has spaces, capitals or punctuation) is free text, never looked up.

## Resolution

One rule for every kind; nothing is ever fetched:

1. A bare id: `catalogs.custom`, then the records embedded under `catalogs.default`, then the catalog the host
   registered for `default.source` (the host's default catalog when `default` is omitted; nothing when it is `false`).
2. `name:id`: the records embedded under `catalogs.<name>`, then the catalog the host registered for its `source`.
3. A reference written inside an embedded record (a theme's `colorScheme`) resolves in that record's own group first,
   so acme's `brand` theme finds acme's `ocean` before the default catalog's.
4. Otherwise the reference is **unresolved**: the `opf/unresolved-reference` warning names the reference and the
   source it was looked for in, a slide composes automatically, and a design uses the engine default. A strict export
   fails with the same reference.

A record embedded under `catalogs.default` or a named group whose registered catalog has no record of that kind and id is the warning `opf/catalog-record-not-in-source`: it is the document's own record and belongs in `catalogs.custom`. The check is silent when no catalog is registered for the group's source, for a record the catalog has with other content (an update difference) and for `custom`; rendering is unchanged.

A slide with no `layout` is automatic composition, not a missing reference, and has no finding. Engines never
substitute a different layout for one that does not resolve.

## Registering catalogs

Every entry point that resolves references takes the same option, `catalogs`: the catalogs the host registered,
matched by `source`.

> **The host-default rule.** The first registered catalog is the default for documents that omit `catalogs.default`:
> their bare ids resolve in `custom`, then in that catalog. A document whose `default` names a `source` uses the
> registered catalog with that source, and nothing when the host did not register it, even if it registered others.
> `"default": "none"` uses no catalog for bare ids. Without the `catalogs` option the browser build and every engine
> register nothing, so only what the document embeds resolves; in Node, core's file API and `validate`,
> `createValidator().validate`, `stats`, `paginate`, `embed` and `edit` register `gallery`, as the CLI does. Hosts (the CLI, the editor app, the sites)
> register `@openpresentation/gallery`; libraries and engines pass the option through.

```js
import { validate, resolveSlideContext, paginate, embed } from '@openpresentation/opf';
import { gallery } from '@openpresentation/gallery';

const catalogs = [gallery, acmeCatalog]; // acmeCatalog = { source: 'pkg:@acme/opf-catalog', layouts: { hero: { … } } }
validate(document, { catalogs });
resolveSlideContext(document, 0, { catalogs, strictReferences: true }); // throws OPFUnresolvedReferenceError
paginate(document, { catalogs });
```

A registered catalog has the shape of a document group with `source` required: `{ source, layouts?: { <id>: record },
themes?, … }`. Records may keep their `x-*` display metadata there; embedding strips it. `resolveSlideContext`,
`paginate`, `validate`, `stats`, `resolveScriptFonts` (`/composition`), `resolveReference`, `catalogRecords`, `embed`,
`copySlides`, `moveToCustom` and `updateFromCatalog` all take it, and opf-render, opf-pptx and opf-editor pass it through to core, so a
record a host registers resolves the same in preview, editor and export. Without it only what the document embeds
resolves. A `catalogs` value that is not an array of registered catalogs throws `OPFCatalogsOptionError`
(`code: "invalid-catalogs"`) at every entry point. `resolveSlideContext(...).resolved.provenance` (and
`resolveDesignRecords(...).provenance`) says where each resolved layout, theme, color scheme and font scheme came from
(`{ kind, reference, id, group, source?, origin }`, origin `document` or `host`), so engines record provenance without
resolving again.

`@openpresentation/gallery` exports:

| Export | What it is |
| --- | --- |
| `gallery` | The content records, keyed by kind and id, registered under `GALLERY_SOURCE` |
| `GALLERY_SOURCE` | `https://www.pptx.gallery` |
| `CATALOG_SCHEMA` | The version of core's catalog record schemas the records target (also `opf.catalogSchema` in its `package.json`) |
| `catalogDisplay` | Display metadata for pickers: `chartTypes`, `languages` and `socialPlatforms` by id |
| `catalogIndexes` | Each kind's `index.json` |
| `catalogManifest` | A content hash per kind, and the pptx.gallery commit of the one-time 1.x snapshot (never re-synced: records have been authored in the gallery package since 2.0.0) |

`@openpresentation/gallery/previews` exports the static SVG layout previews: `layoutPreviews`, `layoutPreviewIndex`,
`layoutPreviewSlugs`, `getLayoutPreview` and `hasLayoutPreview` for each layout's sample slide on the default theme, and
`darkLayoutPreviews`, `darkLayoutPreviewIndex` and `getLayoutPreview(id, "dark")` for the same slide on the dark theme.
`layoutPreviewSamples` names the photographs a preview embeds, with their license.

The region-list source contract (FA-33) reads catalog record generation `CATALOG_SCHEMA = 5` (exported from core).
This package compatibility generation is separate from the layout schema URI: layout records retain
`https://openpresentation.org/schema/opf-layout/v1` and per-kind `schemaVersion: 1`. Generation 4 refuses
generation-3 Gallery records because `areas`, `columns`, `rows` and the `regions` map no longer validate; like generation 3
(nested area arrays) it does not introduce a new schema URI. Generation 5 (OPF 0.40) refuses generation-4 font schemes,
which name `major` and `minor` where records now name `heading` and `body`; `opf fix` rewrites an embedded copy.

Core reads catalog schema `CATALOG_SCHEMA` (exported from its root) and the gallery declares the one its records target
(`CATALOG_SCHEMA`, `opf.catalogSchema`). The eight packages release in lockstep at one version, so there is no runtime
check (the former `gallery-schema-mismatch` refusal of the Node defaults and the CLI was removed in MR-62, with no alias):
`pnpm check:catalog-schema` fails the build when the two constants differ. A third-party catalog still declares its own
generation the same way. No browser entry of core imports catalog data; `pnpm check:catalog-free` holds that with an
esbuild metafile budget.

OPF 0.19 removed `@openpresentation/opf/catalog` (`defaultCatalog`, `DEFAULT_CATALOG_SOURCE`, `catalogDisplay`,
`catalogIndexes` and the layout previews) and core's `spec/catalogs/` and `spec/previews/` files, with no alias: import
the same records from `@openpresentation/gallery`, where `defaultCatalog` is `gallery` and `DEFAULT_CATALOG_SOURCE` is
`GALLERY_SOURCE`.

## Authoring helpers

- **`embed(document, { catalogs })`** embeds each referenced record once, in the group it resolves in, together with
  the records it references (a theme's color and font schemes, and the records they build on). A bare id from the host default goes under
  `catalogs.default` with the catalog's source. Records already embedded are kept as they are, except a copy of a built-in
  layout from before OPF 0.35 that fails the layout schema: `catalogs.default` mirrors the built-in records, so it takes the
  current record first (`refreshed`; see [the 0.35 migration note](migrations/0.35.md#self-contained-decks-embedded-copies-of-built-in-layouts)); a copy
  from 0.35 to 0.37 keeps its own values in the 0.38 title keys; `x-*`, `$schema` and `id` are stripped. It returns `{ document, added, refreshed, unresolved }` and is idempotent. Authoring tools call it on save and
  export; `opf embed` does it on the command line.
- **`copySlides(from, to, indexes, { catalogs, at })`** copies slides with their records. Groups match by `source`, not
  by name: references are rewritten to the target's name for that source, and a missing group is added (renamed
  `<name>-2` when its name is taken). A source document without `catalogs.default` inherits the host default's
  source; when the target's default has another source, or is `false`, that catalog is added to the target as a named
  group and the copied bare references get its prefix, so copied slides never change catalog. A record the target
  already has with the same content is reused. A `custom` id
  the target uses for different content is renamed `<id>-2`. A catalog record whose revision differs from the one the
  target resolves moves into `custom` as `<id>-2`, so the copied slides look the same, and is listed in `renamed`.
  `renamed` lists only the records a call creates under a new id: a later copy that reuses one is not a rename.
- **`moveToCustom(document, { kind, reference }, { catalogs })`** moves a record embedded under `default` or a named
  group into `custom`: the fix `opf/catalog-record-not-in-source` suggests. Every reference that named it is rewritten
  to name it in `custom`, and its own references keep naming what they named. It keeps its id unless `custom` holds a
  different record under it (then `<id>-2` and up, reported in `renamed`; an identical one is reused). It returns
  `{ document, from, to, references, patch, renamed? }`, where `patch` is RFC 6902 for review and undo, and throws
  `OPFMoveToCustomError` (`invalid-reference`, `already-custom`, `not-embedded`, `invalid-id`). Fork:
  `moveToCustom(document, ref, { id })` copies the record into `custom` under the new id (`<id>-2` on conflict) and
  rewrites every reference to the copy, qualified references inside other records included, so the original is dropped
  from its group; an editor calls it on the first edit of a catalog record and applies the edit to the copy.
- **`updateFromCatalog(document, catalogs, refs?)`** compares the records embedded under `default` and the named groups
  with the registered catalogs' current ones and returns `{ changes, patch }`. A change says which `version` the deck has
  (`embeddedVersion`) and which one the catalog is at (`currentVersion`); a catalog older than the deck's copy is no change. Nothing changes until the author applies
  `patch` (`applyPatch`); `custom` records are never compared.
- **`resolveReference`**, **`parseReference`** and **`catalogRecords`** (the records a picker can offer, with the
  reference to write for each) are the building blocks.

## Engine vocabularies and engine defaults

Values an engine must understand to draw are not catalog references:

- `chart.type` is a schema enum;
- the keys of `Organization.socials` and `Speaker.socials` are a schema enum, linked with URL patterns in code;
- `language` is a BCP-47 tag (or a `Language` object with a `bcp47` tag); engines know the script, direction, OOXML
  culture tag and default script fonts of the vocabulary's tags and infer the script of any other well-formed tag.

They are listed in [`spec/reference/engine-vocabularies.json`](../spec/reference/engine-vocabularies.json) and exported
as `CHART_TYPES`, `SOCIAL_PLATFORMS` and `LANGUAGES`. Their labels, descriptions and icons stay in the catalog as
display metadata (`catalogDisplay`).

When nothing names a theme, color scheme or font scheme, or a reference resolves nowhere, every engine draws with the
same engine defaults: [`spec/reference/engine-defaults.json`](../spec/reference/engine-defaults.json), exported as
`ENGINE_DEFAULT_THEME`, `ENGINE_DEFAULT_COLOR_SCHEME` and `ENGINE_DEFAULT_FONT_SCHEME`. They are the drawing fields of
the gallery's default theme `studio` (its off-white `light1` background, widescreen size and variants), its `studio` color
scheme and the `figtree` font scheme, compiled into code (DD-07b), so a deck that names no theme draws as one that names
`studio`, with or without the gallery registered.

## Ownership

- **The gallery package owns every catalog record.** Since gallery 2.0.0 records, layouts and theme variants are authored
  by pull requests in `packages/gallery` (the product statement "pptx.gallery owns every default record" is retired, D11 of the
  monorepo program: the site presents the catalog, it does not author it); each id has one owner. Its
  display metadata lives under `x-*` members. pptx.gallery (the site, a separate repository) consumes the published package,
  adds its own presentation overlay and does not write records. A record that needs an engine change is one pull request,
  tested by one `verify` run.
- **The gallery package owns the records and releases with the other packages.** `packages/gallery` is a tracked package of this repository (the monorepo program, D13): records, layouts and theme variants are authored by pull request here, its manifest holds a content hash per kind and the commit of the one-time 1.x snapshot from pptx.gallery, and it takes the repository's one shared version line (0.26.0 and later; gallery 1.0.0 to 5.0.0 stay on npm). The earlier `pnpm install` materializer of ignored fixtures is gone.
- **A host chooses its catalog version.** Hosts register the catalog they choose; documents carry the records they were
  saved with. The packages are released together, so the pair a release ships (core and the gallery at the same version) is
  tested together.

## The `@openpresentation/gallery` package

RR-78: the same records are published as the npm package
[`@openpresentation/gallery`](https://www.npmjs.com/package/@openpresentation/gallery) from `packages/gallery`, with the
repository's one shared version (from 0.26.0; the earlier independent line ended at 5.0.0). A record change is an ordinary
pull request (`catalog/<kind>/<id>.json` plus its index entry, then `pnpm rehash` and `pnpm previews` in the package, checked
by `pnpm check:changed`); a `changes/<slug>.md` fragment records it and the release workflow publishes it with the rest:

```js
import { gallery } from '@openpresentation/gallery';
validate(document, { catalogs: [gallery] });
```

`gallery` replaces what `@openpresentation/opf/catalog` exported as `defaultCatalog` (`source` and the eight content kinds, records
keyed by id without `$schema`, `id` or `x-*`); the package also exports `GALLERY_SOURCE`, `CATALOG_SCHEMA`,
`catalogDisplay`, `catalogIndexes` and `catalogManifest`, and `/previews`. New records and changed drawings go in any release; a
changed drawing is declared in the `changes/` fragment, so the release notes name it. An id removed or renamed or a record schema
change is declared too and makes the release a minor one (a patch is refused). The pixel-stability check
(`pnpm check:stability`, against the `latest` release) enforces both.
From OPF 0.19 core and the CLI depend on it (`workspace:^` in this checkout, published as `^X.Y.Z` of the same release), core's
Node defaults register `gallery`, and core drops `/catalog` and `spec/catalogs/`. Gallery 1.0.0 to 5.0.0 stay on npm and
are never deprecated, because published core 0.25.0 depends on `^5.0.0`; the shared line cannot use those versions again
(the first stable major of all six packages is 6.0.0; see [the release process](release-process.md)).

### Theme variants (gallery 4)

A theme record may list `variants`, an array of `{ "id", "name", "variant" }` whose `variant` is a value of `design.variant`
(a background slot such as `"dark1"`, or `{ "background", "accents" }`; the same definition, `ColorVariant` in
`opf.schema.json`, validates it). The wave 1 themes (DD-07) give four each, named for their grounds: `studio` has `light`, `sand`, `accent` and
`ink`; `night` has `dark`, `panel`, `light-break` and `light`; `gazette` has `light`, `cream`, `accent` and `moss`. The
gallery's earlier themes `minimal`, `classic` and `bold`, removed in DD-07 and restored beside them on 2026-12-18 at the
owner's request, keep their four: `light`, `light-alt`, `dark` and `dark-alt`. A picker offers them and writes the chosen `variant` into `design.variant`; documents never store the id, and
the engines read only `design.variant`. Light and dark are therefore variants of every theme, and gallery 4 has no `dark`
theme: `design.theme: "dark"` is an unresolved reference (`opf/unresolved-reference`). Use the dark theme `night`, or a theme with
a dark variant, for example `{ "theme": "studio", "variant": "dark2" }` (studio's ink).

The six business themes of OPF 0.40 (`boardroom`, `sidebar`, `keynote`, `swiss`, `atelier`, `signal`) list three or four variants each, and set `backgrounds`, so their covers, sections,
quotes and closings follow the theme rather than the layout.

### Furniture is off; a theme has one mark (DD-06)

No default sets page furniture. The engine draws no header, footer, slide number, section label, logo tile or watermark
unless the deck's `design` names one, no theme, layout or font-scheme record adds one, and the starter and the gallery
example decks set none (designed decks rarely repeat any of them: the design-defaults target T6 allows a page number on at
most 0.12 of a deck's slides and a fixed eyebrow on at most 0.17). The furniture example is
`examples/technical/header-footer-logo-set.opf.json`, which sets a header, a footer and a watermark itself.

What recurs instead is one small mark per theme. Today every wave 1 theme has the same kind, because the only mark a
record can ask for is the title region's `rule` of a layout record (LH-130): a short rule (80 by 5 px at a 720 px short
edge) above the display title of a cover, a section, a statement, a closing and the other role layouts, never on a
content slide and never together with a tag. The theme gives it its color:

| Theme | Its one mark | Drawn as |
| --- | --- | --- |
| `studio` | A short sea-green rule above display titles | `accent1` on the off-white and sand grounds; the text color on the ink and sea-green grounds, where the accent is under 4.5:1 |
| `night` | A short citron rule above display titles, the theme's "one accent used as a line" | `accent1` on charcoal and panel; `accent6` on the light break |
| `gazette` | A short brick rule above display titles | `accent1` on paper and cream; the text color on the moss and brick grounds |

The restored themes `minimal`, `classic` and `bold` draw the same rule from the same layout records, in their own
`accent1` where it reads and in the text color where it does not.

A deck that needs more (a page number for a printed handout, a confidentiality line) sets `design.footer` itself; that
is the deck's choice, not a theme default, and a deck with a footer on every slide is outside T6 unless the page number
is its theme's one mark. A theme record has no key for furniture or for its mark, so a theme cannot yet choose another
one (a hairline with a small page number would suit `gazette`, a rule under every content title `studio`): that needs the
format item F6. Until then do not imitate a mark with an overlay or a per-slide patch (P0.10).

## Review checklist for records (design clichés)

LH-37. A reviewer applies this list to every new or changed theme, color scheme, font scheme and layout record (and to its previews) before approving the pull request. Each line is a default that makes a deck look generated; a record that has one needs a stated reason in the pull request, or a change. The list is about what a record sets: a record cannot opt out of what the engine draws, which the [layout-harvest program](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/programs/layout-harvest/README.md) tracks as engine items.

1. **No accent line under titles.** No short rule, bar or underline under a title or tag, whether a layout region, a theme decoration or a preview. Hierarchy comes from size, weight and space.
2. **No decorative side stripes on cards.** A card or `surface` is a fill or an outline, not a fill with a colored bar down one edge.
3. **No default gradient backgrounds.** A theme background is a color-scheme slot (`light1`, `dark1`, ...) or a picture the user chose. A gradient is a deliberate, named variant of one theme and never the default; check the record and its previews.
4. **No centered body text.** Center only a statement or a number (`design.title.align` / `align: "center"` on those layouts); a cover, a section and a closing set their display title at the start edge, low on the slide (LH-130, LH-155). A layout whose body is a list, a table, a paragraph or code stays start-aligned, in a right-to-left deck too.
5. **No emoji.** None in a record's names, descriptions, keywords, sample content or previews, and none standing in for an icon or a bullet.
6. **Not "cream, serif and terracotta" by default.** A scheme with a warm off-white `light1`/`light2` (hue 30-55, saturation 20% or more, lightness 88-97%) together with a terracotta accent (hue 8-28, saturation 35-75%, lightness 35-60%) and a theme that pairs it with a serif font scheme is the assistant-generated look. Offer it only with a reason, and never as a theme default.
7. **No low-contrast tints.** Compute the WCAG contrast ratio of each pair (DD-01 restated the accent rules):
   - `dark1` on `light1` and `light1` on `dark1` at least 7:1, and `dark2` against `light1` at least 4.5:1 (it is a text and a background color);
   - `accent1`, the lead, at least 4.5:1 on the content ground (`light1`, or `dark1` for a scheme made for a dark ground such as `night`), so it carries text and rules and light text reads on an `accent1` section ground;
   - `accent2`, the lead's voice on the deep ground, at least 3:1 on `dark2`;
   - no accent under 1.5:1 against either `light1` or `dark1` (such a slot is invisible as a line, a marker or a bar; chart fills are adjusted to 3:1 by the engine, shapes and text are not);
   - `light2` visibly different from `light1` (at least 1.05:1), since it is the surface of cards and bands; an identical or near-identical `light2` makes a card disappear.

A record that fails a line is listed in the pull request with the line number and the measured value. The review does not edit other records: it opens a follow-up item for each.

## Endpoints

| Request | Response |
| --- | --- |
| `GET https://www.pptx.gallery/<kind>/index.json` | Catalog index |
| `GET https://www.pptx.gallery/<kind>` with `Accept: application/json` | Same catalog index |
| `GET https://www.pptx.gallery/<kind>/<id>.json` | One published record |
| `GET https://www.pptx.gallery/<kind>/<id>` with `Accept: application/json` | Same record |
| Either URL from a browser | The gallery's HTML page |

Engines never call these. A host may, to build the catalog it registers. Catalog files are served with
`Access-Control-Allow-Origin: *`, and negotiated URLs send `Vary: Accept`. The older
`https://www.pptx.gallery/api/<dimension>.json` envelopes carry the gallery's presentation data in its own shape; they
are not OPF records and link their catalog index with `Link: <…/<kind>/index.json>; rel="alternate"`.

## Kinds

| `<kind>` (URL and snapshot directory) | Key | Record schema | Role | Snapshot mode |
| --- | --- | --- | --- | --- |
| `audiences` | `audiences` | `opf-audience/v1` | content, `audience` | mirror |
| `color-schemes` | `colorSchemes` | `opf-color-scheme/v1` | content, `design.colorScheme` | mirror |
| `font-schemes` | `fontSchemes` | `opf-font-scheme/v1` | content, `design.fontScheme` | mirror |
| `layouts` | `layouts` | `opf-layout/v1` | content, `Slide.layout` | authored in `packages/gallery` |
| `narratives` | `narratives` | `opf-narrative/v1` | content, `narrative` | mirror |
| `purposes` | `purposes` | `opf-purpose/v1` | content, `purpose` | mirror |
| `themes` | `themes` | `opf-theme/v1` | content, `design.theme` | mirror |
| `tones` | `tones` | `opf-tone/v1` | content, `tone` | mirror |
| `chart-types` | `chartTypes` | `opf-chart-type/v1` | display metadata for `chart.type` | mirror |
| `languages` | `languages` | `opf-language/v1` | display metadata for `language` | mirror |
| `social-platforms` | `socialPlatforms` | `opf-social-platform/v1` | display metadata for `socials` keys | mirror |

Record schema ids are `https://openpresentation.org/schema/<name>`. A font scheme's `languages` list holds BCP-47 tags.

## Index and record shape

An index validates against `spec/schemas/catalog-index.schema.json`:

```json
{
  "$schema": "https://openpresentation.org/schema/opf-catalog-index/v1",
  "kind": "tones",
  "version": "1",
  "description": "…",
  "contentSha256": "b5a8d093…",
  "records": [{ "id": "formal", "name": "Formal", "summary": "…", "file": "formal.json" }]
}
```

- `records` is in canonical order. `file` is relative to the index.
- `version` is the index format version.
- `contentSha256` is the lowercase hex SHA-256 of the canonical JSON of the full records in index order, with every
  top-level `x-*` member removed. Canonical JSON sorts object keys and has no insignificant whitespace (`canonicalJson()`
  in `scripts/catalog-snapshot.mjs`). The bundled index and the published index carry the same value for a mirrored kind.

A **published record file** names its companion schema in `$schema` and carries its `id`; `validateCatalogRecord(kind,
record)` checks one. Publishers may add top-level `x-*` members (pptx.gallery puts page URLs, mood tags, contrast
notes and font stacks in `x-gallery`); the snapshot never carries them. The copy a document embeds has neither
`$schema` nor `id` nor `x-*` members.

Before v1 an id is renamed or removed outright: there are no deprecated records, aliases or redirects. A document that
names a retired id gets `opf/unresolved-reference`.

## Historical snapshot (before 0.19)

Before 0.19, Core stored the snapshot at `spec/catalogs/manifest.json` (schema `spec/schemas/catalog-manifest.schema.json`):

```json
{
  "publisher": "https://www.pptx.gallery",
  "source": { "repository": "https://github.com/Data-Advantage/pptx-gallery", "commit": "<sha>", "path": "public" },
  "kinds": {
    "tones": { "mode": "mirror", "records": 7, "contentSha256": "…", "gallery": { "records": 7, "contentSha256": "…" } }
  }
}
```

That historical snapshot used `mirror` for every kind and held every record the gallery published (278 layouts at that checkpoint). The `packages/gallery` package owns the snapshot and the 36 v2 layout templates; core consumes the package, and the records are tracked in this repository. No browser entry of Core imports catalog records (`pnpm check:catalog-free`).

The 1.x design synchronized the snapshot from pptx.gallery and refused a publisher that stopped serving a held id
(waived per id with `--allow-removed`). That sync was retired with gallery 2.0.0; a record is now removed by a pull
request that deletes it and its index entry, and the stability check requires the removal to be declared and the release to be a minor version.

### Updating it

Edit records by pull request in `packages/gallery`: change the record and its index entry, run `pnpm --filter @openpresentation/gallery rehash` and `previews`, and add a `changes/<slug>.md` fragment (`packages: [gallery]`; a drawing change is declared with `drawing:`, see `changes/README.md`). The package is released with the other five under the repository's one shared version. `pnpm check:spec` and `pnpm check:catalog` verify the indexes, manifest and records, and `pnpm check:stability` holds a drawing change or a removed id to the declaration rule. Core's browser entries remain catalog-free (`pnpm check:catalog-free`).

### Palette discipline (`pnpm check:palette`)

LH-36: `scripts/check-palette.mjs` reads every color-scheme record in `packages/gallery/catalog/color-schemes/` and holds it to the palette rules of the Slides and pptx guidance. It changes no record. A new or edited scheme is checked by `pnpm check:changed`.

| Rule | Level | What it checks |
| --- | --- | --- |
| `contrast-base` | fails | `dark1` on `light1` reaches 7:1 (the body text pair) |
| `contrast-surface` | fails | `dark2` as a background reaches 4.5:1 with `light1` text, `light2` with `dark1` text |
| `accent-lightness` | fails | `accent1` and `accent2`, the pair that must be told apart, differ in OKLCH lightness by at least 0.08, not only in hue |
| `pure-neutral` | fails | a slot is exactly `#000000` or `#FFFFFF` (DD-01, decision P0.6: default schemes use toned neutrals only) |
| `contrast-band` | fails | the body pair `dark1`/`light1` lies inside 7-13:1 for a scheme drawn on `light1` and inside 11-15:1 for one drawn on `dark1` (`DARK_GROUND_SCHEMES` in the script: `night`) (DD-01, decision P0.6) |
| `accent-close` | report | any accent 1 to 6 pair (other than a repeated color) within 0.05 in OKLCH lightness |
| `red-green` | report | `accent1` and `accent2` are a red and a green (hue, chroma at least 0.08) within 0.1 in lightness: a color-blind risk |

The failing rules guard readability, so they stop a merge; the report rules are guidance and print to stdout only (`--quiet` hides them; `--summary <file.md>` writes them as a markdown table for a PR). A scheme that already fails a rule and is not fixed in the pull request that adds the check is listed, with its reason, in `scripts/palette-known-failures.json`; the check fails when a new record fails and when a listed record no longer does (remove the entry then). Today none is listed: DD-01 reworked every scheme to the rules above. Fixing a listed scheme is a gallery drawing change and is declared in its fragment.

## Reconciliation status

The per-kind divergence between the gallery and this snapshot is in
[`programs/font-fidelity-everywhere/ff-37-catalog-divergence.md`](https://github.com/OpenPresentation/opf/blob/d7486ce6fe43a7db2f412a6e133a8a0a6b06ab8d/docs/programs/font-fidelity-everywhere/ff-37-catalog-divergence.md).
