# E037 s-11 (progress ring beside a dark panel)

Files: `E037.opf.json` (built by `tools2/rc/g7/E037.py`), `render/`, `compare/`, `E037.pptx` (`pptx-convert.txt` holds the export report), `draft.json`. Placeholder pictures in `assets/` are Pillow gradients (`tools2/rc/g7/assets.py`); nothing was taken from the originals. PPTX structure read from the XML with `tools2/rc/g7/pptxscan.py`.

## Fonts and colors

| | Original (inventory `fonts_pages`) | Used |
| --- | --- | --- |
| Title, value, label | Bebas Neue Bold (Type 3) | Bebas Neue (bundled) |
| Panel text | Roboto Regular / Bold | Roboto (installed with the renderer) |

Colors (measured with `tools2/rc/g7/px.py`): background #F4F1EF, panel #242665, ring arc and chip #408BCB, ring track #ACC8E0, ink #101010. Ring outer radius 126 px, stroke 8 px at 1280 px.

## What OPF made easy

- The ring itself: an overlay `ellipse` (track) plus an overlay `arc` preset with `adj1: 270`, `adj2: 270 + 3.6 * percent`, both stroked, no fill. Exact geometry, native `prstGeom arc` in PPTX.
- A custom layout record put the title over the start column only (a `title` heading region inside a column split): this is the G42 case and a custom record solves it.
- `at: {block, edge: top, offset, widthPx, heightPx}` keeps the icon chip above the panel text wherever composition puts it.

## Gaps

- G31 progress ring (drawn). G02 panel fill (back-layer overlay). G03 white runs on the panel, 2 false contrast warnings (G04). G13 solid chip with white glyph (overlay ellipse + Lucide path). G14 the chip is outside the text's composition, so the pair is not centered as one. G08 no paragraph gap; heading sits about 25 px low.

## Techniques worth reusing

- Progress ring = ellipse track + arc preset; arc end angle = 270 + 3.6 x percent.
- Tune a panel column with a spacer region (`empty: keep`) in a row split; sizes are shares 0-100 (an invalid size makes `opf validate` exit with internal-error, G48).
