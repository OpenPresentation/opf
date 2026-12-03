# Can OPF 0.37.0 recreate these decks?

Report 1 of 2 · format coverage and recommendations · 2026-11-27 · OPF 0.37.0 as published on npm (confirmed with `npm view @openpresentation/opf version`)

## The answer

**OPF 0.37.0 reaches the design idea of almost every slide in the dataset, and the exact slide of almost none.** The structure carries over (charts, tables, diagrams, masked pictures, split layouts, native PowerPoint objects); the finish does not (card styling, text alignment in shapes, free pictures, chart colors, display type, and several diagram arrangements).

| Of the 198 slides | Count | Share | What it means |
| --- | ---: | ---: | --- |
| Exact | 1 | 1% | The same slide design |
| Close, minor | 53 | 27% | You have to compare side by side to notice |
| Close, visible | 113 | 57% | Same idea, a clear visible loss (card fills, icons, type size, chart colors) |
| Close, only by drawing | 28 | 14% | Reached with free shapes at hand-set coordinates; no longer a chart, gauge or diagram the format understands |
| Not possible | 3 | 2% | An essential part cannot be said or is not drawn |

125 slides were recreated by hand and graded from side-by-side pictures (seen); the other 73 are predictions from the same teams (inferred). Among the 125 alone: 0 exact, 23% minor, 59% visible, 16% drawn, 2% not possible.

- **The cause is mostly the format, not the engines.** Of 55 distinct gaps, 42 are things the format cannot say, 9 are things the renderer draws wrong, 4 are export differences (measured from the gap catalog). 122 of the 125 recreated slides hit at least one format gap.
- **The PowerPoint export is the strong part.** Every object on all 125 recreated slides was written as a native object: charts, tables, connectors, masked pictures, custom shapes, live SmartArt (measured from the file's XML). No slide was opened in PowerPoint; there is none on this Mac.
- **Diagrams are where the format runs out.** 56% of diagram slides and 64% of process slides could only be drawn (hub and spoke, linked rings, converging bands, hexagon clusters, stairs, Gantt-style roadmaps).
- **Five format changes would move the most slides:** a surface style on any block or group (73 slides, all 17 decks); marker and icon-chip style with icons on shapes (49); text alignment on blocks and shapes (30); chart title, label and axis options (26); metric color and a full progress ring (27).

**One thing differs from the brief:** the zip holds 17 PDF files, not PowerPoint files. So there is no PPTX XML to inventory (no masters, layouts, placeholders, animations, notes), and OPF's importer could not be measured: `opf convert` reads `.pptx`, not `.pdf`. In exchange, the pictures of the originals are exact: they are the PDF pages drawn by Poppler (`pdftoppm`), with no font substitution, so Keynote was not needed and not touched.

[[toc]]

## What was studied, and how

| Step | What was done | Basis |
| --- | --- | --- |
| Dataset | 17 PDF decks, 198 slides, all 960 × 540 pt (16:9). Referred to as D01 to D17; slides as `D07 s-03` | (measured) |
| Pictures of the originals | Every page drawn by Poppler at 1280 × 720. Exact: PDF carries its own fonts | (measured) |
| Inventory | PDF structure read with PyMuPDF: text, fonts, pictures, vector drawings, clips, gradients, links | (measured) |
| Classification | Every one of the 198 slides looked at and described: kind, pictures, charts, diagram, effects, layout | (seen) |
| Importer | Not applicable: no `.pptx` in the dataset | not done |
| Hand recreation | 125 slides (6 to 9 per deck, every distinct kind, the hardest included) authored in OPF by six teams with the author skills, rendered with the published 0.37.0 packages, compared side by side | (seen) |
| Grading | Each comparison looked at a second time by one reviewer and split into five grades; the 73 slides not recreated got a predicted grade | (seen) and (inferred) |
| Disputed claims | Settled with small probe decks on the published CLI (title size, per-card fill, shape text alignment, chart colors) | (measured) |
| PowerPoint export | Each recreated deck exported to `.pptx`; findings recorded; XML read to see native object versus picture | (measured) |

Rules kept: the recreations reproduce structure and look, not content. Words and numbers are new, of about the same length; photographs are replaced by neutral placeholder pictures; no name, logo or picture of the dataset is shown on this page. Fonts are the closest families the published renderer draws.

Cause letters used throughout: **F** the format has no way to say it; **R** the format says it, the renderer does not draw it right; **X** the renderer draws it, the PowerPoint export does not write it the same; **I** import loses it (not measurable here).


## How much can be recreated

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

### Grades per deck, recreated slides only (measured: graded from the comparison pictures)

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

### Grades per deck, all 198 slides (recreated measured + predicted inferred)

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

### Grades by slide kind (all 198; kind from out/classify)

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

### Grades by slide kind, recreated only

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

### How the 125 recreated slides were authored (team field)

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

### Gaps by cause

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

### What could not be measured

- **Import (cause I)**: the dataset is 17 PDF files, not PPTX; `opf convert` does not read PDF. Nothing about PPTX import fidelity is measured here.
- **How the exported PPTX looks in PowerPoint, Keynote or LibreOffice**: no desktop application was run (brief). Only the XML was read: whether an object is written as a native object or as a picture, and specific values (chart colors, alignment, run sizes). Visual fidelity of the PPTX in PowerPoint is not graded.
- **Original fonts**: several original families are not bundled (Inter and others: `render/font-unavailable`); teams substituted the closest bundled family. Grades ignore font family by rule; weights that exist only in the original family (medium, semibold) count under G08.
- **Editor**: no slide was edited in the editor; editor costs in the recommendations are inferred from `packages/editor/README.md`.
- **Predicted grades** (73 slides) are inferred from the classification and the teams' one-line predictions; they were not rendered.

---



## Eight recreations, one per kind of result

OPF 0.37.0 renders of the hand recreations (own words, placeholder pictures). The originals are described, not shown. All 125 side-by-side comparisons are in the examples PDF sent separately.

### Close, minor: D03 s-02

![D03 s-02, a nine-tile canvas grid with spans. The original has the same tiling, flat dark-green tiles with no outline, and tile headings in a heavier display face. OPF reaches the grid with groups; the tile surface (lighter, outlined, rounded) and the heading face are the engine's, not the author's.](../report/img/r1-D03-s02.png)

### Close, visible: D16 s-02

![D16 s-02, a tall picture beside three tinted rows. In the original each row has a round outlined icon badge that straddles the row's left edge, and a regular-weight heading. OPF draws the rows as cards with one fixed look; the icons were dropped and a badge cannot sit on a card edge.](../report/img/r1-D16-s02.png)

### Close, visible: D13 s-01

![D13 s-01, a cover with a picture panel and a two-word display title. The original title is about 125 px tall on a 720 px slide; OPF's wrapped title stops near 75 px. The gray block is the neutral placeholder for the photograph.](../report/img/r1-D13-s01.png)

### Close, visible: D16 s-08

![D16 s-08, four tiles: two big numbers, a bar chart with one color per bar, and a ring with the value in its center. In OPF the tile fills are rectangles behind the content at fixed slide fractions, the third bar is darkened by the contrast rule, the ring is a small doughnut, and the numerals are smaller.](../report/img/r1-D16-s08.png)

### Close, only by drawing: D10 s-09

![D10 s-09, four progress rings with centered values. They look right here, but they are 16 hand-placed shapes: the format's gauge is a half arc, so these are not data and do not move when a value changes.](../report/img/r1-D10-s09.png)

### Close, only by drawing: D15 s-05

![D15 s-05, hub and spoke with six icon nodes. Hand-set coordinates; icons pasted as path data; labels centered because shape text cannot be start- or end-aligned (in the original each label hugs its node).](../report/img/r1-D15-s05.png)

### Close, only by drawing: D01 s-08

![D01 s-08, three pricing cards with the middle column raised, beside a title and a checklist. Visually almost identical, but the cards are free rectangles: a group cannot be one card, and body text cannot be centered.](../report/img/r1-D01-s08.png)

### Not possible: D17 s-04

![D17 s-04, five icon cards, each in its own pastel fill with a round icon badge on its top edge, and a prompt card holding an illustration. OPF: no fill per card, the icons were dropped by the renderer, the emphasis card's color cannot be chosen, and a picture cannot be placed freely in a card.](../report/img/r1-D17-s04.png)


## Gap catalog: 55 gaps, each with one cause

One row per gap (`gaps.json` has the full lists). "showed" = recreated slides whose differences named it (seen and team-reported); "need" = slides of all 198 that would need it (recreated plus predicted from the classification, inferred). Cause: F format, R renderer, X PPTX export. Slide ids "D01 s-02".

| id | cause | gap | key | showed (recreated) | need (of 198) | decks | open item |
|---|---|---|---|---|---|---|---|
| G01 | F | No surface on a block or group: card fill, outline, radius and padding cannot be set per card, contentBox boxes every leaf (one card per group impossible), and the one emphasis card takes a scheme color the author cannot choose. | `ContentPayload.fill (shape blocks only), design.contentBox (all-or-nothing), emphasis (one per slide, scheme color)` | 27: D01 s-02, D01 s-07, D01 s-08, D01 s-11, D02 s-08, D03 s-02, D03 s-07, D04 s-02, D04 s-06, D05 s-05, D05 s-07, D06 s-09, D06 s-11, D07 s-05, D07 s-06, D08 s-05, D08 s-10, D09 s-03, D10 s-03, D11 s-05, D12 s-04, D13 s-06, D15 s-10, D16 s-02, D16 s-08, D16 s-10, D17 s-04 | 56 | 17 | none (opf#1281 six-column grid is nearest; emphasis surface LH-131 exists) |
| G02 | F | No surface on a layout region or the heading column: split two-tone slides, a title panel, a header or footer band need a back-layer overlay at hand-set fractions. | `layout Region (no fill/variant), titlePosition column (no surface)` | 8: D02 s-01, D03 s-04, D05 s-05, D07 s-02, D09 s-07, D10 s-02, D10 s-05, D10 s-12 | 17 | 10 | none |
| G03 | F | Text colors cannot follow an author-colored surface: there is no way to say "this group sits on a dark (or accent) surface", so text on overlay-filled cards keeps the slide's text colors and must be colored run by run. | `design.variant exists per slide only; no tone on a group or region` | 6: D01 s-06, D06 s-09, D06 s-11, D07 s-02, D12 s-09, D15 s-10 | 12 | 9 | none |
| G04 | R | Contrast logic ignores author surfaces: back-layer panels produce false contrast warnings (11 on D06 s-09) or miss real problems (dark text on a teal card, no warning), and a metric value is drawn in the primary even when the primary is the slide background. | `validator opf/text-contrast, metric value color on an accent variant` | 5: D06 s-03, D06 s-09, D07 s-02, D12 s-09, D15 s-10 | 5 | 4 | none |
| G05 | F | Metric styling is fixed: the value is always the primary color, the label sits under the value, the value is centered; no label-above or label-at-foot tile, no rule between value and label, no superscript unit, no delta pill. | `Metric (no value color, label position, alignment, divider, raised unit, delta pill)` | 15: D01 s-11, D03 s-07, D05 s-04, D06 s-11, D07 s-06, D08 s-05, D09 s-03, D10 s-03, D12 s-04, D13 s-10, D14 s-03, D14 s-05, D15 s-02, D15 s-09, D16 s-05 | 23 | 14 | none |
| G06 | F | Display titles cannot be set: a title run fontSize is honored only while the title fits the heading box, whose height is capped (measured: one line reaches 110 pt; two lines stop at 76 px, three at 50 px, four at 37 px), and on a cover beside a picture the box is half the width. Multi-line display titles of 90-130 px are not reachable. | `Slide.title / subtitle (no heading size or display scale; "the heading keeps its size and fitting rules")` | 19: D02 s-01, D02 s-08, D03 s-01, D04 s-01, D05 s-01, D06 s-01, D07 s-01, D08 s-01, D09 s-01, D09 s-10, D09 s-11, D10 s-01, D12 s-01, D13 s-01, D14 s-01, D15 s-01, D16 s-01, D16 s-10, D01 s-01 | 25 | 17 | partial: LH-188 (one-message slides grow), opf#1301 (display-size caps) |
| G07 | R | Big numerals stop well short of display size: a lone metric on a statement slide is drawn at about 120-130 px where the design has 260-330 px; a 108 pt run in a lead region drew a ~75 px cap (D07 s-02), although the same run alone measured 144 px (probe). | `metric value / text run fontSize in a lead or statement region` | 7: D05 s-04, D07 s-02, D13 s-10, D14 s-03, D14 s-05, D16 s-08, D06 s-03 | 9 | 7 | partial: LH-101, LH-188 (in progress) |
| G08 | F | Typography keys are missing: light/medium/black weights, letter spacing, all caps, line spacing; the eyebrow (tag) is always bold, tracked, 22 px, primary; subtitle and footer colors are fixed; a text run cannot take the heading font role. | `TextRun (no weight other than bold, no tracking, no case, no line spacing); tag style fixed; furniture text color fixed` | 17: D01 s-01, D01 s-02, D02 s-03, D03 s-01, D03 s-02, D03 s-03, D04 s-02, D04 s-10, D05 s-08, D07 s-01, D08 s-01, D10 s-02, D10 s-03, D11 s-01, D11 s-05, D16 s-01, D17 s-01 | 22 | 11 | partial: LH-189 (automatic tracking only), opf#1422, opf#1283 |
| G09 | R | The same group structure draws differently: the first short text of a group becomes a caps eyebrow in some groups and plain text in a sibling, so card headings are inconsistent. | `group composition: first short text as eyebrow` | 2: D01 s-07, D03 s-03 | 2 | 2 | none |
| G10 | F | Text in shapes and overlays is always centered (measured: text-anchor middle in SVG, algn="ctr" in PPTX); there is no per-block or per-paragraph horizontal alignment, so labels beside bars, card text, bubble labels and quadrant labels cannot start-align. | `OverlayShape.text / shape-block text (always centered); no per-block or per-paragraph alignment` | 22: D01 s-08, D01 s-11, D01 s-12, D03 s-04, D04 s-02, D04 s-10, D07 s-08, D08 s-04, D08 s-09, D09 s-04, D09 s-10, D10 s-06, D11 s-08, D11 s-11, D12 s-09, D13 s-11, D15 s-03, D16 s-06, D17 s-04, D17 s-06, D17 s-08, D17 s-10 | 30 | 13 | none |
| G11 | F | Rules and dividers: a short accent rule under the title, a rule between value and label, a hairline under a column heading or between stacked notes cannot be said; the catalog cover adds a rule some designs do not want. | `layout HeadingRegion.rule (above the title only, layout records only); no rule between blocks or under a metric value` | 16: D01 s-08, D03 s-06, D04 s-05, D07 s-01, D07 s-02, D07 s-08, D08 s-01, D08 s-02, D09 s-01, D09 s-02, D09 s-10, D13 s-01, D13 s-10, D14 s-03, D14 s-08, D15 s-09 | 25 | 11 | none |
| G12 | F | Number and letter markers have one look: no filled square or rounded-square badge, no per-item badge color, no bar separator, no colored bullet. | `NumberingSpec / agenda arrangement badges (shape, fill, per-item color, separator)` | 7: D02 s-03, D07 s-02, D08 s-02, D11 s-04, D11 s-09, D13 s-02, D14 s-08 | 15 | 10 | partial: opf#1286 (contents record) |
| G13 | F | Icon chips are one small tinted circle in the primary: no large chip, no rounded-square tile, no per-item chip color, no plain (chipless) glyph. | `icon chips (items[].icon, metric.icon, group icon): no size, shape, color` | 9: D01 s-08, D03 s-03, D08 s-10, D09 s-11, D10 s-05, D12 s-09, D14 s-11, D16 s-05, D17 s-04 | 25 | 14 | none (opf#1307 is plumbing) |
| G14 | F | Decoration cannot attach to a block corner or straddle an edge by a chosen amount (edge has top/bottom/start/end/center only), and an overlay card placed at a text block has no inner padding. | `OverlayAnchor.edge (no corners), overlay text padding against an at-anchored card` | 7: D01 s-07, D05 s-05, D05 s-07, D11 s-05, D15 s-10, D16 s-02, D17 s-04 | 13 | 8 | none |
| G15 | F | Icons cannot sit on shapes or overlays: diagram nodes need the glyph pasted as path data with a viewBox. | `icon key only on lists, metrics and groups` | 4: D01 s-01, D03 s-04, D13 s-05, D15 s-05 | 9 | 8 | none |
| G16 | R | Icon cards lose their icons: groups with icon, label and description drop every icon when room is short (all five on D17 s-04), so an icon card grid draws as plain text. | `group icon (ContentPayload.icon), opf/icon-dropped` | 3: D08 s-10, D16 s-02, D17 s-04 | 3 | 3 | partial: opf#1307 |
| G17 | F | Pictures cannot be placed freely: an illustration overlapping a card or a table edge, a cutout breaking out of a panel, or a sticker in a corner needs an overlay picture or a picture fill, and neither exists. | `pictures: no overlay picture, no free position/size/layer, no picture fill` | 5: D02 s-01, D08 s-05, D08 s-10, D17 s-01, D17 s-11 | 18 | 7 | none |
| G18 | F | An edge-bled picture cannot keep a margin on some sides, cannot bleed on one corner only, and cannot stack two pictures in one bled band. | `ImagePlacement {edge, size, inset}: inset on all sides, whole edge only` | 6: D01 s-01, D03 s-01, D10 s-03, D13 s-11, D14 s-06, D14 s-11 | 9 | 7 | none |
| G19 | F | Custom-path picture masks (superellipse, notch, ribbon-cut, blob) are refused by design. | `image shape: preset masks only (path refused on images)` | 0: - | 8 | 6 | none: documented exclusion (docs/image-treatments.md) |
| G20 | F | Frosted (blurred) panels over a photo, soft-faded picture edges and picture reflections are not expressible. | `picture effects excluded (shadow, soft edge, blur); no backdrop blur` | 1: D12 s-01 | 6 | 5 | none: documented exclusion (docs/image-treatments.md) |
| G21 | F | Screenshots in a laptop, phone or monitor frame have no construct. | `no device frame` | 0: - | 3 | 3 | none |
| G22 | F | A slide background cannot be a radial or path gradient (glow in a corner); a back-layer overlay works and exports natively. | `GradientBackground.gradient (linear only)` | 3: D01 s-01, D01 s-07, D14 s-03 | 5 | 2 | partial: opf#1275 (one fill vocabulary, parked) |
| G23 | F | One series cannot color its points individually (each bar its own color, one bar in another color than the primary, colored line markers), and highlight always draws primary vs gray. | `Chart.colors indexes series; ChartHighlight has no color` | 12: D02 s-05, D02 s-07, D03 s-07, D04 s-05, D04 s-09, D05 s-04, D05 s-08, D07 s-06, D10 s-04, D14 s-06, D16 s-08, D16 s-10 | 15 | 9 | none |
| G24 | R | Author chart colors are changed: light colors are darkened (or lightened) to 3:1 against the slide background with no opt-out, even when the chart sits on a card of another color (measured: #D9EF00 drawn #8F9D00 on white). | `opf/chart-colors-adjusted (3:1 rule, no opt-out, checked against the slide not the panel)` | 11: D02 s-05, D02 s-06, D04 s-05, D04 s-09, D06 s-09, D07 s-05, D07 s-06, D08 s-07, D13 s-06, D16 s-08, D16 s-10 | 11 | 7 | none |
| G25 | X | The PPTX export writes different chart colors from the preview on a gradient background (measured: preview #D9EF00, chart1.xml #8F9D00 on a dark gradient; on a dark solid or variant slide both keep #D9EF00). | `chart part srgbClr on a gradient slide background` | 2: D10 s-04, D10 s-05 | 4 | 1 | none |
| G26 | F | Data labels: no outside labels on a doughnut, no two-level label (small name over a large value), no per-point size or position, no labels inside stacked or waterfall bars, no running total on a waterfall. | `ChartDataLabels {content, position, separator}` | 9: D02 s-06, D03 s-11, D04 s-05, D07 s-06, D07 s-10, D08 s-07, D09 s-02, D10 s-05, D12 s-07 | 10 | 8 | none |
| G27 | F | A chart heading above the plot is not expressible; the engine draws a small caption under the chart or adds a series heading of its own. | `no chart title key (engine caption under the plot)` | 5: D03 s-07, D07 s-05, D07 s-06, D07 s-10, D09 s-02 | 8 | 5 | none |
| G28 | F | Axis and series options: value axis range, hidden axis or tick labels, minor gridlines, arrowed axes, axis label size, smoothed lines, marker size, first slice angle, exploded slice, rounded bar ends. | `no axis or series options (min/max, visibility, minor grid, arrows, label size, smooth, marker size, first slice angle, explosion, gap, rounded ends)` | 14: D01 s-11, D02 s-06, D02 s-07, D03 s-11, D04 s-05, D07 s-10, D10 s-05, D10 s-08, D13 s-06, D14 s-06, D15 s-07, D15 s-09, D16 s-06, D17 s-10 | 18 | 11 | partial: opf#1277 (export axis scaling) |
| G29 | F | No bubble chart: bubble sizes as data cannot be said; drawn as ellipses or as overlays on scatter points. | `Chart.type has no bubble (size mapping)` | 3: D07 s-08, D15 s-07, D16 s-06 | 3 | 3 | none |
| G30 | F | Scatter quadrant maps: point names cannot be data labels and quadrant lines cannot be reference lines on a scatter chart. | `scatter: no point-name labels, no reference lines (opf/chart-reference-unsupported-type)` | 2: D16 s-06, D17 s-10 | 3 | 3 | partial: opf#1276 (reference lines on stacked types) |
| G31 | F | No progress ring: a full-circle ring with the value in the center, thickness and track color has no key (gauge is a half arc with min/max ticks); a doughnut takes no center label or hole size. | `metric.gauge is a half arc; doughnut hole and center label not settable` | 10: D01 s-11, D06 s-09, D09 s-03, D10 s-08, D10 s-09, D12 s-04, D14 s-02, D14 s-05, D15 s-02, D16 s-08 | 13 | 9 | none |
| G32 | F | Hub and spoke: a center node with 4-6 satellites, connectors and side-aligned labels has no arrangement; drawn as overlays and connectors. | `no radial / hub-and-spoke arrangement` | 4: D03 s-04, D12 s-06, D13 s-05, D15 s-05 | 4 | 4 | none |
| G33 | F | Interlocking open rings (partial arcs with round caps and dashed completions) have no arrangement. | `no linked-rings arrangement (cycle draws one ring)` | 2: D07 s-07, D17 s-03 | 4 | 4 | none |
| G34 | F | Bands converging into (or fanning out of) a circle, one- or two-sided, have no arrangement. | `no converging / fan-out bands arrangement` | 3: D04 s-10, D09 s-04, D10 s-06 | 3 | 3 | none |
| G35 | F | Touching or staggered hexagons with captions above and below have no arrangement; grid cells keep gaps and DrawingML hexagon is flat-top. | `no hexagon cluster arrangement` | 2: D02 s-04, D10 s-12 | 2 | 2 | none |
| G36 | F | Gantt bars on rows (one bar per task, label and duration inside) have no construct; Mermaid gantt exists but its look is fixed. | `timeline duration draws markers on one band` | 1: D01 s-12 | 1 | 1 | partial: LH-16, LH-41, opf#1304 |
| G37 | F | Stepped figures: bars or arrow banners of growing length with a number inside and text at each end, area stages under a curve. | `no staircase / stepped-bar / arrow-banner figure` | 3: D06 s-04, D15 s-03, D17 s-06 | 6 | 6 | none |
| G38 | F | A curved path (road) with stops and labels placed along it has no construct. | `timeline is a straight axis` | 0: - | 3 | 3 | none |
| G39 | F | Arrangements are too narrow: pyramid, cycle and chevrons take one flat list (no descriptions, icons, per-step color, last-step fill, labels inside bars, two-row wrap); with more they fall back to a list. | `layout arrangements take one flat list (pyramid, cycle, chevrons)` | 7: D01 s-06, D03 s-06, D05 s-10, D06 s-07, D06 s-14, D11 s-08, D13 s-03 | 8 | 6 | partial: opf#1128 (inverted pyramid), opf#1310 |
| G40 | F | Timeline style: stems from axis to label, labels alternating above/below, an axis running edge to edge, numbered or colored event badges, emphasis on the date. | `Timeline (no stems, alternation control, edge bleed, per-event color or badge, label emphasis)` | 4: D04 s-11, D11 s-04, D13 s-09, D15 s-06 | 6 | 6 | partial: LH-16, LH-41, LH-121, opf#1304 |
| G41 | F | Tables: rows cannot be given a height or stretch to the region, columns cannot be sized, no cell spacing, every cell restates its style (204 lines for 20 cells), no picture in a cell, one alignment per cell. | `Table (no row height, column widths, cell spacing, table/row/column style, cell picture, per-paragraph cell alignment, table font size)` | 7: D04 s-09, D08 s-08, D09 s-07, D11 s-03, D12 s-11, D14 s-09, D17 s-11 | 8 | 7 | partial: opf#1294 (export table style) |
| G42 | F | Heading placement: the title cannot sit over one column only, body content cannot sit under the title in the start column, and the start column is fixed at 2/5. | `titlePosition start gives the column to the heading alone at a fixed 2/5 share; no heading over one region` | 10: D01 s-01, D01 s-08, D02 s-07, D03 s-06, D03 s-07, D05 s-07, D09 s-02, D10 s-08, D10 s-12, D11 s-09 | 11 | 8 | partial: opf#1282 (side-title records) |
| G43 | F | Vertical placement and spans: cards stretch to the full body height, a block's content cannot be anchored, cards cannot be staggered or offset, bento tiles cannot span rows or columns. | `composition: no content-height cards in a row, no vertical anchor of a free block, no stagger/offset, no row/column span` | 11: D02 s-08, D03 s-02, D05 s-04, D05 s-10, D06 s-07, D06 s-11, D09 s-10, D11 s-05, D12 s-04, D12 s-10, D14 s-02 | 18 | 12 | partial: opf#1281 (grid), opf#1402, opf#1412 |
| G44 | F | A shape block cannot be given a size in a composed slide: hub circle size, circles proportional to values, a timer ring of a set size. | `shape block size follows its cell; no explicit size in a flow` | 3: D12 s-06, D16 s-05, D17 s-08 | 3 | 3 | none |
| G45 | R | Shape and overlay text sizing: sibling shapes size text differently, text under the 12 pt floor is drawn at the floor and reported as overflow (measured: 11 pt drawn 16 px in the preview but written sz=1100 in the PPTX), digits in small circles sit low. | `shape/overlay text fit (SH-10 growth, 12 pt floor)` | 10: D05 s-10, D06 s-04, D06 s-07, D08 s-04, D08 s-08, D10 s-08, D11 s-08, D15 s-05, D17 s-03, D17 s-06 | 10 | 7 | partial: LH-190, LH-191 |
| G46 | R | Picture defects: image shape ellipse ignored with portrait top (team), placement + roundRect frame not rounded when bled, an automatic scrim darkens a picture background unless overlay opacity 0 is written, contentAlignment center not applied to team names. | `picture and team rendering` | 5: D02 s-01, D07 s-09, D08 s-01, D12 s-07, D16 s-09 | 9 | 8 | none |
| G47 | R | Chart defects: a small sibling chart takes another chart's value axis, an overlay at.point fails validation with two sibling charts, category labels rotate 45 degrees at moderate width, a quoted literal in a number format prints its quotes, an engine-added series heading. | `chart rendering defects` | 4: D05 s-08, D07 s-06, D10 s-08, D13 s-06 | 4 | 4 | none |
| G48 | R | Option defects: table header bold:false ignored, HeadingRegion.rule:true not drawn, maxFontSizePx also caps metric values and timeline labels, trapezoid adj capped at 0.5, arrowheads into an ellipse hidden or tiny, empty table cells pick up a gray fill, an invalid custom layout makes opf validate exit with internal-error. | `small option defects` | 11: D01 s-06, D03 s-04, D04 s-09, D05 s-04, D07 s-02, D09 s-07, D12 s-06, D12 s-11, D13 s-05, D13 s-09, D14 s-02 | 11 | 9 | none |
| G49 | F | A slide whose design has no title (the hub or a canvas is the title) warns and the author adds a title or hides it. | `opf/missing-slide-title, opf/empty-slide on title-less designs` | 4: D03 s-02, D09 s-04, D10 s-06, D12 s-06 | 4 | 4 | none |
| G50 | F | Custom layout records were needed for common cover variants (title middle-anchored, no rule, 45/55 split) and bento boards hit the three-level nesting limit. | `layout records: Split nesting at most 3 levels; catalog cover has no middle-anchored, rule-less variant` | 7: D04 s-01, D05 s-04, D10 s-01, D11 s-01, D13 s-01, D14 s-02, D17 s-01 | 9 | 9 | none |
| G51 | F | Quotes in speech bubbles with large hanging quote marks: the quote payload cannot take a callout frame, quote marks or centered alignment, so the slide is a shape with runs. | `Quote (no frame shape, quote-mark style, alignment)` | 3: D06 s-14, D08 s-09, D11 s-11 | 5 | 5 | none |
| G52 | F | Pattern fills have a fixed scale (graph-paper grid finer than the original). | `pattern preset scale` | 1: D02 s-04 | 1 | 1 | none |
| G53 | X | Numbers drawn by the agenda/numbered arrangement export as text runs in separate shapes, not native auto-numbering (a plain list with numbering does export as native numbered paragraphs: D11 s-09, D13 s-02). | `arrangement numbered (agenda badges) export` | 2: D07 s-02, D08 s-02 | 3 | 3 | partial: opf#1292 (native body text) |
| G54 | X | Callouts and labels anchored to chart points export as free shapes, not chart labels or a group with the chart; they will not follow a chart edit in PowerPoint. | `point-anchored overlays export as plain positioned shapes` | 2: D10 s-08, D16 s-06 | 6 | 6 | partial: opf#1295, opf#1113 |
| G55 | X | Default export writes each wrapped line as its own text box (35 p:sp on D17 s-04); looks match, editing does not (--body-text native exists as opt-in). | `measured body text (one text box per wrapped line)` | 1: D17 s-04 | 1 | 1 | partial: opf#1292 (owner decision pending) |

---



## Recommendations

How the list is ordered (inferred):

- **Reach**: slides of the 198 that need the change (gap `need` lists in `gaps.json`) and decks among 17.
- **Value**: a proxy for "slides moving up a grade, weighted by how far". Grades are ranked not possible 0, close-drawn 1, close-visible 2, close-minor 3, exact 4. For each slide, value = (4 - rank) x (gaps on the slide that the change closes / all gaps on the slide). Summed over slides (`_rec_value.json`). "Full" = slides whose every listed gap the change closes (they would reach exact if the change is done well). The proxy is coarse: it treats all gaps on a slide as equal.
- **Cost** per engine: small / medium / large with the reason. Renderer = SVG/PNG/PDF; PPTX = export (is there a native DrawingML equivalent?); editor = headless editor and playground (inferred from `packages/editor/README.md`, not exercised).
- Pre-v1: breaking changes ship without migration tooling or aliases; a rename is listed when it makes the format better.
- Snippets are YAML in OPF's vocabulary; new keys are marked `# new`. They are proposals, not validated.

Three lists: **format** (F gaps), **layouts and records** (LH: things that are arrangements or catalog records, not keys), **engine fidelity** (R and X gaps). Last: what the dataset adds to **decisions that exclude** a feature today.

---

### A. Format (F gaps), most valuable first

#### F1. A surface on any block, group or layout region (one mechanism for cards, panels and tones)

- **Closes** G01 (per-card fill/stroke/radius, one card per group, emphasis color), G02 (region and title-column panels), G03 (text colors follow the surface); removes the cause of G04 (contrast checks blind to back-layer panels).
- **Need**: 73 of 198 slides, 17 of 17 decks. Value 49.8 (largest). Full: 4. Recreated slides that showed it: 27 (G01) + 8 (G02) + 6 (G03).
- **What**: `surface` on `ContentPayload` (leaf or group) and on layout `Region`: the shape-block vocabulary drawn behind the block or group (`shape`, `adjust`, `fill`, `stroke`, `opacity`, `shadow`), plus `padding` and `variant` (a scheme slot, so text colors and the contrast check follow the surface as they already do for a slide variant and for the emphasis surface). A string form names a preset surface: `card` (today's contentBox card), `emphasis` (today's emphasis surface), `none`.
- **Renames (breaking, recommended)**: `emphasis: true` becomes `surface: emphasis`; `design.contentBox: true` becomes `design.surface: card` (the deck default for body blocks). One idea, one name: today the same thing (a card) is spread over `contentBox`, `emphasis`, the automatic featured card, and back-layer overlays at hand-set fractions.

```yaml
blocks:
  - surface: { fill: "#F4EDE2", stroke: { color: dark1, width: 1 }, shape: rect, padding: 24 }  # new
    blocks: [ { text: "Strengths" }, { items: ["...", "..."] } ]
  - surface: { variant: accent2, shape: roundRect, adjust: { adj: 0.06 } }   # new: text turns light on the accent
    metric: { value: "$6.8M", label: "ARR by year 3" }
  - surface: emphasis                                                          # was emphasis: true
```

- **Cost**: renderer medium (composition already reserves a card inset for contentBox and resolves text colors on the emphasis surface; generalize both to any block and region); PPTX small (a native `p:sp` behind the group, as contentBox cards and overlays are written today); editor medium (a surface control on a block, group and region; the dimension switch already exists for backgrounds).
- **Open item**: none (opf#1281 six-column grid is nearest; LH-131 automatic featured card). Program: FR (keys), FA (the renames), LH (records such as a bento layout that use it).
- **Why general**: one key replaces five workarounds the teams used (overlay `at` a group, overlay at slide fractions, slide colorScheme copies to change `surface`, the single emphasis card, `variant` per slide). It also fixes G04 by construction: the engine knows the surface, so it checks contrast against it.

#### F4. Marker and icon-chip style; icons on shapes and overlays

- **Closes** G12 (number/letter badges), G13 (icon chip size, shape, color), G15 (icons on shapes/overlays).
- **Need**: 49 slides, 15 decks. Value 46.1. Full: 10 (most "full" of any change).
- **What**: one `Marker` definition, reused: `{ shape: ShapePreset | none, fill: ColorRef, color: ColorRef, size }` (size in reference px, as `widthPx`). Used as `chip` beside `icon` (list items, metric, group) and as `marker` on `numbering` (badge behind the digit). A list or arrangement takes a default; an entry may override it (`items[].chip`), which is how per-item colors are said. Add `icon` to `OverlayShape` and shape blocks (drawn centered in the text rectangle, or before the text).

```yaml
items:
  - { text: "Track usage", icon: "lucide:activity", chip: { shape: roundRect, fill: accent3, color: light1, size: 72 } }  # new chip
numbering: { style: arabic, marker: { shape: rect, fill: accent1, color: light1 } }        # new marker
shapes:
  - { shape: ellipse, x: 0.42, y: 0.4, width: 0.08, height: 0.142, icon: "lucide:clock" }   # new: icon on an overlay
```

- **Cost**: renderer medium (chip drawing exists; sizes and presets are new; icon drop rules must respect a set size); PPTX small (chips are already `ellipse` + glyph `a:custGeom`; another preset is the same code); editor small (chip picker beside the icon picker).
- **Not breaking.** Open item: none (opf#1307 is plumbing; opf#1286 contents record is nearby). Program: FR.

#### F2. Horizontal text alignment on blocks, shape blocks and overlays

- **Closes** G10. Measured: overlay and shape-block text is drawn with `text-anchor="middle"` and written `algn="ctr"` (probe `probe/r1/r1.opf.json` slide `align`); no key changes it.
- **Need**: 30 slides, 13 decks. Value 24.8.
- **What**: `align: start | center | end` (the values `TableCellStyle.align` and `Caption.align` already use) on `ContentPayload` (text, list, metric, quote, shape blocks) and `OverlayShape`. Default unchanged (shapes centered, body start). Per-paragraph alignment is not needed by the dataset except one calendar cell (D08 s-08).

```yaml
shapes:
  - { shape: rect, x: 0.55, y: 0.30, width: 0.40, height: 0.08, style: none, align: start, text: "Rooftop solar" }  # new align
blocks:
  - { metric: { value: "42%", label: "Gross margin" }, align: start }                                            # new align
```

- **Cost**: renderer small (line placement already supports start for body text); PPTX small (`a:pPr algn="l|ctr|r"`, already written for titles: measured `algn="l"`); editor small (alignment buttons).
- **Not breaking.** Open item: none (per-block alignment is listed as deferred in `docs/content-item-design-overrides.md`). Program: FR.

#### F9. Chart labels, chart title, axes and series options

- **Closes** G26 (data labels), G27 (chart title), G28 (axis and series options).
- **Need**: 26 slides, 14 decks. Value 18.9. Full: 4.
- **What** (each a native chart element; DrawingML names in brackets):
  - `title` (`c:title`): a chart heading above the plot instead of the engine's caption under it.
  - `axes.value` / `axes.category`: `{ min, max, labels: bool, line: bool, gridlines: major | minor | none, labelSize }` (`c:scaling/c:min|c:max`, `c:delete`, `c:majorGridlines`, `c:minorGridlines`, `c:txPr`).
  - `smooth` (`c:smooth`), `markers: { size }` (`c:marker/c:size`), `holeSize` (`c:holeSize`), `firstSliceAngle` (`c:firstSliceAng`), `explode: [category]` (`c:explosion`), `gapWidth` (`c:gapWidth`).
  - `dataLabels`: allow `outside-end` on doughnut; `content: [category, value]` with `separator: "\n"` and `sizes: [small, large]` for the two-level label.

```yaml
chart:
  type: doughnut
  title: "Donor support"                                   # new
  holeSize: 0.6                                            # new
  dataLabels: { content: [category, percent], separator: "\n", position: outside-end }  # outside-end on doughnut: new
  axes: { value: { min: 50, max: 100, labels: false, gridlines: minor } }               # new (for bar/line)
```

- **Cost**: renderer medium (several options, each local); PPTX small for all but one: PowerPoint has no outside position for doughnut labels (inferred from DrawingML `c:dLblPos` values allowed per chart type), so those labels need manual layout (`c:dLbl/c:layout/c:manualLayout`) or leader-less text: medium; editor small (`setChartOptions` already edits labels, legend, colors).
- **Not breaking.** Open item: partial (opf#1277 composed plot area and axis scaling in the export; opf#1295 overlay labels into native labels). Program: FR.

#### F7. Metric value color and label position; a progress ring

- **Closes** G05 (metric styling), G31 (full-circle ring with a center value; doughnut center label).
- **Need**: 27 slides, 15 decks. Value 18.3.
- **What**: `metric.color` (ColorRef of the value; default stays the primary), `metric.labelPosition: below | above` (label as the tile's eyebrow), `metric.divider: true` (rule between value and label). `metric.gauge.shape: arc | ring` with `thickness` (fraction of the radius) and `track` (ColorRef): a ring draws a full circle with the value in its middle. Alignment comes from F2; a tile's fill from F1.

```yaml
metric:
  value: 0.84
  format: "0%"
  label: "Program funding"
  color: dark1                     # new
  labelPosition: above             # new
  gauge: { min: 0, max: 1, shape: ring, thickness: 0.18, track: light2 }   # new shape, thickness, track
```

- **Cost**: renderer small (color, label order) and medium (ring layout and center text fit); PPTX small (the half gauge is already two native `blockArc` shapes, measured; a ring is the same preset with other adjust values; the value is a text box); editor small.
- **Not breaking.** Open item: none (FR-07 shipped the half gauge). Program: FR.

#### F3. Display heading size

- **Closes** G06. Measured (probe `r1b`, `r1d`): a title run `fontSize` is honored while the title fits the heading box: one line reaches 110 pt (146.67 px, `sz="11000"` in the PPTX); a two-line title at 72 or 90 pt is drawn at 76 px, three lines at 50 px, four lines at 37 px; on a cover beside a picture 72 pt becomes 76 px on one line. The schema says the heading "keeps its size and fitting rules", so this is the documented behavior, not a renderer bug. Teams who said "ignored" and "capped at the fitted size" were both partly right.
- **Need**: 25 slides, 17 decks. Value 17.4. Full: 3.
- **What**: `design.titleSize: auto | display | <points>` (slide, deck and theme `design`): `display` uses a display role size (about 2x the title role); a number sets it. The heading box grows to hold the requested size on as many lines as the words take; the body composes in the rest; the fit shrinks only when the slide cannot hold it and reports `opf/text-shrunk` (LH-190). Equivalent run-level rule: an explicit run `fontSize` on a title is honored the same way. A theme-level type scale is the long-term home (opf#1422).

```yaml
design: { titleSize: display }                 # new: deck-wide display titles on covers via the cover layout
slides:
  - layout: cover
    title: "Clinical\nResults"
    design: { titleSize: 96 }                  # new: 96 pt on two lines
```

- **Cost**: renderer medium (heading box sizing in composition, interplay with covers and `titlePosition: start`); PPTX small (sizes already written as authored); editor small.
- **Behavior change** of `Slide.title` (description and engine), not a rename. Open item: partial (LH-188 one-message slides grow, opf#1301 display-size caps, opf#1422 theme type). Program: FR + LH.

#### F10. Pictures on the overlay layer; per-side inset for edge bands

- **Closes** G17 (free pictures: overlap a card, break out of a panel, corner stickers), G18 (edge band insets).
- **Need**: 27 slides, 13 decks. Value 16.6.
- **What**: `image` on `OverlayShape` (an `ImagePayload`, with the image options `fit`, `focus`, `recolor`, `opacity` and the overlay's `shape` as mask), placed like any overlay (`x/y/width/height` or `at`), front or back layer. `ImagePlacement.inset` becomes a number (px) or `{ top, bottom, start, end }` (today a boolean that insets every side).

```yaml
shapes:
  - { image: { src: "asset:mascot", alt: "Mascot" }, x: 0.78, y: 0.62, width: 0.2, height: 0.36, layer: front, fit: contain }  # new
blocks:
  - { image: { src: "asset:photo", alt: "Office" }, placement: { edge: start, size: 0.37, inset: { top: 40, bottom: 40 } }, shape: roundRect }  # inset object: new
```

- **Free placement versus arrangements**: recommend free placement for pictures only on the overlay layer, as decoration and illustration (what the dataset needs: 17 of the 18 G17 slides place an illustration, a render, a cutout or a decorative ribbon; only D02 s-01 places a content photo). Content pictures stay composed. Diagrams that look "freely placed" (hub and spoke, rings) should be arrangements (L1), not free placement: they keep text in the flow, reflow and stay editable as one object.
- **Cost**: renderer medium (overlay layer draws pictures with the image block's crop and mask code); PPTX small (a native `p:pic` with `a:prstGeom`, as image blocks are written today); editor medium (insert a picture "on the slide", drag, crop).
- **Breaking**: `inset` boolean to number/object (acceptable). Open item: none ("free position, size, rotation and layering of pictures" has no item). Program: FR.

#### F8. Chart color control: per point, highlight color, contrast opt-out

- **Closes** G23 (per-point colors in one series, highlight color) and the format half of G24 (no opt-out from the 3:1 rule).
- **Need**: 20 slides, 12 decks. Value 12.3. Teams used a stacked-series workaround on 7 slides to get one color per bar; it is still a native chart, but its data is reshaped for looks.
- **What**: `colorBy: series | category` (category = one color per bar or point, as pie already does); `highlight.color` and `highlight.mutedColor`; `colorContrast: adjust | keep` (default `adjust`, `keep` draws the author's colors and keeps the warning). Measured today: `opf/chart-colors-adjusted` darkens `#D9EF00` to `#8F9D00` and `#F5C518` to `#907200` on a white slide, in the preview and the PPTX alike.

```yaml
chart:
  type: column
  colorBy: category                         # new (c:varyColors + c:dPt)
  colors: [accent1, accent1, accent1, accent2]
  highlight: { categories: ["2026"], color: accent2, mutedColor: "#B5A06A" }   # new color keys
  colorContrast: keep                       # new
```

- **Cost**: renderer small; PPTX small (`c:varyColors`, per-point `c:dPt` fills are native and already written for highlight); editor small (`setChartOptions` edits colors and highlight).
- **Not breaking.** Open item: none. Program: FR (and the engine half is E1).

#### F6. Rules under the heading and between blocks

- **Closes** G11. **Need**: 25 slides, 11 decks. Value 12.3. D07 has a short rule under the title on every slide; the catalog cover draws a rule above the title that four other decks do not want.
- **What**: `HeadingRegion.rule: above | below | none` (today a boolean meaning above), the same as `design.titleRule` on a slide or deck; `rule: above | below` on a block (a hairline divider in the gap before or after it; between list rows `listStyle: rows` already does this).

```yaml
design: { titleRule: below }               # new (layout HeadingRegion.rule: below)
blocks:
  - { text: "Submarket trends ..." }
  - { text: "Demand drivers ...", rule: above }   # new
```

- **Cost**: renderer small; PPTX small (a native line shape); editor small. **Breaking**: `rule` boolean to enum (acceptable). Open item: none. Program: FR + LH (cover records without a rule).

#### F5. Typography keys: weight, tracking, caps, line spacing, eyebrow style

- **Closes** G08. **Need**: 22 slides, 11 decks. Value 12.5.
- **What**: on `TextRun` and as block defaults: `weight: 300 | 400 | 500 | 600 | 700 | 800 | 900`, `tracking` (em), `caps: all | small`; on text blocks and overlays: `lineSpacing` (multiple). Eyebrow style: `design.tag: { weight, color, tracking, caps, size }` (today fixed: bold, primary, +0.08 em, 22 px). A theme-level type scale (opf#1422) is where a deck sets these once.

```yaml
tag: [{ text: "Executive summary", weight: 400, color: textSecondary, tracking: 0, caps: all }]   # new weight/tracking/caps
blocks:
  - { text: "Run-in body copy ...", lineSpacing: 1.3 }                                            # new
```

- **Cost**: renderer medium (weights need the font faces: the bundled packs often carry 400 and 700 only, e.g. EB Garamond in D07); PPTX: tracking (`a:rPr spc`), caps (`a:rPr cap`) and line spacing (`a:lnSpc`) are native and small; a weight other than bold has no DrawingML attribute and must be written as a face name ("Inter Light"), medium; editor small.
- **Not breaking.** Open item: partial (LH-189 automatic tracking only; opf#1422 theme type; opf#1283). Program: FR + theme records.

#### F13. Table layout and a table-level style

- **Closes** G41. **Need**: 8 slides, 7 decks. Value 7.7. Full: 2. Line counts show the cost of today's per-cell styling: 204 lines for 20 cells (D12 s-11), 459 lines (D17 s-11).
- **What**: `Table.style: { header: TableCellStyle, body: TableCellStyle, banded: bool }`; `columns[].width` (share); `rowHeight` or `fill: true` (rows stretch to the region); `cellSpacing` (px).

```yaml
table:
  style: { header: { fill: accent1, color: light1, bold: true }, body: { fill: light1, align: center }, banded: true }  # new
  columns: [ { text: "Feature", width: 0.3 }, "Ours", "Standard", "Advantage" ]                                       # width: new
  fill: true                                                                                                           # new
```

- **Cost**: renderer medium; PPTX small (`a:gridCol w`, `a:tr h` are native; a table style could become a real `a:tblStyle`, opf#1294); editor small (`setTableStyle` exists). Not breaking. Program: FR.

#### F11. Composition: cross-axis alignment, spans, stagger, shape size

- **Closes** G43, G44. **Need**: 21 slides, 12 decks. Value 9.4.
- **What**: `composition.align: stretch | start | center | end` (cards as tall as their content, centered in the row); grid `span: { columns, rows }` on a block (bento tiles); `composition.stagger` (offset alternate cells, D12 s-10, D06 s-11); a size hint for a shape block in a flow (`size` as a share of the cell, D12 s-06 hub, D16 s-05 proportional circles).

```yaml
composition: { mode: grid, columns: 3, align: center }   # align: new
blocks:
  - { span: { columns: 2 }, metric: { value: "12,500+", label: "People reached" } }   # new
```

- **Cost**: renderer large (spans and cross-axis sizing change the composition solver and its fit loop); PPTX none (geometry only); editor medium. Not breaking. Open item: partial (opf#1281 six-column grid, decision parked; opf#1402, opf#1412). Program: FR + LH.

#### F14. Corner anchors and an outset for overlays

- **Closes** G14. **Need**: 13 slides, 8 decks. Value 6.7.
- **What**: `OverlayAnchor.edge` adds `top-start | top-end | bottom-start | bottom-end`; `at.outset` (px) grows the anchor box around the block so an overlay card has padding around the block's text.

```yaml
shapes:
  - { shape: ellipse, at: { block: card2, edge: top-start, offset: -20, widthPx: 40, heightPx: 40 }, text: "2" }   # new corner
  - { shape: roundRect, layer: back, at: { block: findings, edge: center, width: 1, height: 1, outset: 24 } }      # new outset
```

- **Cost**: small in all three (anchor math only; PPTX writes positioned shapes). Not breaking. Program: FR. (F1 removes most of the need for the outset.)

#### F16. Quote frame and quote marks

- **Closes** G51. **Need**: 5 slides, 5 decks. Value 5.0.
- **What**: `quote.frame: ShapePreset` (`wedgeRectCallout`), `quote.marks: hanging | none`, alignment from F2.

```yaml
quote: { text: "What did you learn today?", frame: wedgeRectCallout, marks: hanging }   # new frame, marks
align: center
```

- **Cost**: small (renderer, PPTX native preset, editor). Program: FR + LH (a speech-bubble quote record).

#### F15. Radial and path gradients on backgrounds

- **Closes** G22. **Need**: 5 slides, 2 decks. Value 3.2. The back-layer overlay workaround is exact and native (measured in the capability probe); the format change is about one vocabulary.
- **What**: `GradientBackground.gradient.type: linear | radial | rectangle | shape` (the shape fill's `Gradient` already has them). This is opf#1275 (one fill vocabulary), parked by the owner; the dataset gives it 5 slides.
- **Cost**: small (renderer; PPTX `a:gradFill a:path`; editor). Program: FA.

#### F17. Title-less slides

- **Closes** G49 (4 slides, 4 decks). `design.titleVisible: false` keeps a title for navigation, accessibility and the PPTX title placeholder while drawing none. Small everywhere. Program: FA.

#### F12. Bubble chart; scatter labels and reference lines

- **Closes** G29, G30. **Need**: 4 slides, 4 decks. Value 2.3, but 3 of the 4 are positioning maps whose meaning is the bubble size.
- **What**: `type: bubble` with `mapping.size`; on scatter, `dataLabels.content: label` with `mapping.label`, and `referenceLines` with `axis: x | y`.

```yaml
chart: { type: bubble, mapping: { x: Risk, y: Return, size: Market, label: Name }, referenceLines: [ { axis: x, value: 10 }, { axis: y, value: 5 } ] }  # new
```

- **Cost**: renderer medium; PPTX small (`c:bubbleChart` is native; reference lines as extra scatter series); editor small. Program: FR.

#### F18. Pattern scale: not recommended

- G52 (1 slide). DrawingML preset patterns have no scale (inferred), so a scale key could not export natively. Leave it.

---

### B. Layouts and records (LH): arrangements and catalog records, not keys

#### L1. New arrangements: radial (hub and spoke), linked rings, converging bands, hexagon cluster, stairs, path, gantt rows

- **Closes** G32 to G38. **Need**: 23 slides, 12 decks. Value 29.6 (the largest after F1 and F4, because these slides are all close-drawn today).
- Per arrangement: stairs 6 slides / 6 decks (G37), radial 4 / 4 (G32), linked rings 4 / 4 (G33), converging bands 3 / 3 (G34), path 3 / 3 (G38), hexagon cluster 2 / 2 (G35), gantt rows 1 / 1 (G36).
- **What**: new values of `Region.arrangement` (`radial`, `rings`, `converging`, `honeycomb`, `stairs`, `path`), each drawn from a list of 3 to 8 entries; gantt rows as a `timeline` style (`style: gantt`, events with `duration`).

```yaml
layout: radial              # new record using Region.arrangement: radial
title: "Value offer"
items:
  - { text: "Our service" }            # first entry is the hub
  - { text: "Save hours", icon: "lucide:clock" }
  - { text: "Clear pricing", icon: "lucide:tag" }
```

- **Recommendation between the general and the special**: do these as arrangements, not by "free placement of everything". The teams reached all of them with overlays, custom paths and connectors (mostly close-drawn, 136 to 485 lines each); the result looks right but is not a diagram: it does not reflow, its text is not in the reading order, and it cannot be edited as one object. An arrangement keeps the list as the content and the geometry as engine output.
- **Cost**: renderer medium each (geometry plus label placement); PPTX: native shapes and glued connectors as the existing hierarchy and Venn arrangements; PowerPoint has SmartArt layouts for several of them (Basic Radial, Radial Cycle, Converging Radial, Hexagon Cluster, Step Up Process: names from PowerPoint, inferred, to verify), so live SmartArt is possible where the preview matches; editor medium. Start with **stairs, radial and linked rings** (14 slides, 11 decks).
- Open item: none (opf#1310 decides the PPTX strategy for diagrams). Program: LH (records) with SH (geometry).

#### L2. Richer entries in arrangements; timeline styles

- **Closes** G39, G40. **Need**: 14 slides, 8 decks. Value 17.7. Full: 5.
- **What**: arrangement entries keep `description`, `icon`, and take `color` (per node or step) instead of falling back to a list (`opf/arrangement-adapted`); pyramid labels inside bars; chevrons with descriptions under each step, last-step fill, two-row wrap. Timeline: `style: { stems: true, alternate: true, bleed: true }`, event `color` and numbered markers (F4 `marker`), emphasis on `when`.

```yaml
timeline:
  style: { stems: true, alternate: true, bleed: true }        # new
  events:
    - { when: "Q1 2026", what: "Acquisition close", description: "...", color: accent2 }   # color: new
```

- **Cost**: renderer medium; PPTX small to medium (SmartArt data model carries per-node color and text; shapes otherwise); editor small. Open item: partial (opf#1128 inverted pyramid, LH-16, LH-41, LH-121, opf#1304). Program: LH + FR (the Timeline keys).

#### L3. Heading placement and cover records

- **Closes** G42, G50. **Need**: 20 slides, 12 decks. Value 10.6.
- **What**: cover records with a middle-anchored title and no rule, and a 45/55 split (five decks needed the same custom cover record: D04, D10, D11, D13, D17); side-title records whose start column holds body content under the title (opf#1282); `titlePosition` with a share (`{ position: start, size: 0.33 }`) instead of the fixed 2/5; heading over one region only (title above the chart column, picture full height).

```yaml
design: { titlePosition: { position: start, size: 0.33 } }   # object form: new (today "start" = 2/5)
```

- **Cost**: records small; the `titlePosition` share is a small renderer change; PPTX none; editor small. **Breaking**: `titlePosition` string to string-or-object (additive). Open item: partial (opf#1282 side-title records). Program: LH.

---

### C. Engine fidelity (R and X gaps), most valuable first

#### E5. Picture, chart and option defects (each small)

- **Closes** G46, G47, G48, G09. **Need**: 26 slides, 15 decks. Value 18.7. Full: 3.
- G46: team layout ignores `shape: ellipse` with `portrait: top` (D16 s-09); `placement` + `shape: roundRect` is not rounded when bled (D12 s-07); automatic scrim on picture backgrounds that do not need one (D02 s-01, D08 s-01); `contentAlignment: center` not applied to team names (D07 s-09).
- G47: a small chart takes a sibling chart's value axis (D05 s-08, axis to 80 for data peaking at 17); `at.point` fails validation with two sibling charts (D13 s-06); category labels rotate 45 degrees at moderate width (D10 s-08); a quoted literal in a number format prints its quotes (D10 s-08); an engine-added series heading (D07 s-06).
- G48: `bold: false` on a table header ignored (D04 s-09, D12 s-11); `HeadingRegion.rule: true` not drawn (D07 s-02); `maxFontSizePx` also caps metric values and timeline labels (D05 s-04, D13 s-09); trapezoid `adj` capped at 0.5 (D01 s-06); arrowheads into an ellipse hidden or tiny (D03 s-04, D13 s-05, D12 s-06); empty table cells gray (D09 s-07); an invalid custom layout makes `opf validate` exit with internal-error instead of a finding (D14 s-02).
- G09: the first short text of a group is drawn as a caps eyebrow in some groups and as plain text in a sibling (D01 s-07, D03 s-03).
- **Cost**: small each (renderer or validator). Open item: none. Program: engine bugs (issues).

#### E1. Chart color policy and the export color bug

- **Closes** G24 (engine half) and G25 (X). **Need**: 15 slides, 8 decks. Value 6.7, but G25 is a correctness bug (the PPTX differs from the preview).
- **Measured** (probe `probe/r1/r1c.opf.json`): with `colors: ["#D9EF00"]` on a dark gradient background the preview draws `#D9EF00` and `chart2.xml` writes `#8F9D00`; on a dark solid background and on a `variant: dark1` slide both keep `#D9EF00`; on a white slide both draw and write `#8F9D00`. So the export computes the contrast against a light background when the slide background is a gradient. This confirms the D10 team's measurement (D10 s-04 `#D9EF00` vs `#8F9D00`, s-05 `#D7E662` vs `#919B42`).
- **What**: (1) fix the export to use the same background as the preview; (2) measure contrast against the surface the chart sits on (its card or panel), not the slide; (3) honor `colorContrast: keep` (F8).
- **Cost**: small (export), small (renderer), none (editor). Open item: none. Program: engine.

#### E4. Keep the icons in icon cards

- **Closes** G16. **Need**: 3 slides, 3 decks, but 2 of them are the only recreated "not possible" slides (D08 s-10, D17 s-04).
- **What**: when room is short, shrink the chip and glyph (to a floor) or move the icon beside the heading before dropping it (`opf/icon-dropped`); with F1 groups get their card.
- **Cost**: small to medium (renderer composition); PPTX none. Open item: partial (opf#1307). Program: LH (composition).

#### E3. Shape and overlay text sizing

- **Closes** G45. **Need**: 10 slides, 7 decks. Value 8.6.
- **Measured**: overlay text at 11 pt is drawn at 16 px (12 pt) in the preview but written `sz="1100"` in the PPTX (probe `r1`, slide `ov-sizes`); 30 pt and 72 pt are honored (40 px, 96 px). A three-chevron row with run `fontSize: 15` drew 20 px (15 pt) in all three (probe `r1e`), so the team finding "single-word chevron text grows larger" (D05 s-10, D06 s-07) did not reproduce in a plain row; it appears with siblings in different groups.
- **What**: share one text size across sibling shapes of one arrangement or row of groups; make preview and export agree under the floor (draw the authored size and report it, or write the floor); fix the low digit in small circles (D08 s-04).
- **Cost**: medium (renderer fit); PPTX small. Open item: partial (LH-190, LH-191). Program: engine / LH.

#### E2. Big numerals grow to display size

- **Closes** G07. **Need**: 9 slides, 7 decks. Value 3.8.
- Measured contrast: a 108 pt run alone on a slide draws 144 px (probe `r1`, `txt-108`), but the same in a lead region drew a ~75 px cap (D07 s-02), and lone metrics on statement slides draw about 120 to 130 px where the designs have 260 to 330 px (D13 s-10, D14 s-03).
- **What**: LH-101 and LH-188 (in progress) should let a lone metric fill the slide width; honor an explicit run `fontSize` in a lead region.
- **Cost**: small to medium (renderer). Program: LH.

#### X1. Native numbering, chart-bound callouts, native body text

- **Closes** G53, G54, G55. **Need**: 10 slides, 8 decks. Value 3.2 (editability, not looks).
- Agenda arrangement numbers export as text runs (D07 s-02, D08 s-02) while a plain numbered list exports native numbering (D11 s-09, D13 s-02); point-anchored overlays export as free shapes that do not follow a chart edit (D10 s-08, D16 s-06; opf#1295, opf#1113); body text exports one text box per wrapped line by default (D17 s-04: 35 `p:sp`; opf#1292 awaits the owner).
- **Cost**: small to medium each (export). Program: engine (export).

#### E6. Contrast checks see author surfaces

- G04 (5 slides, 4 decks): false warnings for text on back-layer panels (11 on D06 s-09) and no warning for dark text on a teal card (D12 s-09); a metric drawn in the primary on an accent slide whose background is the primary (D06 s-03). With F1 this becomes the normal contrast check; without F1, the validator should treat a back-layer overlay under a block as its background. Small (validator).

---

### D. What the dataset adds to decisions that exclude a feature today

- **Custom-path picture masks** (excluded in `docs/image-treatments.md`): needed by 8 slides in 6 decks (G19: superellipse, ribbon-cut photo, V notch, blobs, diagonal cuts). All 8 still reach close with a preset mask (roundRect, round2SameRect, ellipse), so the exclusion costs a visible difference, not a slide. DrawingML allows `a:custGeom` on a picture's `p:spPr` (inferred), so a native export would be possible; the dataset alone (4% of slides) does not argue for reopening the decision ahead of F1 to F10.
- **Picture effects** (shadow, soft edge, blur; excluded): needed by 6 slides in 5 decks (G20), but 4 of them want a frosted (blurred backdrop) panel over a photo, which DrawingML cannot express as a backdrop effect (inferred); the other two are a soft-faded edge and a reflection. Keep the exclusion.
- **Device frames**: 3 slides, 3 decks (G21). Better as assets or a record (a device frame picture plus a masked screenshot) than as a format key.

---



## What OPF did well on this dataset

From the teams' "what worked well" sections (`recreate/Dxx/notes.md`), checked against the comparison pictures (seen) and the exported PPTX files (measured where marked).

### Native PowerPoint objects, everywhere

- **Every object of all 125 recreated slides was written as a native object** (team field `nativeObjects: all` on 125 of 125). Measured again over the 17 PPTX files: 1,620 `p:sp`, 46 `p:pic` (placeholder photos), 37 native chart parts plus 2 chartex parts (waterfall), 1 live SmartArt, 9 native tables (`a:tbl`), 22 glued connectors (`p:cxnSp`), 80 custom geometries (`a:custGeom`). The only non-placeholder pictures are the fallback images that chartex and SmartArt parts carry for older readers. No slide became a picture of itself; even the hand-drawn slides (pyramid, gantt, bowtie, rings) stay editable shapes.
- Gauges export as native `blockArc` shapes (D01 s-11, D09 s-03, D15 s-02); icons as native vector shapes (D03 s-03, D09 s-11, D14 s-11); gradient backgrounds as `a:gradFill` (D05 s-01, D14 s-01); a radial glow ellipse with alpha as native `a:gradFill` (D14 s-03); pattern backgrounds as `a:pattFill` (D02 s-04).
- A **cycle layout exported as live SmartArt** (data, colors, quick style and drawing parts) (D03 s-06), measured.

### Charts

- Line, line with markers, column, stacked column, bar, pie, doughnut, area, scatter and the waterfall construct were one short block each and native in PPTX (D02 s-05 to s-07, D05 s-08 with three charts, D07 s-05, s-06, s-10, D12 s-07).
- **Chart point anchors** (`at: { block, series, point }`) put a ring or value bubble exactly on a bar or line point and follow the data (D04 s-05, s-09, D05 s-05, D10 s-04, s-08, D13 s-06, D15 s-09); scatter points carried overlay labels and markers (D15 s-07, D16 s-06, D17 s-10).
- `highlight`, `axisTitles`, `legend`, `dataLabels` and `table.highlight` covered the common furniture (D04 s-09 matched chart and table highlight).

### Color, theme and variants

- One deck-level custom color scheme and font pair carried whole decks; `design.variant` per slide flipped dark, light and accent slides with correct text colors (D01, D04, D07, D10, D13). Reordering accents with the `ColorVariant` object recolored agenda badges in one line (D08 s-02).

### Layouts, composition and records

- **Custom layout records** in `catalogs.custom.layouts` reproduced split covers, middle-anchored titles and bento boards in 5 to 10 lines (D04 s-01, D10 s-01, D14 s-02, s-05, D17 s-01), and validated.
- **Nested groups with weights** reproduced the irregular nine-tile business-model canvas without drawing (D03 s-02, close-minor), and bento dashboards with `contentBox` (D05 s-04, D14 s-05).
- `layout: metrics` + `contentBox` + one `emphasis` gave the 3 x 2 financial grid with its one dark tile almost exactly (D04 s-06, close-minor); the four KPI tiles with one dark tile (D08 s-05).
- Agenda and numbered lists: `layout: agenda` with `titlePosition: start` (D02 s-03); `listStyle: rows` + `numbering` with native PowerPoint numbering (D11 s-09, D13 s-02).
- `layout: timeline` alternates events above and below the axis by itself (D04 s-11, D11 s-04).
- `team` layout with framed portraits (D07 s-09, close-minor).

### Pictures

- Edge-bled picture halves in one line with `placement` (D09 s-01, D10 s-04, D13 s-02); preset masks (`roundRect`, `ellipse`, `round2SameRect` arches, `flowChartDelay`) for photo mosaics, native `a:prstGeom` on `p:pic` (D06 s-01 mosaic cover, close-minor); grayscale `recolor` written as native `a:grayscl` (D01 s-02); full-slide picture backgrounds as native slide backgrounds (D07 s-01, D08 s-01, D16 s-01).

### Shapes, overlays and connectors

- **Back-layer overlays anchored with `at`** follow their block wherever composition puts it: card fills, outlined cards and badges straddling an edge (D05 s-05, s-07, D11 s-05, s-08). A team called this "a strong lever: it keeps the content in the flow and only adds paint".
- **Custom paths in a slide-sized `viewBox`** made exact geometry possible for the bowtie funnel, converging bands, growth curve and ribbon fan (D04 s-10, D06 s-04, D09 s-04, D10 s-06), all native `a:custGeom`; these slides are close-drawn by our grading, but they look the same as the originals.
- **Glued connectors** between shapes (D03 s-04, D12 s-06, D13 s-05, D15 s-05), arrowheads and oval ends native.
- Preset shapes cover drawn looks: `arc` with a round-capped stroke for interlocking rings (D17 s-03), `blockArc` (D07 s-07), `wedgeRectCallout` speech bubbles (D08 s-09, D11 s-11), `homePlate` + `chevron` rows (D05 s-10, D06 s-07, D13 s-03), `foldedCorner`, `star5`.
- Overlay text honors run `fontSize` at and above the 12 pt floor (measured: 15 pt drew 20 px, 30 pt 40 px, 72 pt 96 px; probe `r1` and D10 notes).

### Tables

- Styled header and body cells (fill, padding, borders) on a dark slide reproduced D17 s-11 almost exactly (close-minor), native `a:tbl`; a calendar month with per-cell fills, borders and spans (D08 s-08).

### Where the format made a slide easy (line counts, team field `opfLines`)

- Median 52 OPF lines per recreated slide (sum 11,952 for 125 slides). Short ones that read the same: D07 s-01 cover in 15 lines, D07 s-09 team in 23, D07 s-10 waterfall in 20, D08 s-02 agenda in 13, D13 s-02 agenda in 20, D14 s-11 checklist in 10, D15 s-09 chart with metric panel in 26. The long ones are the drawn and per-cell-styled slides (D04 s-10: 485, D17 s-11: 459, D17 s-03: 382).


## The dataset, by kind of slide

Every slide was looked at and described (seen). Counts over 198 slides:

| Kind | Slides | | Feature | Slides |
| --- | ---: | --- | --- | ---: |
| Chart-led | 26 | | Any picture | 95 |
| Metrics / big numbers | 25 | | Picture bleeding off a slide edge | 42 |
| Card grid | 19 | | Any chart (43 slides; 56 charts) | 43 |
| Diagram | 18 | | Radial progress ring | 14 charts |
| Title | 17 | | Table | 7 |
| Picture and text | 16 | | Very large numeral | 31 |
| List | 14 | | Numbered badge | 25 |
| Process | 11 | | Eyebrow label above the title | 18 |
| Timeline / roadmap | 10 | | Elements that overlap | 31 |
| Closing | 9 | | Light / dark / color ground | 98 / 70 / 30 |
| Table, team (6 each) | 12 | | Solid / split / gradient ground | 140 / 29 / 23 |
| Statement, quote (5 each) | 10 | | Median words per slide | 32 |
| Device mockup, agenda (3 each), comparison, pricing, text, logos | 11 | | | |

Diagram types seen: hub and spoke 6, interlocking rings 4, stairs 3, flow 3, 2x2 matrix 3, pyramid 2, hexagons 2, cycle 2, funnel 2, SWOT 1, other 2. Chart types: radial progress 14, column 9, line 9, bar 9, donut 5, scatter 4, pie 3, waterfall 2, area 1.


## The dataset, from PDF structure

Produced by `tools/inventory.py` (PyMuPDF) over the 17 PDFs. Lengths are points on the 960 x 540 pt page.

### Headline facts (measured)

- 17 decks, 198 pages, every page 960 x 540 pt. No form fields, no embedded files, no optional-content layers, no
  annotations other than 14 URI links (in 5 decks), no document outline. Every font is embedded.
- **Text is real text everywhere.** 49,145 visible characters: 33,512 (68%) in TrueType/CID fonts and 15,633 (32%) in
  Type 3 fonts. The Type 3 fonts (26 font programs, in 8 decks; 88-100% of the text of D01, D05, D14, D15, D16) carry a
  ToUnicode map, so their text extracts with position, size and font. MuPDF reports them as `Unnamed-T3` with no color;
  `tools/pdfslide.py` names each Type 3 run by matching its (code, character) pairs against each Type 3 font's
  ToUnicode map (the descriptor gives the real name, e.g. `...-Bold`, and `FontWeight`), and takes its visible color
  from the glyph procedures, which MuPDF draws as 15,656 filled paths under the runs. Those paths are counted as
  glyphs, not drawings. This is what Poppler's "Bad bounding box in Type 3 glyph" was about: the Type 3 FontBBox is
  written upside down (y flipped), harmless for rendering.
- **Outlined text and raster text:** no deck draws a title or paragraph as paths without text. 153 small filled
  free-curve paths lie outside any text box (candidates for outlined glyphs); by their size and placement they are most
  likely icons, chart marks and decorative shapes (inferred, not checked one by one). Text inside pictures (screenshots of products, photos of signs) is
  not text and cannot be counted without OCR (no OCR engine on this machine): **not measured**.
- 28 characters (0.06%) are Type 3 text with no glyph path found under them (inferred: spaces or glyphs with empty
  procedures): ignored.
- **Fonts:** 68 font programs across the decks, 3-6 per deck (list at the end); mostly sans-serif families, with serif
  display faces in a few decks (D07 titles, seen); one icon font drawn as text (a symbol font with ligature names), which
  the metrics treat as icons, not text.
- **Pictures:** 217 placed images (189 at >= 1% of the page); 39 cover >= 90% of the page (full-slide backgrounds or
  full-bleed photos). Median effective resolution 233 ppi at 960 x 540 pt (69 pictures under 150 ppi). 127 are cropped
  by a clip, 72 have their corners cut by a non-rectangular clip (rounded rectangles, circles: measured by rendering,
  see the method note), 68 carry a soft mask, of which 32 have transparent corners (the alpha mask itself shapes the
  picture, e.g. organic outlines in D03).
- **Vector drawings (excluding Type 3 glyphs):** 3,048 paths: 1,025 rectangles (incl. page backgrounds), 406 rounded
  rectangles, 339 circles/ellipses, 845 straight lines, 172 polygons (triangles, arrows, chevrons), 256 free curves
  (icons, arcs of donut/ring charts, blobs). Stroke widths cluster at 0.75 pt (651 strokes), 1.5 pt (209), 2.25 pt (104).
  No dashed strokes. 47 shadings (gradients) in 7 decks. Transparency: many fills and strokes at opacity < 1 (tints over
  pictures, faint grid lines); 17 transparency groups with opacity < 1; no blend mode other than Normal.
- **Clip paths:** 972 unique clips per page, 198 of them curved; most are the writer's per-object bounds (one clip per
  shape box), the curved ones crop pictures and cards.

### What a PDF cannot tell (the study brief asked for these)

From PDF structure alone there is **no** slide master, slide layout or placeholder (a title is just the biggest text
near the top), no autofit or text-box settings (only where the glyphs ended up), no paragraph or list structure (a
bullet is a glyph or a small circle next to text), no animations, transitions, speaker notes, sections, comments or
hidden slides, no SmartArt as an object, no chart as an object (a chart is lines, rectangles, arcs and text; its data
are not recoverable as data), no table as an object (cells are rectangles and text), no grouping of shapes, no shape
names or alt text, no theme (color or font scheme slots: only the colors and fonts used), and no picture crop as a
separate property from the clip. Effects such as shadows or glows would be baked into pictures or shadings; none were
identified as such.

### Method notes and known weaknesses

- Path kinds are classified geometrically: a rounded rectangle is straight axis-aligned edges on its box with curves
  only in the corners (the writer draws each corner as 8 Bezier segments); an ellipse has all segment ends on the
  inscribed ellipse. A pill or a rounded rectangle without straight edges counts as an ellipse or a curve.
- "Corners cut" for a picture is measured by rendering: each image is replaced in a scratch, never-saved copy of the
  document by flat magenta, and the changed pixels are its visible region (this sees every clip, whatever the
  content-stream structure). A picture whose corner is covered by other content also counts as cut.
- Blocks and lines are MuPDF's, re-split where the font size changes by more than 10% (MuPDF merged a callout with
  the numeral beside it, e.g. D14 s-05).
- "Outlined glyph candidates" is a heuristic; it over-counts icons.

### Tables


#### Structure

| deck | slides | page | font_programs | type3_fonts | chars | pct_type3 | outlined_cand | spans | blocks | lines | words |
|---|---|---|---|---|---|---|---|---|---|---|---|
| D01 | 12 | 960x540 | 4 | 3 | 2491 | 88.6 | 12 | 387 | 126 | 166 | 409 |
| D02 | 11 | 960x540 | 3 | 1 | 3716 | 38.1 | 3 | 368 | 105 | 185 | 522 |
| D03 | 11 | 960x540 | 3 | 0 | 3511 | 0.0 | 23 | 209 | 119 | 205 | 461 |
| D04 | 12 | 960x540 | 4 | 0 | 3491 | 0.0 | 0 | 263 | 193 | 233 | 549 |
| D05 | 10 | 960x540 | 6 | 6 | 3498 | 100.0 | 0 | 586 | 135 | 193 | 554 |
| D06 | 15 | 960x540 | 3 | 0 | 3755 | 0.0 | 26 | 224 | 126 | 205 | 543 |
| D07 | 12 | 960x540 | 4 | 0 | 2852 | 0.0 | 15 | 197 | 151 | 185 | 404 |
| D08 | 10 | 960x540 | 6 | 0 | 1378 | 0.0 | 7 | 129 | 108 | 126 | 247 |
| D09 | 11 | 960x540 | 3 | 0 | 2259 | 0.0 | 8 | 149 | 101 | 149 | 341 |
| D10 | 12 | 960x540 | 4 | 2 | 2678 | 44.9 | 4 | 318 | 138 | 192 | 398 |
| D11 | 12 | 960x540 | 3 | 1 | 3335 | 12.2 | 10 | 246 | 115 | 166 | 530 |
| D12 | 14 | 960x540 | 4 | 1 | 4001 | 0.1 | 13 | 234 | 134 | 229 | 571 |
| D13 | 11 | 960x540 | 3 | 0 | 1616 | 0.0 | 5 | 113 | 106 | 113 | 278 |
| D14 | 12 | 960x540 | 5 | 5 | 2435 | 100.0 | 5 | 451 | 135 | 173 | 406 |
| D15 | 10 | 960x540 | 4 | 4 | 1928 | 91.0 | 9 | 356 | 90 | 115 | 357 |
| D16 | 11 | 960x540 | 4 | 3 | 2778 | 97.6 | 3 | 422 | 125 | 156 | 421 |
| D17 | 12 | 960x540 | 5 | 0 | 3423 | 0.0 | 10 | 192 | 141 | 180 | 542 |
| **all** | 198 | 960x540 | 68 | 26 | 49145 | 31.8 | 153 | 4844 | 2148 | 2971 | 7533 |

#### Pictures

| deck | images | img_ge1pct | img_cropped | img_curved | img_smask | img_smask_shaped | img_ppi_med |
|---|---|---|---|---|---|---|---|
| D01 | 13 | 12 | 1 | 2 | 4 | 3 | 310.0 |
| D02 | 8 | 8 | 3 | 4 | 2 | 1 | 160.0 |
| D03 | 4 | 4 | 4 | 0 | 1 | 1 | 396.0 |
| D04 | 14 | 6 | 12 | 10 | 9 | 0 | 300.0 |
| D05 | 22 | 17 | 18 | 9 | 1 | 1 | 72.0 |
| D06 | 14 | 14 | 8 | 7 | 10 | 9 | 314.0 |
| D07 | 11 | 10 | 7 | 2 | 1 | 1 | 237.0 |
| D08 | 10 | 10 | 5 | 4 | 3 | 3 | 253.0 |
| D09 | 9 | 9 | 6 | 0 | 4 | 0 | 204.0 |
| D10 | 13 | 13 | 8 | 1 | 4 | 0 | 136.0 |
| D11 | 6 | 6 | 2 | 0 | 4 | 4 | 267.0 |
| D12 | 17 | 17 | 6 | 7 | 12 | 1 | 288.0 |
| D13 | 15 | 15 | 13 | 6 | 1 | 0 | 305.0 |
| D14 | 12 | 12 | 6 | 1 | 4 | 0 | 211.0 |
| D15 | 10 | 10 | 6 | 4 | 2 | 2 | 244.0 |
| D16 | 29 | 29 | 22 | 15 | 0 | 0 | 72.0 |
| D17 | 10 | 9 | 0 | 0 | 6 | 6 | 316.0 |
| **all** | 217 | 201 | 127 | 72 | 68 | 32 | med 253 (72-396) |

#### Vector drawings

| deck | paths | rect | roundrect | ellipse | line | polygon | curve | stroked | dashed | translucent | shadings | groups | blend_non_normal | clips | clips_curved |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| D01 | 177 | 40 | 29 | 19 | 62 | 4 | 23 | 79 | 0 | 70 | 0 | 8 | 0 | 59 | 6 |
| D02 | 93 | 32 | 19 | 14 | 17 | 5 | 6 | 25 | 0 | 21 | 0 | 2 | 0 | 39 | 13 |
| D03 | 165 | 51 | 11 | 30 | 18 | 14 | 41 | 44 | 0 | 18 | 0 | 14 | 0 | 92 | 23 |
| D04 | 364 | 123 | 53 | 26 | 124 | 38 | 0 | 174 | 0 | 185 | 0 | 58 | 0 | 114 | 24 |
| D05 | 125 | 25 | 23 | 25 | 44 | 8 | 0 | 64 | 0 | 39 | 17 | 24 | 0 | 31 | 10 |
| D06 | 216 | 89 | 32 | 30 | 11 | 24 | 30 | 44 | 0 | 24 | 0 | 8 | 0 | 79 | 26 |
| D07 | 213 | 64 | 35 | 19 | 61 | 5 | 29 | 80 | 0 | 70 | 1 | 1 | 0 | 55 | 6 |
| D08 | 136 | 94 | 23 | 3 | 4 | 0 | 12 | 58 | 0 | 5 | 0 | 3 | 0 | 37 | 14 |
| D09 | 131 | 60 | 8 | 24 | 6 | 16 | 17 | 25 | 0 | 12 | 0 | 25 | 0 | 61 | 9 |
| D10 | 193 | 58 | 48 | 18 | 39 | 19 | 11 | 65 | 0 | 43 | 5 | 27 | 0 | 47 | 5 |
| D11 | 128 | 77 | 0 | 21 | 12 | 6 | 12 | 41 | 0 | 11 | 0 | 4 | 0 | 39 | 0 |
| D12 | 224 | 59 | 51 | 8 | 88 | 4 | 14 | 96 | 0 | 87 | 0 | 8 | 0 | 86 | 23 |
| D13 | 128 | 48 | 9 | 14 | 32 | 14 | 11 | 60 | 0 | 25 | 2 | 1 | 0 | 41 | 8 |
| D14 | 207 | 78 | 11 | 17 | 88 | 4 | 9 | 101 | 0 | 94 | 0 | 4 | 0 | 56 | 1 |
| D15 | 172 | 28 | 17 | 26 | 80 | 9 | 12 | 98 | 0 | 77 | 2 | 2 | 0 | 44 | 13 |
| D16 | 150 | 46 | 16 | 20 | 63 | 0 | 5 | 74 | 0 | 68 | 20 | 32 | 0 | 30 | 5 |
| D17 | 226 | 57 | 21 | 25 | 97 | 2 | 24 | 122 | 0 | 119 | 0 | 6 | 0 | 62 | 12 |
| **all** | 3048 | 1029 | 406 | 339 | 846 | 172 | 256 | 1250 | 0 | 968 | 47 | 227 | 0 | 972 | 198 |

#### Links, annotations and other objects

| deck | links | annots | fields | embedded_files | layers |
|---|---|---|---|---|---|
| D01 | 0 | 0 | 0 | 0 | 0 |
| D02 | 4 | 0 | 0 | 0 | 0 |
| D03 | 0 | 0 | 0 | 0 | 0 |
| D04 | 0 | 0 | 0 | 0 | 0 |
| D05 | 0 | 0 | 0 | 0 | 0 |
| D06 | 2 | 0 | 0 | 0 | 0 |
| D07 | 0 | 0 | 0 | 0 | 0 |
| D08 | 0 | 0 | 0 | 0 | 0 |
| D09 | 3 | 0 | 0 | 0 | 0 |
| D10 | 0 | 0 | 0 | 0 | 0 |
| D11 | 0 | 0 | 0 | 0 | 0 |
| D12 | 3 | 0 | 0 | 0 | 0 |
| D13 | 0 | 0 | 0 | 0 | 0 |
| D14 | 0 | 0 | 0 | 0 | 0 |
| D15 | 0 | 0 | 0 | 0 | 0 |
| D16 | 2 | 0 | 0 | 0 | 0 |
| D17 | 0 | 0 | 0 | 0 | 0 |
| **all** | 14 | 0 | 0 | 0 | 0 |

#### Font programs (name | type | embedded: number of decks)

- Inter28pt-Medium|Type0|emb: 4
- Inter28pt-Regular|Type0|emb: 3
- Inter28pt-SemiBold|Type0|emb: 2
- Lato-Regular|Type0|emb: 2
- NunitoSans10pt-Bold|Type0|emb: 2
- Quicksand-Bold|Type0|emb: 2
- Sentient-Bold|Type3|emb: 2
- Sentient-Medium|Type3|emb: 2
- CabinetGrotesk-Black|Type3|emb: 1
- CabinetGrotesk-Bold|Type3|emb: 1
- CabinetGrotesk-Regular|Type3|emb: 1
- ClashGrotesk-Semibold|Type3|emb: 1
- DMSans-Regular|Type0|emb: 1
- EBGaramond-SemiBold|Type0|emb: 1
- Epilogue-Bold|Type0|emb: 1
- Epilogue-Regular|Type0|emb: 1
- Epilogue-SemiBold|Type0|emb: 1
- Fraunces72pt-SemiBold|Type0|emb: 1
- FunnelDisplay-Medium|Type0|emb: 1
- FunnelDisplay-Medium|Type3|emb: 1
- GoogleSansFlex120pt-Medium|Type0|emb: 1
- GoogleSansFlex120pt-Regular|Type0|emb: 1
- GothamBold|Type0|emb: 1
- GothamMedium|Type0|emb: 1
- IBMPlexSans-Medium|Type0|emb: 1
- IBMPlexSans-Regular|Type0|emb: 1
- IBMPlexSans-SemiBold|Type0|emb: 1
- Inter28pt-Bold|Type0|emb: 1
- LTSuperior-Bold|Type3|emb: 1
- LTSuperior-Medium|Type3|emb: 1
- LTSuperior-Regular|Type3|emb: 1
- LTSuperior-SemiBold|Type3|emb: 1
- LTSuperiorMono-Bold|Type3|emb: 1
- LTSuperiorMono-Medium|Type3|emb: 1
- Lekton-Regular|Type0|emb: 1
- Literata-Medium|Type3|emb: 1
- MaterialSymbolsOutlined-Regular|Type3|emb: 1
- MonaSans-Bold|Type0|emb: 1
- NotoSansCJKjp-Regular|Type3|emb: 1
- NotoSerif-Bold|Type0|emb: 1
- NotoSerif-Medium|Type0|emb: 1
- NotoSerif-SemiBold|Type0|emb: 1
- NunitoSans10pt-Medium|Type0|emb: 1
- Poppins-Bold|Type0|emb: 1
- Poppins-Regular|Type0|emb: 1
- RadioCanadaBig-Bold|Type0|emb: 1
- RadioCanadaBig-Regular|Type0|emb: 1
- RadioCanadaBig-SemiBold|Type0|emb: 1
- Roboto-Bold|Type0|emb: 1
- Satoshi-Bold|Type3|emb: 1
- Satoshi-Medium|Type3|emb: 1
- Satoshi-Regular|Type3|emb: 1
- Sentient-Regular|Type3|emb: 1
- SourceSansPro-Regular|Type0|emb: 1
- Switzer-Bold|Type3|emb: 1
- Switzer-Medium|Type3|emb: 1
- Switzer-Regular|Type3|emb: 1
- Switzer-Semibold|Type3|emb: 1



## Disputed claims, settled with probes

| Claim | Probe | Result |
| --- | --- | --- |
| A run `fontSize` on a title is ignored (D13, D14, D15, D16) vs capped at the fitted size (D04, D10) vs honored at 72 pt (capability map) | `r1.opf.json` slides `t-110`, `t-40`, `t-20`, `cover-110`; `r1b.opf.json`; `r1d.opf.json`; sizes read from the SVG `font-size` | Honored on one line (110 pt drew 146.67 px; 40 pt 53.33 px; 20 pt 26.67 px; cover with 110 pt 146.67 px; PPTX `sz="11000"`). Shrunk to the heading box when the title needs more lines or width: "Quarterly Results Review" at 110 pt drew 108.64 px on one line; a 72 pt title on two lines 76.44 px; 90 pt two lines 75.55 px; 60 pt three lines 50.36 px; 72 pt four lines 37.33 px; cover beside a picture 72 pt drew 76.44 px. The schema says the heading "keeps its size and fitting rules", so this is the documented fit, F (no key for a display title), not R. Both teams were partly right. |
| Overlay text ignores `fontSize` (claim withdrawn by one team) | `r1` slide `ov-sizes` | Honored at and above 12 pt (72 pt drew 96 px, 30 pt 40 px). 11 pt drew 16 px (the 12 pt floor) in the preview but was written `sz="1100"` in the PPTX: preview and export disagree under the floor (G45). |
| (a) Per-card fill is not settable | `r1-fill.opf.json`: `fill` on a group and on a text block | Refused: `opf/shape-option-unsupported-payload` "fill is only valid on a shape block; a group cannot carry them" and "...; this payload is 'text'". Confirmed (G01). |
| (b) Shape and overlay text is always centered | `r1` slide `align`: a shape block and an overlay with short text | SVG `text-anchor="middle"` for both; PPTX `algn="ctr"` on both shapes (the title alone is `algn="l"`). No key exists on `OverlayShape` or `ContentPayload`. Confirmed (G10). |
| (c) Chart colors are changed by a contrast rule; the PPTX writes different colors than the preview | `r1` slide `chart-colors` (white slide); `r1c.opf.json` (dark variant, dark gradient, dark solid); colors read from SVG fills and `ppt/charts/chartN.xml` | White slide: `#D9EF00` and `#F5C518` drawn and written as `#8F9D00` and `#907200` (finding `opf/chart-colors-adjusted`, warning, "drawn lighter or darker to reach 3:1"); pie `#FFD600`/`#FF9F1C`/`#2EC4B6` written `#AF9300`/`#AD6800`/`#27A599`. Dark variant and dark solid: preview and PPTX keep `#D9EF00`. **Dark gradient: preview keeps `#D9EF00`, PPTX writes `#8F9D00`.** So the rule is real and has no opt-out (R, G24), and the export uses the wrong background when the slide background is a gradient (X, G25), confirming D10's measurement. |
| Single-word chevron text grows larger than its siblings although runs set 15 pt (D05, D06) | `r1e.opf.json`: three chevron shape blocks in a row | Not reproduced in a plain row: all three drew 20 px (15 pt). The teams' cases had chevrons in separate groups; kept as R (G45) on their evidence. |







## Not done, and what to know

- **Import was not measured.** The dataset has no `.pptx`. If the same decks are exported as PowerPoint files, the inventory from XML (masters, layouts, placeholders, animations, notes) and the importer measurement can run as planned.
- **No slide was opened in PowerPoint, Keynote or LibreOffice.** Export claims come from the `.pptx` XML: native object or picture, colors, alignment. How the files look in PowerPoint is not verified.
- **73 of 198 grades are predictions,** not recreations (inferred).
- **The ranking value is a rough proxy.** It weights every gap on a slide equally. The slide counts per recommendation are counted, not estimated.
- **Editor costs are inferred** from the editor's README and `docs/shapes.md`; the editor was not exercised.
- **Three DrawingML points are inferred, not checked:** outside labels on a doughnut, pattern scale, custom-path masks on pictures.
- **Text inside pictures was not read** (no OCR engine here).
- **Fonts:** the recreations use the closest families the published renderer draws; this does not count against a grade. One family the dataset uses often (a common grotesque sans) is not in OPF's font table, and a deck that names an unavailable family stops the export with `render/font-unavailable`.
- **Ownership question, open:** the decks look like a third party's templates. Until you say they are yours to show, this page shows only OPF recreations and describes the originals by deck and slide number. The side-by-side pictures stay in the work folder and in the PDF sent to you directly.
- Nothing was changed in the repository; no issue or pull request was filed.

Work folder: `~/opf-work/opf-decks-study/` (`recreate/Dxx/` decks, renders, comparisons and grades; `out/report1/` data; `out/metrics/` inventory; `probe/r1/` probes; `tools/` scripts; `report/` this report's Markdown source).
