# Changelog

## Unreleased

## 0.40.1 (2026-12-30)

No package changes; released with the set.

## 0.40.0 (2026-12-30)

- Equations ([#509](https://github.com/OpenPresentation/opf/issues/509)): `"math": "c = \\frac{1}{50}"` puts an equation in LaTeX on a slide or block, and `{ "math": "c = 0.02" }` among the runs of a text puts one in the line ([docs/math.md](https://github.com/OpenPresentation/opf/blob/main/docs/math.md)).
- PowerPoint gets its own equations, which stay editable, and an import reads equations back, also from files that OPF did not write. A program without them shows a picture.
- Markdown reads and writes `$…$` and `$$…$$`. A price such as $5 stays text.
- What OPF cannot draw is an error that names the place in the LaTeX (`opf/math-invalid`), never a gap.
- The part that draws equations, MathJax with the STIX Two Math font, is 0.7 MB and loads only for a deck that has one: with `loadFonts({ presentation })`, `fonts.ensure(deck)` or the new `loadMath` of `@openpresentation/opf-render/math`. A page with the one-file build adds `opf-render-math.min.js`.
- A site that hosts the MCP viewer serves the renderer's `dist/math-outlines.bin` as `math/outlines.bin` beside its fonts; the viewer asks for it when a deck has an equation.
- LibreOffice Impress files, both ways ([#505](https://github.com/OpenPresentation/opf/issues/505)): `convert("deck.opf.json", "deck.odp")` and `opf convert deck.opf.json deck.odp` save a deck as OpenDocument with editable text, lists, tables, pictures, shapes, notes, links, transitions, clips and the common charts with their data, and a file ending `.odp` or `.otp` (or its bytes) opens as a deck. The new package `@openpresentation/opf-odp` (`toOdp`, `fromOdp`) does the work, an optional peer like opf-pptx. An opened file now keeps its own look: backgrounds with their gradients and pictures, the artwork of its master pages, its fonts and title style, its transitions the place of its objects, and its charts with their colors, number formats, legend, axis names, target lines and ranges.
