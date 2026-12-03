# E129 s-11 (status table beside a photo)

Files: `E129.opf.json` (built by `tools2/rc/g7/E129.py`), `render/`, `compare/`, `E129.pptx` (`pptx-convert.txt` holds the export report), `draft.json`. Placeholder pictures in `assets/` are Pillow gradients (`tools2/rc/g7/assets.py`); nothing was taken from the originals. PPTX structure read from the XML with `tools2/rc/g7/pptxscan.py`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title, header, cells | Roboto Bold / Regular | Roboto |

Colors (measured): background #F9FAF4, rows #FFFFFF, hairlines #E2E2E2-#E8E8E8, ink #2D2D2D, status colors #1D316D, #AA478B, #E49EDB.

## What OPF made easy

- Picture band + title + table compose with no layout; per-cell `color` reproduces the colored status words; `padding` gives tall rows; `borders` give hairlines only between rows.

## Gaps

- G41 every cell restates its style (575 lines for 18 cells) and row height only via padding. G48 (R) `composition.maxFontSizePx` on the slide or a group did not cap table text; the 13.5 pt size needed a `fontSize` run per cell. G18 the photo's 10 px margin is not sayable. G43 table vertical placement. G04 (R) a transparent fill `#00000000` is contrast-checked as black (3 false warnings).
