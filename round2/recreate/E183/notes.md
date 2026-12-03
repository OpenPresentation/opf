# E183 s-08 (two round photos with captions)

Deck `E183.opf.json` (`tools2/rc/g4/e183.py`), `compare/s-08.png`, `E183.pptx`, `draft.json`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title, captions | Montserrat Light | Montserrat Regular (no Light bundled) |

Colors (measured): white, ink #28282E, coral #EB5C48 (edge bar, photo outline).

## What OPF made easy

Image blocks with `shape: ellipse`, `fit: cover` and a coral `stroke`; two column groups in a row inside the `middle` cell land at nearly the design's centers (343 / 936 px vs 365 / 915). Native `p:pic` with ellipse geometry.

## Gaps

- G44 the picture size cannot be set: about 100 px in the middle cell, about 285 px without it (design 150 px).
- G08 light weight; G11 edge bar beside the title is an overlay; new: heading offset.

## Techniques worth reusing

- `tools2/rc/g4/lib.py` `label()`: overlay text is always centered, so a start- or end-aligned line is a borderless rect whose width is the line's advance measured with the bundled TTF (Pillow), centered at `x + width/2` (or `x - width/2`). Give the box at least 1.8 x the font size in height or the engine reports overflow and shrinks the run.
- Overlay runs honor `fontSize` up to display sizes (116 pt measured on E121) where the slide title does not.
- Rings: `ellipse` (no fill, stroke) or `donut` for the track, `arc` (stroke) or `blockArc` (fill) with `adj1: 270` and `adj2: 270 + 360 x share` for the progress; all native presets in PPTX.
- Icons on overlays: `path: {d, viewBox: "0 0 24 24"}` with the Lucide/Tabler path from `gallery/dist/icons/<set>/<name>.json`, `fill: none`, round caps.
- Radial glows on overlays: the circle path gradient reaches position 1 at the box corner, so end the transparent stop at about 0.55-0.7 or the ellipse edge shows.
- `opf convert` refuses to overwrite an existing `.pptx` (`output-exists`) and exits quietly in a script: pass `--force`.
