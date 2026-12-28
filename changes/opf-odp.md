---
type: added
packages: [opf, cli, odp]
---
LibreOffice Impress files, both ways ([#505](https://github.com/OpenPresentation/opf/issues/505)): `convert("deck.opf.json", "deck.odp")` and `opf convert deck.opf.json deck.odp` save a deck as OpenDocument with editable text, lists, tables, pictures, shapes, notes, links, transitions, clips and the common charts with their data, and a file ending `.odp` or `.otp` (or its bytes) opens as a deck. The new package `@openpresentation/opf-odp` (`toOdp`, `fromOdp`) does the work, an optional peer like opf-pptx. An opened file now keeps its own look: backgrounds with their gradients and pictures, the artwork of its master pages, its fonts and title style, its transitions the place of its objects, and its charts with their colors, number formats, legend, axis names, target lines and ranges.
