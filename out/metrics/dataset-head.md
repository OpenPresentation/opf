# What makes the dataset look good, measured

`tools/metrics.py` over the 17 dataset PDFs (198 slides); per-slide and per-deck values in `dataset-metrics.json`.
The same script runs unchanged on any PDF (it is run on OPF's renders in `opf-metrics.md`). All numbers are
**measured**; sentences that interpret them say so. Lengths are pt on a slide 540 pt high (960 x 540 for 16:9; another
page is scaled by 540 / its height and keeps its own width). Each table has 17 deck rows and an overall row: the median
of the 17 deck values and their range.

## Summary in ten lines (measured)

1. One title size per deck, used on almost every slide: 37.5 pt in 12 of 17 decks, 30-41 pt overall (6.9% of slide height); body 15 pt
   (2.8%); title / body = 2.5. Sizes sit on a 1.5 pt grid (2 px at 1280 wide).
2. A wide scale: 12 size steps per deck (8-15) between captions at 9-12 pt and big numerals at 22-121 pt (median 43 pt).
3. Two families (1-4), three faces (2-6); 54% of characters regular, 21% medium, 10% semibold, 15% bold.
   Almost no all-caps text (0.9% of characters) and no letterspacing (tracking -0.005 em median).
4. Short lines: body lines median 21 characters (p90 48); wrapped body lines median 29.5. Words per slide median 34.5
   (max 67 per deck median).
5. About half of each slide is empty: 49% by element boxes, 51% by the raster.
6. Text sits 37.5 pt from the left edge (exactly 37.5 in 9 of 17 decks), 36 pt from the top; right and bottom are looser
   (90 and 76 pt): the composition is anchored top-left.
7. Titles move: the title's x position varies by 143 pt (standard deviation) within a deck, its y by 69 pt; the same title
   box recurs on only 33% of content slides. Decks vary the layout from slide to slide.
8. Few colors: 4 text colors per deck (2 per slide), 6 raster colors per deck (3 per slide) outside pictures; the
   background takes 60% of a slide's pixels.
9. Contrast is good but not maximal: body text median 9.2:1 (not 15-21:1), so text is rarely pure black on pure white;
   4.9% of characters fall under the WCAG minimum (mostly small text on tints and over pictures).
10. Pictures and tone carry the rhythm: 60% of slides have a picture (median 22% of the slide area; 4 full-bleed per
    deck), 27% of slides are dark, and decks switch between dark and light 5 times; background luminance varies
    by 0.33 (SD) within a deck.

