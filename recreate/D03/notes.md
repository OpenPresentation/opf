# D03 recreation notes (OPF 0.37.0)

Recreated: s-01, s-02, s-03, s-04, s-06, s-07, s-11 (7 of 11). Deck `D03.opf.json`, `render/`, `compare/`, `D03.pptx`, `pptx-report.json`, `pptx-xml/`, `grades.json`.

## Fonts and colors
- Original (measured, `out/D03.fonts`): Epilogue Bold/SemiBold/Regular throughout. Used: Red Hat Display (heading), Red Hat Text (body). Epilogue headings are heavier and tighter (seen).
- Colors (measured): background #0B2B1D, tile #103925, lime #93FE60, coral #FF7951, aqua #C0F2F1, mint #D0F1D2, sage #67986B, light slide #EBF1EE, text #333333.

## What worked well
- Cycle layout gives a four-step loop and exports as live SmartArt (diagram data/colors/quickStyle/drawing parts written) (s-06).
- Nested groups with row/column weights reproduced the irregular nine-tile canvas grid (s-02) — the hardest slide reached "close" with intended composition, no drawing.
- Connectors between overlay ellipses are native glued p:cxnSp (s-04). Top-edge inset picture placement for the cover (s-01).
- Icon cards from groups with `icon` (s-03), doughnut and bar charts native.

## Gaps (slide that showed it)
1. No hub-and-spoke (radial) arrangement; drawn with overlays and connectors (s-04). F.
2. Icons only on lists, metrics and groups — not on shapes; chip size and color not settable (s-03, s-04, s-06). F.
3. One card per group impossible under contentBox (s-02). F.
4. Card fill, radius and outline not settable (s-02). F.
5. Heading-family runs inside body text not possible; tile headings are bold body font (s-02). F.
6. Doughnut labels cannot sit outside; no slice explosion (s-11). F; PPTX shows percent only.
7. Chart colors by category need a stacked hack (s-07). F.
8. Inconsistent group heading rendering: three cards get caps eyebrow labels and one plain text for the same structure (s-03). R.
9. Body content cannot sit under the title in the start column; bullets moved into subtitle runs (s-06). F.
10. Cycle style fixed (large filled nodes, block arrows); no small icon nodes with outside labels (s-06). F.

## Predicted grades for slides not recreated
- s-05 how we reach customers (photo left, five widening staircase bars with labels and text): close, by drawing (overlay rects; text in shapes centered).
- s-08 key resources (four large colored icon circles with labels): close (icon cards; circle size/color not settable).
- s-09 how we operate (interlocking arc "wave" of six half-rings with labels above/below): close, by drawing (blockArc presets) — essential look depends on hand placement.
- s-10 key partners (food photo left, five icon items in two columns on dark): close (image-beside + items with icons; icon chip style differs).

Counts: recreated 0 exact / 7 close / 0 not possible; predicted 0 / 4 / 0.
