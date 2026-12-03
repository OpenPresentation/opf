# E052 recreation notes (s-11)

Deck `E052.opf.json` (`tools2/rc/g3/e052.py`), `render/s.png`, `compare/s-11.png`, `E052.pptx`, `draft.json`.

## Fonts and colors
| | Original | Used |
| --- | --- | --- |
| Title | Roboto Bold | Roboto (bundled package), bold |
| Column heads, card text | Lato Regular | Carlito (Lato-derived, Calibri metrics; reads slightly smaller) |
| Colors | black #000000; cards amber #ECB975, green #667E42, terracotta #D47E60; dividers #5D5D5D; dark text #2A2921, #5A5A4C on amber, white on the others | same |

## What OPF made easy
- Rounded cards with `roundRect` and a computed `adj` (5 px over the short side) are exact; Lucide `triangle-exclamation-point` and `check` paths at stroke width 1 match the thin status glyphs.

## Gaps (all on s-11)
- G01 per-card fill, G43 unequal card heights (spans), G10 start-aligned card text, G03 text color per surface, G15 glyphs on cards, G11 dividers, G45 overlay text fit needs a tall box (38 false overflows at 1.6 x font size).
- The whole board is 65 overlays: no column or card structure survives in the file or in PowerPoint.

## Techniques worth reusing
- Start-aligned text in shapes: one borderless overlay per run or line (`fill: none`, `stroke: none`, `style: none`, zero padding), its width measured from the bundled font file with Pillow (`tools2/rc/g3/common.py` `tbox`), so the centered text reads start-aligned. Give the box about 2.2 times the font size in height: at 1.6 times the engine reports text-overflow and draws the run smaller.
- Icons anywhere: the Lucide path data from `@openpresentation/gallery/dist/icons/lucide.icons.json` as an overlay `path: {d, viewBox: "0 0 24 24"}` with `fill: none` and a colored stroke (native custGeom in PPTX).
- `composition.padding` on the slide or a custom layout (0.045 to 0.055) moves the heading up to where these designs put it.
