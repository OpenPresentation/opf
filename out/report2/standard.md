# What makes the dataset look good, concretely

Basis: `tools/metrics.py` run unchanged on the 17 dataset PDFs (198 slides) and on 202 OPF 0.37.0 decks rendered with the
published CLI (1,049 slides): `out/metrics/dataset-metrics.md`, `opf-metrics.md`, `comparison.md`. Lengths are points on a
slide 540 pt high (16:9 is 960 x 540). Dataset numbers are the median of the 17 deck values (range in brackets). OPF numbers
are given for the 101 gallery examples (the decks that look most like real presentations), the 38 one-slide layout samples
(built with the gallery's own preview code) and, where it matters, the 62 technical examples and the `opf create` starter.
Marks: **measured** (the script), **seen** (looked at the pictures: `out/sheets/Dxx.png`, `out/sheets-opf/`), **inferred**.

## 1. Type scale and weights

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| One title size per deck, about 7% of the slide height, the same on every content slide. | title 37.5 pt (30-41), 6.9% of height; 37.5 pt exactly in 12 of 17 decks | 40.5 pt (7.5%) in gallery examples, technical examples and layout samples; cover, section, statement and closing 56 pt; starter 56 pt | measured |
| Body text is small and the title clearly leads: title about 2.5 times the body. | body 15 pt (15-19); title/body 2.5 (1.97-2.75) | gallery 16 pt, ratio 2.53 (close); gallery 16:9 subset 23 pt, ratio 1.76; layout samples 28 pt, ratio 1.45; technical 30 pt, ratio 1.4; starter has only a title | measured |
| A dense text range plus a few display sizes: many close steps (caption, label, body, lead, subtitle) and one or two big jumps (title, numerals). | 12 size steps per deck (8-15); captions 10.5 pt (9-12); subtitle 19.5 pt; big numerals 43 pt (22-113) | gallery 10 steps; layout samples and technical examples 3 steps; captions 12 pt; big numerals 54-57 pt | measured |
| Sizes sit on a 1.5 pt grid (2 px at 1280 wide). | every deck | engine sizes come from a ratio (28/16)^(1/4) per step (`composition.ts:2852`), not a grid | measured / read in code |
| Two families, three faces; weight contrast does the work. | 2 families (1-4), 3 faces (2-6); 54% of characters regular, 21% medium, 10% semibold, 15% bold; bold share 28% | 2 families, 3 faces, bold share 26% (gallery); but 80 of 101 gallery decks draw one family (Aptos, previewed by Intos) whatever the font-scheme id says; no medium or semibold in the drawn text | measured |
| A serif display face over a sans body is common; display text is set slightly tight. | serif titles in D04, D07, D09, D10, D11, D16 (6 of 17); display tracking down to -0.03 em | no Latin font scheme pairs a serif heading with a sans body (93 schemes); display tracking -1.5% (engine) | seen / measured |
| All caps are rare and not letterspaced. | 0.9% of characters in caps; caps tracking -0.005 em; one letterspaced run in the whole dataset | caps share 0.9% (gallery) but tracked +0.08 em, on every cover eyebrow | measured |

## 2. Line length

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| Body copy is set in narrow columns or cards, not across the slide. | body lines median 21 characters, p90 48; wrapped lines median 29.5 | gallery 15 / p90 27 (many two- and three-word table and chart labels); layout samples 25 / p90 32; wrapped lines 32 (gallery), 26 (layouts) | measured |
| A slide carries about 35 words; the busiest about 70. | 34.5 words/slide (22-55); busiest slide 67 | gallery 36; layout samples 30; technical 16 | measured |

Line length is close to the standard in OPF already; it is not a gap (measured).

## 3. Margins and grid

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| Text is anchored top-left: a fixed left margin of about 4% of the width and a top margin of the same size. | left 37.5 pt (exactly that in 9 of 17), top 36 pt | left 43 pt (close); top 24 pt in gallery examples (a small section label at the edge), main text starts at 47-53 pt | measured |
| The right and bottom are looser than the left and top: columns end early and the bottom band stays empty. | right 90 pt, bottom 76 pt | gallery right 44 pt and bottom 22 pt (page number and footer sit in the corners); layout samples right 90 pt, bottom 22 pt (the "illustrative example" footer) | measured |
| The title sits high. | title top y 35 pt | 60 pt (gallery), 46 pt (layout samples) | measured |
| A column grid: about 4-5 shared left edges per slide, gutters around 38 pt. | 4.5 left edges; gutter 38 pt (8-120: tight tile gaps in some decks, wide column gaps in others) | gallery 6 edges, gutter 26 pt; layout samples 3 edges, gutter 18 pt | measured |

## 4. Density

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| About half of every slide is empty, and the other half is many small aligned pieces. | empty area 49% (boxes) / 51% (raster); 10 text blocks and 18 objects per slide | gallery empty 65% / 72%, 17.5 objects (objects close); layout samples 68% empty, 10 objects; technical 76% empty, 9.5 objects; starter 93% empty, 1 object | measured |
| One idea per slide, carried by a big numeral, a chart, a picture or a small group of cards. | seen on every deck; metrics-led and chart-led slides about a third of the dataset (summary A) | layout samples carry one idea, but as a few large text blocks in a white field (seen, `layouts-01.png`) | seen |

## 5. Color

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| A small palette: a ground, one or two tints of it, one accent, and text colors. | 4 text colors per deck (2 per slide); 6 raster colors outside pictures (3 per slide); 12 fill/stroke colors including tints and chart series; background takes 60% of the pixels | gallery 5 text colors, 4 raster colors, 6 fill colors, background 78%; layout samples 2 text, 2 raster, 2 fill colors, background 79% | measured |
| Text is soft, not maximal: warm near-black on off-white, off-white on deep color. | body contrast 9.2:1 (5.5-16.5); median run 10.8:1; 10th percentile 5.2:1 | body 16.3:1 (gallery), 18.4:1 (layout samples), 17.5:1 (starter); all 14 catalog color schemes have `dark1` #000000 and `light1` #FFFFFF | measured |
| Contrast still stays readable. | 4.9% of characters under the WCAG minimum (small labels on tints, text over photos) | 0% | measured. The standard to adopt is the dataset's softness **above** the WCAG floor, not its 4.9% failures. |
| Grounds are not white and not navy: cream, warm gray, pale tints, deep green, plum, maroon, charcoal. | seen in all 17 decks (`out/classify/summary-*.md`) | white or near-white (classic, bold), `#011842` navy (minimal, the engine default) | seen / measured |
| Tone rhythm: dark, light and color grounds alternate through the deck. | 27% of slides dark; 5 dark/light switches per deck (0-9); 3 background colors (2-6); background luminance SD 0.33 | gallery: one background per deck (SD 0.008, 1 color, 0 switches); technical examples 100% dark (median deck); layout samples mostly white | measured |
| One accent at a time; extra category colors only in charts and icons. | seen (summary A, B, C: "one accent set of 1-4 flat colors") | catalog schemes have six saturated accents used in order for chart series (seen on gallery charts: red against blue, purple against gold) | seen |

## 6. Picture treatment

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| Pictures are on most slides and they are large. | 60% of slides (36-79%); median 22% of the slide, mean 32%; 10 pictures per deck | gallery 17% of slides, 1 per deck, 0.3% of the area (median deck); technical and layout samples 0% (median); no photograph in any example (all artwork is generated abstract landscapes or SVG) | measured |
| Pictures bleed: a photo half, a strip or a full-bleed cover. | 4 full-bleed pictures per deck | 0 (gallery median) | measured |
| Pictures are shaped and softened: rounded rectangles, circles, inset with a thin margin, grayscale or tinted to the palette. | 2 per deck with corners cut by a clip, 3 with a soft mask; grayscale photos in D01, D07 (seen) | 0 clipped; the `cover`, `hero`, `image-beside` and `gallery` samples are square-cut landscapes (seen) | measured / seen |
| Subjects are documentary and specific (architecture, people at work, landscapes), never a generic graphic. | seen | the only "photo" asset in the gallery generator is one abstract landscape reused across decks (seen) | seen |

## 7. Chart and table styling

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| Charts are directly labeled; legends and axis titles are rare. | "All charts directly labeled; legends are rare" (summary B); D01 s-11 column chart with no axis numbers | the `chart` sample draws a chart title, axis title on both axes, gridlines at every 20% and data labels (seen, `layouts/chart.png`) | seen |
| One highlighted value in the accent, the rest in a quiet tone of the palette; often a ring callout on that point. | D04 s-05 and s-09, D05 s-05, D10 s-04, D14 s-06 | `highlight` exists (LH-03) but paints the rest a fixed gray; per-point colors in one series are not sayable; author series colors are moved to 3:1 against the slide, not the card (reported by 8 of 17 recreation teams) | seen / measured in recreations |
| Ring gauges, donuts with a centered value, and big two-size labels sit inside tiles. | D09 s-03, D10 s-09, D14 s-02, s-05, D16 s-08 | `metric.gauge` is a half arc; no progress ring | seen |
| Tables are light: hairlines or tints, a soft header, rows that fill the region. | D04 s-04 (borderless key-value with hairlines), D14 s-09 (tinted header, tall rows) | full-width dark header band, zebra rows, table kept at its natural height in a band (seen, `layouts/table.png`); rows cannot stretch (recreations D11, D12, D14) | seen |

## 8. Title and section rhythm

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| The composition changes from slide to slide: title beside a photo, title over a picture, title in a column, no title on a numeral slide. | title x SD 143 pt, y SD 69 pt within a deck; the same title box on 33% of content slides | gallery x SD 23 pt, y SD 0 pt; technical SD 0; the same title box on 50-100% of slides | measured |
| Covers, section breaks and closings are made from pictures or color fields, and the title is large. | all 17 covers have a photo, illustration or full color field (seen); D14 s-01 four-line stacked title over half the slide | `cover` sample: title 56 pt beside a landscape artwork; starter: one 56 pt title on navy (seen); recreation notes for 12 of 17 decks (D02, D04-D07, D09, D10, D12-D16) report that the cover title could not reach the original's size | seen / measured |
| Almost no chrome: no footer, no page number, no logo tile; an eyebrow on a couple of slides only. | page number recurs on 8% of slides (one deck uses a section number on 75%); eyebrow on 2 slides per deck, at a fixed place on 8% | gallery: section label at a fixed place on 83% of slides, footer with page number on every slide, logo tile top right (seen) | measured / seen |

## 9. Consistency across a deck

Consistency in the dataset comes from type sizes, margins and palette, not from repeated furniture (measured: the title
size is the same on all slides of 12 decks while the title position moves; recurring furniture is near zero). Every deck
keeps one accent, one card radius (7.5 pt median, 21 rounded rectangles per deck), one gutter, one picture treatment
(seen). OPF's gallery decks are consistent the other way: the same title box, label, footer and background on every
slide, which reads as a report template (inferred from the measured recurrence numbers and seen on `ex-gallery-*.png`).

## Principles to adopt (transferable, not owned by anyone)

1. **Lead with one thing.** Title about 2.5 times the body; a big numeral, a chart or a picture as the hero of the slide; body 15-18 pt at 540 pt height on a designed deck.
2. **Many close sizes, few big jumps.** A caption, label, body, lead and subtitle step a little apart; title and numerals a lot apart; sizes on a small grid.
3. **Anchor top-left, leave the bottom empty.** Equal top and left margins (about 36 pt), looser right and bottom, the title high.
4. **Half empty, half content.** Aim at about 50% empty area, built from many small aligned pieces on a 4-6 edge grid with one gutter.
5. **Restraint in color.** One ground, one or two tints of it, one accent, two text tones; soft text contrast between 7:1 and 12:1, never below 4.5:1.
6. **Rhythm in tone.** Alternate light, dark and color grounds by role (cover, section, emphasis, content); at least three background tones per deck.
7. **Pictures carry the deck.** Pictures on most slides, often bleeding off an edge, shaped consistently (one radius), treated to the palette (grayscale, tint).
8. **Vary composition, keep the system.** Change the arrangement slide to slide; keep sizes, margins, radius, gutter and accent constant.
9. **No chrome.** No footer, no page number and no logo on content slides by default; an eyebrow only where it adds a section cue.
10. **Charts say one thing.** Direct labels, no legend when avoidable, one highlighted value in the accent, the rest quiet.
11. **Pair faces with contrast.** A display face (often a serif) over a plain sans; regular and medium for text, bold for emphasis; caps rarely and untracked.

## Things that must not be taken

- Any deck's palette as a set (for example a dark maroon ground with a red accent, an olive ground with copper, a deep green with mint): OPF's schemes get their own hues, chosen to meet the measured ranges.
- Signature decoration: striped curved ribbons, orbit lines with dots, interlocking open rings as a motif, mosaics of geometric masks holding portraits, diagonal translucent wedges over photos, winding road paths, mascot characters, hand-drawn doodles and blobs.
- Illustration and picture styles that identify a deck (cute characters, line-art over offset rectangles, 3D renders of glowing bars).
- Any wording, headings, numbers, names or invented company names from the decks.
- Any picture, portrait, screenshot or icon from the decks (nothing is extracted for reuse).
- Logos, brand marks, and the name of the product the decks were exported from.
- Exact layouts of individual slides as records (a record may generalize a structure seen in several decks, such as a split photo cover or a bento of tiles, never one deck's composition with its proportions and decoration).
