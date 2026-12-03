# E197 s-06 (rating grid with face marks beside a photo)

Files: `E197.opf.json` (built by `tools2/rc/g7/E197.py`), `render/`, `compare/`, `E197.pptx` (`pptx-convert.txt` holds the export report), `draft.json`. Placeholder pictures in `assets/` are Pillow gradients (`tools2/rc/g7/assets.py`); nothing was taken from the originals. PPTX structure read from the XML with `tools2/rc/g7/pptxscan.py`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| All text | Futura BT Heavy (Type 3) | Poppins Bold |

Colors (measured): background #FDFAF5, header #1D3261, cells #FDF6F1, grid #D8D2CE, ink #1E343B.

## What OPF made easy

- A table whose first column has no fill and no borders (end-aligned bold labels) and whose first header cell is blank gives the "labels outside the grid, header over the scale only" look natively.

## Gaps

- New: no icon in a table cell. The six face marks are overlay paths (Lucide `face-*` path data, stroke 2.4) at cell centers measured from a first render (`tools2/rc/g7/e197geo.py`, `table-geometry.json`); they are free shapes in PPTX and would not follow an edit.
- G41 column widths not settable (Excellent column wider), table-level style missing (1361 lines for 40 cells). G45 (R) table text drawn about 11 pt for 15 pt runs. G43 vertical placement.
