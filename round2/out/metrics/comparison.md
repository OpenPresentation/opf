# Round 2: dataset (200 decks) versus OPF 0.37.1 defaults, metric by metric

Every number in the tables is **measured** by `round1/tools/metrics.py` (unchanged; PDFs read with PyMuPDF, 540-pt-high scale) on 200 dataset decks (2,833 slides, all 960 x 540 pt; `dataset-metrics.json`) and on 203 OPF decks rendered with the published 0.37.1 `opf` (`opf-0371-metrics.json`). Sentences marked *inferred* are readings of the numbers, not measurements. Build scripts: `tools2/merge_tables.py`, `tools2/compare2.py`, `tools2/spread.py`. Decks are named by id only.

## Groups and how they were built

| group | decks | what |
|---|---|---|
| dataset 200 | 200 | `E001`..`E200`; cell = median over decks (p10-p90) |
| round 1's 17 (recomputed) | 17 | the `inRound1` decks, measured again in this run; median over decks |
| round 1's 17 as published | 17 | `D01`..`D17` numbers copied from `round1/out/metrics/comparison.md` (dataset column; median only) |
| 183 new | 183 | the rest; median (p10-p90) |
| OPF 0.37.1 gallery ex. | 101 | `examples/gallery/**` rendered to PDF with the published `opf convert` |
| OPF 0.37.1 layouts | 38 | one deck per default layout, built by `opf_layout_decks.mjs` from the 0.37.1 source (the gallery's own preview builder) |
| OPF 0.37.1 tech+md | 63 | `examples/technical` (60) and `examples/markdown` (3); round 1 had 62 here |
| OPF 0.37.1 starter | 1 | `opf create` output |
| OPF 0.37.0 columns | | copied (median only) from round 1's table |

All 203 OPF decks rendered (0 failures) once the 44 optional font packages that `@openpresentation/opf-render` lists as peer dependencies were installed with `npm install --no-save` (without them many decks of the first run failed with `font-resource-unavailable`; this is the only network use). Fonts therefore come from the published packs, as in round 1.

## Does the recomputation of round 1's 17 decks match round 1?

Mostly yes: of 72 metric rows, 63 agree within rounding. Nine differ:

| metric | round 1 published | recomputed in this run | cause |
|---|---|---|---|
| families | 2 | 4 | **measured**: 9 of the 17 round 2 files carry Type 3 font programs, and this run counts each as its own "family"; *inferred*: round 1 (Mac, other PyMuPDF build or other file export) did not (`Type3 (446 0 R)`) |
| faces, families per slide | 3, 2 | 5, 3 | same cause |
| bold share | 0.276 | 0.114 | same cause (a Type 3 font has no readable weight, so its characters count as not bold) |
| big numeral, contrast median/min, picture area median, caps tracking | 43.4, 10.8, 2.9, 0.22, -0.005 | 39.3, 10.05, 2.76, 0.218, -0.01 | small shifts from the same cause or from a different PDF export of the same deck (*inferred*: the round 2 files are not byte-identical to round 1's) |

Round 1 counted these decks' fonts with fewer Type 3 programs. So **families, faces, fonts per slide and bold share are unreliable for the 80 of 200 decks that contain Type 3 fonts**. Medians split by that property:

| metric | all 200 | 120 decks without Type 3 font programs | 80 decks with them |
|---|---|---|---|
| families | 2 | 2 | 8.5 |
| faces | 3 | 3 | 9.5 |
| fam./slide | 2 | 1 | 2 |
| bold share | 0.114 | 0.173 | 0 |
| big num. | 37.5 | 37.5 | 41.2 |
| caps tracking em | 0 | 0 | -0 |

For those four type metrics use the middle column ("without Type 3"): families 2, faces 3, bold share 0.17. Everything else in the tables (sizes, margins, density, colors, pictures, rhythm) does not depend on font names and is unaffected.

## Full table

Dataset columns: median (p10-p90) where shown. OPF columns: median over decks. Round 1's published dataset cells are medians only (round 1 printed min-max).

| group | metric | dataset 200: median (p10-p90) | round 1's 17 recomputed | round 1's 17 as published | 183 new: median (p10-p90) | OPF 0.37.1 gallery ex. | OPF 0.37.1 layouts | OPF 0.37.0 gallery ex. | OPF 0.37.0 layouts |
|---|---|---|---|---|---|---|---|---|---|
| Type | title | 37.5 (30.0-40.2) | 37.5 | 37.5 | 37.5 (30.0-39.8) | 40.5 | 40.5 | 40.5 | 40.5 |
| Type | title cont. | 37.5 (30.0-39.5) | 37.5 | 37.5 | 37.5 (30.0-39.8) | 40.5 | 40.5 | 40.5 | 40.5 |
| Type | subtitle | 22.5 (18.0-27.0) | 19.5 | 19.5 | 22.5 (17.9-27.0) | 24.5 | 29.0 | 24.5 | 29.0 |
| Type | body | 17.0 (14.0-19.0) | 15.0 | 15.0 | 17.0 (13.5-19.0) | 16.0 | 28.0 | 16.0 | 28.0 |
| Type | caption | 11.0 (9-14.9) | 10.5 | 10.5 | 11.0 (9-15.0) | 12.0 | 12.0 | 12.0 | 12.0 |
| Type | big num. | 37.5 (28.5-84.0) | 39.3 | 43.4 | 37.5 (28.2-84.3) | 54.2 | 57.0 | 54.2 | 57.0 |
| Type | title %H | 6.9 (5.6-7.42) | 6.9 | 6.9 | 6.9 (5.6-7.36) | 7.5 | 7.5 | 7.5 | 7.5 |
| Type | body %H | 3.15 (2.581-3.52) | 2.78 | 2.78 | 3.15 (2.5-3.52) | 2.96 | 5.19 | 2.96 | 5.19 |
| Type | title/body | 2.08 (1.67-2.78) | 2.5 | 2.5 | 2.08 (1.67-2.78) | 2.53 | 1.45 | 2.53 | 1.45 |
| Type | steps | 11.0 (8-13.0) | 12.0 | 12.0 | 10.0 (8-13.0) | 10.0 | 3 | 10.0 | 3 |
| Type | families | 2 (1-18.0) | 4 | 2 | 2 (1-17.0) | 2 | 2 | 2 | 2 |
| Type | faces | 3 (2-18.0) | 5 | 3 | 3 (2-17.0) | 3 | 2 | 3 | 2 |
| Type | fam./slide | 2 (1-3) | 3 | 2 | 2 (1-3) | 2 | 2 | 2 | 2 |
| Type | faces/slide | 2 (2-3) | 3 | 3 | 2 (2-3) | 3 | 2 | 3 | 2 |
| Type | bold share | 0.114 (0-0.478) | 0.114 | 0.276 | 0.114 (0-0.477) | 0.261 | 0.28 | 0.261 | 0.28 |
| Type | caps share | 0.014 (0-0.106) | 0.009 | 0.009 | 0.015 (0-0.139) | 0.009 | 0 | 0.009 | 0 |
| Type | caps tracking em | 0 (-0.026-0.03) | -0.01 | -0.005 | -0 (-0.024-0.03) | 0.08 | n/a | 0.08 | n/a |
| Type | spaced runs | 0 (0-0) | 0 | 0 | 0 (0-0) | 1 | 0 | 1 | 0 |
| Line length and density | chars/line med | 18.0 (11.0-28.0) | 21.0 | 21.0 | 18.0 (11.0-27.8) | 15.0 | 24.8 | 15.0 | 24.8 |
| Line length and density | chars/line p90 | 40.8 (26.2-71.1) | 47.8 | 47.8 | 40.5 (25.8-73.0) | 26.6 | 32.0 | 26.6 | 32.0 |
| Line length and density | wrapped line med | 25.0 (16.0-45.3) | 29.5 | 29.5 | 24.0 (15.7-44.7) | 32.0 | 26.0 | 32.0 | 26.0 |
| Line length and density | words/slide med | 24.5 (15.0-36.5) | 34.5 | 34.5 | 24.0 (15.0-35.0) | 36.0 | 30.0 | 36.0 | 30.0 |
| Line length and density | words/slide max | 61.5 (40.0-102.0) | 67.0 | 67.0 | 59.0 (40.0-102.8) | 54.0 | n/a | 54.0 | n/a |
| Line length and density | blocks/slide | 7.75 (3.5-10.5) | 10.0 | 10.0 | 7.5 (3.5-10.0) | 11.5 | 5.5 | 11.5 | 5.5 |
| Line length and density | objects/slide | 14.2 (8-20.0) | 18.0 | 18.0 | 14.0 (8-19.9) | 17.5 | 10.0 | 17.5 | 10.0 |
| Line length and density | objects max | 52.0 (27.0-103.0) | 63.0 | 63.0 | 52.0 (27.0-103.0) | 59.0 | n/a | 59.0 | n/a |
| Line length and density | empty (boxes) | 0.611 (0.424-0.772) | 0.489 | 0.489 | 0.629 (0.432-0.773) | 0.645 | 0.68 | 0.645 | 0.68 |
| Line length and density | empty (raster) | 0.637 (0.393-0.801) | 0.514 | 0.514 | 0.668 (0.403-0.807) | 0.731 | 0.675 | 0.716 | 0.675 |
| Margins and grid | left | 59.0 (37.5-123.9) | 37.5 | 37.5 | 60.0 (37.5-128.0) | 43.7 | 43.2 | 43.7 | 43.2 |
| Margins and grid | right | 106.2 (68.0-177.8) | 89.6 | 89.6 | 109.5 (68.3-183.2) | 44.1 | 90.5 | 44.1 | 90.5 |
| Margins and grid | top | 35.6 (33.3-81.9) | 35.7 | 35.7 | 35.6 (33.2-91.6) | 24.4 | 52.6 | 24.4 | 52.6 |
| Margins and grid | bottom | 93.9 (54.6-131.5) | 75.5 | 75.5 | 96.8 (49.4-135.3) | 22.5 | 22.4 | 22.5 | 22.4 |
| Margins and grid | main left | 60.0 (37.5-146.4) | 37.5 | 37.5 | 62.9 (37.5-154.8) | 43.7 | 43.2 | 43.7 | 43.2 |
| Margins and grid | main right | 123.8 (71.4-210.8) | 93.4 | 93.4 | 127.9 (71.9-219.1) | 44.1 | 90.5 | 44.1 | 90.5 |
| Margins and grid | main top | 35.6 (33.3-98.6) | 35.7 | 35.7 | 35.6 (33.2-105.4) | 46.6 | 52.6 | 46.6 | 52.6 |
| Margins and grid | main bottom | 114.6 (62.6-167.9) | 80.2 | 80.2 | 120.1 (61.2-170.5) | 102.0 | 70.1 | 102.0 | 70.1 |
| Margins and grid | title x | 154.8 (37.5-363.5) | 60.0 | 60.0 | 199.5 (37.5-368.3) | 229.8 | 43.2 | 229.8 | 43.2 |
| Margins and grid | title y | 31.4 (25.3-110.2) | 34.6 | 34.6 | 31.1 (25.3-119.2) | 60.1 | 45.7 | 60.1 | 45.7 |
| Margins and grid | title x sd | 133.8 (67.1-200.0) | 143.1 | 143.1 | 133.3 (67.6-194.3) | 23.0 | n/a | 23.0 | n/a |
| Margins and grid | title y sd | 72.9 (36.8-113.5) | 68.7 | 68.7 | 74.7 (40.6-113.3) | 0 | n/a | 0 | n/a |
| Margins and grid | left edges/slide | 4 (2-6.5) | 4.5 | 4.5 | 4 (2-6) | 6 | 3 | 6 | 3 |
| Margins and grid | gutter | 31.8 (7.6-115.9) | 38.1 | 38.1 | 31.6 (7.57-115.5) | 26.4 | 18.0 | 26.4 | 18.0 |
| Color | text colors | 4 (3-6) | 4 | 4 | 4 (3-6) | 5 | 2 | 5 | 2 |
| Color | text col./slide | 2 (1-2) | 2 | 2 | 2 (1-2) | 3 | 2 | 3 | 2 |
| Color | shape colors | 9 (6-13.0) | 12.0 | 12.0 | 9 (6-12.0) | 6 | 2 | 6 | 2 |
| Color | raster colors | 4 (2-8) | 6 | 6 | 4 (2-8) | 4 | 2 | 4 | 2 |
| Color | raster col./slide | 2 (1-3) | 3 | 3 | 2 (1-3) | 2.5 | 2 | 2.5 | 2 |
| Color | bg share | 0.742 (0.481-0.904) | 0.598 | 0.598 | 0.773 (0.498-0.911) | 0.865 | 0.788 | 0.784 | 0.788 |
| Color | contrast med | 11.2 (5.32-15.3) | 10.1 | 10.8 | 11.4 (5.304-15.4) | 16.9 | 18.4 | 16.9 | 18.4 |
| Color | body contrast | 9.33 (4-14.9) | 9.21 | 9.21 | 9.35 (4-15.2) | 16.3 | 18.4 | 16.3 | 18.4 |
| Color | contrast p10 | 4.87 (2.956-9.279) | 5.2 | 5.2 | 4.86 (2.96-9.256) | 7.39 | 17.2 | 7.39 | 17.2 |
| Color | contrast min | 2.25 (1.439-3.559) | 2.76 | 2.9 | 2.18 (1.432-3.326) | 4.74 | 12.6 | 4.74 | 12.6 |
| Color | below WCAG | 0.048 (0.004-0.246) | 0.049 | 0.049 | 0.047 (0.004-0.27) | 0 | 0 | 0 | 0 |
| Color | dark share | 0.255 (0-0.86) | 0.27 | 0.27 | 0.25 (0-0.876) | 0 | 0 | 0 | 0 |
| Color | dark/light switches | 4 (0-8) | 5 | 5 | 4 (0-8) | 0 | n/a | 0 | n/a |
| Pictures | slides w/ picture | 0.53 (0.33-0.781) | 0.6 | 0.6 | 0.5 (0.33-0.796) | 0.17 | 0 | 0.17 | 0 |
| Pictures | area med | 0.058 (0-0.334) | 0.218 | 0.22 | 0.033 (0-0.333) | 0 | 0 | 0 | 0 |
| Pictures | area mean | 0.204 (0.084-0.415) | 0.322 | 0.322 | 0.198 (0.081-0.383) | 0.003 | 0 | 0.003 | 0 |
| Pictures | pictures | 11.0 (5-21.0) | 10.0 | 10.0 | 11.0 (5-21.0) | 1 | 0 | 1 | 0 |
| Pictures | full-bleed | 2 (1-6.1) | 4 | 4 | 2 (1-6) | 0 | 0 | 0 | 0 |
| Pictures | corners cut by clip | 2 (0-9) | 2 | 2 | 2 (0-9) | 0 | 0 | 0 | 0 |
| Pictures | soft mask | 4 (1-9) | 3 | 3 | 4 (1-9) | 1 | 0 | 1 | 0 |
| Pictures | shaped by alpha | 2 (0-5) | 1 | 1 | 2 (0-5) | 1 | 0 | 1 | 0 |
| Pictures | rounded shapes | 15.0 (0-47.0) | 21.0 | 21.0 | 14.0 (0-43.6) | 0 | 0 | 0 | 0 |
| Pictures | corner radius | 4.7 (2.2-17.6) | 7.5 | 7.5 | 4.7 (2.2-17.6) | 6 | 6 | 6 | 6 |
| Rhythm and consistency | bg lum sd | 0.352 (0.094-0.44) | 0.334 | 0.334 | 0.353 (0.075-0.446) | 0.001 | n/a | 0.008 | n/a |
| Rhythm and consistency | bg colors | 3 (2-5) | 3 | 3 | 3 (2-5) | 1 | n/a | 1 | n/a |
| Rhythm and consistency | title box repeat | 0.26 (0.11-0.75) | 0.33 | 0.33 | 0.25 (0.11-0.75) | 0.5 | n/a | 0.5 | n/a |
| Rhythm and consistency | page no. recur. | 0.07 (0-0.121) | 0.08 | 0.08 | 0.06 (0-0.118) | 1 | n/a | 1 | n/a |
| Rhythm and consistency | eyebrow slides | 2 (0-6) | 2 | 2 | 2 (0-6) | 6 | n/a | 6 | n/a |
| Rhythm and consistency | eyebrow fixed | 0.08 (0-0.171) | 0.08 | 0.08 | 0.08 (0-0.178) | 0.83 | n/a | 0.83 | n/a |
| Rhythm and consistency | eyebrow caps | 0.2 (0-1) | 0 | 0 | 0.25 (0-1) | 0.17 | n/a | 0.17 | n/a |


Second table: the technical and Markdown examples and the starter.

| group | metric | OPF 0.37.1 tech+md | OPF 0.37.0 tech+md | OPF 0.37.1 starter | OPF 0.37.0 starter |
|---|---|---|---|---|---|
| Type | title | 40.5 | 40.5 | 56.2 | 56.2 |
| Type | title cont. | 40.5 | 40.5 | 56.2 | 56.2 |
| Type | subtitle | 34.2 | 34.2 | n/a | n/a |
| Type | body | 30.0 | 30.0 | 56.0 | 56.0 |
| Type | caption | 15.0 | 15.0 | n/a | n/a |
| Type | big num. | 110.4 | 100.8 | n/a | n/a |
| Type | title %H | 7.5 | 7.5 | 10.4 | 10.4 |
| Type | body %H | 5.56 | 5.56 | 10.4 | 10.4 |
| Type | title/body | 1.35 | 1.4 | 1 | 1 |
| Type | steps | 3 | 3 | 1 | 1 |
| Type | families | 2 | 2 | 1 | 1 |
| Type | faces | 3 | 3 | 1 | 1 |
| Type | fam./slide | 2 | 2 | 1 | 1 |
| Type | faces/slide | 2 | 2 | 1 | 1 |
| Type | bold share | 0.34 | 0.34 | 1 | 1 |
| Type | caps share | 0 | 0 | 0 | 0 |
| Type | caps tracking em | -0 | -0 | n/a | n/a |
| Type | spaced runs | 0 | 0 | 0 | 0 |
| Line length and density | chars/line med | 19.5 | 19.2 | 21.0 | 21.0 |
| Line length and density | chars/line p90 | 30.8 | 30.6 | 21.0 | 21.0 |
| Line length and density | wrapped line med | 25.2 | 25.0 | n/a | n/a |
| Line length and density | words/slide med | 16.0 | 16.0 | 2 | 2 |
| Line length and density | words/slide max | 23.0 | 23.5 | n/a | n/a |
| Line length and density | blocks/slide | 5 | 5 | 1 | 1 |
| Line length and density | objects/slide | 9 | 9.5 | 1 | 1 |
| Line length and density | objects max | 18.0 | 18.0 | n/a | n/a |
| Line length and density | empty (boxes) | 0.76 | 0.758 | 0.931 | 0.931 |
| Line length and density | empty (raster) | 0.816 | 0.812 | 0.961 | 0.961 |
| Margins and grid | left | 43.2 | 43.2 | 43.2 | 43.2 |
| Margins and grid | right | 141.9 | 147.5 | 426.1 | 426.1 |
| Margins and grid | top | 52.6 | 52.6 | 248.7 | 248.7 |
| Margins and grid | bottom | 121.3 | 121.0 | 235.1 | 235.1 |
| Margins and grid | main left | 43.2 | 43.2 | 43.2 | 43.2 |
| Margins and grid | main right | 184.6 | 184.9 | 426.1 | 426.1 |
| Margins and grid | main top | 52.6 | 52.6 | 248.7 | 248.7 |
| Margins and grid | main bottom | 166.1 | 163.1 | 235.1 | 235.1 |
| Margins and grid | title x | 43.2 | 43.2 | 43.2 | 43.2 |
| Margins and grid | title y | 45.7 | 45.7 | 239.1 | 239.1 |
| Margins and grid | title x sd | 0.2 | 0.2 | n/a | n/a |
| Margins and grid | title y sd | 0 | 0 | n/a | n/a |
| Margins and grid | left edges/slide | 4 | 4 | 1 | 1 |
| Margins and grid | gutter | 51.3 | 51.3 | n/a | n/a |
| Color | text colors | 2 | 2 | 1 | 1 |
| Color | text col./slide | 1 | 1 | 1 | 1 |
| Color | shape colors | 5 | 5 | 2 | 2 |
| Color | raster colors | 3 | 3 | 2 | 2 |
| Color | raster col./slide | 2 | 2 | 2 | 2 |
| Color | bg share | 0.909 | 0.906 | 0.983 | 0.983 |
| Color | contrast med | 17.5 | 17.5 | 17.5 | 17.5 |
| Color | body contrast | 17.5 | 17.5 | 17.5 | 17.5 |
| Color | contrast p10 | 8.17 | 8.17 | 17.5 | 17.5 |
| Color | contrast min | 5.13 | 5.13 | 17.5 | 17.5 |
| Color | below WCAG | 0 | 0 | 0 | 0 |
| Color | dark share | 1 | 1 | 1 | 1 |
| Color | dark/light switches | 0 | 0 | n/a | n/a |
| Pictures | slides w/ picture | 0 | 0 | 0 | 0 |
| Pictures | area med | 0 | 0 | 0 | 0 |
| Pictures | area mean | 0 | 0 | 0 | 0 |
| Pictures | pictures | 0 | 0 | 0 | 0 |
| Pictures | full-bleed | 0 | 0 | 0 | 0 |
| Pictures | corners cut by clip | 0 | 0 | 0 | 0 |
| Pictures | soft mask | 0 | 0 | 0 | 0 |
| Pictures | shaped by alpha | 0 | 0 | 0 | 0 |
| Pictures | rounded shapes | 0 | 0 | 0 | 0 |
| Pictures | corner radius | 8.5 | 8.5 | n/a | n/a |
| Rhythm and consistency | bg lum sd | 0 | 0 | n/a | n/a |
| Rhythm and consistency | bg colors | 1 | 1 | n/a | n/a |
| Rhythm and consistency | title box repeat | 1 | 1 | n/a | n/a |
| Rhythm and consistency | page no. recur. | 0 | 0 | n/a | n/a |
| Rhythm and consistency | eyebrow slides | 0 | 0 | n/a | n/a |
| Rhythm and consistency | eyebrow fixed | 0 | 0 | n/a | n/a |
| Rhythm and consistency | eyebrow caps | 0 | 0 | n/a | n/a |

## OPF 0.37.1 against 0.37.0

Measured: the defaults did not change. Of 72 rows only two OPF cells moved by more than 10% (gallery examples): background share 0.784 to 0.865 and background luminance SD 0.008 to 0.001 (cause not investigated), and in the tech+md group the big numeral grew from 100.8 to 110.4 pt and the right margin fell from 147.5 to 141.9 pt, partly because that group has 63 decks instead of 62. Layout samples and starter are identical on every row. So round 1's OPF-side conclusions carry over unchanged.

## What changed from round 1 with the larger dataset

Rows where the median over 200 decks differs by more than 10% from the 17 round 1 decks (45 of 72; **measured**, 17-deck value recomputed). The font-name rows (families, faces, fam./slide, faces/slide, bold share) are excluded from the story because of the Type 3 caveat above. Grouped:

- **Slides are emptier and carry less text.** Words per slide 34.5 to 24.5 (-29%), blocks per slide 10 to 7.75, objects per slide 18 to 14.2, characters per line 21 to 18, empty area (boxes) 0.489 to 0.611, empty area (raster) 0.514 to 0.637, background share 0.60 to 0.74. The 183 new decks are close to the 200 (words 24, empty 0.63): round 1's 17 were the busier end.
- **Margins are much larger.** Left 37.5 to 59 pt, main left 37.5 to 60, bottom 75.5 to 93.9, main bottom 80.2 to 114.6, right 89.6 to 106, main right 93.4 to 124. Title x 60 to 155 pt (titles start well inside the page in half the decks). The 10th percentile left margin is 37.5, so round 1's value is the floor, not the middle.
- **Type is a little larger and flatter.** Body 15 to 17 pt (p10-p90 14-19), subtitle 19.5 to 22.5, title/body 2.5 to 2.08. Title size is unchanged (37.5, p10-p90 30-40.2).
- **Pictures are less dominant.** Slides with a picture 0.60 to 0.53, median picture area 0.22 to 0.06, mean area 0.32 to 0.20, full-bleed pictures per deck 4 to 2. Pictures per deck is the same (11 vs 10). Rounded shapes per deck 21 to 15, corner radius 7.5 to 4.7 pt.
- **Fewer colors.** Shape colors 12 to 9, raster colors 6 to 4, raster colors per slide 3 to 2.
- **Unchanged:** title size, background luminance SD (0.33 to 0.35), dark share (0.27 to 0.26), dark/light switches (5 to 4), contrast median 10.1 to 11.2 and p10 (5.2 to 4.9), below-WCAG share (4.9% to 4.8%), title y SD (69 to 73), title y (35 to 31), top margin (35.7 to 35.6), page-number recurrence (0.08 to 0.07), eyebrow recurrence (0.08).

### Round 1's 18 gaps (`round1/out/report2/gaps.md`)

Judged only on the numbers above; gaps that rest on a picture or a judgment rather than a metric (G06, G11, G14, G17) are not moved by this run.

| gap | effect of the larger dataset | numbers (dataset 200 vs OPF 0.37.1 gallery / layouts) |
|---|---|---|
| G01 Almost no pictures | **weaker in size, still the largest difference**: dataset slides carry pictures less often and over less area than round 1 said | slides with a picture 0.53 vs 0.17 / 0; mean area 0.20 vs 0.003 / 0; full-bleed 2 vs 0 |
| G02 One tone, cover to close | **same or stronger** | background luminance SD 0.35 vs 0.001; background colors 3 vs 1; dark share 0.26 vs 0 (tech+md decks are 100% dark); switches 4 vs 0 |
| G03 Starter: one title on navy | **same** (starter unchanged; dataset empty area is 0.61, so the starter's 0.93 is further above the middle but the gap to a normal slide is smaller than round 1's 0.49 suggested) | starter 93% empty, 1 slide, title = body 56 pt |
| G04 Same composition on every slide | **stronger** | title x 155 vs 230 / 43 (OPF gallery titles are centered or left, never varied); title x SD 134 vs 23 / n.a.; title y SD 73 vs 0; same title box on 0.26 of slides vs 0.5 |
| G05 Report furniture | **same** | fixed eyebrow 0.08 vs 0.83; page number 0.07 vs 1.0; top margin 35.6 vs 24.4 |
| G07 Contrast maximal | **same** | body contrast 9.3 (p10 4.9) vs 16.3 / 18.4; below WCAG 4.8% vs 0 |
| G08 Color schemes | **weaker**: round 1's 12 shape colors fell to 9 | shape colors 9 vs 6 / 2; raster colors 4 vs 4 / 2; text colors 4 vs 5 / 2 |
| G09 Flat hierarchy (layouts) | **weaker**: the dataset's own title/body is 2.08, not 2.5 | title/body 2.08 vs 2.53 (gallery) / 1.45 (layouts); body 17 vs 16 / 28 pt; steps 11 vs 10 / 3 |
| G10 Under-filled slides | **much weaker**: the dataset is emptier than round 1 measured | empty (boxes) 0.61 vs 0.645 / 0.68 (round 1: 0.49); objects per slide 14.2 vs 17.5 / 10; words 24.5 vs 36 / 30 (gallery slides now carry more text than the dataset) |
| G12 One face everywhere | **not measurable** this run (font-name metrics unreliable, see above); without Type 3 decks the median is 2 families vs OPF's 2 | families 2 vs 2 / 2 |
| G13 Crowded edges, late start | **stronger** | bottom margin 94 vs 22.5 / 22.4; top 35.6 vs 24.4; title y 31 vs 60; but left margin 59 vs 43.7 (OPF's left margin is now smaller than the dataset's, so "same left anchor" no longer holds) |
| G15 Square-cut pictures | **weaker**: fewer rounded shapes and a smaller radius | rounded shapes 15 vs 0; radius 4.7 vs 6; clip-cut corners 2 vs 0 |
| G16 Display type capped | **weaker**: OPF's 40.5-pt title is above the dataset's p90 (40.2); only the big-number tail (p90 84 pt vs OPF 54-57 pt, tech+md 110) shows a cap | title 37.5 vs 40.5; big numeral 37.5 (p90 84) vs 54 / 57 |
| G18 Letterspaced caps | **same or stronger** | caps tracking 0 (p10-p90 -0.026 to 0.03) vs 0.08; caps share 0.014 vs 0.009 |
| G06, G11, G14, G17 | not moved by metrics (no matching measure) | |

Net *inferred* reading: pictures, tone rhythm, composition variety, furniture, contrast and edge distances stay the strong gaps; the "OPF is under-filled" and "flat hierarchy" gaps shrink to the layout samples only (gallery examples are as full as the dataset or fuller); the title cap, color-count and rounded-corner gaps are smaller than round 1 reported because the 17 decks were the more decorated end of the dataset.
