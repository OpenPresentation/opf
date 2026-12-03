# E199 s-09 (pictograph rows): recreation notes

Deck `E199.opf.json` (built by `tools2/rc/g8/e199_build.py`), `render/s.png`, `compare/s-09.png`, `E199.pptx`, `draft.json`.

## Fonts and colors

| | Original (measured) | Used |
| --- | --- | --- |
| Title, values | Roboto Bold 30 pt, values 60.6 pt | Roboto Bold (same family) |
| Body, labels, footnote | Lato Regular 15.3-15.9 pt | Carlito (Lato-derived, looks a little smaller) |
| Colors | slide #230344 (plain on this slide), glyph pink #F05493, dim #5F1A5B, flower #F474A7, squiggles #DB75EF / #FFD9FD, dot #C55EE8 | same |

## What OPF made easy

- A person glyph as one overlay path (head arcs, body outline, two arm lines) in a 30 x 64 viewBox, stroked; 30 copies at computed positions.
- A hard-stop linear gradient on the stroke (`stops` pink to dim at the same position) lights a fraction of one glyph; native a:ln gradFill in the PPTX.
- Corner decoration as overlay paths and an ellipse in the back layer.

## Gaps

- New (F, essential): no pictograph (isotype) chart: a row of repeated glyphs with a share lit.
- G05 / G10 (F): percent values and labels are overlay text boxes; a metric cannot sit at the start of a glyph row.
- New (F, minor): the corner decoration would be copied onto every slide (no master decoration).
- G08 (F, minor): the furniture footer draws the footnote tiny at the foot; an overlay text box replaced it.
- G45 (R, minor): a 60.6 pt run in a box too short was shrunk to 69 px.

## Techniques worth reusing

- Partial fill of an outline glyph with a hard-stop gradient stroke.
