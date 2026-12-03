# E164 s-17 (two value bars, outlined vs filled, beside a ratio)

Files: `E164.opf.json` (built by `tools2/rc/g7/E164.py`), `render/`, `compare/`, `E164.pptx` (`pptx-convert.txt` holds the export report), `draft.json`. Placeholder pictures in `assets/` are Pillow gradients (`tools2/rc/g7/assets.py`); nothing was taken from the originals. PPTX structure read from the XML with `tools2/rc/g7/pptxscan.py`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Eyebrow, title, values, 6X | Playfair Display Regular / Black | Playfair Display (Regular; bold for the metric) |
| Labels, text | Source Sans Pro Regular | Source Sans 3 |

Colors (measured): orange #F5733C, ink #262626, gray text #444444, white.

## What OPF made easy

- A native column chart with `highlight` and centered data labels gives the proportion; `metric` gives the orange serif 6X with its text. Slide cells (`start+center` and `end`) center the metric vertically beside the chart; `maxFontSizePx: 60` brings 6X to the original size.

## Gaps

- New: outline-only bar. G23 per-point color (highlight draws gray). G28 bar gap, axis line. G26 label font/color/size inside bars. New (R): line breaks in category labels ignored. G05 metric label color. G24 orange written #ED6F3A in the chart part.
