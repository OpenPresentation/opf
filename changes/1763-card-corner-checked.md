---
type: fixed
packages: [opf]
---
opf#1763: `validate` reads a card's corner on the card it is drawn on. A `radius` in `design.card` or on a `preset: "card"` surface that rounds nothing, because the slide, its layout, the deck or the theme gives the card another shape, is reported as `opf/surface-ignored` and names the level that set the shape; an `adjust` value there is checked against that shape. `opf/heading-gap-ignored` reports a `headingGap` beside a title placed at the start again: it still read the key's name before 0.38.
