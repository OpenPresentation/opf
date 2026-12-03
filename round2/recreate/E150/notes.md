# E150 s-11 (hub and spoke)

Deck `E150.opf.json` (`tools2/rc/g4/e150.py`), `compare/s-11.png`, `E150.pptx`, `draft.json`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| All text | Space Grotesk SemiBold | Red Hat Display Bold |

Colors (measured): #1B1B1B background, hub and satellites #748BFD, spokes #00FFAE, white text and glyphs.

## What OPF made easy

Overlays at measured coordinates reproduce the diagram exactly; Lucide/Tabler glyphs as path data; all native in PPTX.

## Gaps

- G32 no hub-and-spoke arrangement (essential: drawn). Path lines keep the design's gaps between spoke and circle; glued connectors would touch the circles.
- G15 icons on overlays as pasted path data; G10 side-aligned labels via measured-width boxes.
- G45 two-line text inside the ellipse wraps in the inscribed rectangle ('Platform' broke); a separate rect carries the hub label.
- new: heading 19 px lower.

## Techniques worth reusing

- `tools2/rc/g4/lib.py` `label()`: overlay text is always centered, so a start- or end-aligned line is a borderless rect whose width is the line's advance measured with the bundled TTF (Pillow), centered at `x + width/2` (or `x - width/2`). Give the box at least 1.8 x the font size in height or the engine reports overflow and shrinks the run.
- Overlay runs honor `fontSize` up to display sizes (116 pt measured on E121) where the slide title does not.
- Rings: `ellipse` (no fill, stroke) or `donut` for the track, `arc` (stroke) or `blockArc` (fill) with `adj1: 270` and `adj2: 270 + 360 x share` for the progress; all native presets in PPTX.
- Icons on overlays: `path: {d, viewBox: "0 0 24 24"}` with the Lucide/Tabler path from `gallery/dist/icons/<set>/<name>.json`, `fill: none`, round caps.
- Radial glows on overlays: the circle path gradient reaches position 1 at the box corner, so end the transparent stop at about 0.55-0.7 or the ellipse edge shows.
- `opf convert` refuses to overwrite an existing `.pptx` (`output-exists`) and exits quietly in a script: pass `--force`.
