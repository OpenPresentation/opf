# D08 (playful template): hand recreation in OPF 0.37.0

Files: `D08.opf.yaml` (8 slides: s-01, 02, 04, 05, 07, 08, 09, 10), `render/`, `compare/`, `D08.pptx` (+ `pptx-xml/`), `grades.json`, `validate.json`, `pptx.json`.

## Fonts and colors
- Original (measured): Quicksand Bold (titles, quote text), Nunito Sans Medium/Bold (body), Poppins Regular (small labels), one Source Sans Pro run.
- Used: Poppins (bundled) for headings (geometric, not rounded like Quicksand: titles look heavier and wider) and Figtree for Nunito Sans. Quicksand and Nunito Sans are not bundled.
- Colors (seen): royal blue #1867FA, cream #FFF8EC, orange #FF7030, yellow #FFD83F, green #14B573, purple #8A56D8, sky #56C6F2, pink #F47DB5, lavender #EDE3FF, near-black #1F1F1F.
- Illustrations (the smiling characters) are pictures in the PDF (measured: `out/D08.images`, several with soft masks); replaced by flat placeholder blobs.

## What worked well
- Full-slide picture backgrounds (s-01) and picture bleed (`placement`, s-04).
- `metrics` layout: four tiles with one dark `emphasis` tile is almost the original structure (s-05).
- Reordering the accents with the `ColorVariant` object turned the agenda badges orange in one line (s-02).
- `wedgeRectCallout` speech bubbles with colored quote marks as runs (s-09); a table with per-cell fills, borders and spans for a calendar (s-08). All native in PPTX (a:tbl, prstGeom, c:chart).

## Gaps (slide that showed it)
1. Card per group with its own fill, icon chip color per group: s-10 is not possible as authored (contentBox boxes each leaf; icon chips all primary, outside the cards). (F)
2. Free placement of a picture (an image as an overlay or a picture fill on a shape): the characters that overlap tiles and cards on s-05 and s-10 cannot be placed. (F)
3. Forced chart color contrast: the pie on s-07 turns olive and rust instead of yellow and orange (`opf/chart-colors-adjusted`, no opt-out). (R by policy; the most visible defect of this deck)
4. Text alignment inside shapes: card and bubble text is always centered (s-04, s-09). (F)
5. Table: one alignment per cell (day number top-right and label centered in one cell is impossible), no row height (s-08). (F)
6. Automatic scrim on the cover picture unless an overlay with opacity 0 is given (s-01); footer text color cannot be set, so the presenter name is faint (s-01). (R/F)
7. Small badge digits overflow and draw low in a 40 px circle (s-04). (R)
8. Metric value color fixed to primary (s-05). (F)

## Predicted grades for slides not recreated
- s-03 (centered two-line statement with one multi-colored word, characters picture at corners): close: statement layout and colored runs work; the corner characters are one full-slide picture, which works as a background.
- s-06 (team of four portraits with rounded corners on green, names and roles centered): close: `team` layout; centered names did not apply in D07 s-09.

Totals: recreated 8 = 0 exact, 7 close, 1 not possible. Predicted 2 = 0 exact, 2 close.
