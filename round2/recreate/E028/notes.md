# E028 s-10 (metrics: progress rings + takeaway card)

Deck `E028.opf.json` (built by `tools2/rc/g4/e028.py`), render `render/s.png`, side by side `compare/s-10.png`, PPTX `E028.pptx`, `draft.json`.

## Fonts and colors

| | Original (inventory) | Used |
| --- | --- | --- |
| Kicker, title, subtitle, card text | Raleway SemiBold / Regular | Raleway Bold / Regular (bundled; no SemiBold) |
| Ring values, labels, card heading | Roboto Regular | Roboto Regular |

Colors (measured): white slide, navy #182663 (kicker, progress arcs), track #A2A8C0, card #F2F5F1, chip #9AC1BC, gray text about #8C8C8C. Same values used.

## What OPF made easy

Native headings; ring geometry with `arc` presets and stroke widths in reference pixels is exact and native in PPTX; the tabler hand-click glyph as path data fits the chip.

## Gaps

- G31 progress ring with a centered value: drawn (essential).
- G08 the kicker is forced to bold tracked capitals; the design's is mixed-case semibold.
- new: heading block sits about 13 px lower and 7 px further in than the design; no key moves it.
- G01 / G13 tinted card and the large teal chip are overlays.

## Techniques worth reusing

- `tools2/rc/g4/lib.py` `label()`: overlay text is always centered, so a start- or end-aligned line is a borderless rect whose width is the line's advance measured with the bundled TTF (Pillow), centered at `x + width/2` (or `x - width/2`). Give the box at least 1.8 x the font size in height or the engine reports overflow and shrinks the run.
- Overlay runs honor `fontSize` up to display sizes (116 pt measured on E121) where the slide title does not.
- Rings: `ellipse` (no fill, stroke) or `donut` for the track, `arc` (stroke) or `blockArc` (fill) with `adj1: 270` and `adj2: 270 + 360 x share` for the progress; all native presets in PPTX.
- Icons on overlays: `path: {d, viewBox: "0 0 24 24"}` with the Lucide/Tabler path from `gallery/dist/icons/<set>/<name>.json`, `fill: none`, round caps.
- Radial glows on overlays: the circle path gradient reaches position 1 at the box corner, so end the transparent stop at about 0.55-0.7 or the ellipse edge shows.
- `opf convert` refuses to overwrite an existing `.pptx` (`output-exists`) and exits quietly in a script: pass `--force`.
