# E022 recreation notes (s-12)

Deck `E022.opf.json` (built by `tools2/rc/g3/e022.py`), render `render/s.png`, comparison `compare/s-12.png`, PPTX `E022.pptx`, draft `draft.json`.

## Fonts and colors
| | Original (measured: inventory fonts_pages, pixel samples) | Used |
| --- | --- | --- |
| Title, labels, numerals | Raleway Regular (400), SemiBold for "Tip:", Italic for the note | Raleway Regular, Bold for "Tip:", Italic (bundled; no SemiBold) |
| Colors | background #F5FAF9, arrows #FE5C25, panel #EDF5EC, text #110B11, tip gray | same, as a custom color scheme |

## What OPF made easy
- `rightArrow` with `adjust` (adj1 0.776, adj2 0.93) gives the exact banner shape; the custom layout `steps-aside` centers the title over the start 78 percent, as in the design. `title` run `bold: false` gives the regular-weight title.

## Gaps (all on s-12)
- G37 stepped arrow banners (drawn), G10 centered shape text (per-run boxes), G02 side panel (back overlay), G13 solid chip with white glyph (drawn), G43 tip line position.

## Techniques worth reusing
- Start-aligned text in shapes: one borderless overlay per run or line (`fill: none`, `stroke: none`, `style: none`, zero padding), its width measured from the bundled font file with Pillow (`tools2/rc/g3/common.py` `tbox`), so the centered text reads start-aligned. Give the box about 2.2 times the font size in height: at 1.6 times the engine reports text-overflow and draws the run smaller.
- Icons anywhere: the Lucide path data from `@openpresentation/gallery/dist/icons/lucide.icons.json` as an overlay `path: {d, viewBox: "0 0 24 24"}` with `fill: none` and a colored stroke (native custGeom in PPTX).
- `composition.padding` on the slide or a custom layout (0.045 to 0.055) moves the heading up to where these designs put it.
