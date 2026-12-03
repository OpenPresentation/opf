# Report 1: shares of the five grades

How the grades were made:

- **Recreated slides (125)**: every comparison picture `recreate/Dxx/compare/s-NN.png` was looked at (seen) and given one of five grades. The teams graded 123 of the 125 "close" and 2 "not possible"; this split replaces "close".
  - **exact**: same slide design (font family, placeholder pictures and own words do not count).
  - **close-minor**: a viewer would have to compare side by side to notice (size, radius, spacing, weight).
  - **close-visible**: same design idea, but a clear visible loss (missing icons or badges, wrong card fills, type much smaller or larger, colors changed, substituted chart construct).
  - **close-drawn**: the look is reached only by free shapes at hand-set coordinates; the slide is no longer a chart, diagram or layout the format understands (team field `authored: drawn`, plus D13 s-11 whose core element is drawn).
  - **not possible**: an essential part cannot be said or is not drawn.
- **Predicted slides (73)**: graded from the classification row (`out/classify`) and the team's one-line prediction in `notes.md` (inferred).
- The per-slide table is `slides.json` / `slides.csv`; a `note` field says where my reading differs from the team's severity.

Headline (measured for the 125, inferred for the 73):

- Recreated: **0 exact, 29 close-minor (23%), 74 close-visible (59%), 20 close-drawn (16%), 2 not possible (2%)**.
- All 198: **1 exact (D05 s-03, predicted), 53 close-minor (27%), 113 close-visible (57%), 28 close-drawn (14%), 3 not possible (2%)**.
- Read as "a viewer would accept it as the same slide" (exact + close-minor): **23% of the recreated slides, 27% of all 198**. Read as "the format reaches the design idea as a structure it understands" (everything but drawn and not possible): **82% recreated, 84% all**.
- Diagrams and processes are the weak kinds: 56% of diagram slides and 64% of process slides are close-drawn. Metrics (88% close-visible) and charts (69%) are reachable but rarely clean: the losses are card fills, metric colors, ring gauges and chart color/label control.

## Grades per deck, recreated slides only (measured: graded from the comparison pictures)

| | n | exact | close-minor | close-visible | close-drawn | not possible |
|---|---|---|---|---|---|---|
| D01 | 7 | 0 (0%) | 1 (14%) | 3 (43%) | 3 (43%) | 0 (0%) |
| D02 | 7 | 0 (0%) | 0 (0%) | 6 (86%) | 1 (14%) | 0 (0%) |
| D03 | 7 | 0 (0%) | 2 (29%) | 4 (57%) | 1 (14%) | 0 (0%) |
| D04 | 7 | 0 (0%) | 3 (43%) | 3 (43%) | 1 (14%) | 0 (0%) |
| D05 | 6 | 0 (0%) | 2 (33%) | 4 (67%) | 0 (0%) | 0 (0%) |
| D06 | 7 | 0 (0%) | 2 (29%) | 4 (57%) | 1 (14%) | 0 (0%) |
| D07 | 8 | 0 (0%) | 3 (38%) | 3 (38%) | 2 (25%) | 0 (0%) |
| D08 | 8 | 0 (0%) | 2 (25%) | 5 (62%) | 0 (0%) | 1 (12%) |
| D09 | 7 | 0 (0%) | 0 (0%) | 6 (86%) | 1 (14%) | 0 (0%) |
| D10 | 9 | 0 (0%) | 2 (22%) | 4 (44%) | 3 (33%) | 0 (0%) |
| D11 | 7 | 0 (0%) | 1 (14%) | 6 (86%) | 0 (0%) | 0 (0%) |
| D12 | 7 | 0 (0%) | 0 (0%) | 7 (100%) | 0 (0%) | 0 (0%) |
| D13 | 8 | 0 (0%) | 2 (25%) | 3 (38%) | 3 (38%) | 0 (0%) |
| D14 | 8 | 0 (0%) | 2 (25%) | 6 (75%) | 0 (0%) | 0 (0%) |
| D15 | 8 | 0 (0%) | 3 (38%) | 3 (38%) | 2 (25%) | 0 (0%) |
| D16 | 7 | 0 (0%) | 0 (0%) | 7 (100%) | 0 (0%) | 0 (0%) |
| D17 | 7 | 0 (0%) | 4 (57%) | 0 (0%) | 2 (29%) | 1 (14%) |
| **all recreated** | 125 | 0 (0%) | 29 (23%) | 74 (59%) | 20 (16%) | 2 (2%) |

## Grades per deck, all 198 slides (recreated measured + predicted inferred)

| | n | exact | close-minor | close-visible | close-drawn | not possible |
|---|---|---|---|---|---|---|
| D01 | 12 | 0 (0%) | 1 (8%) | 6 (50%) | 5 (42%) | 0 (0%) |
| D02 | 11 | 0 (0%) | 1 (9%) | 9 (82%) | 1 (9%) | 0 (0%) |
| D03 | 11 | 0 (0%) | 2 (18%) | 6 (55%) | 3 (27%) | 0 (0%) |
| D04 | 12 | 0 (0%) | 6 (50%) | 4 (33%) | 2 (17%) | 0 (0%) |
| D05 | 10 | 1 (10%) | 5 (50%) | 4 (40%) | 0 (0%) | 0 (0%) |
| D06 | 15 | 0 (0%) | 6 (40%) | 8 (53%) | 1 (7%) | 0 (0%) |
| D07 | 12 | 0 (0%) | 3 (25%) | 6 (50%) | 3 (25%) | 0 (0%) |
| D08 | 10 | 0 (0%) | 4 (40%) | 5 (50%) | 0 (0%) | 1 (10%) |
| D09 | 11 | 0 (0%) | 1 (9%) | 8 (73%) | 2 (18%) | 0 (0%) |
| D10 | 12 | 0 (0%) | 3 (25%) | 6 (50%) | 3 (25%) | 0 (0%) |
| D11 | 12 | 0 (0%) | 3 (25%) | 9 (75%) | 0 (0%) | 0 (0%) |
| D12 | 14 | 0 (0%) | 1 (7%) | 13 (93%) | 0 (0%) | 0 (0%) |
| D13 | 11 | 0 (0%) | 4 (36%) | 4 (36%) | 3 (27%) | 0 (0%) |
| D14 | 12 | 0 (0%) | 3 (25%) | 9 (75%) | 0 (0%) | 0 (0%) |
| D15 | 10 | 0 (0%) | 3 (30%) | 5 (50%) | 2 (20%) | 0 (0%) |
| D16 | 11 | 0 (0%) | 2 (18%) | 9 (82%) | 0 (0%) | 0 (0%) |
| D17 | 12 | 0 (0%) | 5 (42%) | 2 (17%) | 3 (25%) | 2 (17%) |
| **predicted only (inferred)** | 73 | 1 (1%) | 24 (33%) | 39 (53%) | 8 (11%) | 1 (1%) |
| **all 198** | 198 | 1 (1%) | 53 (27%) | 113 (57%) | 28 (14%) | 3 (2%) |

## Grades by slide kind (all 198; kind from out/classify)

| | n | exact | close-minor | close-visible | close-drawn | not possible |
|---|---|---|---|---|---|---|
| chart | 26 | 0 (0%) | 7 (27%) | 18 (69%) | 1 (4%) | 0 (0%) |
| metrics | 25 | 0 (0%) | 2 (8%) | 22 (88%) | 1 (4%) | 0 (0%) |
| cards | 19 | 0 (0%) | 6 (32%) | 11 (58%) | 1 (5%) | 1 (5%) |
| diagram | 18 | 0 (0%) | 3 (17%) | 5 (28%) | 10 (56%) | 0 (0%) |
| title | 17 | 0 (0%) | 8 (47%) | 9 (53%) | 0 (0%) | 0 (0%) |
| picture-text | 16 | 0 (0%) | 4 (25%) | 11 (69%) | 1 (6%) | 0 (0%) |
| list | 14 | 1 (7%) | 5 (36%) | 7 (50%) | 1 (7%) | 0 (0%) |
| process | 11 | 0 (0%) | 1 (9%) | 2 (18%) | 7 (64%) | 1 (9%) |
| timeline | 10 | 0 (0%) | 0 (0%) | 6 (60%) | 4 (40%) | 0 (0%) |
| closing | 9 | 0 (0%) | 4 (44%) | 3 (33%) | 1 (11%) | 1 (11%) |
| table | 6 | 0 (0%) | 2 (33%) | 4 (67%) | 0 (0%) | 0 (0%) |
| team | 6 | 0 (0%) | 2 (33%) | 4 (67%) | 0 (0%) | 0 (0%) |
| statement | 5 | 0 (0%) | 2 (40%) | 3 (60%) | 0 (0%) | 0 (0%) |
| quote | 5 | 0 (0%) | 1 (20%) | 4 (80%) | 0 (0%) | 0 (0%) |
| device-mockup | 3 | 0 (0%) | 0 (0%) | 3 (100%) | 0 (0%) | 0 (0%) |
| agenda | 3 | 0 (0%) | 3 (100%) | 0 (0%) | 0 (0%) | 0 (0%) |
| comparison | 2 | 0 (0%) | 1 (50%) | 1 (50%) | 0 (0%) | 0 (0%) |
| pricing | 1 | 0 (0%) | 0 (0%) | 0 (0%) | 1 (100%) | 0 (0%) |
| text | 1 | 0 (0%) | 1 (100%) | 0 (0%) | 0 (0%) | 0 (0%) |
| logos | 1 | 0 (0%) | 1 (100%) | 0 (0%) | 0 (0%) | 0 (0%) |

## Grades by slide kind, recreated only

| | n | exact | close-minor | close-visible | close-drawn | not possible |
|---|---|---|---|---|---|---|
| chart | 23 | 0 (0%) | 5 (22%) | 17 (74%) | 1 (4%) | 0 (0%) |
| metrics | 20 | 0 (0%) | 2 (10%) | 17 (85%) | 1 (5%) | 0 (0%) |
| cards | 8 | 0 (0%) | 2 (25%) | 5 (62%) | 0 (0%) | 1 (12%) |
| diagram | 16 | 0 (0%) | 3 (19%) | 4 (25%) | 9 (56%) | 0 (0%) |
| title | 17 | 0 (0%) | 8 (47%) | 9 (53%) | 0 (0%) | 0 (0%) |
| picture-text | 1 | 0 (0%) | 0 (0%) | 1 (100%) | 0 (0%) | 0 (0%) |
| list | 5 | 0 (0%) | 2 (40%) | 2 (40%) | 1 (20%) | 0 (0%) |
| process | 8 | 0 (0%) | 1 (12%) | 2 (25%) | 5 (62%) | 0 (0%) |
| timeline | 6 | 0 (0%) | 0 (0%) | 4 (67%) | 2 (33%) | 0 (0%) |
| closing | 3 | 0 (0%) | 0 (0%) | 2 (67%) | 0 (0%) | 1 (33%) |
| table | 5 | 0 (0%) | 1 (20%) | 4 (80%) | 0 (0%) | 0 (0%) |
| team | 2 | 0 (0%) | 1 (50%) | 1 (50%) | 0 (0%) | 0 (0%) |
| statement | 3 | 0 (0%) | 1 (33%) | 2 (67%) | 0 (0%) | 0 (0%) |
| quote | 3 | 0 (0%) | 0 (0%) | 3 (100%) | 0 (0%) | 0 (0%) |
| agenda | 3 | 0 (0%) | 3 (100%) | 0 (0%) | 0 (0%) | 0 (0%) |
| comparison | 1 | 0 (0%) | 0 (0%) | 1 (100%) | 0 (0%) | 0 (0%) |
| pricing | 1 | 0 (0%) | 0 (0%) | 0 (0%) | 1 (100%) | 0 (0%) |

## How the 125 recreated slides were authored (team field)

| authored | slides | share |
|---|---|---|
| intended | 57 | 46% |
| mixed | 49 | 39% |
| drawn | 19 | 15% |

Cross-tab authored x grade (recreated):

| authored | exact | close-minor | close-visible | close-drawn | not possible |
|---|---|---|---|---|---|
| intended | 0 | 15 | 40 | 0 | 2 |
| mixed | 0 | 14 | 34 | 1 | 0 |
| drawn | 0 | 0 | 0 | 19 | 0 |

## Gaps by cause

| cause | gaps | share of gaps | recreated slides that showed one | all slides that need one (198) |
|---|---|---|---|---|
| F | 42 | 76% | 122 of 125 (98%) | 193 of 198 (97%) |
| R | 9 | 16% | 48 of 125 (38%) | 54 of 198 (27%) |
| X | 4 | 7% | 7 of 125 (6%) | 13 of 198 (7%) |

Counted by slide-gap instance (a slide counted once per gap it shows):

| cause | instances (recreated, showed) | share | instances (198, need) | share |
|---|---|---|---|---|
| F | 299 | 82% | 487 | 86% |
| R | 58 | 16% | 64 | 11% |
| X | 7 | 2% | 14 | 2% |

Notes on the cause tables:

- 55 gaps (gaps.json). A gap has exactly one cause. F dominates by every count: 42 of 55 gaps, 122 of 125 recreated slides show at least one F gap, 82% of slide-gap instances.
- R gaps are under-counted among the 73 predicted slides: a renderer defect is found only by rendering, so predictions add almost no R instances (R: 48 recreated slides showed one, 54 of 198 need one).
- X is small because the export wrote every object of all 125 recreated slides as a native object (team field `nativeObjects: all` on 125 of 125; measured again from the 17 PPTX files: 1,620 `p:sp`, 46 `p:pic`, 37 chart parts plus 2 chartex, 1 live SmartArt, 9 `a:tbl`, 22 `p:cxnSp`, 80 `a:custGeom`; the only pictures besides the placeholder photos are the fallback images that chartex and SmartArt parts carry for older readers).

## What could not be measured

- **Import (cause I)**: the dataset is 17 PDF files, not PPTX; `opf convert` does not read PDF. Nothing about PPTX import fidelity is measured here.
- **How the exported PPTX looks in PowerPoint, Keynote or LibreOffice**: no desktop application was run (brief). Only the XML was read: whether an object is written as a native object or as a picture, and specific values (chart colors, alignment, run sizes). Visual fidelity of the PPTX in PowerPoint is not graded.
- **Original fonts**: several original families are not bundled (Inter and others: `render/font-unavailable`); teams substituted the closest bundled family. Grades ignore font family by rule; weights that exist only in the original family (medium, semibold) count under G08.
- **Editor**: no slide was edited in the editor; editor costs in the recommendations are inferred from `packages/editor/README.md`.
- **Predicted grades** (73 slides) are inferred from the classification and the teams' one-line predictions; they were not rendered.
