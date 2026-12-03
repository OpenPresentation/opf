# E013 s-08 (project budget, horizontal bar chart): notes

Files: `E013.opf.json`, `render/s.png`, `compare/s-08.png`, `E013.pptx`, `draft.json`. Script: `tools2/rc/g2/e013_badges.py`.

## Fonts and colors

| | Original (measured, inventory) | Used |
| --- | --- | --- |
| Title | Server Mono Regular (Type3), 50 px | Roboto Mono, bold:false |
| Subtitle, labels, badges | Inter 28pt Regular/Medium | Roboto |

Colors (sampled): cream background #F4EFE6, navy title #012233, gray subtitle, bars beige #DAD3BE, sage #AFC59A, navy #0F3F5C, light blue #BDD4EA; badge ring #D9D3C6. Written as a six-accent scheme on light1.

## What OPF made easy

Native chart with a money format (`$#,##0k` works without quotes), centered title and subtitle, ellipse overlays with rings and text.

## Gaps

- G23 (F): per-bar colors only via a 4-series stacked-bar with one value per row.
- G24 (R): pale bar colors darkened to 3:1 against the cream slide; the pastel look is lost (essential).
- new (R): overlay `at.point` on a horizontal bar chart fails with `opf/shape-anchor-missing` ("no finite shared inner plot") as soon as `colors` or `highlight` is set, and on stacked-bar at all; a single-series bar without options works but then auto-highlights a bar named in the subtitle and adds a caption "Cost by item".
- G28 (F): vertical gridlines at ticks in light blue (#74CEFC, not from the scheme), axis range and step not settable.
- G45 (R): badge text set at 15 pt draws grown.

## Techniques worth reusing

Per-point colors through a stacked chart with diagonal data; badges placed from a measured render (bar end x = plot left + value x pixel scale).
