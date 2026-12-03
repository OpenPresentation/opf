# OPF recommendations from the decks study, organized

100 items: 65 format, layout, engine, export, importer, PowerPoint and validation items (`format-engine.md`) and 35 defaults steps (`defaults-plan.md`), plus 10 owner decisions (Phase 0, below). Grouped by the program that would own each (the first one named; joint items list the others), then by phase: 0 = decide first, 1 = next minor release, 2 = the one after, 3 = later. Rank = place in the format/engine top list by lift. Reach = slides / decks of 2,755 slides in 200 decks that need it; recreated = hand-recreated slides (or evidence slides for defaults steps) that showed it.

## Phase 0: owner decisions (from the defaults plan)

| Id | Decision | Recommended | Status vs round 1 |
|---|---|---|---|
| P0.1 | Photographs in the default catalog and examples | A: About 60 public-domain or CC0 photographs in their own package, with a license manifest and check | keep, smaller |
| P0.2 | Engine default theme | A: A light, one-accent theme with a two-ground rhythm (studio) | keep, specified |
| P0.3 | Number of themes and the fate of the three old ones | A: Nine themes in two waves; minimal, classic, bold replaced by successors | change |
| P0.4 | Type scale of designed defaults | A: Body 16-18, title 36-40, ratio 1.9-2.6; no talk density; fix samples and starter | change |
| P0.5 | Furniture | A: Off; one small mark per theme | keep, refined |
| P0.6 | Soft text and tinted neutrals in every default scheme | A: No #000000 or #FFFFFF in any default scheme; contrast 7-13 light, 11-15 dark, never under AA | new |
| P0.7 | Fonts to add to the pack | A: 500/600 cuts of bundled faces first, then Inter, DM Sans, Lato | new |
| P0.8 | Showcase location and order | A: examples/showcase/<theme>/ first everywhere; generated corpus after it | keep, one deck per theme |
| P0.9 | Program | A: New program Design defaults (DD) | keep |
| P0.10 | A default look comes from records | A: Showcase, starter and samples use records and composition only; all native in PPTX | new |

## Count by program and phase

| Program | Phase 0 | Phase 1 | Phase 2 | Phase 3 | All |
|---|---|---|---|---|---|
| Format requests (FR) | 0 | 7 | 7 | 4 | 18 |
| Design defaults (DD, proposed) | 0 | 27 | 10 | 11 | 48 |
| Layout harvest (LH) | 0 | 1 | 3 | 1 | 5 |
| Shapes (SH) | 0 | 2 | 2 | 3 | 7 |
| Native testing (NT) | 0 | 7 | 3 | 0 | 10 |
| Format audit (FA) | 0 | 1 | 1 | 0 | 2 |
| Font fidelity (FF / RR) | 0 | 0 | 1 | 0 | 1 |
| Engine defects (bug issues, no program) | 0 | 4 | 0 | 0 | 4 |
| CLI | 0 | 1 | 0 | 0 | 1 |
| Not recommended / exclusions | 4 | 0 | 0 | 0 | 4 |

## Format requests (FR)

| Id | Phase | Item | Reach | Recreated | Rank | Also | Breaking | Extends |
|---|---|---|---|---|---|---|---|---|
| F4 | 1 | Markers and icon chips: chip shape, size, color, none; marker color and badge; icons on shapes; numbering per level | 775 / 191 | 48 | 1 |  |  | opf#1307, LH-14 (icons) |
| F5 | 1 | Typography keys: weight, tracking, caps, line spacing; eyebrow style | 369 / 125 | 73 | 2 | FR + DD |  | LH-189 (in progress), opf#1422, opf#1283 |
| F1 | 1 | A surface on any block, group or layout region (fill, stroke, radius, padding, variant, picture) | 616 / 174 | 67 | 3 | FR + FA | yes: emphasis: true -> surface: emphasis | LH-131 (done, automatic featured card), LH-22, LH-24 (done, card fill and inset), opf#1281 (parked) |
| F11 | 1 | Block anchor, cross-axis alignment and distribution (phase 1); spans and stagger (phase 2) | 207 / 120 | 50 | 4 | FR + LH |  | LH-194 (done, short blocks centered), opf#1281 (parked), opf#1402, opf#1412 |
| F2 | 1 | Horizontal text alignment on blocks, shape blocks and overlays | 252 / 141 | 40 | 7 |  |  |  |
| F6 | 1 | Rules under the heading and between blocks | 355 / 117 | 35 | 9 | FR + LH | yes: HeadingRegion.rule boolean -> above |  |
| F25 | 1 | A size on picture and shape blocks in a composed slide | 111 / 80 | 20 | 17 | FR + LH |  | LH-187 (done, side portraits) |
| F9 | 2 | Chart axes, gridlines, data labels and heading | 241 / 127 | 38 | 8 |  |  | opf#1277, opf#1295, LH-110 (reference lines) |
| F7 | 2 | Metric value color and label place; ring and bar gauges | 301 / 141 | 38 | 10 |  |  | FR-07 (done: half gauge) |
| F10 | 2 | Pictures on the overlay layer (illustrations, frames, collages); per-side inset of placed pictures | 271 / 135 | 27 | 11 |  | yes: ImagePlacement.inset boolean -> num | LH-34 (image callouts), SH-27 (done, signed overlay origins) |
| F13 | 2 | Tables: table-level style, column widths, row height, icon cells, featured column, cell corner text | 91 / 76 | 11 | 20 |  |  | opf#1294, FR-07 (done: colorScale) |
| F20 | 2 | Deck-level decoration (shapes on every slide, written on the slide master); footer furniture style | 97 / 13 | 6 | 25 | FR + CE |  | CE-13 (brand-kit composition) |
| F23 | 2 | Pictogram (unit) chart | 41 / 37 | 3 | 34 |  |  |  |
| F22 | 2 | Series style: dash, outline-only and translucent fills, stacked combo, emphasized doughnut slice | 49 / 37 | 2 | 37 |  |  |  |
| F14 | 3 | Overlay anchors: corners, outset, clip to a block, table cells, a picture's drawn frame | 73 / 56 | 19 | 23 | FR + SH |  | SH-04, SH-25 (done) |
| F12 | 3 | Bubble chart, labeled scatter with quadrant lines, radial bar chart | 75 / 61 | 8 | 24 |  |  | LH-110 (reference lines) |
| F16 | 3 | Quote marks, frame and attribution mark | 70 / 61 | 7 | 27 | FR + LH |  |  |
| F21 | 3 | Chart annotations between two points (bracket, change label) | 19 / 18 | 1 | 39 | FR + SH |  | SH-25 (done, point anchors), opf#1295 |

## Design defaults (DD, proposed)

| Id | Phase | Item | Reach | Recreated | Rank | Also | Breaking | Extends |
|---|---|---|---|---|---|---|---|---|
| E3 | 1 | Shape and overlay text fit: honor the run size in a box 1.3x its height, no false overflow, preview and export agree under the floor | 16 / 13 | 29 | 5 |  |  | LH-190, LH-191 (open), SH-11 (done) |
| F19 | 1 | Heading block placement: per-side slide margins, heading inset, heading-to-body gap, a mark in the heading group, bleeding tiles | 34 / 21 | 25 | 6 | DD + FR | yes: composition.padding number -> numbe | LH-62, LH-147 (decided: heading keeps the top margin) |
| F3 | 1 | Display titles keep their asked size (heading box grows) | 140 / 101 | 36 | 13 | DD + FR | behavior change of Slide.title fitting ( | LH-188, LH-189 (in progress), opf#1301, opf#1422 |
| F8 | 1 | Chart colors: author colors kept by default, per-point colors, highlight colors; export equals preview (merges round 1 E1) | 142 / 89 | 31 | 15 | DD + FR | default change: author colors are no lon |  |
| E11 | 1 | Eyebrow follows the title alignment; its color is never replaced silently | 0 / 0 | 5 | 28 |  |  |  |
| E2 | 1 | Big numerals and sized runs in groups reach display size | 75 / 50 | 11 | 30 | DD + LH |  | LH-101 (in progress), LH-188 (in progress) |
| E8 | 1 | Line height follows the run size | 0 / 0 | 5 | 31 |  |  | LH-189 (display leading) |
| E4 | 1 | Group headings: no silent eyebrow inference, no silent icon drop (role key) | 5 / 5 | 7 | 36 | DD + LH |  | opf#1307 |
| DD-01 | 1 | Color schemes as tinted neutrals, one accent, tints and a ramp | M | 3 |  |  |  | LH-87, LH-94, LH-161, LH-36 |
| DD-02 | 1 | Font pairings | S | 1 |  |  |  |  |
| DD-03 | 1 | Weights and three families for the pack | M | 0 |  |  |  |  |
| DD-04 | 1 | The new default theme, studio | M | 2 |  |  |  |  |
| DD-05 | 1 | Tone follows role, by default | S | 4 |  |  |  | LH-01, LH-96, LH-97, LH-103 |
| DD-06 | 1 | Furniture off; one mark per theme | S | 3 |  |  |  | LH-38 |
| DD-07 | 1 | Wave 1 themes: duet, night, gazette, plain, tonal | M each | 13 |  |  |  |  |
| DD-08 | 1 | The starter deck | S | 0 |  |  |  |  |
| DD-09 | 1 | Second treatments as layout records | M | 8 |  |  |  | LH-130, LH-134, LH-136, LH-80 |
| DD-10 | 1 | Picture set and manifest | L | 0 |  |  |  |  |
| DD-11 | 1 | A showcase deck per theme | L | 0 |  |  |  |  |
| DD-12 | 1 | Layout samples with real content | M | 0 |  |  |  | LH-48, LH-195, LH-196, LH-197 |
| DD-13 | 1 | Gallery corpus and slide-kind galleries | M | 0 |  |  |  |  |
| DD-14 | 1 | Design standard for authors and models | S-M | 0 |  |  |  |  |
| DD-15 | 1 | Metric check in the repository | M | 0 |  |  |  |  |
| DD-16 | 1 | Review sheets and the PowerPoint pass | S per deck | 0 |  |  |  |  |
| DD-17 | 1 | pptx.gallery, openpresentation.org, README | M | 0 |  |  |  |  |
| V1 | 1 | Contrast checks see author surfaces and alpha (was round 1 E6) | 11 / 10 | 10 |  |  |  |  |
| V2 | 1 | Silent substitutions become findings (mid-word break, eyebrow color replaced, chart option ignored) | 0 / 0 | 0 |  |  |  | FR-11 (finding wording) |
| E10 | 2 | Wrapping and measure: no mid-word break without a finding; one-line foot and subtitle lines | 0 / 0 | 4 | 32 | DD + LH |  | LH-10 (reading measure, reopened) |
| DD-20 | 2 | Clean edges when there is no furniture | S | 2 |  |  |  | LH-38, LH-31 |
| DD-21 | 2 | Eyebrow as a theme voice | S | 1 |  |  |  | LH-32, LH-50, LH-152 |
| DD-22 | 2 | Charts that say one thing, by default | M | 6 |  |  |  | LH-105, LH-95, LH-81, LH-108 |
| DD-23 | 2 | Tables: hairlines, tall rows, soft header | M | 2 |  |  |  | LH-44, LH-113, LH-117, LH-196 |
| DD-24 | 2 | Display sizes for covers, statements, lone numbers | M | 3 |  |  |  | LH-130, LH-69, LH-112, LH-127 |
| DD-25 | 2 | Quiet arrangements | M | 4 |  |  |  | LH-198 |
| DD-26 | 2 | Contrast check sees panels | S | 1 |  |  |  | LH-151 |
| DD-27 | 2 | Rhythm findings | S | 0 |  |  |  | LH-19 |
| V4 | 2 | Hints for unit slips: overlay padding under 1 reads as a fraction | 0 / 0 | 1 |  |  |  |  |
| DD-30 | 3 | Theme style block (surface, chip, marker, title mark, eyebrow, picture cut, metric style, heading weight) | L | 4 |  |  |  |  |
| DD-31 | 3 | Icon styles | M | 3 |  |  |  | LH-14, LH-165 |
| DD-32 | 3 | Metric treatments: label-above tile, change pill, ring, pictogram | M | 4 |  |  |  | LH-68, LH-137, LH-15 |
| DD-33 | 3 | Tile boards | M | 4 |  |  |  |  |
| DD-34 | 3 | Takeaway surface | S | 4 |  |  |  |  |
| DD-35 | 3 | Tint ramps across siblings | M | 3 |  |  |  |  |
| DD-36 | 3 | Timeline looks | M | 2 |  |  |  |  |
| DD-37 | 3 | Wave 2 themes: blocks, pastel, glow | M each | 6 |  |  |  |  |
| DD-38 | 3 | Picture architecture | M | 3 |  |  |  | LH-158, LH-74, LH-84, LH-104 |
| DD-39 | 3 | Quote and logo stages | S | 2 |  |  |  | LH-78, LH-114 |
| V5 | 3 | A drawn figure is reported: a slide whose core is many text overlays gets an info finding naming the construct that would hold it | 0 / 0 | 3 |  |  |  |  |

## Layout harvest (LH)

| Id | Phase | Item | Reach | Recreated | Rank | Also | Breaking | Extends |
|---|---|---|---|---|---|---|---|---|
| L3 | 1 | Heading placement and cover records; start column share; nesting limit | 273 / 136 | 38 | 12 |  | titlePosition string -> string | object  | opf#1282 |
| L4 | 2 | Timeline styles: stems, ring markers, edge-to-edge axis, caps, phase segments, icons, gantt rows | 138 / 107 | 11 | 14 | LH + FR |  | LH-16 (review, durations), LH-41, LH-121 |
| L1 | 2 | New arrangements: stairs, hub and spoke, nested circles, linked rings, converging bands, honeycomb, path, funnel bands | 158 / 109 | 23 | 16 | LH + SH |  | opf#1310, SH-19, SH-24 (done) |
| L2 | 2 | Richer arrangement entries: description, icon, picture, color per node, node style, phase labels | 163 / 108 | 11 | 18 | LH + SH |  | LH-198 (done), opf#1304 |
| L5 | 3 | Board and bento records (kanban columns of cards, spans) once F1 and F11 exist | 11 / 6 | 1 | 40 |  |  |  |

## Shapes (SH)

| Id | Phase | Item | Reach | Recreated | Rank | Also | Breaking | Extends |
|---|---|---|---|---|---|---|---|---|
| I1 | 1 | Deck and slide variant survive import (light1 lost in 15 of 15 run 2 decks, dark2 in 4 of 4; slide variants 4 of 8) | 0 / 0 | 0 |  | SH + NT |  | SH-05 (done, shape import) |
| I7 | 1 | Custom geometry imports in command order; no custom-geometry shape dropped (run 2: paths regrouped by type, icons become zigzags; 22 shapes dropped in 6 decks) | 0 / 0 | 0 |  | SH + NT |  | SH-05 (done, shape import) |
| X1 | 2 | Native numbering, chart-bound callouts, native body text and one title placeholder | 83 / 61 | 14 | 33 | SH + NT |  | opf#1292, opf#1295, SH-25 |
| I2 | 2 | Card groups and slide structure survive import (63 content-card-reflow in run 1; 9 content-structure-changed in 8 decks in run 2) | 0 / 0 | 0 |  | SH + FR |  |  |
| X2 | 3 | Overlay groups written as p:grpSp | 0 / 0 | 3 | 35 |  |  | SH-07 (diagram groups) |
| F24 | 3 | Text on a curve (DrawingML text warp) | 6 / 6 | 2 | 38 |  |  |  |
| D2 | 3 | Picture effects: reopen shadow only (native a:outerShdw on p:pic); keep blur, soft edge, reflection excluded | 36 / 31 | 5 |  |  |  | SH-03 (effects on shapes, done) |

## Native testing (NT)

| Id | Phase | Item | Reach | Recreated | Rank | Also | Breaking | Extends |
|---|---|---|---|---|---|---|---|---|
| I3 | 1 | Chart colors, highlight, data labels and legend survive import (run 2: 13 of 13 color lists dropped, highlight moved) | 0 / 0 | 0 |  |  |  | NT-20 (series order) |
| I4 | 1 | Imported pictures resolve beside the imported file (96 relative refs in run 1, 58 in 28 decks in run 2) | 0 / 0 | 0 |  |  |  |  |
| I6 | 1 | Harmless PowerPoint rewrites do not trip provenance checks (every table; escaped $ in a number format; zero srcRect edges); a chart highlight was lost this way | 0 / 0 | 0 |  |  |  |  |
| P2 | 1 | Text colors on dark and accent surfaces agree (eyebrow, chart text) | 0 / 0 | 1 |  | NT + DD |  |  |
| P3 | 1 | Regular weight is written where the placeholder default is bold (b="0" on titles; run 2: 17 runs in 15 decks drawn bold) | 0 / 0 | 0 |  |  |  | changes/fix-native-body-alignment-weight-color.md (opf#1552, native body runs only) |
| P4 | 1 | Table header bold:false honored (the header-flag loss of run 1 was not reproduced in run 2) | 0 / 0 | 0 |  |  |  |  |
| P7 | 1 | Shape text size and chart axis scale written as the preview draws them (preview fits shape text, export writes authored size, up to a third different; no axis max or major unit written) | 0 / 0 | 0 |  | NT + DD |  | E3, F9 |
| I5 | 2 | Layout choices survive import: cover picture side, table position, body text style (42 unsupported-body-text-style) | 0 / 0 | 0 |  |  |  | opf#1292 |
| P1 | 2 | Embed the bundled open faces a deck uses (opt-in export option) | 0 / 0 | 0 |  | NT + FF |  | FF-13 (done: a PowerPoint SaveAs embed attempt, not an export path), FF-31 |
| P6 | 2 | First-line placement matches PowerPoint (text 1 to 6 px higher in PowerPoint on 36 of 99 slides, never lower) | 0 / 0 | 0 |  | NT + DD |  | NT-15 |

## Format audit (FA)

| Id | Phase | Item | Reach | Recreated | Rank | Also | Breaking | Extends |
|---|---|---|---|---|---|---|---|---|
| F17 | 1 | Title-less slides and a title below the body | 166 / 96 | 14 | 19 | FA + LH | no (titlePosition gains a value) |  |
| F15 | 2 | Radial and path gradients on slide backgrounds | 55 / 24 | 8 | 29 |  | no (part of opf#1275 if the fill vocabul | opf#1275 (parked) |

## Font fidelity (FF / RR)

| Id | Phase | Item | Reach | Recreated | Rank | Also | Breaking | Extends |
|---|---|---|---|---|---|---|---|---|
| P5 | 2 | Font coverage: the open families and weights the dataset uses most (Lato, DM Sans, Inter, light and black weights) in the policy and the packs | 0 / 0 | 13 |  |  |  | FF-31 (font policy), font tracker |

## Engine defects (bug issues, no program)

| Id | Phase | Item | Reach | Recreated | Rank | Also | Breaking | Extends |
|---|---|---|---|---|---|---|---|---|
| E7 | 1 | Picture and option defects (header bold:false, arrowheads, maxFontSizePx on tables, scrims, seams) | 93 / 72 | 24 | 21 |  |  |  |
| E5 | 1 | Chart defects: number format literals, sibling axes, funnel colors, point anchors on bar charts, label breaks, transparent series | 11 / 11 | 13 | 22 |  |  |  |
| E9 | 1 | Custom layout defects (media region before the title; placement with cells) | 0 / 0 | 4 | 26 |  |  |  |
| V3 | 1 | An invalid custom layout is a finding, not internal-error | 0 / 0 | 3 |  |  |  |  |

## CLI

| Id | Phase | Item | Reach | Recreated | Rank | Also | Breaking | Extends |
|---|---|---|---|---|---|---|---|---|
| V6 | 1 | opf convert says why it did not write (existing output) and exits non-zero | 0 / 0 | 4 |  |  |  |  |

## Not recommended / exclusions

| Id | Phase | Item | Reach | Recreated | Rank | Also | Breaking | Extends |
|---|---|---|---|---|---|---|---|---|
| D1 | 0 | Custom-path picture masks (kept excluded) | 17 / 12 | 5 |  |  |  | docs/image-treatments.md |
| D4 | 0 | Word cloud: no construct (overlay text is the route) | 11 / 11 | 0 |  |  |  |  |
| D5 | 0 | Live media: countdown timer, full-bleed video playback (out of scope for a still deck format) | 2 / 2 | 0 |  |  |  |  |
| F18 | 0 | Pattern scale: dropped (route: a tiled picture background exists) | 13 / 10 | 1 |  |  |  |  |
