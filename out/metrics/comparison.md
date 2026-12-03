# Dataset versus OPF 0.37.0 defaults, metric by metric

Inputs: `dataset-metrics.json` (17 decks, 198 slides) and `opf-metrics.json` (202 OPF decks, 1,049 slides), both from
`tools/metrics.py`; table built by `tools/compare.py` (also `comparison.json`). Every number is **measured**; the
"what it means visually" sentences are **inferred** from the numbers and checked against the contact sheets
(`out/sheets/`, `out/sheets-opf/`, **seen**).

Columns: dataset; OPF gallery examples (101 decks, `examples/gallery/`, the decks that look most like real
presentations); the 16:9 subset of those (29); OPF technical and Markdown examples (62, feature demonstrations, mostly
without a design); OPF layout samples (38 one-slide decks, one per default layout, built like the gallery's previews);
the `opf create` starter. Each cell is the median of the deck values (range). *Size* = (OPF median - dataset median) /
dataset IQR; |size| > 1 puts the OPF median outside the middle half of the dataset by more than its width. Deck-level
rhythm metrics are not computed for one-slide decks (n/a).

Fonts: OPF's default Aptos was drawn as Intos (metric-compatible, same advance widths), so line lengths, wraps and all
geometry match what Aptos would give; only glyph shapes differ (see `opf-metrics.md`). Sizes are on the 540-pt-high
scale (OPF's 1280 x 720 pages x 0.75).

## The ten biggest measured differences, ranked by how much they change the look

Ranked by visual weight, using the size column as a guide (pure recurrence metrics with a near-zero dataset IQR get
very large sizes and are grouped into one item).

1. **Pictures.** Dataset: 60% of slides have a picture, 10 per deck, a mean 32% of the slide area, 4 full-bleed per
   deck. OPF gallery examples: 17% of slides, 1 per deck, 0.3% of the area (median deck), none full-bleed; technical
   examples and layout samples: 0%. *Visually:* the dataset is photographic and OPF's decks are text, tables and charts
   on a plain ground; this is the largest single difference in look.
2. **Tone and background rhythm.** Dataset: 27% of slides dark, 5 dark/light switches per deck, 3 background colors,
   background luminance SD 0.33. OPF gallery examples: one background for the whole deck (luminance SD 0.008, 1
   background color, 0 switches); most technical examples and the starter are dark navy throughout (median technical deck 100% dark), most layout samples white.
   *Visually:* an OPF deck is one flat tone from cover to close; the dataset alternates covers, section breaks and
   content slides between dark, light and color.
3. **Recurring furniture.** OPF gallery examples put a small section label at the same place on 83% of slides (dataset
   8%), a footer with a page number on every slide (dataset: one deck), and a logo tile in the top-right corner (seen).
   *Visually:* OPF slides read as a report template with chrome; the dataset's slides carry almost no chrome.
4. **Edge distances.** OPF's furniture sits 24 pt from the top and 22 pt from the bottom (dataset's nearest text:
   36 pt and 76 pt); OPF's main text starts lower (47-53 pt vs 36 pt) and its title sits lower (y 60 vs 35 pt).
   *Visually:* tiny text hugs the edges while the title floats down, so the top band looks crowded and the content
   starts late; the dataset keeps a clean top-left anchor and an empty bottom band.
5. **Title placement never varies.** Title top SD within a deck: 0 pt in OPF (gallery and technical) vs 69 pt; title
   left SD 23 pt vs 143 pt; the same title box on 50-100% of OPF content slides vs 33%. *Visually:* every OPF slide
   is "title band + body", while the dataset changes composition per slide (title beside a photo, title over a
   full-bleed picture, title in a card).
6. **Contrast is maximal.** Body text 16-18:1 in OPF vs 9.2:1 in the dataset (10th percentile 7.4-17 vs 5.2), with no
   text under WCAG in OPF vs 4.9% of characters in the dataset. *Visually:* OPF uses near-black on white or white on
   navy, which looks harsher and more generic; the dataset softens text (warm near-black on off-white, off-white on deep
   color). OPF wins on accessibility; the dataset trades a little of it for warmth, which OPF should match only above
   the WCAG floor.
7. **Emptier slides with fewer pieces.** Empty area 65-73% (boxes / raster) in gallery examples and 68% in layout
   samples vs 49-51%; objects per slide 10 in layout samples and technical examples vs 18 (gallery examples 17.5, close).
   *Visually:* OPF's layout samples look under-filled (a few big text blocks in a white field); the dataset fills half
   the slide with many small aligned pieces (cards, icons, labels, numerals).
8. **Flat type hierarchy in the layout samples and technical examples.** Body 28-30 pt vs 15 pt; title / body 1.4 vs
   2.5; 3 size steps vs 12. Gallery examples are close to the dataset on these (body 16 pt, ratio 2.5, 10 steps), but
   their 16:9 subset already has body 23 pt and ratio 1.8. *Visually:* body copy almost as big as the title, so
   nothing leads; the dataset's small body and many caption/label/numeral sizes give a clear reading order.
9. **No rounded corners.** Dataset: 21 rounded rectangles per deck (corner radius median 7.5 pt) and 2 pictures per
   deck with cut corners; OPF median deck: 0 and 0 (gallery decorations are pictures, not shapes). *Visually:* OPF's
   panels and pictures are square-cut, the dataset's cards and photos are softened.
10. **Fewer fills and tints.** Fill and stroke colors in vector drawings: 12 per deck vs 6 (gallery) and 2 (layouts);
    raster colors outside pictures 6 vs 4 and 2; text colors are similar (4 vs 5). *Visually:* the dataset builds
    surfaces from a background, one or two tints and an accent; OPF uses the background plus one accent and its text
    colors.

Also measured but smaller: OPF letterspaces its all-caps labels (+0.08 em vs -0.005 em in the dataset, where caps are
rare and not spaced); body lines are shorter in gallery examples (median 15 vs 21 characters, p90 27 vs 48: many
two- and three-word table and chart labels); gutters are tighter (26 vs 38 pt); the right margin of gallery examples is
44 pt because the page number sits in the corner (main-text right margin 100 pt in the 16:9 subset, close to the
dataset's 93). Equal or close: number of families (2) and faces (3), bold share (26-28%), words per slide (36 vs 34.5),
left margin (43 vs 37.5 pt), title size (40.5 vs 37.5 pt).

## Full table

| group | metric | dataset | OPF gallery examples | OPF gallery ex. 16:9 | OPF technical+md examples | OPF layout samples | OPF starter | size (gallery ex.) | size (layouts) |
|---|---|---|---|---|---|---|---|---|---|
| Type | title | 37.5 (30.0-41.2) | 40.5 (40.5-40.5) | 40.5 (40.5-40.5) | 40.5 (37.1-56.2) | 40.5 (36.0-60.0) | 56.2 (56.2-56.2) | 0.8 | 0.8 |
| Type | title cont. | 37.5 (30.0-41.2) | 40.5 (40.5-40.5) | 40.5 (40.5-40.5) | 40.5 (37.1-56.2) | 40.5 (36.0-60.0) | 56.2 (56.2-56.2) | 0.8 | 0.8 |
| Type | subtitle | 19.5 (17.0-33.0) | 24.5 (18.0-37.0) | 27.8 (18.0-37.0) | 34.2 (21.0-42.0) | 29.0 (17.0-36.0) | n/a | 1.111 | 2.111 |
| Type | body | 15.0 (15.0-19.0) | 16.0 (12.0-42.0) | 23.0 (12.0-42.0) | 30.0 (12.0-56.0) | 28.0 (12.0-54.0) | 56.0 (56.0-56.0) | 0.667 | 8.667 |
| Type | caption | 10.5 (9-12.0) | 12.0 (12.0-16.5) | 12.0 (12.0-15.0) | 15.0 (11.0-40.5) | 12.0 (12.0-12.0) | n/a | 0.75 | 0.75 |
| Type | big num. | 43.4 (22.5-113.1) | 54.2 (27.7-90.0) | 54.0 (46.1-75.0) | 100.8 (24.0-189.0) | 57.0 (57.0-100.8) | n/a | 0.328 | 0.413 |
| Type | title %H | 6.9 (5.6-7.6) | 7.5 (7.5-7.5) | 7.5 (7.5-7.5) | 7.5 (6.9-10.4) | 7.5 (6.7-11.1) | 10.4 (10.4-10.4) | 0.87 | 0.87 |
| Type | body %H | 2.78 (2.78-3.52) | 2.96 (2.22-7.78) | 4.26 (2.22-7.78) | 5.56 (2.22-10.4) | 5.19 (2.22-10.0) | 10.4 (10.4-10.4) | 0.643 | 8.607 |
| Type | title/body | 2.5 (1.97-2.75) | 2.53 (0.96-3.38) | 1.76 (0.96-3.38) | 1.4 (0.72-3.38) | 1.45 (0.75-4.69) | 1 (1-1) | 0.103 | -3.621 |
| Type | steps | 12.0 (8-15.0) | 10.0 (5-14.0) | 9 (5-13.0) | 3 (1-13.0) | 3 (2-7) | 1 (1-1) | -0.667 | -3 |
| Type | families | 2 (1-4) | 2 (1-3) | 2 (1-3) | 2 (1-3) | 2 (2-3) | 1 (1-1) | 0 | 0 |
| Type | faces | 3 (2-6) | 3 (2-5) | 3 (2-5) | 3 (2-6) | 2 (2-4) | 1 (1-1) | 0 | -1 |
| Type | fam./slide | 2 (1-3) | 2 (1-2) | 2 (1-2) | 2 (1-2.5) | 2 (2-3) | 1 (1-1) | 0 | 0 |
| Type | faces/slide | 3 (2-3.5) | 3 (2-3) | 3 (2-3) | 2 (2-4) | 2 (2-4) | 1 (1-1) | 0 | -2 |
| Type | bold share | 0.276 (0-0.563) | 0.261 (0-0.368) | 0.264 (0.184-0.368) | 0.34 (0.106-0.806) | 0.28 (0.052-0.529) | 1 (1-1) | -0.062 | 0.017 |
| Type | caps share | 0.009 (0-0.052) | 0.009 (0.002-0.049) | 0.007 (0.002-0.042) | 0 (0-0.12) | 0 (0-0) | 0 (0-0) | 0 | -0.6 |
| Type | caps tracking em | -0.005 (-0.03-0) | 0.08 (0.073-0.08) | 0.08 (0.073-0.08) | -0 (-0.01-0.08) | n/a | n/a | 3.778 | n/a |
| Type | spaced runs | 0 (0-1) | 1 (0-12.0) | 1 (1-12.0) | 0 (0-2) | 0 (0-0) | 0 (0-0) | 1 | 0 |
| Line length and density | chars/line med | 21.0 (13.0-32.0) | 15.0 (9-56.5) | 15.0 (10.5-56.5) | 19.2 (2-63.0) | 24.8 (7-56.0) | 21.0 (21.0-21.0) | -3 | 1.875 |
| Line length and density | chars/line p90 | 47.8 (29.0-66.0) | 26.6 (13.0-58.1) | 42.8 (18.7-58.1) | 30.6 (7-68.8) | 32.0 (11.0-82.5) | 21.0 (21.0-21.0) | -0.955 | -0.712 |
| Line length and density | wrapped line med | 29.5 (22.0-76.0) | 32.0 (10.0-57.0) | 34.0 (14.0-57.0) | 25.0 (4-59.5) | 26.0 (14.0-91.0) | n/a | 0.238 | -0.333 |
| Line length and density | words/slide med | 34.5 (22.5-55.0) | 36.0 (15.5-58.0) | 35.5 (16.0-58.0) | 16.0 (7-40.5) | 30.0 (8-72.0) | 2 (2-2) | 0.143 | -0.429 |
| Line length and density | words/slide max | 67.0 (42.0-98.0) | 54.0 (27.0-103.0) | 54.0 (28.0-102.0) | 23.5 (7-73.0) | n/a | n/a | -0.65 | n/a |
| Line length and density | blocks/slide | 10.0 (6-14.0) | 11.5 (2.5-19.0) | 11.5 (2.5-19.0) | 5 (2-21.0) | 5.5 (2-36.0) | 1 (1-1) | 0.75 | -2.25 |
| Line length and density | objects/slide | 18.0 (14.0-27.0) | 17.5 (2.5-27.0) | 17.0 (2.5-26.0) | 9.5 (2-43.0) | 10.0 (3-52.0) | 1 (1-1) | -0.111 | -1.778 |
| Line length and density | objects max | 63.0 (34.0-124.0) | 59.0 (10.0-70.0) | 59.0 (13.0-69.0) | 18.0 (2-155.0) | n/a | n/a | -0.118 | n/a |
| Line length and density | empty (boxes) | 0.489 (0.38-0.641) | 0.645 (0.365-0.784) | 0.658 (0.374-0.776) | 0.758 (0.341-0.921) | 0.68 (0.3-0.915) | 0.931 (0.931-0.931) | 1.106 | 1.355 |
| Line length and density | empty (raster) | 0.514 (0.319-0.63) | 0.716 (0-0.873) | 0.727 (0-0.847) | 0.812 (0.251-0.953) | 0.675 (0.299-0.948) | 0.961 (0.961-0.961) | 1.074 | 0.856 |
| Margins and grid | left | 37.5 (37.5-99.4) | 43.7 (43.2-89.7) | 43.7 (43.2-50.7) | 43.2 (43.2-43.7) | 43.2 (43.2-43.7) | 43.2 (43.2-43.2) | 0.276 | 0.253 |
| Margins and grid | right | 89.6 (49.4-129.6) | 44.1 (40.1-146.3) | 44.2 (44.0-146.3) | 147.5 (35.4-624.5) | 90.5 (45.7-523.5) | 426.1 (426.1-426.1) | -2.097 | 0.041 |
| Margins and grid | top | 35.7 (33.0-60.3) | 24.4 (24.4-53.9) | 24.4 (24.4-52.6) | 52.6 (38.5-227.3) | 52.6 (52.6-386.3) | 248.7 (248.7-248.7) | -4.52 | 6.76 |
| Margins and grid | bottom | 75.5 (49.6-126.1) | 22.5 (21.5-119.8) | 22.5 (21.5-118.1) | 121.0 (22.4-256.5) | 22.4 (22.4-22.4) | 235.1 (235.1-235.1) | -3.155 | -3.161 |
| Margins and grid | main left | 37.5 (37.5-110.8) | 43.7 (43.2-177.8) | 43.7 (43.2-110.6) | 43.2 (43.2-43.7) | 43.2 (43.2-62.4) | 43.2 (43.2-43.2) | 0.276 | 0.253 |
| Margins and grid | main right | 93.4 (49.4-132.3) | 44.1 (40.1-246.2) | 100.5 (44.1-246.2) | 184.9 (50.7-718.9) | 90.5 (45.7-523.5) | 426.1 (426.1-426.1) | -1.463 | -0.086 |
| Margins and grid | main top | 35.7 (33.0-67.3) | 46.6 (24.4-67.0) | 52.1 (24.4-67.0) | 52.6 (50.9-246.9) | 52.6 (52.6-386.3) | 248.7 (248.7-248.7) | 4.36 | 6.76 |
| Margins and grid | main bottom | 80.2 (49.6-126.1) | 102.0 (21.5-173.5) | 143.0 (21.5-158.9) | 163.1 (22.4-447.6) | 70.1 (22.4-204.6) | 235.1 (235.1-235.1) | 1.069 | -0.498 |
| Margins and grid | title x | 60.0 (37.5-349.2) | 229.8 (43.2-450.1) | 331.8 (43.2-355.1) | 43.2 (43.2-44.1) | 43.2 (43.2-790.2) | 43.2 (43.2-43.2) | 1.407 | -0.139 |
| Margins and grid | title y | 34.6 (24.4-88.4) | 60.1 (36.1-73.6) | 60.1 (44.4-73.6) | 45.7 (40.4-217.7) | 45.7 (45.7-376.8) | 239.1 (239.1-239.1) | 2.237 | 0.974 |
| Margins and grid | title x sd | 143.1 (0-269.1) | 23.0 (0.1-160.2) | 27.2 (0.1-87.7) | 0.2 (0-167.1) | n/a | n/a | -1.868 | n/a |
| Margins and grid | title y sd | 68.7 (0-135.8) | 0 (0-75.1) | 0 (0-75.1) | 0 (0-91.2) | n/a | n/a | -2.642 | n/a |
| Margins and grid | left edges/slide | 4.5 (2-7) | 6 (2-6) | 6 (2-6) | 4 (1-13.0) | 3 (1-26.0) | 1 (1-1) | 0.75 | -0.75 |
| Margins and grid | gutter | 38.1 (8.2-119.8) | 26.4 (19.6-133.1) | 24.8 (19.6-84.0) | 51.3 (18.0-123.4) | 18.0 (15.4-139.2) | n/a | -0.194 | -0.334 |
| Color | text colors | 4 (2-7) | 5 (2-8) | 5 (2-8) | 2 (1-9) | 2 (1-5) | 1 (1-1) | 1 | -2 |
| Color | text col./slide | 2 (1-3) | 3 (1-3) | 2.5 (1.5-3) | 1 (1-4) | 2 (1-6) | 1 (1-1) | 2 | 0 |
| Color | shape colors | 12.0 (7-18.0) | 6 (2-11.0) | 6 (2-10.0) | 5 (1-20.0) | 2 (1-4) | 2 (2-2) | -1.5 | -2.5 |
| Color | raster colors | 6 (3-10.0) | 4 (0-7) | 4 (0-7) | 3 (1-7) | 2 (1-5) | 2 (2-2) | -0.667 | -1.333 |
| Color | raster col./slide | 3 (0-4) | 2.5 (0-4) | 2.5 (0-4) | 2 (1-6) | 2 (1-5) | 2 (2-2) | -0.5 | -1 |
| Color | bg share | 0.598 (0.363-0.794) | 0.784 (0.243-0.964) | 0.653 (0.451-0.954) | 0.906 (0.506-0.981) | 0.788 (0.363-0.98) | 0.983 (0.983-0.983) | 0.838 | 0.856 |
| Color | contrast med | 10.8 (6.45-16.1) | 16.9 (10.5-21.0) | 16.9 (12.2-20.8) | 17.5 (5.13-20.8) | 18.4 (5.13-20.8) | 17.5 (17.5-17.5) | 1.613 | 2.029 |
| Color | body contrast | 9.21 (5.54-16.5) | 16.3 (7.05-21.0) | 16.9 (7.05-20.8) | 17.5 (5.13-20.8) | 18.4 (5.13-20.8) | 17.5 (17.5-17.5) | 1.653 | 2.149 |
| Color | contrast p10 | 5.2 (2.78-11.8) | 7.39 (3.8-17.0) | 7.41 (3.8-10.5) | 8.17 (4.71-20.8) | 17.2 (5.13-20.8) | 17.5 (17.5-17.5) | 0.64 | 3.509 |
| Color | contrast min | 2.9 (1.01-6.44) | 4.74 (1.45-8.63) | 4.61 (2.28-7.61) | 5.13 (2.69-20.8) | 12.6 (4.45-17.2) | 17.5 (17.5-17.5) | 1.353 | 7.147 |
| Color | below WCAG | 0.049 (0-0.247) | 0 (0-0.067) | 0 (0-0.067) | 0 (0-0.064) | 0 (0-0) | 0 (0-0) | -0.485 | -0.485 |
| Color | dark share | 0.27 (0-0.83) | 0 (0-1) | 0 (0-1) | 1 (0-1) | 0 (0-1) | 1 (1-1) | -0.73 | -0.73 |
| Color | dark/light switches | 5 (0-9) | 0 (0-6) | 0 (0-6) | 0 (0-6) | n/a | n/a | -1.667 | n/a |
| Pictures | slides w/ picture | 0.6 (0.36-0.79) | 0.17 (0-1) | 0.17 (0-1) | 0 (0-1) | 0 (0-1) | 0 (0-0) | -2.15 | -3 |
| Pictures | area med | 0.22 (0-1) | 0 (0-1) | 0 (0-1) | 0 (0-0.587) | 0 (0-0.638) | 0 (0-0) | -1.401 | -1.401 |
| Pictures | area mean | 0.322 (0.087-0.612) | 0.003 (0-1) | 0.002 (0-1) | 0 (0-0.587) | 0 (0-0.638) | 0 (0-0) | -1.67 | -1.686 |
| Pictures | pictures | 10.0 (4-29.0) | 1 (0-16.0) | 1 (0-16.0) | 0 (0-20.0) | 0 (0-3) | 0 (0-0) | -1.8 | -2 |
| Pictures | full-bleed | 4 (0-15.0) | 0 (0-16.0) | 0 (0-16.0) | 0 (0-3) | 0 (0-1) | 0 (0-0) | -1.333 | -1.333 |
| Pictures | corners cut by clip | 2 (0-15.0) | 0 (0-0) | 0 (0-0) | 0 (0-6) | 0 (0-0) | 0 (0-0) | -0.4 | -0.4 |
| Pictures | soft mask | 3 (0-12.0) | 1 (0-16.0) | 1 (0-16.0) | 0 (0-20.0) | 0 (0-3) | 0 (0-0) | -0.667 | -1 |
| Pictures | shaped by alpha | 1 (0-9) | 1 (0-2) | 1 (0-2) | 0 (0-20.0) | 0 (0-0) | 0 (0-0) | 0 | -0.5 |
| Pictures | rounded shapes | 21.0 (0-53.0) | 0 (0-13.0) | 0 (0-13.0) | 0 (0-46.0) | 0 (0-10.0) | 0 (0-0) | -1 | -1 |
| Pictures | corner radius | 7.5 (2.2-41.9) | 6 (6-14.0) | 6 (6-14.0) | 8.5 (6-57.1) | 6 (6-36.1) | n/a | -0.496 | -0.496 |
| Rhythm and consistency | bg lum sd | 0.334 (0.125-0.407) | 0.008 (0-0.377) | 0.017 (0-0.377) | 0 (0-0.473) | n/a | n/a | -2.629 | n/a |
| Rhythm and consistency | bg colors | 3 (2-6) | 1 (1-2) | 1 (1-2) | 1 (1-3) | n/a | n/a | -2 | n/a |
| Rhythm and consistency | title box repeat | 0.33 (0.08-0.9) | 0.5 (0.25-1) | 0.5 (0.38-1) | 1 (0.33-1) | n/a | n/a | 0.531 | n/a |
| Rhythm and consistency | page no. recur. | 0.08 (0-0.75) | 1 (0-1) | 1 (0-1) | 0 (0-1) | n/a | n/a | 46.0 | n/a |
| Rhythm and consistency | eyebrow slides | 2 (0-7) | 6 (1-14.0) | 6 (1-14.0) | 0 (0-2) | n/a | n/a | 2 | n/a |
| Rhythm and consistency | eyebrow fixed | 0.08 (0-0.33) | 0.83 (0.17-0.9) | 0.83 (0.17-0.9) | 0 (0-0.5) | n/a | n/a | 75.0 | n/a |
| Rhythm and consistency | eyebrow caps | 0 (0-1) | 0.17 (0-1) | 0.17 (0.1-1) | 0 (0-1) | n/a | n/a | 0.34 | n/a |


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
