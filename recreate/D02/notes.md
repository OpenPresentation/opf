# D02 recreation notes (OPF 0.37.0)

Recreated: s-01, s-03, s-04, s-05, s-06, s-07, s-08 (7 of 11). Deck `D02.opf.json`, `render/`, `compare/`, `D02.pptx`, `pptx-report.json`, `pptx-xml/`, `grades.json`.

## Fonts and colors
- Original (measured, `out/D02.fonts`): Clash Grotesk Semibold (headings, tight heavy grotesk), Inter (body), Lekton (monospace keywords). Used: Red Hat Display (heading), Work Sans (body), Cousine as code (not used on the recreated slides). Work Sans is wider and lighter than Inter, so text wraps earlier (seen); the heavy compressed display look of the headings is not reached.
- Colors (measured): cream #FAF4E6, panel #F1EADA, plum #581034, burnt orange #C74A00, blue #007CDF, green #00AE29, yellow #FFCF00, lavender #A9B0FC, sky #99D3FF.

## What worked well
- Agenda layout with titlePosition start reproduced the numbered list slide almost directly (s-03).
- Pattern background (`smGrid`) gives the graph-paper look (s-04, s-06) and exports as native a:pattFill.
- Native column (stacked), pie and line charts with axis titles and per-slice colors; roundRect masked pictures; decorative overlay blocks over a picture (s-05, s-07).

## Gaps (slide that showed it)
1. Chart colors by category on column/bar charts need a stacked-series hack (s-05; also D03 s-07). F.
2. The engine darkens authored light chart colors to reach 3:1 (yellow, lavender, green) (s-05, s-06). R (policy).
3. Line chart: no marker size, per-point marker color or value axis min (s-07). F.
4. Title TextRun.fontSize is not honored where the heading fits (s-01, s-08). R.
5. No free placement of pictures (a picture as a middle band, s-01): background picture plus covering shapes as workaround. F.
6. Emphasis card color not settable; the accent statement card is a hand-placed back shape (s-08). F.
7. Pie labels cannot stack a small category over a large percent (s-06). F.
8. Shape blocks do not abut in a grid (cell aspect, gap, padding) and need spacer shapes for empty cells; pointy-top hexagon needs a custom path (s-04). F.
9. A heading over one column of the slide (title above the chart only, picture full height) is not possible (s-07). F.
10. Agenda badges are numbers only, not filled rounded squares (s-03). F.

## Predicted grades for slides not recreated
- s-02 title + summary (green title card with mono keywords, photo below, four headed bullet entries right): close (groups + image; card color and mono run size).
- s-09 conclusion (photo left with overlaid white caption box, plum right with three icon tiles + text): close (image callouts exist; icon tile colors not settable).
- s-10 references (blue slide, two columns of bold bulleted references): close (two-column list; bold heavy display face for body not available).
- s-11 acknowledgments (photo left, blue card with large statement and mono note): close (image-beside + emphasis; card color not settable).

Counts: recreated 0 exact / 7 close / 0 not possible; predicted 0 / 4 / 0.
