# E194 s-04, s-15 (line chart with ringed callouts; dark team slide)

Files: `E194.opf.json` (built by `tools2/rc/g7/E194.py`), `render/`, `compare/`, `E194.pptx` (`pptx-convert.txt` holds the export report), `draft.json`. Placeholder pictures in `assets/` are Pillow gradients (`tools2/rc/g7/assets.py`); nothing was taken from the originals. PPTX structure read from the XML with `tools2/rc/g7/pptxscan.py`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Titles, names, callouts | Knockout HTF48 Featherweight (Type 3, condensed caps) | Bebas Neue |
| Axis, legend, roles | Proxima Nova Bold (Type 3) | Montserrat Bold |

Colors (measured): top bar #FFCC00, series #0186B0 and #95D3DF, team background #252629, role gray #AAAAAA.

## What OPF made easy

- s-04: native line chart with `colors`, `legend: bottom`; callouts as overlays with `at: {block, point, series, edge: center, widthPx, heightPx}` land exactly on the last points. Top bar one overlay rect.
- s-15: `layout: team` with `portrait: side`, `shape: ellipse`, yellow `stroke`; a per-person row composition `weights [1, 1.9]` sets the portrait to the original 125 px.
- The wordmark is an organization logo placed in the footer (native picture on the master).

## Gaps

- s-04: G47 (R) number-format literals: quotes print (`"$"16"m"`) and a backslash escape prints the backslash; final uses `$#,##0`. G28 axis range/step and label style; line charts draw direct labels unless `dataLabels: false`. G24 pale series darkened to #6E9CA5 (preview and PPTX). G54 callouts export as free shapes. New: footer image size fixed (wordmark a third of the original's width).
- s-15: G43 text top-aligned beside a centered portrait; rows spread over the body. New: footer item cannot sit on a backing tag.
