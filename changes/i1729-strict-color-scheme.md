---
type: changed
packages: [opf]
---

A color-scheme record (`spec/schemas/color-scheme.schema.json`) now accepts only the fields it declares and publisher `x-*` members (opf#1729). A deck whose color-scheme record, published or embedded under `catalogs.<group>.colorSchemes`, carries a role key (`primary`, `secondary`, `accent`, `background`, `surface`, `text`, `textSecondary`) or any other undeclared key is now invalid: `opf/catalog-record` reports each key. Write the roles on `design.colorScheme` beside the record's `id`, as the deck schema already says; a misspelled slot such as `acent1` is now caught as well. The `acme-night` record in `examples/technical/full-feature-tour.opf.json` dropped its `background` and `text`; its one slide sets its own dark background, which already overrode both, so every slide draws the same.
