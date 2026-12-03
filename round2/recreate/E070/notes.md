# E070 s-07 (chevrons in two offset rows beside a bled photo)

Files: `E070.opf.json` (built by `tools2/rc/g7/E070.py`), `render/`, `compare/`, `E070.pptx` (`pptx-convert.txt` holds the export report), `draft.json`. Placeholder pictures in `assets/` are Pillow gradients (`tools2/rc/g7/assets.py`); nothing was taken from the originals. PPTX structure read from the XML with `tools2/rc/g7/pptxscan.py`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title and step labels | DM Sans Bold | Figtree Bold |

Colors (measured): background #F5F5F5, ink #333333, step tints #FA7B00, #FA8B20, #FA9C40, #FBAC60, #FDBD80; first step label white.

## What OPF made easy

- Photo band: one image block with `placement: {edge: start, size: 0.344}`; the title composes beside it.
- The intended route (layout `chevrons`) already wraps five steps into two rows in 0.37.1 (`compare/s-07-intended.png`): it is close in structure, missing the half-step offset, the tints and the bold dark labels.

## Gaps

- G39 the arrangement has no offset wrap and no per-step fill, so the final slide draws five overlays (`homePlate` + four `chevron`, `adj 0.24`). G10 first label start-aligned in the original. G08 title leading and inset.

## Techniques worth reusing

- A flat-start first step is `homePlate`, the rest `chevron` with the same `adj`; overlap the boxes by about 20 px so the notches nest.
