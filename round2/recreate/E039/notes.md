# E039 s-03 (positioning map): recreation notes

Deck `E039.opf.json` (built by `tools2/rc/g8/e039_build.py`), render `render/s.png`, side-by-side `compare/s-03.png`, PPTX `E039.pptx`, draft `draft.json`.

## Fonts and colors

| | Original (measured) | Used |
| --- | --- | --- |
| Title, subtitle, labels | Raleway SemiBold 37.5 pt, Regular/Medium 18-18.8 pt, Regular 12 pt | Raleway Bold / Regular (bundled; no 500/600) |
| Colors | text #110B11, gray #323232, bubbles #DEEBE7, highlight #0978EB, rules #E0E0E0 | same hex values |

## What OPF made easy

- Overlay ellipses, lines and text boxes at slide fractions give an exact geometry; titles and subtitle are real headings centered by `titleAlignment`.
- Everything exports as native shapes.

## Gaps

- G29 (F, essential): no bubble chart; bubbles are seven overlay ellipses.
- G30 (F): point and quadrant labels are free text boxes.
- G10 (F): labels start-aligned only by sizing the centered box to the measured text width (Pillow + the bundled font file).
- G45 (R): a 12 pt run in a box 1.25 lines tall is reported as overflow; boxes need about 1.6 lines plus side room.

## Techniques worth reusing

- Measure label widths with the bundled TTF and center the box on `start + width/2` to fake start alignment in shapes.
