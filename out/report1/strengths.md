# Report 1: what OPF 0.37.0 did well on this dataset

From the teams' "what worked well" sections (`recreate/Dxx/notes.md`), checked against the comparison pictures (seen) and the exported PPTX files (measured where marked).

## Native PowerPoint objects, everywhere

- **Every object of all 125 recreated slides was written as a native object** (team field `nativeObjects: all` on 125 of 125). Measured again over the 17 PPTX files: 1,620 `p:sp`, 46 `p:pic` (placeholder photos), 37 native chart parts plus 2 chartex parts (waterfall), 1 live SmartArt, 9 native tables (`a:tbl`), 22 glued connectors (`p:cxnSp`), 80 custom geometries (`a:custGeom`). The only non-placeholder pictures are the fallback images that chartex and SmartArt parts carry for older readers. No slide became a picture of itself; even the hand-drawn slides (pyramid, gantt, bowtie, rings) stay editable shapes.
- Gauges export as native `blockArc` shapes (D01 s-11, D09 s-03, D15 s-02); icons as native vector shapes (D03 s-03, D09 s-11, D14 s-11); gradient backgrounds as `a:gradFill` (D05 s-01, D14 s-01); a radial glow ellipse with alpha as native `a:gradFill` (D14 s-03); pattern backgrounds as `a:pattFill` (D02 s-04).
- A **cycle layout exported as live SmartArt** (data, colors, quick style and drawing parts) (D03 s-06), measured.

## Charts

- Line, line with markers, column, stacked column, bar, pie, doughnut, area, scatter and the waterfall construct were one short block each and native in PPTX (D02 s-05 to s-07, D05 s-08 with three charts, D07 s-05, s-06, s-10, D12 s-07).
- **Chart point anchors** (`at: { block, series, point }`) put a ring or value bubble exactly on a bar or line point and follow the data (D04 s-05, s-09, D05 s-05, D10 s-04, s-08, D13 s-06, D15 s-09); scatter points carried overlay labels and markers (D15 s-07, D16 s-06, D17 s-10).
- `highlight`, `axisTitles`, `legend`, `dataLabels` and `table.highlight` covered the common furniture (D04 s-09 matched chart and table highlight).

## Color, theme and variants

- One deck-level custom color scheme and font pair carried whole decks; `design.variant` per slide flipped dark, light and accent slides with correct text colors (D01, D04, D07, D10, D13). Reordering accents with the `ColorVariant` object recolored agenda badges in one line (D08 s-02).

## Layouts, composition and records

- **Custom layout records** in `catalogs.custom.layouts` reproduced split covers, middle-anchored titles and bento boards in 5 to 10 lines (D04 s-01, D10 s-01, D14 s-02, s-05, D17 s-01), and validated.
- **Nested groups with weights** reproduced the irregular nine-tile business-model canvas without drawing (D03 s-02, close-minor), and bento dashboards with `contentBox` (D05 s-04, D14 s-05).
- `layout: metrics` + `contentBox` + one `emphasis` gave the 3 x 2 financial grid with its one dark tile almost exactly (D04 s-06, close-minor); the four KPI tiles with one dark tile (D08 s-05).
- Agenda and numbered lists: `layout: agenda` with `titlePosition: start` (D02 s-03); `listStyle: rows` + `numbering` with native PowerPoint numbering (D11 s-09, D13 s-02).
- `layout: timeline` alternates events above and below the axis by itself (D04 s-11, D11 s-04).
- `team` layout with framed portraits (D07 s-09, close-minor).

## Pictures

- Edge-bled picture halves in one line with `placement` (D09 s-01, D10 s-04, D13 s-02); preset masks (`roundRect`, `ellipse`, `round2SameRect` arches, `flowChartDelay`) for photo mosaics, native `a:prstGeom` on `p:pic` (D06 s-01 mosaic cover, close-minor); grayscale `recolor` written as native `a:grayscl` (D01 s-02); full-slide picture backgrounds as native slide backgrounds (D07 s-01, D08 s-01, D16 s-01).

## Shapes, overlays and connectors

- **Back-layer overlays anchored with `at`** follow their block wherever composition puts it: card fills, outlined cards and badges straddling an edge (D05 s-05, s-07, D11 s-05, s-08). A team called this "a strong lever: it keeps the content in the flow and only adds paint".
- **Custom paths in a slide-sized `viewBox`** made exact geometry possible for the bowtie funnel, converging bands, growth curve and ribbon fan (D04 s-10, D06 s-04, D09 s-04, D10 s-06), all native `a:custGeom`; these slides are close-drawn by our grading, but they look the same as the originals.
- **Glued connectors** between shapes (D03 s-04, D12 s-06, D13 s-05, D15 s-05), arrowheads and oval ends native.
- Preset shapes cover drawn looks: `arc` with a round-capped stroke for interlocking rings (D17 s-03), `blockArc` (D07 s-07), `wedgeRectCallout` speech bubbles (D08 s-09, D11 s-11), `homePlate` + `chevron` rows (D05 s-10, D06 s-07, D13 s-03), `foldedCorner`, `star5`.
- Overlay text honors run `fontSize` at and above the 12 pt floor (measured: 15 pt drew 20 px, 30 pt 40 px, 72 pt 96 px; probe `r1` and D10 notes).

## Tables

- Styled header and body cells (fill, padding, borders) on a dark slide reproduced D17 s-11 almost exactly (close-minor), native `a:tbl`; a calendar month with per-cell fills, borders and spans (D08 s-08).

## Where the format made a slide easy (line counts, team field `opfLines`)

- Median 52 OPF lines per recreated slide (sum 11,952 for 125 slides). Short ones that read the same: D07 s-01 cover in 15 lines, D07 s-09 team in 23, D07 s-10 waterfall in 20, D08 s-02 agenda in 13, D13 s-02 agenda in 20, D14 s-11 checklist in 10, D15 s-09 chart with metric panel in 26. The long ones are the drawn and per-cell-styled slides (D04 s-10: 485, D17 s-11: 459, D17 s-03: 382).
