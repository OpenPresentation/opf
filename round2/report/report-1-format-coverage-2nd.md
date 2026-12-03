# Can OPF 0.37.1 recreate these decks? (second edition)

Report 1 of 2 · format coverage and recommendations · second edition, 2026-12-03 · OPF 0.37.1 as published on npm · 200 decks (round 1's 17 plus 183 new)

Marks, as in round 1: **(measured)** counted by a script from the study's files; **(seen)** a person or reviewer looked at the picture or the file; **(inferred)** reasoned, not tested. Where two files disagree, the later and measured one wins, and the text says so.

## The answer

**OPF 0.37.1 reaches the design idea of almost every slide in the 200 decks, the exact slide of very few, and the format's own construct on about two slides in three.** Hardly anything is impossible: 0 of the 99 recreated slides and 2 of 2,458 predicted slides cannot be drawn at all (measured). But 39% of the recreated slides reached their look only by drawing: free shapes at hand-set coordinates, where the format has no chart, diagram, gauge or title that says it (seen).

| Round 2 | n | exact | close-minor | close-visible | close-drawn | not possible | Basis |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Recreated by hand, graded, calibrated | 99 | 2 (2%) | 15 (15%) | 43 (43%) | 39 (39%) | 0 (0%) | (seen) grades from side-by-side pictures; counts (measured) |
| All slides, estimated as if recreated | 2,557 | 45 (2%) | 428 (17%) | 1,210 (47%) | 874 (34%) | 0 (0%) | (inferred) predictions corrected by the sample; rough, see below |
| All slides not recreated, as predicted by reviewers | 2,458 | 216 (9%) | 1,020 (41%) | 933 (38%) | 287 (12%) | 2 (0%) | (inferred) predictions; too optimistic |

- **A viewer would accept it as the same slide** (exact plus close-minor): 17% of the recreated slides (measured); about 18% of the whole dataset (inferred estimate). Round 1 said 23% recreated, 27% of all 198 (measured, inferred).
- **The format holds the slide as a construct it understands** (everything but close-drawn and not possible): 61% recreated (measured), about 66% estimated (inferred). Round 1 said 82% and 84%.
- **The estimate is rough.** It spreads each predicted grade by the prediction-against-recreation table of the 99-slide sample. The sample is stratified, not proportional: charts are 18% of it and 12% of the corpus, timelines 8% against 5% (measured), so hard kinds weigh more than they should (inferred).
- **What works** (seen; shares of all round 2 slides, mostly predicted, inferred): section dividers (95% exact or close-minor), team (90%), agenda (88%), logos (85%), picture and text (81%), closing slides (81%), galleries and device mockups (77%), covers and statements (74%). These are records, pictures and text in composed layouts.
- **What does not**: diagrams (50% close-drawn; 4 of 6 recreated), timelines (7 of 8 recreated close-drawn), metrics with rings and big numerals (7 of 10 recreated close-drawn), processes (3 of 3 recreated close-drawn). Charts are reachable but rarely clean (12 of 18 recreated close-visible: author colors darkened, no axis range, no outside labels) (measured counts, seen causes).
- **Is the format flexible enough?** Flexible enough to draw almost anything; not expressive enough to say it. 91% of round 2 slides need at least one gap, and 95% of the 5,647 gap needs are format gaps (cause F), not renderer or export defects (measured from `slides-final.json`). Every recreated slide hit at least one F gap (measured).
- **The PowerPoint export is the strong part, now checked in PowerPoint.** Every object on all 99 recreated slides opened as a native PowerPoint object (1,693 objects); nothing became a picture (measured). The weak part is the PowerPoint round trip: the importer loses deck variants, chart colors and custom geometry (measured, seen).
- **The top changes**, ranked by lift over both rounds (estimated slides moving up a grade, weighted by how far; method in `out2/rec/format-engine.md` section 2): **F4** markers and icon chips (775 slides, 191 decks), **F5** typography keys and the eyebrow style (369 slides; 73 recreated slides show it), **F1** a surface on any block, group or region (616 slides, 174 decks), **F11** block anchor and cross-axis alignment (207 slides; 50 recreated), then **E3** shape and overlay text fit, an engine change with no new key. The fifth format change is **F19**, heading placement (per-side margins, heading gap) (measured reach, inferred ranking).

## What was studied, and how

| Step | What was done | Basis | Brief |
| --- | --- | --- | --- |
| Dataset | 200 decks as PDF, 2,833 pages, all 960 × 540 pt. Round 1's 17 decks (198 slides) plus 183 new decks. Repeated closing slides of one kind were excluded (79 listed, 78 of them in round 2), leaving 2,557 round 2 slides; both rounds hold 2,755 | (measured) `census.json`, `excluded.json` | |
| Pictures and PDF structure | Every page drawn at 1280 × 720 and read with PyMuPDF: paths, pictures, clips, masks, gradients, fonts | (measured) `out2/features.md` | METRICS |
| Classification | 14 reviewers, one shard each, described every round 2 slide (kind, pictures, charts, diagram), tagged catalog gaps G01 to G55, wrote new gaps as free text and predicted a grade | (seen) | CLASSIFY |
| Consolidation | One reviewer merged 274 free-text phrases into 36 new gaps (N01 to N36), wrote ten grading rules and regraded 69 slides; a random check of 70 slides agreed with the shard on 66 (94%) | (seen), counts (measured) | CONSOLIDATE |
| Hand recreation | A stratified sample of 99 slides from 80 decks (seed 20261203; every kind, 40 catalog gaps with 2 to 17 slides each) authored in OPF 0.37.1 by ten authoring groups with the author skills; own words and neutral placeholder pictures | (seen), counts (measured) | RECREATE2 |
| Independent review | Ten reviewers who did not author graded each side-by-side picture on round 1's five grades and named the single change that would lift it | (seen) | GRADE |
| Calibration | One reviewer applied round 1's close-drawn rule across all 99: 9 grades changed | (seen) | CALIBRATE |
| PowerPoint | PowerPoint 16.0 on Windows through the repository's native-testing driver (read-only, no window, no edit cases): run 1, 44 files and 304 slides (proof decks, probes, round 1's 17 recreation decks); run 2, the 80 round 2 recreation decks (99 slides). Each PowerPoint copy imported back with `opf convert` | (measured), (seen) | NATIVE, NATIVE2 |
| Recommendations | Round 1's list re-ranked over both rounds and widened with the N gaps and recreation findings | (measured), (inferred) | RECOMMEND |

The decks are PDF files, as in round 1. **What that rules out**: no DrawingML inventory of the originals (no masters, layouts, placeholders, SmartArt, chart data, tables as objects, animations, notes, theme slots) and no measurement of OPF's PowerPoint importer on the originals. **What replaced it**: exact page pictures (PDF carries its fonts), a geometric inventory of the drawing (`out2/features.md`), reviewers' structure descriptions, and an importer measurement on OPF's own exports after PowerPoint opened and saved them (section 6).

Rules kept: recreations reproduce structure and look, not content; no picture of an original appears here; slides are named by id only (`E042 s-07`, round 1 `D03 s-02`). Cause letters: **F** the format cannot say it, **R** the renderer draws it wrong, **X** the PowerPoint export writes it differently, **I** the importer loses it.

## How much can be recreated

### All grade sets

| Set | n | exact | close-minor | close-visible | close-drawn | not possible | Basis |
|---|---:|---:|---:|---:|---:|---:|---|
| Round 1 recreated, OPF 0.37.0 | 125 | 0 (0%) | 29 (23%) | 74 (59%) | 20 (16%) | 2 (2%) | (seen) |
| Round 1 all 198 | 198 | 1 (1%) | 53 (27%) | 113 (57%) | 28 (14%) | 3 (2%) | (seen) + (inferred) |
| Round 2 recreated, reviewers' grades | 99 | 3 (3%) | 21 (21%) | 43 (43%) | 32 (32%) | 0 (0%) | (seen) |
| **Round 2 recreated, calibrated** | 99 | 2 (2%) | 15 (15%) | 43 (43%) | 39 (39%) | 0 (0%) | (seen) |
| Round 2 recreated, if the format-native route were kept | 99 | 2 (2%) | 15 (15%) | 51 (52%) | 31 (31%) | 0 (0%) | (seen) route grades |
| Round 2 predicted (not recreated) | 2,458 | 216 (9%) | 1,020 (41%) | 933 (38%) | 287 (12%) | 2 (0%) | (inferred) |
| **Round 2 all, estimated as if recreated** | 2,557 | 45 (2%) | 428 (17%) | 1,210 (47%) | 874 (34%) | 0 (0%) | (inferred) |
| Both rounds, recreated plus predicted | 2,755 | 219 (8%) | 1,088 (39%) | 1,089 (40%) | 354 (13%) | 5 (0%) | (measured) counts of mixed grades |

Sources: `out2/agg/final.md` (sets), `recreate2/calibration.md` (reviewers' grades, route grades). The "both rounds" row mixes measured and predicted grades and carries the predictions' optimism; quote the estimate instead.

How the 99 were authored (author's field, measured): intended 29, mixed 47, drawn 23; median 134 OPF lines per slide (round 1: 52), largest 2,992 (E117 s-10). Every drawn slide is close-drawn (measured).

### By slide kind (round 2)

"All" mixes the 99 recreated grades with 2,458 predictions, so its shares are too optimistic by the amounts in the next table (inferred). "Recreated" counts are measured grades of a small sample.

| Kind | All n | exact + minor | visible | drawn or not possible | Recreated n | exact + minor | visible | drawn |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| chart | 300 | 32% | 51% | 18% | 18 | 1 | 12 | 5 |
| list | 222 | 50% | 34% | 16% | 5 | 0 | 4 | 1 |
| metrics | 211 | 9% | 60% | 32% | 10 | 0 | 3 | 7 |
| picture-text | 193 | 81% | 15% | 4% | 4 | 1 | 2 | 1 |
| cards | 184 | 31% | 66% | 3% | 4 | 1 | 1 | 2 |
| title | 183 | 74% | 23% | 3% | 9 | 4 | 1 | 4 |
| diagram | 181 | 1% | 49% | 50% | 6 | 0 | 2 | 4 |
| timeline | 125 | 2% | 86% | 13% | 8 | 0 | 1 | 7 |
| closing | 119 | 81% | 16% | 3% | 3 | 0 | 2 | 1 |
| statement | 112 | 74% | 18% | 8% | 2 | 1 | 0 | 1 |
| process | 91 | 15% | 59% | 25% | 3 | 0 | 0 | 3 |
| agenda | 89 | 88% | 12% | 0% | 2 | 0 | 2 | 0 |
| section | 86 | 95% | 5% | 0% | 2 | 2 | 0 | 0 |
| team | 82 | 90% | 9% | 1% | 4 | 2 | 2 | 0 |
| quote | 78 | 59% | 33% | 8% | 4 | 0 | 3 | 1 |
| table | 74 | 64% | 36% | 0% | 2 | 1 | 1 | 0 |
| gallery | 66 | 77% | 21% | 2% | 2 | 1 | 1 | 0 |
| device-mockup | 60 | 77% | 22% | 2% | 3 | 1 | 1 | 1 |
| logos | 40 | 85% | 15% | 0% | 2 | 1 | 1 | 0 |
| comparison | 30 | 33% | 60% | 7% | 2 | 0 | 2 | 0 |
| pricing | 16 | 19% | 75% | 6% | 2 | 0 | 1 | 1 |
| text, map, embed | 15 | 73% | 20% | 7% | 2 | 1 | 1 | 0 |

(measured from `out2/agg/slides-final.json`.) The pattern is round 1's, sharper: what OPF has a record for (section, team, agenda, logos, picture beside text) is clean; what needs a construct OPF lacks (ring, gantt, hub, nested circles, pictogram, text on an arc) is drawn.

### Prediction against recreation

Rows: the reviewer's prediction for the 99 sampled slides; columns: the calibrated recreated grade (measured).

| predicted ↓ / recreated → | exact | close-minor | close-visible | close-drawn | not possible |
|---|---:|---:|---:|---:|---:|
| exact | 2 | 3 | 4 | 1 | 0 |
| close-minor | 0 | 8 | 20 | 5 | 0 |
| close-visible | 0 | 4 | 17 | 16 | 0 |
| close-drawn | 0 | 0 | 2 | 15 | 0 |
| not possible | 0 | 0 | 0 | 2 | 0 |

- Same grade on 42 of 99, within one grade on 89; the prediction was better than the recreation on 49 and worse on 8 (measured). On these 99 slides, 43% were predicted exact or close-minor; 17% were recreated so (measured).
- Why predictions are optimistic (seen, from the reviews): a prediction sees the gaps a description names; a recreation also meets engine fit (E3: 19 recreated slides, predicted on none of them), the heading set 13 to 30 px lower than the design (25 slides), eyebrow style (G08: reviewed on 55 slides, predicted on 9), block anchoring (G43: 34 against 7) and the many hand-set shapes a missing construct costs.
- The two slides predicted not possible were drawn: a pictogram of 120 glyphs and labels set along rings (E040 s-16, E117 s-10), both close-drawn (seen).

### What the calibration changed

Round 1's rule, applied as one rule to all 99: a slide whose core element (the chart, diagram, arrangement, metric, the title of a cover, section or statement, the quote of a quote slide) is overlays, free paths or a text block outside the format's construct is close-drawn, whatever the picture (seen; `recreate2/calibration.md`).

- 9 grades changed: 8 down to close-drawn, 1 up (E074 s-13, a native table whose glyphs are secondary, close-drawn to close-visible) (measured).
- Five of the eight downgrades are covers, statements or a closing slide whose title had to be a text block because the slide title stops far short of display size (G06): E027 s-01, E126 s-25, E139 s-01, E147 s-01, E187 s-07. One is a lone score set as a text block (E185 s-05), one a concentric diagram (E043 s-08), one a large pasted icon (E016 s-12) (seen).
- On the picture alone these eight were exact once, close-minor six times and close-visible once (seen). So the calibration moves the share a viewer would accept from 24% to 17%; it measures the format, not the picture.
- Reviewers also graded the format-native route on eight slides: all eight would be close-visible (seen), which gives the "route" row above.

### What the classification rules changed

Fourteen reviewers applied the grades slightly differently. Ten rules settled it (`out2/agg/grading-rules.md`): a gap that changes no picture (a hidden title, a corner glow drawn as a back overlay, export-only gaps, decoration repeated on every slide) does not lower a grade; a device frame and a different list marker alone are close-minor; a display title under two thirds of its size is close-visible; not possible only when no key and no overlay can draw an essential part. 69 slides moved; not possible fell from 16 to 4 predicted slides, two of which were later recreated as close-drawn (measured).

## Eight recreations, one per kind of result

OPF 0.37.1 renders of hand recreations (own words, placeholder pictures). The originals are described by structure only. The comparison pictures stay private; their paths are given.

### Exact: E108 s-41 (section divider)

- **Original**: a centered stack on a solid accent ground, a small tracked eyebrow over a large title, in the middle of the slide (seen).
- **OPF**: the same picture; title within 1% of its place, eyebrow tracking a little wider and 6 px higher, visible only side by side (seen). 19 lines; all objects native, the title in the title placeholder (measured).
- **Could not**: use the catalog section layout, which is start-aligned, bottom-anchored and draws a rule; a custom layout record was needed (G50, recommendation L3 `section-centered`).
- Picture: `recreate2/E108/compare/s-41.png`.

### Close, minor: E089 s-05 (chart)

- **Original**: a doughnut with outside two-level labels (small name over a large value) beside a column of three stacked figures divided by hairlines; the title sits over the chart column only (seen).
- **OPF**: a native doughnut with per-slice colors; the outside labels are three overlay text boxes anchored to the chart points; the figures are two-run text blocks, the hairlines overlays at measured heights; 226 lines (seen, measured).
- **Could not**: outside two-level doughnut labels (G26), a label above the value (G05), a rule between blocks (G11), a sentence-case eyebrow (G08). In PowerPoint the labels are free text boxes, not chart labels (G54) (measured). With F9 and F5 the reviewer expects exact (seen).
- Picture: `recreate2/E089/compare/s-05.png`.

### Close, visible: E013 s-08 (chart)

- **Original**: horizontal bars, each its own muted color, with the value in an outlined circle badge at the bar end, light gridlines through each bar (seen).
- **OPF**: one color per bar only through four stacked series with one value per row (G23); the pale colors darkened to 3:1 against the cream ground, the same in the PPTX (G24, measured hex in `recreate2/E013/grades.json`); point anchors refused on this chart once colors are set, so the badges sit at fixed slide fractions (E5 defect); gridlines and axis range cannot match (G28) (seen). 188 lines.
- **Could not**: keep the author's colors or color points of one series. The reviewer's single change: F8 (seen). PowerPoint draws the darkened colors too (run 2, measured).
- Picture: `recreate2/E013/compare/s-08.png`.

### Close, visible: E074 s-13 (comparison table)

- **Original**: a feature table with thumb glyphs in its cells and one raised, outlined highlight column standing taller than the table (seen).
- **OPF**: a native table; 16 glyphs as overlay paths at measured cell centers and four overlays for the raised column; header `bold: false` drawn bold (E7); every cell restates its style: 1,160 lines for 25 cells (seen, measured).
- **Could not**: icons in cells, a featured column, anchors to a cell (F13, F14). Calibrated up from close-drawn because the table itself is native and the glyphs secondary (seen).
- Picture: `recreate2/E074/compare/s-13.png`.

### Close, only by drawing (calibration): E139 s-01 (cover)

- **Original**: a photo bled over the start half; on the dark end half a small caps line, a three-line display title and a bracketed line, centered vertically (seen).
- **OPF**: the picture is exact (reviewer, seen), but only because the title is a text block with run sizes in a one-region custom layout; as a slide title at 67.5 pt it drew about 45 px (seen). Native picture band; the title written as a text box at `sz=6750`, not in the title placeholder (measured).
- **Could not**: a display title in the slide title (G06, F3); centering beside a placed picture without a custom layout (G43). Calibrated from exact to close-drawn; the format-native route grades close-visible (seen).
- Picture: `recreate2/E139/compare/s-01.png`.

### Close, only by drawing: E028 s-10 (metrics)

- **Original**: three progress rings with centered percentages beside a tinted takeaway card with a large icon chip (seen).
- **OPF**: each ring is an ellipse track, an `arc` preset and overlay text: near exact as a picture and native in PowerPoint, but not a metric; the card and the chip are back overlays with pasted icon path data; the eyebrow drawn in tracked capitals; the heading about 15 px low (seen). 303 lines.
- **Could not**: a ring gauge (G31, F7), a card surface (G01, F1), a chip of chosen size and color (G13, F4), heading position (F19).
- Picture: `recreate2/E028/compare/s-10.png`.

### Close, only by drawing: E044 s-10 (gantt timeline)

- **Original**: five rounded bars on rows, an icon in a white circle at each bar start, the duration after a divider at the end, two bars in accent colors (seen).
- **OPF**: the diagram-language gantt draws a fixed look; a stacked bar with an invisible offset series failed because a transparent series is drawn gray (E5); so 41 overlay shapes at computed coordinates, 655 lines, 7 false overflow findings (seen, measured). On the picture alone close-minor (seen).
- **Could not**: gantt rows (G36, L4), icons on shapes (G15, F4), honest text fit (G45, E3). PowerPoint gets 41 shapes, not an editable schedule (measured).
- Picture: `recreate2/E044/compare/s-10.png`.

### Close, only by drawing, predicted not possible: E117 s-10 (target diagram)

- **Original**: a target of an outer and an inner ring, each cut into quadrants, labels set along the arcs, a center circle with a mark and capital text, no title (seen).
- **OPF**: 144 rotated one-glyph overlay text boxes generated by a script from measured advances, stacked ellipses and white bars for the cuts; 145 false overflow findings; 2,992 lines. The picture is very close; the text cannot be edited as text (seen, measured). All 153 objects native in PowerPoint (measured).
- **Could not**: text on a curve (N21, F24), a nested-circles arrangement (N09, L1), a title-less slide without warnings (G49, F17).
- Picture: `recreate2/E117/compare/s-10.png`.

## Gaps

91 gaps in all: round 1's 55 (G01 to G55) and 36 new (N01 to N36); all 36 new ones are F (measured, `out2/agg/gaps-final.json`).

### Cause

| | Round 1 (198) | Round 2 (2,557) |
|---|---|---|
| Slides needing at least one gap | at least 193 (97%) | 2,338 (91%) |
| Slides needing an F gap | 193 (97%) | 2,299 (90%) |
| Slides needing an R gap | 54 (27%) | 202 (8%) |
| Slides needing an X gap | 13 (7%) | 75 (3%) |
| Gap needs by cause (slide × gap) | F 86%, R 11%, X 2% | F 95%, R 4%, X 1% |

(measured; round 2 computed from `slides-final.json` with each gap's cause from `gaps-final.json`.) R and X are under-counted in predictions: an engine defect shows only when a slide is rendered. Among the 99 recreated slides, all show an F gap, 44 an R gap and 4 an X gap (measured, predicted plus reviewed gaps).

### The most needed gaps, both rounds

"Need" = slides whose gap list names it (round 2 mostly predicted, inferred); "reviewed" = round 2 recreated slides whose reviewed differences name it (seen) (measured counts).

| Gap | Cause | What the format cannot say | Need r1 (/198) | Need r2 (/2,557) | Decks (/200) | Reviewed (/99) | Item |
|---|---|---|---:|---:|---:|---:|---|
| G13 | F | Icon chip size, shape, color, none | 25 | 427 | 167 | 12 | F4 |
| G01 | F | A surface (fill, outline, radius, padding) per card or group | 56 | 342 | 150 | 11 | F1 |
| G08 | F | Weight, tracking, caps, line spacing; eyebrow style | 22 | 347 | 125 | 55 | F5 |
| G11 | F | Rules under the title and between blocks | 25 | 330 | 117 | 15 | F6 |
| G10 | F | Horizontal alignment in shapes and overlays | 30 | 222 | 141 | 17 | F2 |
| G05 | F | Metric value color, label place, divider | 23 | 211 | 119 | 9 | F7 |
| G02 | F | A surface on a layout region or the heading column | 17 | 204 | 115 | 9 | F1 |
| G12 | F | Number and letter marker looks | 15 | 201 | 137 | 10 | F4 |
| G42 | F | Heading placement (over one column, column share) | 11 | 198 | 112 | 5 | L3 |
| G43 | F | Block anchor, cross-axis alignment, spans | 18 | 189 | 120 | 32 | F11 |
| G03 | F | Text colors follow an author surface | 12 | 175 | 90 | 4 | F1 |
| G49 | F | A slide without a title | 4 | 162 | 96 | 9 | F17 |
| G28 | F | Axis range, gridlines, series options | 18 | 145 | 102 | 13 | F9 |
| G15 | F | Icons on shapes and overlays | 9 | 143 | 99 | 6 | F4 |
| G39 | F | Richer arrangement entries | 8 | 133 | 101 | 2 | L2 |
| G06 | F | Display titles | 25 | 115 | 101 | 12 | F3 |
| G26 | F | Data labels (outside, two-level) | 10 | 110 | 84 | 3 | F9 |
| G44 | F | A size for a shape or picture block | 3 | 108 | 80 | 14 | F25 |
| G18 | F | Per-side inset of a bled picture | 9 | 104 | 66 | 6 | F10 |
| G23 | F | Per-point and highlight chart colors | 15 | 85 | 70 | 4 | F8 |
| G45 | R | Shape and overlay text fit | 10 | 6 | 13 | 19 | E3 |

### New gaps (N01 to N36)

From 274 free-text phrases on 503 slides: 216 became 36 new gaps, 55 belonged to catalog gaps after all, 3 were dropped (measured; `out2/agg/newgaps.md`). Counts are lower bounds: reviewers did not tag every case (seen in the 70-slide check). The twelve largest:

| Gap | What is missing | Slides | Decks | Item |
|---|---|---:|---:|---|
| N01 | Decoration repeated on every slide, said once (deck-level: count decks) | 97 | 13 | F20 |
| N02 | Pictogram (unit) chart | 40 | 36 | F23 |
| N03 | A picture as the surface of a group, card or region | 40 | 29 | F1 |
| N04 | Dashed or paler style for a series or part of one | 27 | 21 | F22 |
| N05 | Icon, logo or picture in the heading group | 22 | 14 | F19 |
| N06 | Diagram node styling (tint, color per node, shape) | 20 | 17 | L2 |
| N07 | Radial bar chart | 19 | 19 | F12 |
| N08 | Bracket between two chart points | 19 | 18 | F21 |
| N09 | Nested circles (target, onion) arrangement | 16 | 16 | L1 |
| N10 | Timeline start and end caps | 15 | 13 | L4 |
| N11 | Featured table column | 15 | 12 | F13 |
| N12 | Composed blocks that bleed to the slide edge | 12 | 7 | F19 |

The other 24 have 1 to 11 slides each: word cloud (11), outline or translucent series (11), kanban board (11), picture in a diagram node (10), larger doughnut slice (9), calendar grid (8), logo in a quote attribution (8), data label in a badge (7), text on a curve (6), thermometer gauge (6), shadow on a picture or text (5), and thirteen with 4 or fewer (measured).

### What changed against round 1

- **The order changed.** Icon chips (G13, 452 slides in 167 decks) are now the most needed gap, ahead of surfaces (G01, 398 in 150). Round 1 had G01 first (56) and G13 tied third (25) (measured).
- **Rare gaps became common.** From round 1's slides to both rounds: a slide without a title (G49) 4 to 166; a block size (G44) 3 to 111; heading placement (G42) 11 to 209; richer arrangement entries (G39) 8 to 141; device frames (G21) 3 to 71 (measured). Round 1's 17 decks were the more decorated end of the dataset (inferred in `out2/metrics/comparison.md`).
- **The special diagram gaps stayed rare.** Linked rings (G33), converging bands (G34) and honeycombs (G35) need 7, 6 and 2 slides over both rounds; stairs (G37, 72) and hub and spoke (G32, 42) are the arrangements that matter (measured).
- **Some round 1 gaps are partly expressible** (seen in round 2 recreations): a chart heading above the plot (G27) via `caption: { position: above }`; a title over one column (G42) via a custom layout with the heading region inside a split, so the gap is a missing record; a picture bled on one side only (G18) via a region with `bleed: true` that touches one edge; alternating timeline labels (G40) exist in 0.37.1; ellipse portraits with `portrait: top` (G46) work in 0.37.1.
- **Recreation findings with no gap id** (RF01 to RF20 in `format-engine.md` section 11): the heading sits 13 to 30 px lower or further in than the design (25 of 99 slides); line height does not follow a run's size; custom layout defects; mid-word breaks with no finding; the eyebrow follows the content alignment, not the title's (seen). The look metrics agree on the heading: the dataset's median title top is 31.4 pt from the page top, OPF 0.37.1's layout decks 45.7 pt and its gallery examples 60.1 pt (measured, 540-pt-high scale, `out2/metrics/comparison.md`).

## PowerPoint and the round trip

Round 1 had no PowerPoint and judged the export from the XML. Round 2 opened OPF's exports in PowerPoint 16.0 on Windows through the repository's native-testing driver, twice (`native/report.md`, `native/report2.md`).

| | Run 1 | Run 2 |
|---|---|---|
| Files, slides | 44 files, 304 slides: proof decks, probes, round 1's 17 recreation decks in 0.37.0 and 0.37.1 exports | 80 files, 99 slides: the round 2 recreations |
| Opened | all, no error, every file unchanged | all, no error, every file unchanged |
| Native objects | nothing became a picture or dropped; 9 changed (8 table header flags, 1 letterboxed picture) | 1,693 objects, all native, none changed; the 3 tables keep their header flag |
| Look against OPF's preview (blurred grayscale difference at 1280 × 720) | median 3.96, max 15.13 | median 2.71, max 13.46; 4 slides above 8 |
| Imported back with `opf convert` | all 44 | all 80, and all 80 of OPF's own exports as a control |

(all measured.) The 0.37.0 and 0.37.1 exports of round 1's decks are identical apart from document properties (measured). A repair prompt cannot be seen in this driver mode, so "no repair" is not established.

### What differs in PowerPoint

- **Fonts are not embedded** (0 of 80 exports). PowerPoint substitutes faces it has neither installed nor as an Office cloud font: the same line breaks on the 47 run 2 slides opened, but other widths (one round 1 title about 24% wider ran under a picture) (measured, seen). Recommendation P1, opt-in embedding of the bundled open faces; P5, font coverage.
- **A title with `bold: false` is drawn bold**: no `b="0"` is written where the layout's title placeholder defaults to bold; 17 runs in 15 decks (measured). P3.
- **Shape text differs in size**: the preview fits shape text to its shape, the export writes the authored size; up to a third different in PowerPoint (E177 s-14, E068 s-09). Overlay text under 12 pt is drawn at 12 pt in the preview and at the authored size in PowerPoint (33 shapes in 4 decks) (measured). P7 and E3.
- **Charts**: author colors darkened to 3:1 in the export, as in the preview, in 8 decks; on a dark gradient the chart text is written black and the series written darker than the preview draws them (E179 s-09); no axis maximum or major unit is written, so PowerPoint picks another scale (E016 s-17) (measured). F8, F9, P7.
- **Text sits 1 to 6 px higher** in PowerPoint on 36 of 99 slides, lower on none (measured). P6.
- **Eyebrow colors** on dark and accent slides matched on every run 2 slide opened; run 1's difference did not recur (seen).

Round 1's six engine findings, checked in PowerPoint (run 1): the chart color on a dark gradient (preview keeps it, export darkens it), icon cards dropping their icons, the contrast check ignoring back panels, an invalid custom layout making `opf validate` exit with an internal error, and overlay text under 12 pt are **confirmed**; the metric value drawn in the accent on an accent slide is **partly** confirmed (the defect is in the preview, not the export) (measured, seen).

### The round trip

The control import of OPF's own export matches the PowerPoint round trip within 1.0 on every run 2 slide but two, so almost every change is **OPF's importer**, not PowerPoint (measured). Rendered after import, run 2: 41 slides the same, 45 changed, 13 changed in background or layout, none became a picture (measured).

| Importer defect | Evidence | Item |
|---|---|---|
| Deck and slide `variant` lost: light decks come back dark | deck `light1` lost in 15 of 15 decks, `dark2` in 4 of 4; slide variants 4 of 8; all 13 slides changed in background or layout are light decks that came back dark (run 2); same in run 1 | I1 |
| Custom geometry scrambled: path commands regrouped by type | outline icons drawn as overlay paths come back as zigzags (5 slides); 22 custom-geometry shapes dropped in 6 decks | I7 |
| Chart colors, highlight, labels, legend lost | 13 of 13 color lists dropped; the highlight moves to the wrong bars | I3 |
| Pictures do not resolve | 58 references in 28 decks keep relative paths (run 1: 96) | I4 |
| Harmless PowerPoint rewrites trip provenance checks | every table; an escaped `$` in a number format; zero crop edges dropped; one chart highlight lost this way | I6 |
| Card groups and structure flatten | 9 `content-structure-changed` in 8 decks (run 1: 63 `content-card-reflow`) | I2 |

(measured, seen.) Consequence (inferred): every drawn workaround of the recreations survives the round trip only as loose shapes, and after I7 not even as the same shapes, so each format change in section 7 needs its importer half too.

## Recommendations

The full second-edition list is `out2/rec/format-engine.md`: 65 items (format, layouts, engine, export, importer, PowerPoint, validation), ranked by **lift**, the mean of a calibrated value over the corpus and a value scaled up from the recreated slides (for engine items, the sample value alone, since predictions cannot see engine defects) (inferred ranking; reach measured). Phase 1 = the next minor release (0.38.0), 2 = the one after, 3 = later.

### The top 15

| # | Id | Change | Reach (slides / decks) | Lift | Recreated slides showing it (r1 + r2) | Single change on (of 99) | Phase | Program |
|---:|---|---|---|---:|---|---:|---|---|
| 1 | F4 | Markers and icon chips; icons on shapes; numbering per level | 775 / 191 | 684 | 48 (20 + 28) | 11 | 1 | FR |
| 2 | F5 | Typography keys and the eyebrow style | 369 / 125 | 643 | 73 (18 + 55) | 4 | 1 (weights 2) | FR + DD |
| 3 | F1 | A surface on any block, group or region, a picture surface included | 616 / 174 | 525 | 67 (43 + 24) | 8 | 1 | FR + FA |
| 4 | F11 | Block anchor, cross-axis alignment and distribution | 207 / 120 | 322 | 50 (16 + 34) | 7 | 1 (spans 2) | FR + LH |
| 5 | E3 | Shape and overlay text fit; preview equals export under the floor | 16 / 13 | 304 | 29 (10 + 19) | 0 | 1 | DD |
| 6 | F19 | Heading placement: per-side margins, heading gap, a mark in the heading group | 34 / 21 | 301 | 25 (0 + 25) | 2 | 1 | DD + FR |
| 7 | F2 | Horizontal alignment on blocks, shape blocks and overlays | 252 / 141 | 285 | 40 (22 + 18) | 2 | 1 | FR |
| 8 | F9 | Chart axes, gridlines, data labels, chart title | 241 / 127 | 258 | 38 (22 + 16) | 2 | 2 | FR |
| 9 | F6 | Rules under the heading and between blocks | 355 / 117 | 250 | 35 (17 + 18) | 1 | 1 | FR + LH |
| 10 | F7 | Metric value color and label place; ring and bar gauges | 301 / 141 | 237 | 38 (23 + 15) | 3 | 2 | FR |
| 11 | F10 | Pictures on the overlay layer; per-side picture inset | 271 / 135 | 224 | 27 (12 + 15) | 2 | 2 | FR |
| 12 | L3 | Heading placement and cover records; start column share | 273 / 136 | 206 | 38 (19 + 19) | 1 | 1 | LH |
| 13 | F3 | Display titles keep their asked size | 140 / 101 | 185 | 36 (23 + 13) | 7 | 1 | DD + FR |
| 14 | L4 | Timeline styles and gantt rows | 138 / 107 | 183 | 11 (5 + 6) | 6 | 2 | LH + FR |
| 15 | F8 | Chart colors: author colors kept, per-point and highlight colors, export equals preview | 142 / 89 | 177 | 31 (19 + 12) | 9 | 1 | DD + FR |

(measured reach and counts, inferred lift; "single change on" = reviewers naming it first as the change that would lift the slide, seen.) Next in line: L1 new arrangements, F25 block size, L2 richer arrangement entries, F17 title-less slides, F13 tables, E7 and E5 defects. Phase 1 breaking changes: the F1 renames (`emphasis` and `design.contentBox` become `surface`), the F6 rule enum, and the F8 default (author chart colors no longer darkened). DD is a proposed **Design defaults** program for engine defaults that change how every deck looks (`format-engine.md` section 12).

### The top five

YAML in OPF's vocabulary; `# new` marks a new key or value. These are proposals checked against the schema's key names, not validated decks.

**F4. Markers and icon chips (rank 1).** Closes G12, G13, G15, N31, N34. The most needed gap of both rounds is the fixed icon chip, a small tinted circle in the primary. Eleven recreation groups pasted icon path data into overlay paths to get a larger, chipless or differently colored icon; bullets cannot take a color; a numbered list numbers every level (seen). One `chip` definition (shape, fill, glyph color, size) on a list or group as a default and on an entry as an override; `icon` on overlays and shape blocks; bullet and numbering markers with color and a badge. Cost: renderer medium, PPTX small (another preset beside today's `ellipse` chip; `a:buClr`, `a:buSzPct`, `a:buAutoNum` per level), editor and importer small (inferred). Not breaking.

```yaml
items:
  - { text: "Track usage", icon: "lucide:activity", chip: { shape: roundRect, fill: light1, color: dark1, size: 72 } }  # new chip
  - { text: "Plain glyph", icon: "lucide:star", chip: { shape: none, color: accent2, size: 48 } }                    # new
numbering: [ { style: arabic, suffix: none, color: accent1, marker: { shape: ellipse, fill: light2 } }, none ]      # new
shapes:
  - { shape: ellipse, x: 0.42, y: 0.40, width: 0.08, height: 0.142, icon: "lucide:clock" }                          # new icon on an overlay
```

**F5. Typography keys and the eyebrow style (rank 2).** Closes G08, N30. Predictions named it on 9 of the 99 sampled slides; reviewers found it on 55 (measured). The eyebrow is always bold, tracked capitals at 22 px in the primary; 0.37.1 tag runs honor color, size and `bold: false` but not tracking or case (seen); light, medium, semibold and black weights were wanted on 30 of 99 slides (seen). Add `weight`, `tracking`, `caps` on runs and as block defaults, `lineSpacing` and `paragraphSpacing` on text, shapes and overlays, and a `design.tag` style. Cost: renderer medium (weights need faces, P5); PPTX small for tracking, caps and spacing; a weight other than regular or bold must be written as a face name: medium (inferred). Not breaking; weights in phase 2.

```yaml
design:
  tag: { weight: 500, color: textSecondary, tracking: 0, caps: none, size: 20 }   # new
title: [ { text: "A quiet title", weight: 300 } ]                                  # new weight
blocks:
  - { text: "Body copy ...", lineSpacing: 1.3, paragraphSpacing: 0.6 }            # new
```

**F1. A surface on any block, group or region (rank 3).** Closes G01, G02, G03, N03, and G04 by construction. Today's workarounds: back overlays `at` a group, a full-slide path with a rounded hole over a picture background, spacer regions as card padding, a scheme slot copied to turn text light, 65 overlays for one board (seen). One `surface` on a block, group or layout region: the shape vocabulary (`shape`, `fill`, `stroke`, `opacity`, `shadow`), `padding`, `variant` (so text colors and the contrast check follow it) and `image` (N03, a picture tile with text on it). Breaking renames: `emphasis: true` to `surface: emphasis`, `design.contentBox: true` to `design.surface: card`. Cost: renderer medium, PPTX small (a native shape or picture behind the group), editor medium, importer medium; it also gives the importer a target for card groups (I2) (inferred).

```yaml
blocks:
  - surface: { fill: "#F4EDE2", stroke: { color: dark1, width: 1 }, shape: roundRect, padding: 24 }   # new
    blocks: [ { text: "Strengths" }, { items: ["First point", "Second point"] } ]
  - surface: { variant: accent2 }                                                                   # new: text turns light
    metric: { value: "6.8", label: "Label" }
  - surface: { image: { src: "asset:photo", alt: "Site" }, overlay: { color: dark1, opacity: 0.35 } }   # new (N03)
    blocks: [ { text: "Heading" }, { text: "Body" } ]
design: { surface: card }                                                                           # was contentBox: true
```

**F11. Block anchor, cross-axis alignment and distribution (rank 4).** Closes G43. Reviewed on 34 of 99 recreated slides, predicted on 7 of them (measured). What reviewers asked for, in order: content centered beside a picture or shape, a person's text packed against the portrait, a block anchored in its grid cell, entries spread over the height; spans and stagger came after (seen). Add `composition.align` (cross axis), `composition.distribute` (main axis), `place` on a block, shared tracks across sibling groups; grid spans and stagger in phase 2. Cost: renderer medium for align and distribute, large for spans; PPTX none (geometry only) (inferred). Not breaking.

```yaml
composition: { mode: row, align: center }                 # new
blocks:
  - { image: { src: "asset:photo", alt: "Team" } }
  - { items: ["One", "Two", "Three"], place: center }     # new
  - composition: { mode: column, distribute: between }    # new
    blocks: [ { text: "A" }, { text: "B" }, { text: "C" } ]
```

**E3. Shape and overlay text fit (rank 5).** Closes G45. An engine change with no new key: predictions cannot see it (on 0 of the 19 recreated slides that show it), so its rank comes from the sample alone (measured). Seven groups found independently that an overlay box needs about 2.2 times the font size in height; below that the engine reports `opf/text-overflow` and draws the run smaller (38 false findings on E052 s-11, 145 on E117 s-10); under the 12 pt floor the preview and the PowerPoint file disagree (seen, measured). Honor a run size in any box at least 1.3 times its line height, measure drawn lines for overflow, draw the authored size under the floor and report it, and share one size across sibling shapes. What an author writes today, then honored as written:

```yaml
shapes:
  - { shape: roundRect, x: 0.70, y: 0.30, width: 0.12, height: 0.035,
      text: [ { text: "45 days", fontSize: 12 } ] }   # 12 pt (16 px) in a 25 px box: today shrunk with a false overflow; kept under E3
```

Cost: medium (renderer fit), PPTX small. Program DD, phase 1.

### What round 1 got wrong in its ranking

| Round 1 said | What round 2 shows | Now |
|---|---|---|
| F5 typography 11th | G08 reviewed on 55 of 99 recreated slides, predicted on 9 (measured) | 2nd |
| F11 composition 15th, spans first | G43 reviewed on 34, predicted on 7; reviewers asked for anchoring, not spans (measured, seen) | 4th, anchor first |
| E3 shape text 16th | G45 on 19 of 99 recreated slides, 0 of them predicted (measured) | 5th |
| No heading-position item | 25 of 99 slides have the heading 13 to 30 px off with no key (seen); look metrics agree (measured) | F19, 6th |
| F1 the most valuable change | G13 is the most needed gap of both rounds: 452 slides against G01's 398 (measured) | F4 1st, F1 3rd |
| L1 new arrangements 3rd | the seven arrangement gaps need 158 of 2,755 slides; stairs 72 (measured) | 16th |
| E5 defects 6th | its defects are on 8 and 9 of 99 recreated slides (measured) | split into E5 and E7, 21st and 22nd |
| L2 richer entries 8th | G39 reviewed on 4 of 99 (measured) | 18th |
| F8 chart colors 12th, E1 export bug 19th | named the single change on 9 of 99 slides, more than any change but F4 (seen) | merged, 15th, phase 1 |
| F17 title-less slides last (4 slides) | G49 on 166 slides in 96 decks (measured) | 19th, phase 1 |
| G44 size inside F11 (3 slides) | 111 slides in 80 decks; single change on 7 (measured, seen) | F25, 17th |
| G21 device frames excluded (3 slides) | 71 slides in 51 decks (measured); a frame picture over a screenshot needs only overlay pictures (inferred) | inside F10 |
| No deck-level decoration item | N01: 13 of 200 decks repeat a decoration on every slide (measured) | F20 |
| G27, G42, G18, G40, G46 as written | partly expressible or fixed in 0.37.1 (seen; section 5) | narrowed |
| Grades from predictions | 49 of 99 predicted better than recreated, 8 worse (measured) | values use calibrated grades |

### Where the rest is

- `out2/rec/format-engine.md`: all 65 items with reach, evidence, YAML, cost per engine (renderer, PPTX, editor, importer), existing open items, round 1 fate; the importer (I1 to I7), PowerPoint (P1 to P7) and validation (V1 to V6) lists; exclusions (keep custom-path picture masks and blur excluded; reopen shadow only; word cloud and live media out of scope; pattern scale dropped); the ledger mapping every G and N gap to an item.
- `out2/rec/index.md`: 100 items (the 65 above and 35 defaults steps from `defaults-plan.md`) plus 10 owner decisions (Phase 0), grouped by program (FR, DD, LH, SH, NT, FA, FF, engine defects, CLI) and phase.

## What round 1 got wrong

Beyond the ranking above, from all round 2 sources:

- **Grades from predictions were too optimistic.** Round 1's 73 predicted grades are of the same kind as round 2's, and round 2 measures how far such predictions run: on the 99 sampled slides, 43% were predicted exact or close-minor and 17% were recreated so (measured). Round 1's "27% of all 198" is likely high for the same reason (inferred).
- **One grading rule needed a pass of its own.** Round 2 needed a calibration to apply round 1's close-drawn rule evenly across ten reviewers (9 of 99 changed, measured); round 1 had no such pass, so its 16% close-drawn may be low (inferred).
- **Its 17 decks were the more decorated end.** The title-size cap, color-count and rounded-corner gaps of round 1's look metrics are smaller over 200 decks (measured, `out2/metrics/comparison.md`); round 1's type metrics count each embedded Type 3 font as a family, unreliable for 80 of 200 decks (measured).
- **Gaps that are not gaps, or are smaller.** A chart heading above the plot, a title over one column, a one-sided bleed and alternating timeline labels can be said (seen); ellipse portraits with a top focus work in 0.37.1 (seen).
- **Rare gaps that are common** (G49, G44, G21, G42), and **diagram gaps that looked important but are rare** (G33 to G35) (measured).
- **Export claims held.** Round 1 read the XML only; PowerPoint confirms "every object native" for all 17 decks and five of round 1's six engine findings fully (measured). The table header flags lost in run 1 were not lost in run 2 (measured).
- **What round 1 could not see.** Fonts are not embedded and PowerPoint substitutes; `bold: false` titles turn bold; shape text sizes differ between preview and PowerPoint; the chart axis scale is not written; and the importer loses variants, chart colors and custom geometry (measured, seen). None of these is visible without PowerPoint or an import.

## What is not done, and what to know

- **The originals are PDF.** No DrawingML inventory and no import of the originals; the importer was measured only on OPF's own exports after PowerPoint saved them.
- **Most round 2 grades are predictions** (2,458 of 2,557; inferred). The estimate "as if recreated" corrects them with a stratified 99-slide sample and is rough (inferred). Per-kind shares in section 3 are uncorrected.
- **Gap counts are lower bounds** where reviewers did not tag every case, and R and X gaps are under-counted in predictions (measured, seen).
- **PowerPoint**: repair prompts are not visible in the driver mode; nothing was edited in PowerPoint; 47 of the 99 run 2 slides were checked by eye for line breaks; round 1's finding 3 without its workaround was not opened in PowerPoint. Keynote and LibreOffice Impress were not run.
- **DrawingML points marked inferred** in `format-engine.md` (radial bar as a doughnut, data label shapes, font embedding parts, a gantt from a no-fill series) were not written and opened.
- **Editor costs** are inferred from documentation; the editor was not exercised. No GitHub issue was searched; existing items come from the burndowns and round 1's list.
- **Fonts**: recreations used the closest bundled families; grades ignore family, not weight.
- **Ownership**: the decks are other people's work. This page shows no original and describes slides by structure and id only; the comparison pictures stay in the work folder.
- **Small inconsistencies between the source files**, settled here by the later, measured file:
  - `format-engine.md` speaks of "nine calibration downgrades" (and of four, then five, of them being covers or statements); `calibration.md` has 9 changes: 8 downgrades and 1 upgrade, five of the downgrades covers, statements or a closing slide.
  - 2,833 pages minus 198 round 1 slides minus 79 excluded would be 2,556, not 2,557: one of the 79 excluded slide ids lies in a round 1 deck, which round 1 kept, so round 2 excludes 78 (measured).
  - `final.md`'s column "recreated slides showing it" counts round 2 recreated slides only through their predicted gap lists (G45: 10, all round 1; G08: 27); `format-engine.md` counts reviewed gaps too (G45: 29; G08: 73). This report uses the reviewed counts.
  - `out2/sample/sample.md` lists the sample's predicted grades before consolidation (10 exact, 32 close-minor, 38 close-visible, 16 close-drawn, 3 not possible); `final.md`'s table uses the consolidated ones (10, 33, 37, 17, 2).
  - `index.md` marks F19 as breaking (`composition.padding` number to number-or-object); `format-engine.md` calls it not breaking because the number form stays. It is additive.

Work folder: `C:/opf-work/decks-study/` (`recreate2/Exxx/` decks, renders, comparisons, reviews; `out2/agg/` grades and gaps; `out2/rec/` recommendations; `native/` PowerPoint runs; `round2/briefs/` how each step was run).
