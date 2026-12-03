# D12 recreation notes (pharma pitch, deep green + teal, photos)

Recreated: s-01, s-04, s-06, s-07, s-09, s-10, s-11 (7 of 14). Deck `D12.opf.json`; renders `render/s-N.png` in that order; `compare/s-NN.png`; PPTX `D12.pptx`, `pptx-x/`, `pptx-summary.txt`, `pptx-report.json`. Photos replaced by soft gradient placeholders in `assets/`.

## Fonts and colors
- Original (`out/D12.fonts`): Roboto Bold (headings), Lato Regular and DM Sans Regular (body).
- Used: Open Sans (headings, bold) and Source Sans 3 (body). Roboto is listed in the font manifest but its package is not installed with the published renderer, so it cannot be drawn.
- Colors (measured): dark #1B2623, cream #F1F1E4, card #E6E8DC, teal #34988B, deep teal #1B6259, pale teal #B7D3C8; dark slides have a soft teal glow in the bottom-left corner.
- Conflict: `contentBox` and `emphasis` cards both take their fill from scheme slots (dark2/surface). Teal cards on dark slides (s-10) required dark2 = deep teal, which turned the emphasis card on the light slide (s-04) teal too. No per-block card fill.

## What worked well
- Picture background + back-layer custom paths with `opacity` gave the cover's tinted diagonal panels (s-01), native in PPTX.
- Corner cells (`region: top:start` ...) + a center shape + four dashed connectors made the hub-and-spoke of s-06 as real, glued connectors.
- `waterfall` chart drew the floating step bars natively (chartex) (s-07).
- Groups with `icon` drew four icon features in a row (s-09); `titlePosition: start` + table / cards made s-10 and s-11 quickly.
- Linear gradient background reproduced the corner glow once the angle was found (315 puts stop 0 at the bottom-left; measured by sampling four corners at 0, 45, 135, 180, 225, 270, 315).

## Gaps (slide that showed it)
1. **Per-block card fill / emphasis color** (s-04, s-10). F.
2. **Donut center label and hole size** (s-04); gauge is half-circle only (also s-08 predicted). F.
3. **Staggered cards and card decoration** (s-10). F.
4. **Table row height / table-level style**: 204 lines for a 5 x 4 table; rows do not fill the height (s-11). F.
5. **Icon tile size and shape** (s-09): small round chip vs large rounded-square tile; text not centerable in a group. F.
6. **Items with icons on a dark slide**: descriptions drawn nearly invisible (dark text on a teal card) with no contrast finding (s-09, first attempt). R.
7. **Waterfall labels**: signed changes only, no running total labels (s-07). F.
8. **Image placement + roundRect mask**: bled picture not rounded or inset (s-07). R.
9. **Shape block size**: the hub circle is limited to its 1/3 grid cell (s-06). F.
10. **Display title size on cover** (s-01). R.

## PPTX
Findings: only `pptx/typeface-not-office-safe` (Open Sans, Source Sans 3). Native: doughnut and bar as `c:chart`, waterfall as `cx:chart` (chartex) with an SVG fallback picture, table as `a:tbl`, connectors as glued `p:cxnSp`, icons as `a:custGeom`, cover photo as `p:bg` picture.

## Predicted grades for slides not recreated
- s-02 (device mockup picture beside a small numbered list with teal square badges, dark): **close**, square colored number badges (F).
- s-03 (full photo background, three statement lines at the start): **close**; picture background with `textPlacement` and a scrim.
- s-05 (photo bleeding left, title + icon list with teal chips): **close**, icon chip shape (rounded square) (F).
- s-08 (bento: profile card with photo and text, bar chart card, big metric, ring KPI): **close**, ring KPI (F) and per-card fill (F).
- s-12 (photo left with rounded corners, numbered ruled list): **close**, number badge style (F), rounded bled photo (R).
- s-13 (centered statement with eyebrow + three dark icon cards): **close**, per-card dark fill on light slide works via `emphasis` only for one card (F).
- s-14 (closing: photo left, contact icon list, footer band): **close**, footer band needs an overlay rectangle (F).
