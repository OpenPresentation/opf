---
type: changed
packages: [pptx, opf]
---
`fromPptx` keeps the arrangement of a slide made in PowerPoint: the positions of its title and blocks become a layout record embedded in `catalogs.custom.layouts`, with each block pinned to its region, so blocks stay editable and compose where they were. A slide whose objects overlap or fit no layout grid takes a standard layout as before and reports `arrangement-not-kept`. `fromPptx(bytes, { arrangement: 'restyle' })` puts every slide on a standard layout, as before. Slides exported by OPF import unchanged.
