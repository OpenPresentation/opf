# E058 recreation notes (s-05, s-06)

Deck `E058.opf.json` (`tools2/rc/g3/e058.py`), `render/s-1.png`, `s-2.png`, `compare/s-05.png`, `compare/s-06.png`, `E058.pptx`, `draft.json`.

## Fonts and colors
| | Original | Used |
| --- | --- | --- |
| Title | Space Mono Bold | Roboto Mono Bold |
| Subtitle, chart text | Lato Regular | Carlito |
| Colors | navy #0E0C29; magenta #ED0978, indigo #32269D, blue #003CFF, maroon #77043C; axes #858493 | same in the scheme; the engine draws indigo #A182FF / #614AC7, blue #0C45FF, maroon #A53A62 (G24) |

## What OPF made easy
- A group of a short text and a chart puts a centered heading over each chart (round 1 listed chart headings as G27; a group does it).
- `stacked-column` with `colors`, `legend: bottom` and the `$0k` number format: native chart, right axis labels.
- s-06: ellipses with centered text are exactly what a bubble label needs; open path overlays with `end: {type: triangle, width: large, length: large}` give the arrowed axes; `textDirection: vertical270` the rotated axis title.

## Gaps
- s-05: G26 outside two-level doughnut labels (drawn as overlays at measured positions), G24 author colors lightened (two different results for #32269D in the two charts), G31 doughnut size and hole fixed (ring 382 px wide against 234 px), G28 axis label size, legend marker and order.
- s-06: G29 no bubble chart (drawn), G28 arrowed axes without ticks, G08 line spacing of two-line labels, G45 false overflow on a rotated 12 pt title.

## Techniques worth reusing
- Measure the rendered ring (`tools2/rc/g3/ring.py`) and place outside labels along the original's label directions at radius + 45 px.
- Start-aligned text in shapes: one borderless overlay per run or line (`fill: none`, `stroke: none`, `style: none`, zero padding), its width measured from the bundled font file with Pillow (`tools2/rc/g3/common.py` `tbox`), so the centered text reads start-aligned. Give the box about 2.2 times the font size in height: at 1.6 times the engine reports text-overflow and draws the run smaller.
- Icons anywhere: the Lucide path data from `@openpresentation/gallery/dist/icons/lucide.icons.json` as an overlay `path: {d, viewBox: "0 0 24 24"}` with `fill: none` and a colored stroke (native custGeom in PPTX).
- `composition.padding` on the slide or a custom layout (0.045 to 0.055) moves the heading up to where these designs put it.
