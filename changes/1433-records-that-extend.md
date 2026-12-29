---
type: added
packages: [opf, pptx, cli]
---
Themes, color schemes and font schemes that build on another one ([#1433](https://github.com/OpenPresentation/opf/issues/1433)): `"extends": "studio"` takes everything the record does not write itself from the record it names ([docs/extends.md](https://github.com/OpenPresentation/opf/blob/main/docs/extends.md)).
- Objects combine key by key; a list, a background and a fill replace what is below. A chain in a circle, or with more than eight records below, is the error `opf/extends-chain`.
- `version` numbers a theme or scheme. `updateFromCatalog` reports the version a deck has and the one the catalog is at, and never goes back to an older one.
- A deck embeds every record of the chain, so it opens the same with no catalog.
- `resolveReference` returns the whole record. New: `writtenRecord` returns only what a record writes, and `recordValueOrigins` says which record gives each value.
