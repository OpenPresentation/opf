# E121 s-01 (glow cover)

Deck `E121.opf.json` (`tools2/rc/g4/e121.py`), `compare/s-01.png`, `E121.pptx`, `draft.json`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title | Montserrat Bold 116 pt | Montserrat Bold 116 pt (overlay runs) |
| Small caps line | Montserrat Medium | Montserrat Regular |

Colors (sampled): edges pale blue #B6C9D5 and lilac #C0B9C7, center orange #FD8A21, yellow #F1AB35, coral #F47A50. Background linear gradient + four radial-alpha ellipses with those colors.

## What OPF made easy

Radial alpha gradients on back-layer ellipses give a smooth glow, native in PPTX (a:gradFill path circle with alpha).

## Gaps

- G06 a native two-line title at 116 pt is drawn at about 66 pt (measured in the first render); the size is reached only by two overlay text lines, so the slide has no title (G49 warnings).
- G22 radial background: overlays instead.
- new (minor): the original's grain/noise texture has no fill.

## Techniques worth reusing

- `tools2/rc/g4/lib.py` `label()`: overlay text is always centered, so a start- or end-aligned line is a borderless rect whose width is the line's advance measured with the bundled TTF (Pillow), centered at `x + width/2` (or `x - width/2`). Give the box at least 1.8 x the font size in height or the engine reports overflow and shrinks the run.
- Overlay runs honor `fontSize` up to display sizes (116 pt measured on E121) where the slide title does not.
- Rings: `ellipse` (no fill, stroke) or `donut` for the track, `arc` (stroke) or `blockArc` (fill) with `adj1: 270` and `adj2: 270 + 360 x share` for the progress; all native presets in PPTX.
- Icons on overlays: `path: {d, viewBox: "0 0 24 24"}` with the Lucide/Tabler path from `gallery/dist/icons/<set>/<name>.json`, `fill: none`, round caps.
- Radial glows on overlays: the circle path gradient reaches position 1 at the box corner, so end the transparent stop at about 0.55-0.7 or the ellipse edge shows.
- `opf convert` refuses to overwrite an existing `.pptx` (`output-exists`) and exits quietly in a script: pass `--force`.
