# E101 s-10 (packed bubbles on navy)

Files: `E101.opf.json` (built by `tools2/rc/g7/E101.py`), `render/`, `compare/`, `E101.pptx` (`pptx-convert.txt` holds the export report), `draft.json`. Placeholder pictures in `assets/` are Pillow gradients (`tools2/rc/g7/assets.py`); nothing was taken from the originals. PPTX structure read from the XML with `tools2/rc/g7/pptxscan.py`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Eyebrow, title, labels | Schibsted Grotesk ExtraBold / Bold | Figtree Bold |
| Source note | Schibsted Grotesk Regular | Figtree Regular |

Colors (measured): background #15174F, purple #7C45DE, plum #4E3E7A with #926CAE outline, coral #F56A3A, blush #FEE9E7, lilac #D499E1, dark label #2A2921.

## What OPF made easy

- Tag + centered title on a dark slide in two lines; overlays with `text` give centered labels inside the large circles.

## Gaps

- G29 no bubble / packed-circle construct (ten overlay ellipses by hand, sizes are not data). G10 labels beside the small circles are boxes sized to the text measured with the font file, so centered reads as start-aligned. G08 eyebrow color: the engine drew the purple tag white on navy; a colored run restores it with a contrast warning; the tag keeps its tracking. G10 the end-aligned source note is an overlay sized to its text.

## Techniques worth reusing

- Measure label widths with Pillow and the bundled TTF (`ImageFont.getlength`) to fake start alignment in overlay text boxes.
