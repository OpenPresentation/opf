# E119 recreation notes (s-12)

Deck `E119.opf.json` (`tools2/rc/g3/e119.py`), `render/s.png`, `compare/s-12.png`, `E119.pptx`, `draft.json`; intended timeline probe in `probe-intended/`.

## Fonts and colors
| | Original | Used |
| --- | --- | --- |
| All text | Geist Regular and SemiBold (Type3) | Figtree Regular and Bold |
| Colors | white top, band #F6F6F6, axis #5CC74A, stems #ACACAC, dots #5CC74A #60D0DE #EB549D #2F73EB #A336F5 #F5BA4E, text #1C1C1C / #3A3A3A | same |

## What OPF made easy
- Title and subtitle are intended (subtitle run size and color). Everything else is simple overlays: rings are ellipses with a 3 px colored stroke and band-colored fill, stems and axis are open paths, so the drawing took one loop over six events.

## Gaps (all on s-12)
- G40 timeline style (stems, alternate heights, per-event dot color, ring marker, edge-to-edge axis); the intended `timeline` draws one color, centered bold descriptions and no stems. G10 start-aligned year and notes. G02 gray band.

## Techniques worth reusing
- Start-aligned text in shapes: one borderless overlay per run or line (`fill: none`, `stroke: none`, `style: none`, zero padding), its width measured from the bundled font file with Pillow (`tools2/rc/g3/common.py` `tbox`), so the centered text reads start-aligned. Give the box about 2.2 times the font size in height: at 1.6 times the engine reports text-overflow and draws the run smaller.
- Icons anywhere: the Lucide path data from `@openpresentation/gallery/dist/icons/lucide.icons.json` as an overlay `path: {d, viewBox: "0 0 24 24"}` with `fill: none` and a colored stroke (native custGeom in PPTX).
- `composition.padding` on the slide or a custom layout (0.045 to 0.055) moves the heading up to where these designs put it.
