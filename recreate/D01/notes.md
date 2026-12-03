# D01 recreation notes (OPF 0.37.0)

Recreated: s-01, s-02, s-06, s-07, s-08, s-11, s-12 (7 of 12). Deck: `D01.opf.json`, renders `render/`, side by side `compare/`, PPTX `D01.pptx` (+ `pptx-report.json`, unzipped `pptx-xml/`). Grades: `grades.json`.

## Fonts and colors
- Original (measured, `out/D01.fonts`): Mona Sans Bold (headings), Satoshi Bold/Medium/Regular (body). Used: Red Hat Display (heading), Figtree (body), both bundled by the renderer. Red Hat Display draws the title lighter than Mona Sans Bold (seen).
- Colors (measured by pixel sampling): near-black #242426, orange #F26B3A, cream #FFF8EA, sky #9CCBE9, off-white card #FBFAF7, text #2F2929. Set once as a custom color scheme on the deck (dark1/light1/dark2/light2/accent1/accent2).

## What worked well
- Deck-level custom color and font scheme in a few lines; `variant` per slide (dark2, accent1, accent2) flips text colors correctly on dark, orange and blue slides.
- Native column chart with legend and scheme colors (s-11), metric tiles with a gauge and one emphasis tile, grayscale picture recolor, a roundRect-masked picture with an accent line, gradient background, decorative overlay circles at `layer: back`: all drawn and all exported as native PowerPoint objects (no pictures of shapes or charts).
- Overlay shapes with fractional x/y/width/height made the drawn slides (pyramid, pricing cards, Gantt bars) quick to place exactly.

## Gaps (slide that showed it)
1. Body and shape text cannot be aligned (center/end) — shape text is always centered, body text always start (s-08, s-12). F.
2. Card look is not settable: fill, stroke, radius of contentBox cards and of the emphasis surface (orange outline cards and orange callout on s-02; cream tiles on s-11; off-white cards on dark s-07). F.
3. A group under contentBox draws a card per child, not one card for the group (s-08). F.
4. Pyramid layout with descriptions or numbering falls back to a list (s-06); trapezoid adj capped at 0.5 by the validator although DrawingML allows more on wide shapes (s-06, R).
5. Timeline has no Gantt (bars on rows on a quarter axis) style even with `duration` (s-12). F.
6. Heading column cannot hold body content under the title (`titlePosition: start`) (s-08). F.
7. Picture placement bleeds on its whole cross axis; no per-side inset (s-01). F.
8. Background gradient is linear only (corner glows on s-01, s-07). F.
9. Gauge is half-circle only; no ring (s-11). F.
10. Overlay anchors have no corners (`at.edge` top/bottom/start/end/center), so the SWOT letter tiles are placed by hand and cover text (s-07). F.

## Predicted grades for slides not recreated
- s-03 problem (title left, three colored full-bleed bands with heading + line on the right): close, by drawing (bands as overlay rects, text centered not left).
- s-04 product overview (device screenshot on dark with three label/description pairs at right): close (image-beside; no device frame, glow linear).
- s-05 solution (three overlapping colored ring arcs with icons and labels): close, by drawing (blockArc shapes; no icons in shapes).
- s-09 go-to-market (horizontal axis with four alternating events above/below, faint orbit circles): close (timeline layout; marker/label style differs).
- s-10 technology (dark screenshot card left, four orange icon-badge items right): close (image-beside + items with icons; badge color/size not settable).

Counts: recreated 0 exact / 7 close / 0 not possible; predicted 0 / 5 / 0.
