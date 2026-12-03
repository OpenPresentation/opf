# E179 s-09 (line chart + result card), s-15 (quote on frosted band)

Deck `E179.opf.json` (`tools2/rc/g4/e179.py`, placeholders generated inside), `compare/s-09.png`, `compare/s-15.png`, `E179.pptx`, `draft.json`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title, callout, big value, quote | JetBrains Mono Bold | Roboto Mono Bold |
| Body, axis labels | DM Sans Regular | Figtree Regular |

Colors (sampled): gradient #433E34 (top left) to #D3D9C6 (top right), #BC9379 (bottom left), #A4BCC2 (bottom right); series orange #F9A66C and blue #7EC8E8; card #DBE2CC with ink #121211; frame #DCE4CF.

## What OPF made easy

- Native line chart with markers in a `start+center` cell lands in the design's chart area.
- Callout: a 4 px invisible dot anchored `at {block, point: "Mar", series}` plus a glued dotted connector from the label box gives the pointer exactly, native `p:cxnSp`.
- s-15: an image block with `composition.padding 0.0139` leaves the 10 px sage frame.

## Gaps

- s-09: G28 smoothing, axis range and gridlines; new: chart text color not settable (muted #ACACAC on mid-tone gradient); G47 number format literal ("k" suffix prints quotes or the backslash); G03/G01 pale card with dark text; G25 PPTX chart colors darkened (#C88557, #4B98B6) while the preview keeps them; G54 callout exports as free shapes.
- s-15: G20 frosted band (essential), G51 quote styling over the picture, G49 no title.

## Techniques worth reusing

- `tools2/rc/g4/lib.py` `label()`: overlay text is always centered, so a start- or end-aligned line is a borderless rect whose width is the line's advance measured with the bundled TTF (Pillow), centered at `x + width/2` (or `x - width/2`). Give the box at least 1.8 x the font size in height or the engine reports overflow and shrinks the run.
- Overlay runs honor `fontSize` up to display sizes (116 pt measured on E121) where the slide title does not.
- Rings: `ellipse` (no fill, stroke) or `donut` for the track, `arc` (stroke) or `blockArc` (fill) with `adj1: 270` and `adj2: 270 + 360 x share` for the progress; all native presets in PPTX.
- Icons on overlays: `path: {d, viewBox: "0 0 24 24"}` with the Lucide/Tabler path from `gallery/dist/icons/<set>/<name>.json`, `fill: none`, round caps.
- Radial glows on overlays: the circle path gradient reaches position 1 at the box corner, so end the transparent stop at about 0.55-0.7 or the ellipse edge shows.
- `opf convert` refuses to overwrite an existing `.pptx` (`output-exists`) and exits quietly in a script: pass `--force`.
