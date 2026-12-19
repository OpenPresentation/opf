---
type: changed
packages: [opf]
---

A color-scheme record (`spec/schemas/color-scheme.schema.json`) now accepts only the fields it declares and publisher `x-*` members (opf#1729). The abstract roles (`primary`, `secondary`, `accent`, `background`, `surface`, `text`, `textSecondary`) are not record fields: write them on `design.colorScheme` beside the record's `id`, as the deck schema already says. The `acme-night` record in `examples/technical/full-feature-tour.opf.json` dropped its `background` and `text`; its one slide sets its own dark background, which already overrode both, so every slide draws the same.
