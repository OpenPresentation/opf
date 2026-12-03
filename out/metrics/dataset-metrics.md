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


## Type

**What the numbers say.** Each deck has one title size and keeps it: median 37.5 pt (30-41), 6.9% of the slide height, the same on content slides as on all slides. Body text is 15 pt in 12 decks (15-19), so title / body is 2.5 (2.0-2.75). Between those sit many sizes: 12 distinct size steps per deck once sizes within 8% are merged, with small captions (9-12 pt) below body, a subtitle step around 19.5 pt, and big numerals (median 43 pt, up to 121 pt) above the title. Adjacent steps are close (ratios 1.05-1.3 within the body range) with one or two big jumps (1.5-3.2) between the body group and the display group: the scale is a dense text range plus a few display sizes, not a modular scale. Typography is quiet: 2 families (one deck uses 4), 3 faces, 2-3 faces per slide; 54% of characters regular, 21% medium, 15% bold (bold share 28% per deck median). All-caps labels are rare (0.9% of characters) and not letterspaced (median tracking of caps runs -0.005 em; one letterspaced run in the whole dataset); display text is set slightly tight (tracking down to -0.03 em). The 1.5 pt grid of sizes (inferred: the decks were designed at 1280 x 720 px in 2 px steps) shows in every deck.


| deck | title | title cont. | subtitle | body | caption | big num. | title %H | body %H | title/body | steps | families | faces | fam./slide | faces/slide | bold share | caps share | caps tracking em | spaced runs |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D01 | 37.5 | 37.5 | 18.0 | 15.0 | 12.0 | 47.4 | 6.9 | 2.78 | 2.5 | 10 | 2 | 4 | 2 | 3 | 0.307 | 0.004 | 0 | 0 |
| D02 | 37.5 | 37.5 | 17.0 | 15.0 | 11.0 | 37.5 | 6.9 | 2.78 | 2.5 | 13 | 3 | 3 | 2 | 2 | 0.373 | 0 |  | 0 |
| D03 | 37.5 | 37.5 | 18.0 | 15.0 | 10.5 | 37.5 | 6.9 | 2.78 | 2.5 | 13 | 1 | 3 | 1 | 3 | 0.563 | 0 |  | 0 |
| D04 | 41.2 | 41.2 | 18.0 | 15.0 | 9 | 29.7 | 7.6 | 2.78 | 2.75 | 12 | 2 | 4 | 2 | 3 | 0.131 | 0.052 | 0 | 0 |
| D05 | 37.5 | 37.5 | 27.0 | 17.0 | 9 | 113.1 | 6.9 | 3.15 | 2.21 | 13 | 1 | 3 | 1 | 3 | 0.279 | 0.016 | -0.01 | 0 |
| D06 | 37.5 | 37.5 | 18.0 | 15.0 |  | 75.0 | 6.9 | 2.78 | 2.5 | 9 | 3 | 3 | 3 | 3 | 0.106 | 0.003 | -0.03 | 0 |
| D07 | 37.1 | 37.1 | 18.0 | 15.0 | 11.0 | 39.2 | 6.9 | 2.78 | 2.47 | 12 | 2 | 4 | 2 | 3 | 0.196 | 0.007 | -0 | 0 |
| D08 | 37.5 | 37.5 | 33.0 | 15.0 | 11.0 | 56.2 | 6.9 | 2.78 | 2.5 | 13 | 4 | 6 | 3 | 3 | 0.444 | 0.03 | -0 | 0 |
| D09 | 41.2 | 37.5 | 28.0 | 15.0 | 9.5 | 22.5 | 7.6 | 2.78 | 2.75 | 15 | 1 | 2 | 1 | 2 | 0.481 | 0.014 | -0.03 | 1 |
| D10 | 37.5 | 37.5 | 21.5 | 18.0 | 11.0 | 68.9 | 6.9 | 3.33 | 2.08 | 12 | 2 | 3 | 2 | 3 | 0.125 | 0.009 | -0.03 | 0 |
| D11 | 37.5 | 37.5 | 18.0 | 15.0 |  |  | 6.9 | 2.78 | 2.5 | 8 | 2 | 2 | 2 | 2 | 0 | 0 |  | 0 |
| D12 | 30.0 | 30.0 | 18.0 | 15.0 | 9 | 49.5 | 5.6 | 2.78 | 2 | 10 | 3 | 3 | 3 | 3 | 0.145 | 0 |  | 0 |
| D13 | 37.5 | 37.5 | 22.5 | 19.0 | 9 | 30.0 | 6.9 | 3.52 | 1.97 | 9 | 1 | 3 | 1 | 3 | 0.375 | 0.002 |  | 0 |
| D14 | 37.5 | 37.5 | 23.0 | 16.5 | 9 | 103.1 | 6.9 | 3.06 | 2.27 | 14 | 1 | 3 | 1 | 2.5 | 0.276 | 0.011 | -0.02 | 0 |
| D15 | 37.5 | 37.5 | 22.5 | 19.0 | 11.0 | 37.5 | 6.9 | 3.52 | 1.97 | 11 | 2 | 3 | 2 | 3 | 0.168 | 0.021 | -0.018 | 0 |
| D16 | 37.5 | 37.5 | 19.5 | 15.0 | 9 | 93.8 | 6.9 | 2.78 | 2.5 | 14 | 2 | 3 | 1 | 2 | 0.004 | 0.017 | 0 | 0 |
| D17 | 39.4 | 39.4 | 19.5 | 15.0 | 12.0 | 39.4 | 7.3 | 2.78 | 2.63 | 10 | 3 | 5 | 3 | 3.5 | 0.324 | 0.035 | -0 | 0 |
| **all: median (range)** | 37.5 (30.0-41.2) | 37.5 (30.0-41.2) | 19.5 (17.0-33.0) | 15.0 (15.0-19.0) | 10.5 (9-12.0) | 43.4 (22.5-113.1) | 6.9 (5.6-7.6) | 2.78 (2.78-3.52) | 2.5 (1.97-2.75) | 12 (8-15) | 2 (1-4) | 3 (2-6) | 2 (1-3) | 3 (2-3.5) | 0.276 (0-0.563) | 0.009 (0-0.052) | -0.005 (-0.03-0) | 0 (0-1) |

## Line length and density

**What the numbers say.** Lines are short: body-size lines have a median of 21 characters (p90 48), and lines that wrap inside a paragraph median 29.5 characters (22-76): body copy is set in narrow columns or cards, not across the slide. A slide carries a median of 34.5 words (decks range 22-55; the busiest slide of a deck has 42-98). Slides are not sparse in objects: 10 text blocks and 18 objects per slide (text blocks + pictures + drawn shapes, small icon parts merged), with up to 63 on the busiest slide (charts and tables). Yet about half the area stays empty: 49% of the slide by element boxes, 51% by the raster. Density comes from many small, aligned pieces, not from large text areas.


| deck | chars/line med | chars/line p90 | wrapped line med | words/slide med | words/slide max | blocks/slide | objects/slide | objects max | empty (boxes) | empty (raster) |
|---|---|---|---|---|---|---|---|---|---|---|
| D01 | 19 | 47.8 | 26 | 34.5 | 58 | 10.0 | 20.5 | 66 | 0.611 | 0.552 |
| D02 | 31.5 | 40.9 | 32 | 46 | 86 | 8 | 16 | 34 | 0.418 | 0.319 |
| D03 | 23.0 | 36.0 | 25.5 | 34 | 98 | 11 | 23 | 34 | 0.605 | 0.6 |
| D04 | 22 | 57.6 | 33 | 54.0 | 74 | 13.5 | 27.0 | 124 | 0.474 | 0.615 |
| D05 | 26 | 57.4 | 29.5 | 55.0 | 83 | 11.0 | 18.0 | 71 | 0.413 | 0.375 |
| D06 | 21.0 | 31.9 | 23 | 32 | 75 | 10 | 18 | 51 | 0.546 | 0.603 |
| D07 | 20 | 50.2 | 27.5 | 34.0 | 51 | 12.0 | 20.0 | 60 | 0.578 | 0.514 |
| D08 | 13 | 33.0 | 76 | 22.5 | 42 | 9.5 | 16.0 | 71 | 0.493 | 0.531 |
| D09 | 22.0 | 40.4 | 31.5 | 33 | 48 | 9 | 15 | 36 | 0.441 | 0.49 |
| D10 | 20 | 35.2 | 22.5 | 33.5 | 62 | 9.5 | 18.5 | 83 | 0.402 | 0.393 |
| D11 | 21 | 61.6 | 22.0 | 47.0 | 73 | 9.5 | 17.5 | 38 | 0.63 | 0.63 |
| D12 | 22 | 32.4 | 24 | 44.0 | 62 | 6 | 14.0 | 91 | 0.46 | 0.416 |
| D13 | 16.0 | 57.3 | 35.5 | 26 | 44 | 8 | 16 | 49 | 0.501 | 0.486 |
| D14 | 20 | 29.0 | 24.0 | 35.0 | 54 | 10.5 | 21.5 | 92 | 0.38 | 0.332 |
| D15 | 21 | 66.0 | 48.0 | 34.0 | 70 | 8 | 15.0 | 63 | 0.641 | 0.581 |
| D16 | 32 | 58.0 | 53 | 40 | 67 | 10 | 18 | 56 | 0.437 | 0.348 |
| D17 | 14 | 53.0 | 34.5 | 44.0 | 71 | 14.0 | 21.5 | 92 | 0.489 | 0.564 |
| **all: median (range)** | 21 (13-32) | 47.8 (29.0-66.0) | 29.5 (22.0-76) | 34.5 (22.5-55.0) | 67 (42-98) | 10.0 (6-14.0) | 18 (14.0-27.0) | 63 (34-124) | 0.489 (0.38-0.641) | 0.514 (0.319-0.63) |

## Margins and grid

**What the numbers say.** Text starts 37.5 pt from the left edge (exactly that in 9 of 17 decks; 3.9% of the width) and 36 pt from the top; the right (90 pt) and bottom (76 pt) margins are about twice as large, because text columns end before the right edge and the last text sits above an empty bottom band. Margins ignoring small text (main text, at least 80% of body size) are almost the same, so footers do not set the margin. Titles are not pinned to one place: within a deck the title's left edge varies with a standard deviation of 143 pt and its top by 69 pt; the modal title box recurs on 33% of content slides (8-90%). Text blocks align to 4.5 distinct left edges per slide (2-7), a sign of a column grid. Gutters between side-by-side cards, pictures or text columns have a median of 38 pt (8-120: tight 8-11 pt gaps between tiles in some decks, 100+ pt between two columns in others).


| deck | left | right | top | bottom | main left | main right | main top | main bottom | title x | title y | title x sd | title y sd | left edges/slide | gutter |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D01 | 37.5 | 93.4 | 36.4 | 75.2 | 37.5 | 93.4 | 36.4 | 79.8 | 37.5 | 58.9 | 269.1 | 45.5 | 5 | 9 |
| D02 | 37.5 | 79.7 | 33.3 | 67.8 | 37.5 | 81.8 | 33.3 | 67.8 | 37.5 | 33.3 | 116.1 | 54.0 | 3 | 11.2 |
| D03 | 37.5 | 49.4 | 37.1 | 55.2 | 37.5 | 49.4 | 37.1 | 78.1 | 158.2 | 36.4 | 160.7 | 68.7 | 7 | 71.4 |
| D04 | 37.5 | 74.2 | 33.3 | 75.5 | 37.5 | 74.2 | 33.3 | 84.7 | 37.5 | 38.5 | 247.6 | 100.0 | 4 | 8.2 |
| D05 | 60.0 | 66.4 | 45.5 | 61.2 | 60.0 | 68.2 | 45.5 | 70.5 | 60.0 | 88.4 | 158.1 | 66.4 | 2.5 | 38.1 |
| D06 | 52.5 | 91.2 | 39.2 | 77.8 | 52.5 | 91.2 | 39.2 | 77.8 | 96.7 | 33.7 | 106.3 | 106.4 | 5 | 91.9 |
| D07 | 37.5 | 87.8 | 33.6 | 64.6 | 37.5 | 89.3 | 33.6 | 80.2 | 37.5 | 24.9 | 133.6 | 0 | 6.5 | 15.0 |
| D08 | 99.4 | 129.6 | 35.7 | 89.8 | 99.4 | 132.3 | 35.7 | 98.2 | 288.4 | 43.1 | 124.0 | 72.8 | 4.5 | 42.5 |
| D09 | 60.0 | 94.5 | 60.3 | 78.4 | 60.0 | 115.5 | 60.3 | 78.4 | 60.0 | 24.4 | 181.0 | 77.1 | 6 | 44.1 |
| D10 | 60.0 | 68.1 | 41.0 | 76.1 | 60.0 | 94.6 | 67.3 | 101.7 | 126.0 | 34.6 | 205.1 | 79.4 | 6.5 | 84.7 |
| D11 | 37.5 | 70.1 | 35.7 | 126.1 | 37.5 | 70.1 | 35.7 | 126.1 | 37.5 | 31.7 | 0 | 61.0 | 2.5 | 46.1 |
| D12 | 61.4 | 81.5 | 35.6 | 74.0 | 61.4 | 92.7 | 35.6 | 74.0 | 256.2 | 47.9 | 180.4 | 61.9 | 4.5 | 11.2 |
| D13 | 95.8 | 116.1 | 35.8 | 103.2 | 110.8 | 116.1 | 35.8 | 110.0 | 349.2 | 27.2 | 137.6 | 122.2 | 4 | 117.5 |
| D14 | 37.5 | 89.6 | 34.6 | 49.6 | 37.5 | 96.7 | 34.6 | 49.6 | 37.5 | 34.6 | 150.4 | 135.8 | 5.5 | 11.2 |
| D15 | 66.5 | 95.9 | 33.0 | 99.6 | 74.8 | 124.4 | 33.0 | 109.7 | 313.1 | 25.5 | 78.5 | 0 | 6 | 119.8 |
| D16 | 37.5 | 107.3 | 35.2 | 56.9 | 37.5 | 107.3 | 35.2 | 83.6 | 37.5 | 34.9 | 0 | 80.0 | 2 | 11.2 |
| D17 | 37.5 | 125.1 | 36.1 | 81.4 | 37.5 | 125.1 | 36.1 | 81.4 | 37.5 | 56.5 | 143.1 | 18.7 | 4 | 15.0 |
| **all: median (range)** | 37.5 (37.5-99.4) | 89.6 (49.4-129.6) | 35.7 (33.0-60.3) | 75.5 (49.6-126.1) | 37.5 (37.5-110.8) | 93.4 (49.4-132.3) | 35.7 (33.0-67.3) | 80.2 (49.6-126.1) | 60.0 (37.5-349.2) | 34.6 (24.4-88.4) | 143.1 (0-269.1) | 68.7 (0-135.8) | 4.5 (2-7) | 38.1 (8.2-119.8) |

## Color

**What the numbers say.** Palettes are small: 4 text colors per deck (2 per slide), 6 colors in the raster outside pictures per deck (3 per slide, counting colors with at least 1% of the non-picture area after merging colors within CIE76 10), and 12 fill and stroke colors in the vector drawings (including tints and chart series). The background color takes 60% of a slide's pixels (36-79%), leaving room for one or two surface tints and an accent. Text contrast is high but rarely maximal: the median text run is 10.8:1, body text 9.2:1 (soft near-black on off-white, or off-white on deep color), and the 10th percentile is 5.2:1; 4.9% of characters are under the WCAG minimum (4.5:1, or 3:1 for 18 pt and 14 pt bold), inferred from the worst slides to be small labels on tints and text over pictures. 27% of slides are dark (background luminance under 0.179), and decks switch between dark and light 5 times (0-9).


| deck | text colors | text col./slide | shape colors | raster colors | raster col./slide | bg share | contrast med | body contrast | contrast p10 | contrast min | below WCAG | dark share | dark/light switches |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D01 | 4 | 3 | 11 | 5 | 0 | 0.668 | 7.76 | 7.75 | 3.06 | 2.82 | 0.166 | 0.25 | 5 |
| D02 | 3 | 2 | 10 | 8 | 3 | 0.562 | 13.7 | 14.2 | 4.25 | 2.96 | 0.247 | 0.27 | 5 |
| D03 | 4 | 2 | 18 | 4 | 4 | 0.794 | 10.9 | 10.3 | 4.58 | 4.58 | 0 | 0.73 | 6 |
| D04 | 7 | 2.5 | 9 | 3 | 2 | 0.771 | 7.38 | 5.54 | 4.87 | 2.44 | 0.049 | 0.42 | 7 |
| D05 | 4 | 2.5 | 15 | 7 | 3 | 0.394 | 16.1 | 16.5 | 11.8 | 3.8 | 0.056 | 0.7 | 6 |
| D06 | 3 | 2 | 16 | 6 | 2 | 0.683 | 6.71 | 6.71 | 3.26 | 2.9 | 0.061 | 0.13 | 4 |
| D07 | 4 | 2 | 12 | 6 | 3 | 0.646 | 10.8 | 5.71 | 4.39 | 2.16 | 0.116 | 0.42 | 9 |
| D08 | 6 | 2.5 | 14 | 10 | 3 | 0.573 | 8.44 | 8.98 | 2.78 | 2.26 | 0.215 | 0.1 | 1 |
| D09 | 4 | 2 | 7 | 3 | 3 | 0.59 | 7.32 | 6.49 | 6.49 | 2.52 | 0.039 | 0.18 | 3 |
| D10 | 3 | 2 | 10 | 5 | 3.5 | 0.363 | 11.3 | 11.0 | 9.03 | 4.36 | 0.059 | 0.83 | 3 |
| D11 | 3 | 2.5 | 12 | 5 | 2 | 0.738 | 9.21 | 9.21 | 6.02 | 1.01 | 0.015 | 0 | 0 |
| D12 | 4 | 2 | 7 | 3 | 2 | 0.461 | 11.5 | 10.8 | 7.04 | 3.04 | 0.018 | 0.5 | 7 |
| D13 | 4 | 2 | 10 | 4 | 2 | 0.598 | 6.45 | 6.45 | 3.54 | 1.68 | 0.138 | 0.09 | 2 |
| D14 | 2 | 1 | 11 | 6 | 2 | 0.391 | 10.8 | 9.5 | 7.67 | 2.93 | 0.015 | 0.25 | 6 |
| D15 | 3 | 2 | 14 | 6 | 1.5 | 0.732 | 15.0 | 15.0 | 8.73 | 2.48 | 0.002 | 0.7 | 4 |
| D16 | 4 | 2 | 12 | 10 | 3 | 0.391 | 14.6 | 15.0 | 9.72 | 6.44 | 0 | 0.36 | 6 |
| D17 | 3 | 1 | 16 | 8 | 3 | 0.611 | 8.55 | 7.99 | 5.2 | 4.59 | 0 | 0 | 0 |
| **all: median (range)** | 4 (2-7) | 2 (1-3) | 12 (7-18) | 6 (3-10) | 3 (0-4) | 0.598 (0.363-0.794) | 10.8 (6.45-16.1) | 9.21 (5.54-16.5) | 5.2 (2.78-11.8) | 2.9 (1.01-6.44) | 0.049 (0-0.247) | 0.27 (0-0.83) | 5 (0-9) |

## Pictures

**What the numbers say.** Pictures are everywhere: 60% of slides have one (at least 1% of the slide), covering a median 22% of the slide (mean 32%), 10 pictures per deck, 4 of them full-bleed (touching two or more slide edges). Pictures are shaped: 2 per deck have corners cut by a clip (rounded rectangle, circle), 3 have a soft mask, 1 is shaped by its alpha channel. Cards and panels are rounded too: 21 rounded rectangles per deck with a median corner radius of 7.5 pt (decks range 2-42 pt).


| deck | slides w/ picture | area med | area mean | pictures | full-bleed | corners cut by clip | soft mask | shaped by alpha | rounded shapes | corner radius |
|---|---|---|---|---|---|---|---|---|---|---|
| D01 | 0.67 | 1 | 0.612 | 12 | 9 | 2 | 3 | 2 | 29 | 7.1 |
| D02 | 0.73 | 0.328 | 0.417 | 8 | 4 | 4 | 2 | 1 | 19 | 7.5 |
| D03 | 0.36 | 0 | 0.124 | 4 | 1 | 0 | 1 | 1 | 11 | 41.9 |
| D04 | 0.42 | 0 | 0.153 | 6 | 3 | 2 | 1 | 0 | 53 | 3.8 |
| D05 | 0.6 | 0.22 | 0.326 | 17 | 8 | 9 | 1 | 1 | 23 | 3.8 |
| D06 | 0.47 | 0 | 0.164 | 14 | 3 | 7 | 10 | 9 | 32 | 7.5 |
| D07 | 0.5 | 0.185 | 0.358 | 10 | 6 | 2 | 1 | 1 | 35 | 3.8 |
| D08 | 0.7 | 0.124 | 0.29 | 10 | 3 | 4 | 3 | 3 | 23 | 7.5 |
| D09 | 0.55 | 0.233 | 0.191 | 9 | 1 | 0 | 4 | 0 | 8 | 9.2 |
| D10 | 0.67 | 0.222 | 0.322 | 13 | 5 | 1 | 4 | 0 | 48 | 4.7 |
| D11 | 0.5 | 0.017 | 0.087 | 6 | 0 | 0 | 4 | 4 | 0 |  |
| D12 | 0.79 | 0.468 | 0.51 | 17 | 6 | 7 | 12 | 1 | 51 | 7.5 |
| D13 | 0.55 | 0.281 | 0.216 | 15 | 3 | 6 | 1 | 0 | 9 | 7.5 |
| D14 | 0.75 | 0.309 | 0.459 | 12 | 5 | 1 | 4 | 0 | 11 | 2.2 |
| D15 | 0.6 | 0.232 | 0.276 | 10 | 4 | 4 | 2 | 2 | 17 | 7.5 |
| D16 | 0.73 | 0.21 | 0.331 | 29 | 15 | 15 | 0 | 0 | 16 | 13.2 |
| D17 | 0.67 | 0.13 | 0.382 | 9 | 6 | 0 | 5 | 5 | 21 | 7.5 |
| **all: median (range)** | 0.6 (0.36-0.79) | 0.22 (0-1) | 0.322 (0.087-0.612) | 10 (4-29) | 4 (0-15) | 2 (0-15) | 3 (0-12) | 1 (0-9) | 21 (0-53) | 7.5 (2.2-41.9) |

## Rhythm and consistency

**What the numbers say.** Decks vary their tone: background luminance has a standard deviation of 0.33 within a deck (0.13-0.41), with 3 distinct background colors (2-6). The title box repeats on only a third of content slides. Recurring furniture is rare: a small number at a fixed place recurs on most slides of one deck only (D01, 75% of slides: a section number above the title), on about a fifth of the slides in D05 and D16, and nowhere else, and small labels above the title (eyebrows) appear on 2 slides per deck and are not at a fixed place. Consistency comes from type sizes, margins and palette, not from repeated furniture.


| deck | bg lum sd | bg colors | title box repeat | page no. recur. | eyebrow slides | eyebrow fixed | eyebrow caps |
|---|---|---|---|---|---|---|---|
| D01 | 0.398 | 4 | 0.7 | 0.75 | 1 | 0.08 | 0 |
| D02 | 0.362 | 5 | 0.44 | 0.09 | 1 | 0.09 | 0 |
| D03 | 0.373 | 2 | 0.11 | 0.09 | 3 | 0.09 | 0 |
| D04 | 0.395 | 2 | 0.5 | 0.08 | 5 | 0.08 | 0.6 |
| D05 | 0.361 | 3 | 0.12 | 0.2 | 4 | 0.1 | 0 |
| D06 | 0.334 | 4 | 0.15 | 0 | 2 | 0.07 | 0 |
| D07 | 0.407 | 5 | 0.9 | 0.08 | 1 | 0.08 | 1 |
| D08 | 0.302 | 6 | 0.12 | 0.1 | 2 | 0.1 | 0.5 |
| D09 | 0.286 | 3 | 0.33 | 0 | 2 | 0.09 | 0 |
| D10 | 0.193 | 4 | 0.1 | 0.08 | 3 | 0.08 | 0 |
| D11 | 0.213 | 3 | 0.5 | 0.08 | 2 | 0.08 | 0 |
| D12 | 0.391 | 3 | 0.08 | 0.07 | 3 | 0.07 | 0 |
| D13 | 0.267 | 4 | 0.33 | 0 | 0 | 0 |  |
| D14 | 0.307 | 2 | 0.3 | 0.08 | 3 | 0.08 | 0 |
| D15 | 0.201 | 3 | 0.25 | 0 | 0 | 0 |  |
| D16 | 0.401 | 3 | 0.33 | 0.18 | 4 | 0.09 | 0.5 |
| D17 | 0.125 | 3 | 0.4 | 0.08 | 7 | 0.33 | 1 |
| **all: median (range)** | 0.334 (0.125-0.407) | 3 (2-6) | 0.33 (0.08-0.9) | 0.08 (0-0.75) | 2 (0-7) | 0.08 (0-0.33) | 0 (0-1) |


## Definitions and known weaknesses of each metric

Checked by looking (seen): D07 s-03, D12 s-05, D14 s-05, D03 s-01 (dataset) and athletics-budget-review s-02, the
`metrics` layout sample and the starter (OPF). Title size, left/top/bottom margins, picture boxes and contrast matched
what the pictures show after three fixes made during the check: text opacity is now applied before contrast (D12 s-05
body text is black at 80% opacity: 18.3:1 declared, 11.5:1 seen); MuPDF lines that mix sizes are split (D14 s-05 had a
callout merged with a numeral); the title is the topmost of the big lines, not simply the biggest (D14 s-05 picked a
50 pt callout over the 37.5 pt title); and page width is the page's own (many OPF gallery examples are 4:3, 16:10, A4 or
Letter, not 16:9).

- **Text runs** come from MuPDF's text trace: real fonts directly; Type 3 runs (32% of the dataset's text) are named by
  matching their character codes with each Type 3 font's ToUnicode map and colored from the glyph paths under them.
  Text in an icon font (name contains symbol/icon/awesome/emoji/wingding) is dropped. Text inside pictures is not seen.
- **Type scale:** sizes rounded to 0.5 pt, merged while within 8% of the smallest size of the step, weighted by
  characters; a step counts if it holds at least 0.5% of the characters. *Title* = per slide, the topmost line among
  lines at least 70% of the biggest non-numeric line, then the median over slides; it can pick a big statement or a
  card heading on a slide without a title. *Body* = the step with the most characters (on a chart- or table-heavy deck
  this can be the table text). *Subtitle* = the most used step between 1.12 x body and 0.92 x title. *Caption* = the
  smallest step under body with at least 2% of characters. *Big numerals* = runs that are mostly digits and at least
  1.5 x body. Weight comes from the font name (or the Type 3 descriptor); faces with a non-standard name may default to
  400. Tracking is the median gap between a glyph's advance and the next glyph's origin, in em; kerning shows up as noise
  of about 0.01 em.
- **Line length:** lines within 12% of the body size; "wrapped" lines are those that are not the last line of a block of
  two or more lines. Blocks are MuPDF blocks re-split by size and spacing; a centered or justified paragraph and a
  table row are both "lines".
- **Objects per slide:** text blocks + all images + drawn shapes (page-size backgrounds excluded; small shapes under 60 pt
  that touch are merged into one object, so an icon is one object but a chart's small bars may also merge).
- **Empty area:** *boxes* = share of a 4 pt grid not covered by a text line box, a picture (except one covering 90% of
  the page or more) or a drawn shape under 90% of the page; *raster* = share of 16 px cells (at 1280 wide) that are flat
  (spread <= 6 levels) and within 12 RGB units of the slide's modal color. A large flat panel in another color counts
  as content in both.
- **Margins:** from the slide edge to the nearest visible text box (all text, and "main" text >= 0.8 x body), median
  over the deck. Pictures and shapes are not counted (a slide with a left photo has a large left text margin). Text
  boxes are MuPDF's glyph boxes, which include the font's ascent, so the top margin is a few points smaller than the
  distance to the cap height.
- **Title position:** the title line's block box on content slides (not the first and last); SD in pt;
  "repeat" = share of content slides within 8 pt of the modal position. Varying layouts make the SD large by design.
- **Left edges:** distinct left edges (4 pt tolerance) of text blocks with 2+ characters per slide; centered text adds
  edges.
- **Gutters:** horizontal gaps of 4-144 pt between same-row (top within 10 pt), similar-height (within 25%) cards,
  pictures, or, when a slide has fewer than two of those, text blocks. A chart's bars and table columns can count.
- **Colors:** clustered with CIE76 distance < 10, heaviest first. *Raster colors* exclude picture areas and count colors
  holding at least 1% of the remaining area (a slide that is all picture has 0). Antialiasing and soft shadows can add a
  color; gradients add several.
- **Contrast:** WCAG 2 ratio between the run's color (blended with the background by its opacity) and the modal color
  of the raster in the run's box among pixels not close to the text color. Over a photo the "background" is the photo's
  modal color, which can be optimistic or pessimistic. A raster check (98th-percentile pixel against the same
  background) is stored per run as `contrast_raster`. "Below WCAG" uses 4.5:1, or 3:1 for 18 pt+ or 14 pt+ bold at the
  540-pt scale, a convention, since a slide's viewing size is unknown.
- **Dark slide:** relative luminance of the background under 0.179 (where white and black text contrast equally); the
  background is the modal raster color, or the mean color when pictures cover half the slide and no color holds 25%.
- **Pictures:** images of at least 1% of the slide; visible region measured by rendering with the image replaced by
  flat magenta (sees every clip); "full-bleed" = the visible box touches two or more edges; "corners cut" = at least one
  2 x 2 px corner of the visible box is not image (a corner covered by other content also counts); "shaped by alpha" =
  the soft mask is transparent in a corner. An alpha-shaped picture still counts as full-bleed if its box touches.
- **Page number and eyebrow:** a 1-3 digit run no bigger than 1.2 x body in the outer band (140 pt from left/right, 80
  pt from top/bottom) at the same place (16 pt cells) across slides; an eyebrow is the first small non-numeric run (at
  most 70% of the title size) ending at most 90 pt above the title, at the same place (12 pt cells).
- **Difference size** in `comparison.md`: (OPF median - dataset median) / the dataset's interquartile range of deck
  values (10% of the median when the IQR is 0). Metrics where the dataset IQR is tiny (eyebrow and page-number
  recurrence) get huge sizes; the ranked list in `comparison.md` is chosen by visual weight with this number as a guide.
