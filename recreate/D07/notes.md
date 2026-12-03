# D07 (corporate presentation): hand recreation in OPF 0.37.0

Files: `D07.opf.yaml` (8 slides: s-01, 02, 05, 06, 07, 08, 09, 10), `render/s-N.png`, `compare/s-NN.png` (original left), `D07.pptx` (+ `pptx-xml/`), `grades.json`, `validate.json`, `pptx.json`.

## Fonts and colors
- Original (measured, `out/D07.fonts`): EB Garamond SemiBold (titles, numbers), Inter Regular/Medium/Bold (body).
- Used: EB Garamond (bundled, 400/700 only, so titles are bold, not semibold) and Intos for Inter. `Inter` is not in the bundled pack: naming it makes `opf convert` fail with `render/font-unavailable` (measured), so an author cannot keep the real family name and let the preview substitute.
- Colors (seen): navy #19243A, near-black #1F2229, cobalt #355DE0, slate #74879F, light #F4F5F7, warm light #F0EFEB, blue-gray #D5DBE4. Set as a custom color scheme on the deck.

## What worked well (fair)
- One deck-level color and font scheme carried all eight slides; dark slides by `design.variant: dark2`, blue slide by `variant: accent1`.
- Charts: line-with-markers, column with `highlight`, doughnut and the waterfall construct were all one short block each and export as native charts (waterfall as chartex with a fallback picture).
- `team` layout with square portraits and accent frames, full-slide picture backgrounds, overlay shapes with `at` and with slide fractions, `blockArc` presets, pattern fills, custom paths: all rendered and exported as native, editable objects.
- Custom layout records in `catalogs.custom` (the split panel of s-02) validate and bind blocks by region.

## Gaps (slide that showed it)
1. Per-block or per-region card/surface fill: s-02 (light panel on dark slide), s-05 (one accent tile, two gray tiles), s-06 (cards for metrics but not charts). `contentBox` is all-or-nothing per slide and `emphasis` allows one block. (F)
2. Chart heading above the plot: s-05, s-10 (only `caption` below). (F)
3. Bubble chart: s-08 drawn as ellipses. (F)
4. Doughnut labels outside the ring, and a muted color for non-highlighted bars: s-06. (F)
5. Author colors overridden: `opf/chart-colors-adjusted` lightens/darkens series colors to 3:1 with no opt-out (s-05, s-06, s-10). (R, by policy)
6. Title size: run `fontSize` on a title is not honored (s-01); rule only above a title, never below (s-01, s-02, every slide of the deck has a short rule under the title). (F/R)
7. Metric value color is always primary (s-06), tag/eyebrow style fixed (bold, tracked, primary) (s-01). (F)
8. Shape text alignment: overlay/shape text is always centered (s-08 labels). (F)
9. Value axis cannot be hidden on waterfall; labels cannot go inside bars (s-10). (F)

## Predicted grades for slides not recreated
- s-03 (intro text, three icon cards, grayscale photo bleeding at the right): close: icon groups + `placement: end` + `recolor` grayscale work; card outlines per group and icon chip style differ.
- s-04 (three cards with number circles on their top edge, middle card dark, ribbon picture over the corner): close: `emphasis` gives the one dark card, badges by `at`; the ribbon picture cannot overlap freely (no free picture placement).
- s-11 (three icon list entries, photo with ribbon at the right): close: list with icons and picture placement; ribbon picture overlap as above.
- s-12 (S-shaped road timeline with pins and dated labels on blue): close, by drawing: the timeline payload draws a straight axis; the road needs a custom path and the pins overlay shapes.

Totals: recreated 8 = 0 exact, 8 close (2 of them drawn), 0 not possible. Predicted 4 = 0 exact, 4 close.
