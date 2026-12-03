# E178 recreation notes (s-05, s-10)

Deck `E178.opf.json` (`tools2/rc/g3/e178.py`), `render/s-1.png`, `s-2.png`, `compare/s-05.png`, `compare/s-10.png`, `E178.pptx`, `draft.json`. Placeholder pictures `assets/warm-scene.png` (1200 x 1014) and `assets/red-streaks.png` (1200 x 495) made with Pillow (`tools2/rc/g3/e178_assets.py`), same aspect and tone as the originals' crops.

## Fonts and colors
| | Original | Used |
| --- | --- | --- |
| All text | LT Superior Mono Semibold (Type3, condensed mono), Inter | Roboto Mono (wider) |
| Colors | soot #120F0D, cards #1B1B1A, rust #BF563D, red #D53131, amber #EF9E26, rule #6E382B, text #F7F3F3 | same |

## What OPF made easy
- Custom layouts put the title in the start column (s-05) or beside a side card (s-10); pictures with `shape: roundRect` and `fit: cover` fill the stacked bento cells exactly; the metric with a caps label and a group with a caps eyebrow and bullets give the side card in four lines.

## Gaps
- s-05: G06 five-line display title (fitted to three lines at about 28 pt), G12 accent bullet dots and G08 tight leading, G02 card surfaces and inset (spacer regions), G11 rule, G44 sized squares, new: no condensed mono font.
- s-10: G36 Gantt bars (drawn), G05 metric value weight and label style, G12 bullet dots, G11 rule, G02 side card surface.
- PPTX s-05: the wrapped title is written as separate text boxes (`pptx/native-body-fallback`).

## Techniques worth reusing
- Inner padding of a drawn card: empty `keep` regions on both sides of the text column inside the layout (stays within three nesting levels).
- Start-aligned text in shapes: one borderless overlay per run or line (`fill: none`, `stroke: none`, `style: none`, zero padding), its width measured from the bundled font file with Pillow (`tools2/rc/g3/common.py` `tbox`), so the centered text reads start-aligned. Give the box about 2.2 times the font size in height: at 1.6 times the engine reports text-overflow and draws the run smaller.
- Icons anywhere: the Lucide path data from `@openpresentation/gallery/dist/icons/lucide.icons.json` as an overlay `path: {d, viewBox: "0 0 24 24"}` with `fill: none` and a colored stroke (native custGeom in PPTX).
- `composition.padding` on the slide or a custom layout (0.045 to 0.055) moves the heading up to where these designs put it.
