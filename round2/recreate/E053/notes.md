# E053 s-06 (metrics: TAM/SAM/SOM squares)

Deck `E053.opf.json` (`tools2/rc/g4/e053.py`), `compare/s-06.png`, `E053.pptx`, `draft.json`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title, values | Zalando Sans Expanded Bold/Black (wide) | Montserrat Bold (narrower) |
| Labels, captions | Inter SemiBold | Roboto Bold |

Colors (measured): background #090909, tiles #C1795D, #865E81, #4E365D, text #F0F0F5. Same values.

## What OPF made easy

Native centered title; back-layer rects at measured coordinates are exact; the 90 pt values in overlays keep their size.

## Gaps

- G44 tiles sized by rank and bottom-aligned: only as overlays (essential, the slide is drawn).
- G01 per-tile fills; G10 start-aligned text in shapes (measured-width boxes); G05 label-top/value/caption-foot tile.
- new: heading 23 px lower than the design.

## Techniques worth reusing

- `tools2/rc/g4/lib.py` `label()`: overlay text is always centered, so a start- or end-aligned line is a borderless rect whose width is the line's advance measured with the bundled TTF (Pillow), centered at `x + width/2` (or `x - width/2`). Give the box at least 1.8 x the font size in height or the engine reports overflow and shrinks the run.
- Overlay runs honor `fontSize` up to display sizes (116 pt measured on E121) where the slide title does not.
- Rings: `ellipse` (no fill, stroke) or `donut` for the track, `arc` (stroke) or `blockArc` (fill) with `adj1: 270` and `adj2: 270 + 360 x share` for the progress; all native presets in PPTX.
- Icons on overlays: `path: {d, viewBox: "0 0 24 24"}` with the Lucide/Tabler path from `gallery/dist/icons/<set>/<name>.json`, `fill: none`, round caps.
- Radial glows on overlays: the circle path gradient reaches position 1 at the box corner, so end the transparent stop at about 0.55-0.7 or the ellipse edge shows.
- `opf convert` refuses to overwrite an existing `.pptx` (`output-exists`) and exits quietly in a script: pass `--force`.
