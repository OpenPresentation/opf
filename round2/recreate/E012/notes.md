# E012 (marketing plan): recreation notes, round 2

Slide: s-15 (stepped funnel). Deck `E012.opf.yaml`, render `render/s.png`, compare `compare/s-15.png`, PPTX `E012.pptx` (`pptx-report.json`), probes in `scratch/`. Self-grade: close-drawn.

## Fonts and colors

| | Original (measured, inventory `fonts_pages`) | Used |
| --- | --- | --- |
| Title | Roboto Bold, 30 pt, #08192B | Roboto Bold (bundled), run size 30 pt |
| Values, labels | Lato Regular / Bold, 15.2 pt, #3D3D3D labels | Carlito (bundled; Lato-derived but about 10% smaller per em, so runs were set 10% larger: 16.7-16.8 pt) |

Colors: cream background #FDF3EA; bars #154692, #5174AF, #8BA3CA, #C3D0E3, #FFFFFF (sampled). Written as an inline color scheme.

## What OPF made easy

- Overlay rectangles with fill and centered text give the exact bar geometry from pixel coordinates (helper `tools2/rc/g1/px.py`); all native p:sp in the PPTX.
- Run `fontSize` on overlay text and on the title is honored.

## Gaps

- Funnel chart (probe `scratch/p.opf.yaml`): bars proportional to the data, category names on a left axis, and **chart.colors ignored on a funnel** (all bars accent1, with scheme names and with hex) although the schema documents per-category colors (R, new).
- Layout `inverted-pyramid` (probe): one-color rounded bars, no value inside, names in a fixed column; closest intended route but loses the values (G37/G39).
- Overlay text is centered only: the stage names are start-aligned by sizing each box to its measured text width (G10).
- Title sits ~30 px lower than the design (heading inset fixed; new gap, also E026, E043, E081, E124, E146).

## Techniques worth reusing

- Measure label widths with the bundled TTF (`opf-render/fonts/...`) and Pillow `getlength`, add ~8 px, and use that as the overlay width to fake start alignment.
- Compensate a metric-different stand-in (Carlito for Lato) by scaling run sizes, not by changing the design.
