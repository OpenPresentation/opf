# Records that build on a record

A theme, a color scheme or a font scheme can build on another one and write only what differs. `extends` names the record
below it. When the record below changes, everything that builds on it follows.

```json
{
  "design": { "theme": "acme" },
  "slides": [{ "title": "Results" }],
  "catalogs": {
    "custom": {
      "themes": { "acme": { "name": "Acme", "version": 3, "extends": "studio", "colorScheme": "acme" } },
      "colorSchemes": { "acme": { "name": "Acme", "version": 2, "extends": "studio", "accent1": "#0B5FFF" } }
    }
  }
}
```

Acme's color scheme is the `studio` scheme with one other color. Acme's theme is the `studio` theme with that scheme.

## How two records combine

- What a record writes replaces what the record below it says. Objects combine key by key, so a theme that sets
  `design.title.align` keeps the title's other settings.
- A list replaces the whole list: `variants`, `languages` and gradient stops are never mixed.
- A background, a fill, a gradient, a pattern, a shape and a variant's settings are replaced whole, so no half of an old
  gradient stays behind a new color.
- `name`, `summary`, `description`, `keywords`, `preview` and `version` belong to one record and are never taken from below.
- `extends` is a reference like any other: a bare `id` or `name:id`. Inside an embedded record it looks in the record's own
  group first ([Resolution](default-catalog.md#resolution)). The schemes a base theme names stay the ones it was written with.
- To change a default theme under its own id, name its group: `"studio": { "extends": "default:studio" }` in `custom`.
  The deck then also has `catalogs.default` with its `source`, as every `name:` needs its group. A default theme keeps
  naming the default scheme, so the deck names a changed scheme itself: `"colorScheme": "studio"`.
- A font scheme writes `heading` and `body` unless it builds on another one.
- Layouts do not build on each other.

What the deck writes beside the reference (`"colorScheme": { "id": "acme", "accent2": "#FFB000" }`) still wins over the
combined record. The rest of the order is in [Design resolution](design-resolution.md).

## Mistakes

| In the file | What happens |
| --- | --- |
| Records that build on each other in a circle, or more than eight below one record | `opf/extends-chain`, an error |
| A record below that is not found | `opf/unresolved-reference`, a warning. The engine default fills what is missing |

Tools still draw such a deck with what they can read.

## Versions

`version` is a whole number that the author of a theme or scheme raises with each change. A deck keeps the copy it was saved
with, and no tool updates it by itself. `updateFromCatalog` compares the copies with the catalog and lists each one that
changed, with the version the deck has (`embeddedVersion`) and the catalog's (`currentVersion`), so a tool can offer
"Acme 3 is out, this deck has 2". A catalog that is older than the deck's copy offers nothing.

## Decks stay complete

`embed` (and `opf embed`) puts a record into the deck as it is written, together with every record it builds on, so the deck
opens the same with no catalog at hand. `copySlides` and `moveToCustom` keep the chain too, and a PowerPoint file carries it.

## In code

```js
import { gallery } from '@openpresentation/gallery';
import { recordValueOrigins, resolveReference, writtenRecord } from '@openpresentation/opf';

const found = resolveReference(deck, 'colorSchemes', 'acme', { catalogs: [gallery] });
found.record;                                 // the whole scheme, with everything it builds on
writtenRecord(found);                         // only what the record itself writes
recordValueOrigins(found).get('/accent2').id; // "studio": the record that gives the value
```
