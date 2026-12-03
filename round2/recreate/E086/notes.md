# E086 s-16 (list beside an inset picture band)

Deck `E086.opf.json` (`tools2/rc/g4/e086.py`), `compare/s-16.png`, `E086.pptx`, `draft.json`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| All text | Myriad Pro Bold / Regular | Source Sans 3 Bold / Regular |

Colors (measured): white, ink #161615, gray #5E5E5E, violet bullet #5620FF; picture tones teal-blue with violet and mint (placeholder generated).

## What OPF made easy

`placement` for the picture band and `titleAlignment: center` (centered over the free area) are intended keys. Item text and description sizes via runs.

## Gaps

- G12 bullet color and size (violet dots in the design, small dark dots drawn).
- G08 item spacing (79 px vs 106 px).
- G43 list block cannot be anchored mid-area; a group with `composition.padding: 0.2` stands in.
- new: `placement` and grid cells are exclusive (`opf/image-placement-invalid`), so the list cannot be pinned to a cell beside a bled band.
- G18 10 px white margin around the band: three white overlay strips.
- Note: a list with descriptions defaults to ruled rows (label left, description right); `design.listStyle: stack` gives the stacked look.

## Techniques worth reusing

- `tools2/rc/g4/lib.py` `label()`: overlay text is always centered, so a start- or end-aligned line is a borderless rect whose width is the line's advance measured with the bundled TTF (Pillow), centered at `x + width/2` (or `x - width/2`). Give the box at least 1.8 x the font size in height or the engine reports overflow and shrinks the run.
- Overlay runs honor `fontSize` up to display sizes (116 pt measured on E121) where the slide title does not.
- Rings: `ellipse` (no fill, stroke) or `donut` for the track, `arc` (stroke) or `blockArc` (fill) with `adj1: 270` and `adj2: 270 + 360 x share` for the progress; all native presets in PPTX.
- Icons on overlays: `path: {d, viewBox: "0 0 24 24"}` with the Lucide/Tabler path from `gallery/dist/icons/<set>/<name>.json`, `fill: none`, round caps.
- Radial glows on overlays: the circle path gradient reaches position 1 at the box corner, so end the transparent stop at about 0.55-0.7 or the ellipse edge shows.
- `opf convert` refuses to overwrite an existing `.pptx` (`output-exists`) and exits quietly in a script: pass `--force`.
