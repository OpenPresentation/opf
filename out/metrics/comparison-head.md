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

