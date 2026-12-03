# D14 recreation notes (market analysis look)

Deck: `D14.opf.yaml` (8 slides: s-01, 02, 03, 05, 06, 08, 09, 11). Renders `render/`, side by sides `compare/s-NN.png` and `compare/overview.png`, PPTX `D14.pptx`. `opf validate`: 0 errors, 2 warnings (s-03 no title; one doughnut color adjusted for contrast).

## Fonts and colors
- Original: Switzer Regular/Medium/Semibold/Bold (Type 3) plus Material Symbols Outlined for icons. Used: Work Sans 400/700 (bundled neo-grotesk; heavier and wider at bold).
- Colors (measured): light canvas #DCDCDC with pink glow #C399A4, card #D4CED0, maroon #5C1E2D, text #4A1723, dark canvas #37111B, red #E92416, orange #E5562A, green pill #6AA84F.

## What worked well
- Custom layout records reproduced both bento grids (s-02, s-05) with sizes in the original's proportions; `contentBox` draws the cards, `emphasis: true` gives the dark banner card (s-05).
- Gradient backgrounds and a radial-gradient back-layer ellipse for the glow (exported as native a:gradFill with alpha).
- Table header fill/color per cell; list icons (`lucide:circle-check`) exported as native custom geometry.
- All PPTX objects native (charts as chart parts, table as a:tbl).

## Gaps (slide that showed it)
- Display title size cap; forced line breaks shrink the title (s-01). F/R.
- No full-ring percentage (progress ring) metric; doughnut + overlay text is small and off-center (s-02, s-05). F.
- Layout nesting limited to 3 levels; an invalid custom layout crashes `opf validate` with internal-error instead of a finding (s-02). F/R.
- Big statement number much smaller than the original; no divider rule (s-03). R/F.
- No radial background gradient (s-03, also s-01/06/09 glows). F.
- Metric delta as a filled pill not available (s-05). F.
- Chart highlight grays the other bars; cannot keep series color for others and red for one (s-06). F.
- Bullet marker color not settable (s-08). F. Heading rule under a column heading missing (s-08). F.
- Table rows do not stretch to fill the region (s-09). F.
- `placement` has no margin amount (s-06, s-11). F. Icon chip/color not settable (s-11). F.

## Predicted grades for slides not recreated
- s-04 photo with overlaid section text + three stacked metric tiles (one orange): close — callouts on an image and a tile column work; one tile in another fill is not settable (only one `emphasis`).
- s-07 rental overview (title column, two figure tiles, red tile, ring, small line chart): close — same bento approach; per-tile colors and the ring are the gaps.
- s-10 market performance (bar chart with legend in a card, two figure cards, photo): close — custom layout works; bar highlight colors as s-06.
- s-12 strategic recommendations (dark card with icon, photo, two light cards): close — layout works; per-card fill for the dark card only via emphasis (allowed once), icon chip style differs.
