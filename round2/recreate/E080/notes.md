# E080 s-01 (cover), s-05 (bento metrics)

Deck `E080.opf.json` (`tools2/rc/g4/e080.py`, placeholders `e080_assets.py`), `compare/s-01.png`, `compare/s-05.png`, `E080.pptx`, `draft.json`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Titles, values, labels | Mona Sans Bold / SemiBold | Work Sans Bold (heavier, wider) |
| Subtitle | DM Sans Regular | Figtree Regular |

Colors (measured): charcoal #191919 (s-01) / #181818 with cards #252424 (s-05), lines #EFEFEF, orange #FF3B13, lime #D4E157 on olive track #505331. Same values.

## What OPF made easy

- s-01: `placement: {edge: end, size: 0.406}` gives the photo band exactly; the two-line 66 pt native title kept its size (G06 does not bite at this size); construction lines as path overlays, dashed (`dash: [6, 6]`), and the dashed quarter arc as the `arc` preset, all native. The classification's slanted photo edge is a drawn diagonal line; the photo edge itself is straight, so no custom mask (G19) was needed.
- s-05: a photo pinned to the `center` cell of the slide grid lands in the middle column at nearly the design's box.
- An intended probe of s-05 (row of groups, `contentBox: true`, metric blocks, `gauge`) came out close-visible: the cards and photo land where the design has them, but cards get an outline, metric values draw white (not the orange primary), the right tile centers its text at the top and the ring is a half gauge. The final version draws the tiles.

## Gaps

- G31 ring KPI (s-05, essential). G05/G07/G11 metric color, big numeral, rule (s-05). new: heading offset (both).

## Techniques worth reusing

- `tools2/rc/g4/lib.py` `label()`: overlay text is always centered, so a start- or end-aligned line is a borderless rect whose width is the line's advance measured with the bundled TTF (Pillow), centered at `x + width/2` (or `x - width/2`). Give the box at least 1.8 x the font size in height or the engine reports overflow and shrinks the run.
- Overlay runs honor `fontSize` up to display sizes (116 pt measured on E121) where the slide title does not.
- Rings: `ellipse` (no fill, stroke) or `donut` for the track, `arc` (stroke) or `blockArc` (fill) with `adj1: 270` and `adj2: 270 + 360 x share` for the progress; all native presets in PPTX.
- Icons on overlays: `path: {d, viewBox: "0 0 24 24"}` with the Lucide/Tabler path from `gallery/dist/icons/<set>/<name>.json`, `fill: none`, round caps.
- Radial glows on overlays: the circle path gradient reaches position 1 at the box corner, so end the transparent stop at about 0.55-0.7 or the ellipse edge shows.
- `opf convert` refuses to overwrite an existing `.pptx` (`output-exists`) and exits quietly in a script: pass `--force`.
