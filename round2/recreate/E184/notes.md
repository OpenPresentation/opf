# E184 s-03, s-17: recreation notes

Files: `E184.opf.json` (built by `tools2/rc/g5/build_E184.py`), `render/`, `compare/`, `E184.pptx`, `validate.json`, `render-convert.json`, `pptx-convert.json`, `draft.json`. Validation: `opf validate` exit 0; PPTX export prints only `pptx/typeface-not-office-safe` (info).

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Type | Poppins Bold (titles), Poppins Regular (quotes), Satoshi Regular / Medium / Bold (body) | Poppins Bold / Regular (bundled), Figtree for Satoshi |
| Colors | cream #FEFEF4, navy #0F1A2E, blue #5883E7, yellow #F4F082, sage #D9E7CB, lilac #E8DDF2, rule #D9D9D0 | same |

## What OPF made easy

- Puzzle pieces as custom paths: one path per piece in a full-slide viewBox, white stroke, scheme fills; exported as native custGeom.
- Blue quote marks are just colored runs; quote font can be set per run (`fontFamily: Poppins`).
- A card with shapes clipped to it is reachable by clipping polygons in a script (Sutherland-Hodgman against the rounded card outline).

## Gaps

- new (s-17): interlocking puzzle pieces as a process figure; the whole figure is drawn (essential for authoring by intent).
- G45 (s-17): badge numerals and two-line labels draw smaller than asked.
- G02/G04 (s-17): title band is a back overlay; the white title warns against the cream slide.
- new (s-03): decoration clipped to a card; G20: soft fades not drawn.
- G51/G43 (s-03): quote marks inline, quotes top-anchored in their grid cells.
- G11/G10 (s-03): hairline cross and end-aligned attributions are overlays.
- G50 (s-03): a title + 2x2 split + card layout exceeds three nesting levels; the grid became a group.
- new (both): heading cannot move closer to the top edge.

## Techniques worth reusing

- Puzzle piece generator: square side S, knob radius 0.16 S, neck 0.09 S, arc drawn the long way round; neighbors share the edge with inverse knobs (`tools2/rc/g5/build_E184.py`).
