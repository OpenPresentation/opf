# D04 (commercial real-estate investment, 12 slides): recreation notes

Deck: `D04.opf.json` (built by `tools/d456_build_D04.py`), renders in `render/`, side-by-sides in `compare/`, PPTX `D04.pptx`, grades in `grades.json`.
Recreated: s-01, s-02, s-05, s-06, s-09, s-10, s-11 (7 of 12). All **close**; none exact, none not possible.

## Fonts and colors

| | Original (measured, `out/D04.fonts`) | Used |
| --- | --- | --- |
| Headings, numbers | Fraunces 72pt SemiBold (soft high-contrast serif, lining figures) | Playfair Display Bold (closest bundled high-contrast serif; old-style figures, which shows in every big number) |
| Body | IBM Plex Sans Regular / Medium / SemiBold | Work Sans (bundled grotesque); a little wider |
| Badge digits (s-10) | Fraunces | Lora Bold (lining figures) |

Colors (measured by pixel sampling, `tools/d456_pick.py`): dark green slide #3B4638, darker cover panel #2C3125, cream #F5F0E6, sand card #EAE4D6, gold bars #B29A69, orange highlight #C06C30, grey band ramp #767D74 / #989E97 / #B9BDB8 / #DDDFDC. Written as one deck color scheme (dark2, light1, light2, accent2, accent3, accent4); slides pick `variant` dark2 / accent4 / light1 / light2 (seen to work on every slide).

## What worked well (fair account)

- A custom color scheme and font pair set once on the deck; per-slide `variant` gives the deck's dark-green and cream slides without touching each block (seen).
- Custom layout records in `catalogs.custom.layouts` reproduce the split cover and the summary-beside-picture composition with a few lines; `mirror` puts the picture on the other side (seen).
- `layout: metrics` + `contentBox` + one `emphasis` gives the 3 x 2 financial grid almost exactly, including the one dark tile (s-06).
- Chart point overlays (`shapes[].at.point`) put the ring exactly on the highlighted bar (s-05, s-09) and survive as a native ellipse.
- `table.highlight` shades the subject row like the original (s-09); the table is a native a:tbl.
- `layout: timeline` alternates events above and below the axis by itself (s-11).
- Custom paths in a full-slide `viewBox` made the funnel/bowtie diagram possible with exact geometry (s-10), all native custGeom in the PPTX.
- PPTX export: every object native (charts, table, pictures, custGeom paths); the only printed finding is the info that the families are not on every machine (measured, `pptx-convert.json`, `tools/d456_pptx_inspect.py`).

## Gaps (slide that showed each)

1. **Per-point chart color** (F): one series cannot color one bar differently; `highlight` paints others a muted neutral, not the author's gold. Workaround: stacked-column with two series and nulls (s-05, s-09).
2. **Author colors overridden by the 3:1 contrast rule** (R, `chart.colors`): gold on cream became brown, orange on green was lightened (s-05, s-09).
3. **Card style** (F): no fill/stroke/radius for cards; outlined cards (s-06) and light cards on a dark slide (s-02) cannot be said. s-02 needed shape blocks with text runs.
4. **Shape text alignment and line spacing** (F): overlay/shape text is always centered with loose leading (s-10 bands, s-02 KPI cards).
5. **Display title size** (R): a run `fontSize` on the title is not honored beyond the fitted size (s-01).
6. **Table text size and header style** (F/R): only per-cell runs set size; header `bold: false` ignored (s-09).
7. **Chart axis/label styling and data-label position on stacked bars** (F) (s-05).
8. **Timeline style** (F): no stems, axis bleed or start-aligned event text (s-11).
9. **Font features** (F): no lining-figure switch for a serif with old-style default (s-06).

## Predicted grades for slides not recreated

- s-03 (eyebrow + title, three outlined cards with numbered badges on the top edge): **close**: badges via `at` overlays work; outlined card style needs overlays (gap 3).
- s-04 (tall photo left, key/value table with orange labels and hairlines): **close**: custom layout + table with styled label cells; table text size via runs (gap 6).
- s-07 (dark: two-line chart with a ringed point beside a list of gold values with labels): **close**: line chart + point overlay; value/label rows as text runs; axis label sizes differ (gap 7).
- s-08 (numbered list with rules beside a photo carrying a large serif caption): **close**: list numbering + `listStyle: rows`; caption over the picture via image `callouts` (centered panel text, gap 4).
- s-12 (numbered outline arrows fanning from a point at the left edge, photo right): **close, by drawing**: homePlate outlines + connector lines from a slide-edge anchor, all overlays.

## Validation

`opf validate D04.opf.json`: 0 errors, 2 warnings (`opf/chart-colors-adjusted` on s-05 and s-09, the authored colors were changed for contrast), 2 info (`opf/chart-color-only` for the two-series workaround).
