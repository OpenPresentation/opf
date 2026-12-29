---
type: added
packages: [opf, render, pptx, odp]
---
Equations ([#509](https://github.com/OpenPresentation/opf/issues/509)): `"math": "c = \\frac{1}{50}"` puts an equation in LaTeX on a slide or block, and `{ "math": "c = 0.02" }` among the runs of a text puts one in the line ([docs/math.md](https://github.com/OpenPresentation/opf/blob/main/docs/math.md)).
- PowerPoint gets its own equations, which stay editable, and an import reads equations back, also from files that OPF did not write. A program without them shows a picture.
- Markdown reads and writes `$…$` and `$$…$$`. A price such as $5 stays text.
- What OPF cannot draw is an error that names the place in the LaTeX (`opf/math-invalid`), never a gap.
- The part that draws equations, MathJax with the STIX Two Math font, is 0.7 MB and loads only for a deck that has one: with `loadFonts({ presentation })`, `fonts.ensure(deck)` or the new `loadMath` of `@openpresentation/opf-render/math`. A page with the one-file build adds `opf-render-math.min.js`.
- A site that hosts the MCP viewer serves the renderer's `dist/math-outlines.bin` as `math/outlines.bin` beside its fonts; the viewer asks for it when a deck has an equation.
