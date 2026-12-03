# E083 recreation notes (s-02)

Deck `E083.opf.json` (`tools2/rc/g3/e083.py`), `render/s.png`, `compare/s-02.png`, `E083.pptx`, `draft.json`; the intended route is in `probe-intended/` (render only, for comparison).

## Fonts and colors
| | Original | Used |
| --- | --- | --- |
| Title | Playfair Display Black (900) | Playfair Display Bold (bundled; no Black) |
| Subtitle, labels | Roboto Regular | Roboto |
| Colors | white; title and labels #3B2C67; subtitle #4A4A6A; icons lavender #D8B3DA, periwinkle #7A8FE0, orange-red #FF4F2A | same |

## What OPF made easy
- Title and a one-line subtitle at the design's size (`subtitle` run `fontSize: 16.7` keeps it on one line), labels as centered text blocks in a three-region custom layout; `maxFontSizePx: 22` stops the labels from growing.

## Gaps
- G13 large chipless icons in per-item colors (intended route draws small navy chips on boxed cards with big bold labels; drawn as overlay paths), G01 no "no card" for icon cards, G08 Black weight, G43 label band position.

## Techniques worth reusing
- Start-aligned text in shapes: one borderless overlay per run or line (`fill: none`, `stroke: none`, `style: none`, zero padding), its width measured from the bundled font file with Pillow (`tools2/rc/g3/common.py` `tbox`), so the centered text reads start-aligned. Give the box about 2.2 times the font size in height: at 1.6 times the engine reports text-overflow and draws the run smaller.
- Icons anywhere: the Lucide path data from `@openpresentation/gallery/dist/icons/lucide.icons.json` as an overlay `path: {d, viewBox: "0 0 24 24"}` with `fill: none` and a colored stroke (native custGeom in PPTX).
- `composition.padding` on the slide or a custom layout (0.045 to 0.055) moves the heading up to where these designs put it.
