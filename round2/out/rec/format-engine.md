# Round 2: recommendations for OPF's format and engines (second edition)

Second edition of round 1's list (`round1/out/report1/recommendations.md`), re-ranked over both rounds: 2,755 slides (198 of round 1, 2,557 of round 2) in 200 decks, 224 recreated slides (125 in round 1 on OPF 0.37.0, 99 in round 2 on 0.37.1), the PowerPoint check of OPF's own exports and its round trip. Checked against `main` at `f611003f4` (schemas in `spec/schemas/`, the burndowns, the 0.37.0 and 0.37.1 changelogs and the three unreleased `changes/` fragments). Machine-readable twin: `format-engine.json`; the numbers come from `tools2/rec/items.py`.

Marks: **measured** (counted by a script from the study's JSON), **seen** (a reviewer or recreation agent looked at the picture or the file), **inferred** (reasoned, not tested).

---

## 1. The top 15

Ordered by **lift**, the estimate of slides moving up a grade, weighted by how far (method in section 2). Reach is slides and decks of the corpus whose gap list names a gap the change closes; "sample" is the same count extrapolated from the recreated slides, which also catch the gaps a prediction cannot see. Phase 1 = the next minor release (0.38.0), 2 = the one after, 3 = later.

| # | Id | Change | Reach (slides / decks) | Sample reach | Lift | Recreated slides showing it | Single change on | Phase | Program |
|---|---|---|---|---|---|---|---|---|---|
| 1 | F4 | Markers and icon chips (chip shape, size, color, none; marker color and badge; icons on shapes; numbering per level) | 775 / 191 | 755 | 684 | 48 (20 + 28) | 11 | 1 | FR |
| 2 | F5 | Typography keys and the eyebrow style (tracking, caps, line spacing, weight) | 369 / 125 | 1,449 | 643 | 73 (18 + 55) | 4 | 1 (weights with new faces: 2) | FR + DD |
| 3 | F1 | A surface on any block, group or region, a picture surface included | 616 / 174 | 688 | 525 | 67 (43 + 24) | 8 | 1 | FR + FA |
| 4 | F11 | Block anchor, cross-axis alignment and distribution in composition | 207 / 120 | 904 | 322 | 50 (16 + 34) | 7 | 1 (spans, stagger: 2) | FR + LH |
| 5 | E3 | Shape and overlay text fit (no false overflow, run size honored, preview equals export under the floor) | 16 / 13 | 507 | 304 | 29 (10 + 19) | 0 | 1 | DD |
| 6 | F19 | Heading placement: per-side slide margins, heading-to-body gap, a mark in the heading group | 34 / 21 | 646 | 301 | 25 (0 + 25) | 2 | 1 | DD + FR |
| 7 | F2 | Horizontal alignment on blocks, shape blocks and overlays | 252 / 141 | 500 | 285 | 40 (22 + 18) | 2 | 1 | FR |
| 8 | F9 | Chart axes, gridlines, data labels and heading | 241 / 127 | 448 | 258 | 38 (22 + 16) | 2 | 2 | FR |
| 9 | F6 | Rules under the heading and between blocks | 355 / 117 | 492 | 250 | 35 (17 + 18) | 1 | 1 | FR + LH |
| 10 | F7 | Metric value color and label place; ring and bar gauges | 301 / 141 | 424 | 237 | 38 (23 + 15) | 3 | 2 | FR |
| 11 | F10 | Pictures on the overlay layer (illustrations, device frames, collages); per-side picture inset | 271 / 135 | 406 | 224 | 27 (12 + 15) | 2 | 2 | FR |
| 12 | L3 | Heading placement and cover records; start column share | 273 / 136 | 521 | 206 | 38 (19 + 19) | 1 | 1 | LH |
| 13 | F3 | Display titles keep their asked size | 140 / 101 | 372 | 185 | 36 (23 + 13) | 7 | 1 | DD + FR |
| 14 | L4 | Timeline styles and gantt rows | 138 / 107 | 163 | 183 | 11 (5 + 6) | 6 | 2 | LH + FR |
| 15 | F8 | Chart colors: author colors kept, per-point and highlight colors, export equals preview | 142 / 89 | 340 | 177 | 31 (19 + 12) | 9 | 1 | DD + FR |

Next in line: L1 new arrangements (169), F25 picture and shape size (165, named the single change on 7 slides), L2 richer arrangement entries (143), F17 title-less slides (133), F13 tables (119), E7 picture and option defects (117), E5 chart defects (106).

"Single change on" = the number of the 99 round 2 recreated slides whose reviewer named this change first as "the single change that would move it up a grade" (**seen**; `recreate2/*/review.md`, mapping in `items.py`). "Recreated slides showing it" = round 1 + round 2 recreated slides whose reviewed gap list or recreation notes show the need.

Phase 1 holds nine of the fifteen. Its breaking changes are the F1 renames (`emphasis` and `design.contentBox` become `surface`), the F6 rule enum and the F8 default (author chart colors are no longer darkened); everything else in phase 1 adds keys or changes a default the owner judges from before/after sheets.

### What round 1 got wrong, or ranked too high or too low

| Round 1 said | Round 2 number that shows it | Now |
|---|---|---|
| F5 typography 11th of 25 (value 12.5) | G08 is in the reviewed gap list of 55 of the 99 recreated round 2 slides; the predictions for the same 99 slides named it on 9 (**measured**) | 2nd |
| F11 composition 15th (9.4), spans first | G43 reviewed on 34 of 99 recreated slides, predicted on 7 of them; what the reviewers asked for is an anchor in the cell and content centered beside a picture or shape, not spans (**measured**, **seen**) | 4th, anchor first |
| E3 shape text sizing 16th (8.6) | G45 reviewed on 19 of 99 recreated slides, predicted on 0 of them and on 6 of 2,458 predicted rows; overlay boxes need about 2.2 times the font size in height (seven groups found it independently) (**measured**, **seen**) | 5th |
| No heading-position item | 25 of 99 recreated slides have the heading 13 to 30 px lower or further in than the design with no key to move it (RF01, **seen**) | F19, 6th |
| L1 new arrangements 3rd (29.6) | The seven arrangement gaps together need 158 of 2,755 slides (5.7%); the largest, stairs, 72 (**measured**); 4 single changes | 16th |
| E5 defects 6th (18.7) | Round 1's value came from its own recreations; in round 2 the defects in it are on 8 of 99 recreated slides (G46, G48) and 9 (G47 and new chart defects) (**measured**) | split into E5 and E7, 21st and 22nd |
| L2 richer arrangement entries 8th (17.7) | G39 reviewed on 4 of 99 recreated slides; its corpus reach (141 slides) is mostly predicted (**measured**) | 18th |
| F8 chart colors 12th and E1 export bug 19th | The 3:1 darkening is reported by recreation groups in 9 decks of round 2 and named the single change on 9 of 99 slides, more than any change but F4 (**measured**, **seen**) | merged, 15th, phase 1 |
| F17 title-less slides last (4 slides) | G49 on 166 slides in 96 decks; 5 of the 9 calibration downgrades are statement or cover slides whose title had to be a text block because of G06 (**measured**) | 19th, phase 1 with F3 |
| G44 shape size, 3 slides inside F11 | 111 slides, 80 decks once picture size is counted; single change on 7 slides (**measured**) | F25, 17th |
| G21 device frames: an exclusion (3 slides) | 71 slides in 51 decks (**measured**); a frame picture over a screenshot needs only overlay pictures | moved into F10 |
| No deck-level decoration item | N01: 13 of 200 decks repeat a decoration on every slide (97 slides) (**measured**) | F20 |
| F1 the most valuable change | G13 (icon chips) is the most needed gap of both rounds: 452 slides in 167 decks against G01's 398 in 150 (**measured**) | F4 first, F1 third |
| G27: "a chart heading above the plot is not expressible" | `caption: { position: above }` draws it, and a group of a text and a chart centers a heading over each chart (E142 s-12, E058 s-05, E106 s-04, **seen**) | F9 keeps only the native chart title |
| G42: "the title cannot sit over one column" | A custom layout with the title heading region inside a split does it (E037 s-11, E089 s-05, E089 s-24, **seen**); the gap is a missing record, not a key | L3 |
| G18: "cannot bleed on one corner or side only" | A layout region with `bleed: true` that touches one edge of the content box, with spacer regions, bleeds on that side only (E147 s-01, **seen**) | F10 keeps the margin case |
| G40: "labels alternating above and below" missing | The 0.37.1 timeline alternates labels (E036 probe, **seen**) | L4 drops it |
| G46: "image shape ellipse ignored with portrait top" | Works in 0.37.1 (E133 s-07, **seen**) | E7 drops it |
| Grades from predictions | 49 of 99 predicted better than recreated, 8 worse; corrected, round 2 is about 2% exact and 17% close-minor, not 9% and 41% (**measured** in `final.md`) | values use calibrated grades |

---

## 2. How the list is ordered

- **Reach**: slides of both rounds whose `allGaps` (in `out2/agg/slides-final.json`) names a gap the change closes, and the decks they are in. The dataset has 200 distinct decks (the 17 round 1 decks plus 183 new ones after the repeated-slide exclusion): the brief's "of 217" would count the 17 twice, so decks are out of 200 (**measured**).
- **Value** (round 1's proxy): per slide, (4 minus the grade rank) times (gaps on the slide this change closes / all gaps on the slide), summed. Ranks: not possible 0, close-drawn 1, close-visible 2, close-minor 3, exact 4. For round 2 recreated slides the gap list is the predicted list plus the reviewer's (`recreatedGaps`). "Full" = slides whose every gap the change closes.
- **Calibrated value**: the same, but a predicted slide's (4 minus rank) is the mean of its row in the prediction-against-recreation table (`final.md`): a slide predicted close-minor counts 1.9, not 1 (**inferred**: the round 2 sample rows applied to both rounds).
- **Sample value**: the proxy summed over the recreated slides only and scaled up (round 1 x 198/125, round 2 x 2,557/99). Recreated gap lists see what predictions miss (engine defects, small typography and placement differences) and the recreation-only findings (RF01 to RF20, section 11). The round 2 sample is stratified: charts are 18% of it and 12% of the corpus, timelines 8% against 5% (**measured**), so sample numbers are rough (**inferred**).
- **Lift**: the mean of the calibrated and the sample value; for items whose evidence is engine or recreation-only (E2 to E11, X1, X2, F8, F19) the sample value alone, because predictions cannot see those gaps (G45: 0 predicted on the 19 recreated slides that show it).
- **Recreated slides**: the round 1 (`Dxx s-nn`) and round 2 (`Exxx s-nn`) recreated slides whose reviewed gaps or recreation notes show the need.
- **Cost** per engine: renderer (SVG, PNG, PDF), PPTX export (with the native DrawingML construct), editor (headless editor and playground; **inferred**, not exercised), importer (PPTX to OPF). Small, medium, large.
- Pre-1.0: no deprecations or aliases; a rename is listed when one idea gets one name. YAML snippets use OPF's vocabulary; `# new` marks new keys or values; they are proposals checked against `spec/schemas/opf.schema.json` and `layout.schema.json` (key names and neighbors), not validated decks.
- Programs: FR format requests, LH layout harvest, SH shapes, NT native testing, FA format audit, CE cloud editor, and **DD**, a proposed **Design defaults** program (section 12) for engine defaults that change how every deck looks without a new key.

---

## 3. Format

### F4. Markers and icon chips; icons on shapes; numbering per level (rank 1)

- **Closes** G12, G13, G15, N31, N34; RF14, RF16.
- **Reach** 775 slides (49 + 726), 191 decks. Value 655.9, calibrated 912.0, sample 455.2, lift 684. Full 221 (the most of any item). **measured**
- **Recreated** (48): D01 s-01, D01 s-08, D02 s-03, D03 s-03, D03 s-04, D07 s-02, D08 s-02, D08 s-10, D09 s-11, D10 s-05, D11 s-04, D11 s-09, D12 s-09, D13 s-02, D13 s-05, D14 s-08, D14 s-11, D15 s-05, D16 s-05, D17 s-04, E005 s-13, E016 s-12, E016 s-17, E022 s-12, E026 s-04, E026 s-18, E027 s-08, E028 s-10, E036 s-03, E037 s-11, E044 s-10, E052 s-11, E060 s-13, E078 s-09, E083 s-02, E086 s-16, E093 s-08, E110 s-07, E114 s-02, E150 s-11, E162 s-02, E178 s-05, E178 s-10, E182 s-03, E188 s-05, E188 s-12, E195 s-11, E199 s-09.
- **Evidence**: eleven recreation groups pasted Lucide path data into overlay `path` shapes to get a chipless, larger or differently colored icon (**seen**); bullets cannot take the accent color (E060, E086, E182, E195); a numbered list numbers every level (E110); the bundled icon sets are outline only (E078).
- **What**: one `chip` definition `{ shape: ShapePreset | none, fill: ColorRef, color: ColorRef, size }` (size in reference px). It goes on a list or group as the default and on `items[]` as an override, beside `icon`. `icon` on overlay shapes and shape blocks (centered in the text rectangle or before the text). Bullet markers: `design.listBullet` takes an object form `{ type, character, color, size }`. Numbering: `Numbering` gains `marker` (a chip behind the digit), `color`, `suffix: none` and a level entry `none`, so a numbered first level can sit over bulleted sub-items. The icon sets gain a filled style where a set ships one (LH-14 icon sources).

```yaml
items:
  - { text: "Track usage", icon: "lucide:activity", chip: { shape: roundRect, fill: light1, color: dark1, size: 72 } }  # new chip
  - { text: "Plain glyph", icon: "lucide:star", chip: { shape: none, color: accent2, size: 48 } }                    # new
numbering: [ { style: arabic, suffix: none, color: accent1, marker: { shape: ellipse, fill: light2 } }, none ]      # new suffix none, color, marker, level none
design: { listBullet: { type: character, character: "●", color: accent1, size: 1.3 } }                              # new object form
shapes:
  - { shape: ellipse, x: 0.42, y: 0.40, width: 0.08, height: 0.142, icon: "lucide:clock" }                          # new icon on an overlay
```

- **Cost**: renderer medium (chip drawing exists; presets, sizes and the drop rules at a set size are new); PPTX small (chips are `ellipse` plus a glyph `a:custGeom`; another preset is the same code; bullet color `a:buClr`, size `a:buSzPct`, numbering `a:buAutoNum` per level); editor small; importer small (read `a:buClr`, `a:buSzPct` and the chip shape back).
- **Not breaking** (`listBullet` gains a form). **Existing**: opf#1307 (icon plumbing), LH-14 (icons). Program FR.
- **Round 1**: kept, widened with N31, N34 and the list findings.

### F5. Typography keys and the eyebrow style (rank 2)

- **Closes** G08, N30; RF06 (the eyebrow half; the engine half is E11).
- **Reach** 369 slides (22 + 347), 125 decks; sample 1,449. Value 268.3, calibrated 409.8, sample 876.2, lift 643. Full 78. **measured**
- **Recreated** (73): D01 s-01, D01 s-02, D02 s-03, D03 s-01, D03 s-02, D03 s-03, D04 s-02, D04 s-10, D05 s-08, D07 s-01, D08 s-01, D10 s-02, D10 s-03, D10 s-04, D11 s-01, D11 s-05, D16 s-01, D17 s-01, E005 s-13, E009 s-14, E010 s-10, E016 s-12, E026 s-04, E027 s-08, E028 s-10, E029 s-09, E037 s-11, E039 s-03, E041 s-16, E043 s-08, E044 s-10, E053 s-06, E058 s-06, E060 s-13, E070 s-07, E080 s-01, E081 s-01, E083 s-02, E086 s-16, E089 s-05, E089 s-24, E093 s-04, E094 s-04, E101 s-10, E103 s-01, E103 s-09, E108 s-41, E110 s-07, E111 s-10, E116 s-01, E117 s-04, E122 s-08, E124 s-02, E126 s-25, E132 s-01, E133 s-07, E139 s-01, E147 s-01, E149 s-07, E162 s-02, E163 s-10, E169 s-19, E175 s-03, E176 s-06, E177 s-14, E182 s-03, E183 s-08, E184 s-03, E187 s-07, E194 s-15, E195 s-07, E195 s-11, E199 s-09.
- **Evidence**: the eyebrow is drawn bold, tracked capitals at 22 px in the primary on every slide that has one; 0.37.1 tag runs honor `color`, `fontSize` and `bold: false` (E132, E108, **seen**), but not tracking or case. Light, medium, semibold and black weights were wanted on 30 of the 99 slides' notes (**seen**); the bundled faces are mostly 400 and 700.
- **What**: on `TextRun` and as block defaults: `weight: 100 to 900`, `tracking` (em), `caps: all | small | none`; on text blocks, shape blocks and overlays: `lineSpacing` (multiple) and `paragraphSpacing`. The eyebrow: `design.tag: { weight, color, tracking, caps, size, chip }` (`chip` from F4 draws N30's filled tag). A theme type scale (opf#1422) is where a deck sets them once.

```yaml
design:
  tag: { weight: 500, color: textSecondary, tracking: 0, caps: none, size: 20 }      # new
title: [ { text: "A quiet title", weight: 300 } ]                                     # new weight
blocks:
  - { text: "Body copy ...", lineSpacing: 1.3, paragraphSpacing: 0.6 }               # new
  - { text: [ { text: "SECTION", tracking: 0.12, caps: all } ] }                     # new
```

- **Cost**: renderer medium (weights need faces: P5); PPTX small for `spc`, `cap`, `a:lnSpc`, `a:spcBef`; a weight other than regular or bold has no DrawingML attribute and is written as the face name ("Roboto Light"): medium; editor small; importer small.
- **Not breaking.** **Existing**: LH-189 (display leading and tracking, in progress), opf#1422, opf#1283. Program FR; the eyebrow default is DD. Phase 1 for tracking, caps, spacing and the eyebrow; weights in phase 2 with P5.
- **Round 1**: kept (F5), widened with N30; ranked 11th then.

### F1. A surface on any block, group or layout region (rank 3)

- **Closes** G01, G02, G03, N03 (and G04 by construction; the validator half is V1).
- **Reach** 616 slides (72 + 544), 174 decks. Value 466.4, calibrated 590.5, sample 460.2, lift 525. Full 55. **measured**
- **Recreated** (67): D01 s-02, D01 s-06, D01 s-07, D01 s-08, D01 s-11, D02 s-01, D02 s-08, D03 s-02, D03 s-04, D03 s-07, D04 s-02, D04 s-06, D05 s-04, D05 s-05, D05 s-07, D06 s-09, D06 s-11, D07 s-02, D07 s-05, D07 s-06, D08 s-05, D08 s-10, D09 s-03, D09 s-04, D09 s-07, D09 s-10, D10 s-02, D10 s-03, D10 s-05, D10 s-12, D11 s-05, D12 s-04, D12 s-09, D12 s-10, D13 s-06, D14 s-02, D14 s-05, D15 s-10, D16 s-02, D16 s-08, D16 s-10, D17 s-04, D17 s-08, E005 s-13, E010 s-10, E022 s-12, E026 s-18, E028 s-10, E037 s-11, E041 s-16, E052 s-11, E053 s-06, E077 s-07, E083 s-02, E093 s-08, E094 s-04, E104 s-09, E106 s-04, E117 s-04, E119 s-12, E149 s-07, E178 s-05, E178 s-10, E179 s-09, E184 s-03, E184 s-17, E195 s-07.
- **Evidence**: the workarounds are back-layer overlays `at` a group, a full-slide path with a rounded hole over a picture background (E026 s-18, E106 s-04), spacer regions as card padding (E026, E178), a scheme slot copied into `dark2` to turn text light (E005), and 65 overlays for one board (E052) (**seen**). A picture surface (N03): composed text on a picture that is not the slide background was reached only by making the picture the background and masking the rest.
- **What**: `surface` on `ContentPayload` (leaf or group) and on a layout `Region`: the shape-block vocabulary (`shape`, `adjust`, `fill`, `stroke`, `opacity`, `shadow`), `padding`, `variant` (a scheme slot, so text colors and the contrast check follow the surface) and `image` (an `ImagePayload` with `fit`, `focus`, `overlay`). String presets: `card`, `emphasis`, `none`.
- **Renames (breaking, recommended)**: `emphasis: true` becomes `surface: emphasis`; `design.contentBox: true` becomes `design.surface: card`.

```yaml
blocks:
  - surface: { fill: "#F4EDE2", stroke: { color: dark1, width: 1 }, shape: roundRect, adjust: { adj: 0.06 }, padding: 24 }  # new
    blocks: [ { text: "Strengths" }, { items: ["First point", "Second point"] } ]
  - surface: { variant: accent2 }                                   # new: text turns light on the accent
    metric: { value: "6.8", label: "Label" }
  - surface: emphasis                                               # was emphasis: true
  - surface: { image: { src: "asset:photo", alt: "Site" }, overlay: { color: dark1, opacity: 0.35 } }   # new (N03)
    blocks: [ { text: "Heading" }, { text: "Body" } ]
design: { surface: card }                                           # was contentBox: true
```

- **Cost**: renderer medium (composition reserves a card inset for contentBox and resolves text colors on the emphasis surface; generalize both); PPTX small (`p:sp` or `p:pic` behind the group, as contentBox cards and overlays are written today); editor medium (a surface control on block, group and region); importer medium (card groups read back as surfaces, which also ends most of the 63 `import/content-card-reflow` findings, I2).
- **Breaking**: the two renames. **Existing**: LH-131 (done, automatic featured card), LH-22 and LH-24 (done, card fill and inset), opf#1281 (parked). Program FR (keys), FA (renames), LH (records that use it).
- **Round 1**: kept, widened with N03.

### F11. Block anchor, cross-axis alignment and distribution; spans and stagger (rank 4)

- **Closes** G43.
- **Reach** 207 slides (18 + 189), 120 decks; sample 904. Value 126.5, calibrated 160.9, sample 483.8, lift 322. Full 12. **measured**
- **Recreated** (50): D01 s-08, D02 s-08, D03 s-02, D05 s-04, D05 s-10, D06 s-07, D06 s-09, D06 s-11, D09 s-10, D11 s-05, D12 s-04, D12 s-10, D14 s-02, D14 s-05, D16 s-08, D17 s-04, E005 s-13, E009 s-14, E022 s-12, E026 s-04, E040 s-16, E052 s-11, E060 s-13, E068 s-09, E078 s-09, E083 s-02, E086 s-16, E103 s-09, E106 s-04, E111 s-10, E114 s-02, E122 s-08, E129 s-11, E133 s-07, E139 s-01, E146 s-09, E149 s-07, E169 s-19, E175 s-03, E176 s-06, E177 s-14, E178 s-10, E182 s-03, E183 s-08, E187 s-07, E188 s-12, E194 s-15, E195 s-07, E195 s-11, E197 s-06.
- **Evidence** (**seen**): what reviewers asked for, in order: content middle-anchored beside a picture or shape (E005, E060, E078, E177, E194 s-15), a person's text packed against the portrait (E009, E133), a pinned block anchored in its grid cell (E068, E184 s-03), entries spread over the height without rules (E162, E182), tracks shared across a row of groups (E195 s-11); spans and stagger come after (E052, E149, E176). A quote stayed high in a middle-anchored region (E103 s-09) is an engine defect (E7).
- **What**: `composition.align: stretch | start | center | end` (cross axis) and `composition.distribute: start | center | end | between` (main axis) on a slide, group or layout `Composition`; `place: start | center | end` on a block overrides it in its own cell; `composition.tracks: shared` lines up the rows of sibling groups. Phase 2: grid `span: { columns, rows }` and `composition.stagger`.

```yaml
composition: { mode: row, align: center }                     # new: picture and list centered on each other
blocks:
  - { image: { src: "asset:photo", alt: "Team" } }
  - { items: ["One", "Two", "Three"], place: center }         # new
  - composition: { mode: column, distribute: between }        # new: entries spread over the height
    blocks: [ { text: "A" }, { text: "B" }, { text: "C" } ]
  - { span: { columns: 2 }, metric: { value: "12,500", label: "Label" } }   # new (phase 2)
```

- **Cost**: renderer medium for align and distribute, large for spans and stagger (the composition solver and its fit loop); PPTX none (geometry); editor medium; importer none.
- **Not breaking.** **Existing**: LH-194 (done: automatic composition centers short blocks), opf#1281 (parked six-column grid), opf#1402, opf#1412. Program FR + LH.
- **Round 1**: F11 split: G43 stays here, G44 (size) moves to F25. Anchor before spans.

### F19. Heading placement: per-side margins, heading-to-body gap, a mark in the heading group (rank 6)

- **Closes** N05, N12; RF01.
- **Reach** 34 slides in the corpus (N05 22, N12 12; 21 decks); RF01 was never a catalog gap, so predictions do not count it: 25 of the 99 recreated round 2 slides show it, sample 646 (**measured** count, **inferred** extrapolation). Sample value 301.2, lift 301.
- **Recreated** (25): E012 s-15, E026 s-04, E028 s-10, E029 s-09, E037 s-11, E043 s-08, E053 s-06, E060 s-13, E080 s-01, E080 s-05, E081 s-01, E086 s-16, E088 s-06, E093 s-04, E094 s-04, E103 s-01, E124 s-02, E146 s-09, E150 s-11, E163 s-10, E166 s-18, E179 s-09, E183 s-08, E184 s-03, E184 s-17.
- **Evidence** (**seen**): titles 13 to 30 px lower and about 7 px further in than the design on nearly every slide with a native title; the grid touches the title with no settable gap (E094); title and subtitle farther apart (E093 s-04, E163); `composition.padding` 0.045 to 0.055 moves the heading up (three groups), but one value for all sides cannot match x and y together (E166) and on one slide enlarged the body instead of insetting it (E169). E080 s-01 would be exact with the inset alone.
- **What**: `composition.padding` takes `{ top, right, bottom, left }` (the `TableCellPadding` shape `ShapePadding` already uses) beside a number; `composition.headingGap` (fraction, like `gap`) sets the space between the heading group and the body; zero padding on a side lets composed tiles run to the edge (N12); `icon` on a slide draws a mark (icon, logo SVG or `asset:` picture) at the top of the heading group, before the tag (N05), with F4's `chip`. **DD question for the owner**: today's default inset (0.08 of the short edge, 57.6 px at 720) against the 0.045 to 0.055 the designs use; decide from before/after sheets.

```yaml
composition: { padding: { top: 0.05, right: 0.07, bottom: 0.06, left: 0.07 }, headingGap: 0.06 }   # new object form, headingGap
icon: "asset:mark"                                                                                   # new on a slide (N05)
```

- **Cost**: renderer small to medium (padding per side through composition; heading gap); PPTX none for geometry, small for the mark (`p:pic` or `a:custGeom`); editor small; importer none.
- **Not breaking** (padding gains a form). **Existing**: LH-62 and LH-147 (decided: the heading keeps the top margin; this item is about the margin's size and sides). Program DD + FR.
- **Round 1**: new.

### F2. Horizontal text alignment on blocks, shape blocks and overlays (rank 7)

- **Closes** G10.
- **Reach** 252 slides (30 + 222), 141 decks. Value 218.6, calibrated 222.3, sample 347.8, lift 285. **measured**
- **Recreated** (40): D01 s-08, D01 s-11, D01 s-12, D03 s-04, D04 s-02, D04 s-10, D07 s-08, D08 s-04, D08 s-09, D09 s-04, D09 s-10, D10 s-06, D11 s-08, D11 s-11, D12 s-09, D13 s-11, D15 s-03, D16 s-06, D17 s-04, D17 s-06, D17 s-08, D17 s-10, E012 s-15, E016 s-12, E022 s-12, E026 s-18, E029 s-09, E036 s-03, E039 s-03, E041 s-16, E052 s-11, E053 s-06, E070 s-07, E088 s-06, E101 s-10, E119 s-12, E124 s-05, E150 s-11, E166 s-18, E188 s-05.
- **Evidence**: the most repeated workaround of round 2: measure each line with the bundled TTF and Pillow and size a centered box to the text so it reads start-aligned (eight groups, **seen**); it breaks on any edit or font change.
- **What**: `align: start | center | end` (the values of `TableCellStyle.align` and `Caption.align`) on `ContentPayload` and `OverlayShape`; on a `TextRun` paragraph for mixed alignment in one shape (E041's quote and attribution).

```yaml
shapes:
  - { shape: rightArrow, x: 0.04, y: 0.27, width: 0.47, height: 0.12, align: start, padding: { left: 24 }, text: "Plan the rollout" }   # new align
blocks:
  - { metric: { value: "42%", label: "Margin" }, align: start }                                                                         # new
```

- **Cost**: renderer small; PPTX small (`a:pPr algn`); editor small; importer small. **Not breaking.** Program FR.
- **Round 1**: kept.

### F9. Chart axes, gridlines, data labels and heading (rank 8)

- **Closes** G26, G27, G28, N20; RF19.
- **Reach** 241 slides (26 + 215), 127 decks. Value 186.6, calibrated 236.2, sample 280.3, lift 258. Full 29. **measured**
- **Recreated** (38): D01 s-11, D02 s-06, D02 s-07, D03 s-07, D03 s-11, D04 s-05, D07 s-05, D07 s-06, D07 s-08, D07 s-10, D08 s-07, D09 s-02, D10 s-05, D10 s-08, D12 s-04, D12 s-07, D13 s-06, D14 s-06, D15 s-07, D15 s-09, D16 s-06, D17 s-10, E012 s-15, E013 s-08, E016 s-17, E058 s-05, E058 s-06, E077 s-07, E089 s-05, E089 s-24, E093 s-08, E106 s-04, E116 s-10, E139 s-08, E142 s-12, E164 s-17, E179 s-09, E194 s-04.
- **Evidence**: a reference line at 100 used to force an axis maximum draws a short floating rule (E089 s-24); value axis hidden whenever data labels are on (E089, E116); gridlines cannot be turned off (E139); outside two-level doughnut labels drawn as overlays at measured radii (E058, E089 s-05); chart text stays the secondary text color on a mid-tone gradient (E179) (**seen**). Already there (round 1 said not): `caption: { position: above }` gives a heading above the plot (G27 partly closed).
- **What**: `chart.axes.value` and `chart.axes.category`: `{ min, max, step, labels, line, gridlines: major | minor | none, labelSize }`; `chart.title` (native `c:title`); `chart.textColor`; `dataLabels.position: outside-end` on doughnut with `content: [category, value]`, `separator: "\n"`, `sizes: [small, large]`; `dataLabels.frame` for a badge label (N20); `smooth`, `markers`, `holeSize`, `firstSliceAngle`, `gapWidth`, `barRadius`.

```yaml
chart:
  type: doughnut
  title: "Support by source"                                                                   # new
  holeSize: 0.6                                                                                # new
  dataLabels: { content: [category, value], separator: "\n", position: outside-end, sizes: [small, large] }   # outside-end on doughnut, sizes: new
  textColor: light1                                                                            # new
---
chart: { type: column, axes: { value: { max: 100, step: 25, gridlines: none, labels: true } }, gapWidth: 60 }   # new
```

- **Cost**: renderer medium; PPTX small for axes (`c:scaling`, `c:delete`, `c:majorGridlines`, `c:txPr`), title, gap width and smoothing; outside doughnut labels have no native position and need `c:dLbl/c:layout/c:manualLayout`: medium; a badge label is a data label shape (an Office 2013 chart extension, **inferred**, to verify): medium; editor small (`setChartOptions`); importer small.
- **Not breaking.** **Existing**: opf#1277, opf#1295, LH-110 (reference lines, awaiting qualification). Program FR.
- **Round 1**: kept; series styles split out into F22.

### F6. Rules under the heading and between blocks (rank 9)

- **Closes** G11.
- **Reach** 355 slides (25 + 330), 117 decks. Value 207.8, calibrated 290.7, sample 208.5, lift 250. Full 34. **measured**
- **Recreated** (35): D01 s-08, D03 s-06, D04 s-05, D07 s-01, D07 s-02, D07 s-08, D08 s-01, D08 s-02, D09 s-01, D09 s-02, D09 s-10, D13 s-01, D13 s-02, D13 s-10, D14 s-03, D14 s-08, D15 s-09, E005 s-13, E040 s-16, E052 s-11, E080 s-05, E089 s-05, E089 s-24, E103 s-09, E116 s-01, E117 s-04, E132 s-01, E146 s-09, E147 s-01, E166 s-18, E178 s-05, E178 s-10, E179 s-09, E183 s-08, E184 s-03.
- **What**: `HeadingRegion.rule: above | below | none | { position, width, color, gap }` (today a boolean meaning above) and the same as `design.titleRule`; `rule: above | below` on a block (a hairline in the gap before or after it).

```yaml
design: { titleRule: { position: below, width: 120, color: accent1, gap: 24 } }   # new
blocks:
  - { text: "First note" }
  - { text: "Second note", rule: above }                                          # new
```

- **Cost**: small everywhere (a native line shape). **Breaking**: `rule` boolean to enum or object. Program FR + LH (cover records without a rule).
- **Round 1**: kept.

### F7. Metric value color and label place; ring and bar gauges (rank 10)

- **Closes** G05, G31, N22.
- **Reach** 301 slides (27 + 274), 141 decks. Value 215.4, calibrated 246.1, sample 227.6, lift 237. Full 25. **measured**
- **Recreated** (38): D01 s-11, D03 s-07, D04 s-02, D04 s-06, D05 s-04, D06 s-09, D06 s-11, D07 s-06, D08 s-05, D09 s-03, D10 s-03, D10 s-08, D10 s-09, D12 s-04, D13 s-10, D14 s-02, D14 s-03, D14 s-05, D15 s-02, D15 s-09, D16 s-05, D16 s-08, D17 s-08, E016 s-17, E028 s-10, E037 s-11, E040 s-16, E053 s-06, E058 s-05, E080 s-05, E089 s-05, E089 s-24, E104 s-09, E122 s-08, E164 s-17, E178 s-10, E185 s-05, E199 s-09.
- **Evidence**: three progress rings drawn from an `ellipse` track and an `arc` preset with `adj2 = 270 + 3.6 x percent` (E028, E037, E080 s-05; exact and native, but not a metric) (**seen**); a lone metric drew the value white and the label small where the design wants the primary (E080 s-05 intended probe, E185).
- **What**: `metric.color`, `metric.labelPosition: below | above`, `metric.divider: true`; `metric.gauge.shape: arc | ring | bar` with `thickness`, `track` (ColorRef). `bar` is N22's thermometer (vertical bar with scale, value and target). Alignment from F2, tile fill from F1.

```yaml
metric:
  value: 0.84
  format: "0%"
  label: "Funding"
  color: dark1                                                   # new
  labelPosition: above                                           # new
  gauge: { min: 0, max: 1, shape: ring, thickness: 0.18, track: light2 }   # new shape, thickness, track
```

- **Cost**: renderer small (color, label order) and medium (ring and bar layout, center text fit); PPTX small (the half gauge is already two `blockArc` shapes; a ring is the same preset; a bar is `rect` shapes); editor small; importer small.
- **Not breaking.** **Existing**: FR-07 (done: half gauge). Program FR.
- **Round 1**: kept, widened with N22.

### F10. Pictures on the overlay layer; per-side picture inset (rank 11)

- **Closes** G17, G18, G21.
- **Reach** 271 slides (30 + 241), 135 decks. Value 185.3, calibrated 259.7, sample 189.1, lift 224. Full 35. **measured**
- **Recreated** (27): D01 s-01, D02 s-01, D03 s-01, D08 s-05, D08 s-10, D10 s-03, D11 s-01, D13 s-11, D14 s-06, D14 s-11, D17 s-01, D17 s-11, E005 s-13, E010 s-10, E026 s-18, E027 s-01, E029 s-09, E060 s-13, E077 s-07, E086 s-16, E093 s-08, E106 s-04, E111 s-10, E126 s-25, E129 s-11, E147 s-01, E176 s-06.
- **Evidence**: a collage of masked portraits among flat shapes (E027 s-01, route grade close-visible); a monitor built from five back-layer shapes around a screenshot because a frame picture cannot sit over another picture (E111); a thin white margin around a placed picture drawn as three white overlay strips (E086, E126, E129) (**seen**). In the corpus the original device mockup is often one picture (inventory), so a frame picture over a screenshot is the general case.
- **What**: `image` on `OverlayShape` (an `ImagePayload` with `fit`, `focus`, `recolor`, `opacity`, the overlay `shape` as the mask), front or back layer, placed by `x/y/width/height` or `at`. `ImagePlacement.inset` becomes a number (px) or `{ top, right, bottom, left }`. A gallery set of device-frame pictures (records, not keys) covers G21.

```yaml
shapes:
  - { image: { src: "asset:frame-laptop", alt: "Laptop" }, at: { block: screen, edge: center, width: 1.18, height: 1.3 }, layer: front }   # new
blocks:
  - { id: screen, image: { src: "asset:screen", alt: "App" }, aspectRatio: 1.6 }
  - { image: { src: "asset:band", alt: "Band" }, placement: { edge: top, size: 0.475, inset: { left: 10, right: 10, top: 10 } } }        # inset object: new
```

- **Cost**: renderer medium (the overlay layer draws pictures with the image block's crop and mask code); PPTX small (`p:pic` with `a:prstGeom`); editor medium (insert, drag, crop on the slide); importer small (a free `p:pic` becomes an overlay picture instead of a block).
- **Breaking**: `inset` boolean to number or object. **Existing**: LH-34 (image callouts, review), SH-27 (done: signed overlay origins). Program FR.
- **Round 1**: kept; G21 moved in from the exclusions.

### F3. Display titles keep their asked size (rank 13)

- **Closes** G06.
- **Reach** 140 slides (25 + 115), 101 decks. Value 112.7, calibrated 149.3, sample 221.2, lift 185. Full 26. **measured**
- **Recreated** (36): D01 s-01, D02 s-01, D02 s-08, D03 s-01, D04 s-01, D04 s-02, D05 s-01, D06 s-01, D07 s-01, D08 s-01, D09 s-01, D09 s-10, D09 s-11, D10 s-01, D11 s-01, D12 s-01, D13 s-01, D14 s-01, D14 s-08, D15 s-01, D16 s-01, D16 s-10, D17 s-01, E027 s-01, E027 s-08, E036 s-03, E080 s-01, E081 s-01, E116 s-01, E121 s-01, E126 s-25, E139 s-01, E147 s-01, E178 s-05, E188 s-05, E195 s-11.
- **Evidence** (**seen**, sizes as the notes measured them): a 109 pt title run drew about 60 px (E027), 75 pt two lines about 57 pt (E116), 116 pt about 66 pt (E121), 56 pt about 30 pt (E126), 67.5 pt about 45 px (E139), 51.6 pt 44 px (E147); a five-line display title fitted to three lines at 28 pt (E178). Overlay runs keep 116 pt and 210 pt (E121, E068), so the cap is the heading box. Four of the nine calibration downgrades are covers and statements whose title had to be a text block for this reason.
- **What**: a run `fontSize` on `Slide.title` is honored: the heading box grows to hold it on as many lines as the words take, the body composes in the rest, and the fit shrinks only when the slide cannot hold it (with `opf/text-shrunk`, LH-190). `design.titleSize: auto | display | <points>` for decks and themes.

```yaml
design: { titleSize: display }                        # new: deck-wide display titles on covers
slides:
  - layout: cover
    title: [ { text: "Annual\nReview", fontSize: 96 } ]   # honored on two lines (behavior change)
```

- **Cost**: renderer medium (heading box sizing with covers and `titlePosition: start`); PPTX small; editor small; importer small.
- **Behavior change** of `Slide.title`, not a rename. **Existing**: LH-188 and LH-189 (in progress, display growth by length), opf#1301, opf#1422. Program DD + FR.
- **Round 1**: kept.

### F8. Chart colors: author colors kept, per-point and highlight colors, export equals preview (rank 15; merges round 1 E1)

- **Closes** G23, G24, G25.
- **Reach** 142 slides (22 + 120), 89 decks; sample 340. Value 85.0, calibrated 102.9, sample 177.1, lift 177. **measured**
- **Recreated** (31): D02 s-05, D02 s-06, D02 s-07, D03 s-07, D04 s-05, D04 s-09, D05 s-04, D05 s-08, D06 s-09, D07 s-05, D07 s-06, D08 s-07, D10 s-04, D10 s-05, D10 s-08, D13 s-06, D14 s-06, D16 s-08, D16 s-10, E013 s-08, E016 s-17, E039 s-03, E058 s-05, E077 s-07, E106 s-04, E116 s-10, E139 s-08, E142 s-12, E164 s-17, E179 s-09, E194 s-04.
- **Evidence** (**seen**, colors as written in the notes): pale pastels darkened until muddy (E013, E142, E116), lighter forecast bars drawn darker than the actuals so the emphasis inverts (E106), a quiet light line drawn near black (E139), one author color given two different replacements in two sibling charts (E058), an offset series meant to be invisible forced to gray (E044). The PPTX on a gradient slide writes the adjusted color while the preview keeps the author's (E179 s-09; round 1 E1, confirmed in PowerPoint, `native/report.md` section 5). Per-point color only through a stacked chart with diagonal data (E013, E106).
- **What**:
  - Default (DD, behavior change): colors the author wrote in `chart.colors` or `highlight.color` are drawn as written; the validator keeps `opf/chart-colors-adjusted` as a warning naming the contrast. Colors the engine picks still meet 3:1. `chart.colorContrast: adjust` asks for today's behavior.
  - The export computes against the same background as the preview (the G25 bug), and against the surface the chart sits on (F1).
  - `colorBy: series | category`; `highlight.color`, `highlight.mutedColor`.

```yaml
chart:
  type: column
  colorBy: category                                            # new (c:varyColors + c:dPt)
  colors: ["#E3AFA7", "#E3AFA7", "#E3AFA7", accent2]            # drawn as written (default change)
  highlight: { categories: ["2026"], color: accent2, mutedColor: "#B5A06A" }   # new color keys
  colorContrast: adjust                                        # new, opt-in
```

- **Cost**: renderer small; PPTX small (`c:varyColors`, `c:dPt`; one background source); editor small; importer medium (read `c:dPt` and colors back: 24 `import/chart-option-adapted` and 9 `import/color-reference-changed` findings, I3).
- **Breaking**: a default change (author colors no longer darkened). **Existing**: none. Program DD + FR.
- **Round 1**: F8 and E1 merged: one decision (whose color wins) and one code path.

### F25. A size on picture and shape blocks in a composed slide (rank 17)

- **Closes** G44.
- **Reach** 111 slides (3 + 108), 80 decks; sample 444. Value 104.4, calibrated 107.8, sample 222.8, lift 165. Single change on 7. **measured**
- **Recreated** (20): D12 s-06, D16 s-05, D17 s-08, E029 s-09, E040 s-16, E043 s-08, E053 s-06, E058 s-05, E078 s-09, E080 s-05, E082 s-06, E093 s-04, E101 s-10, E106 s-02, E117 s-04, E117 s-10, E163 s-10, E175 s-03, E178 s-05, E183 s-08.
- **Evidence** (**seen**): small pictures in groups steered with group padding at its maximum, spacer shape blocks (which export as empty shapes and trigger a reading-order warning, E175) or weights; one centered small picture needed a 3 x 3 custom layout of spacer regions (E106 s-02, exact anyway).
- **What**: `size: { width, height, widthPx, heightPx }` on picture and shape blocks (the names `OverlayAnchor` uses): fractions of the cell or reference px; composition keeps the rest of the cell and places the block by F11's `place`.

```yaml
blocks:
  - { image: { src: "asset:portrait", alt: "Portrait" }, shape: ellipse, aspectRatio: 1, size: { widthPx: 150 } }   # new
  - { shape: rightArrow, size: { width: 0.6 }, align: start, text: "Step three" }                                  # new
```

- **Cost**: renderer medium (composition honors a fixed size and redistributes); PPTX none; editor small; importer small. **Not breaking.** **Existing**: LH-187 (done, side portraits grow). Program FR + LH.
- **Round 1**: split out of F11 (it had 3 slides then).

### F17. Title-less slides and a title below the body (rank 19)

- **Closes** G49.
- **Reach** 166 slides (4 + 162), 96 decks. Value 87.6, calibrated 137.9, sample 127.7, lift 133. Full 25. **measured**
- **Recreated** (14): D03 s-02, D09 s-04, D10 s-06, D12 s-06, E005 s-13, E041 s-16, E068 s-09, E106 s-02, E117 s-10, E121 s-01, E122 s-08, E178 s-05, E179 s-15, E185 s-05.
- **What**: `design.titleVisible: false` keeps the title for navigation, the outline and the PowerPoint title placeholder (written hidden or off-slide) while drawing none; `design.titlePosition: bottom` (E187: a statement under a picture). With F3 most statement and cover slides need neither.

```yaml
title: "Market map"
design: { titleVisible: false }     # new
---
design: { titlePosition: bottom }   # new value
```

- **Cost**: small everywhere. **Not breaking.** Program FA + LH. **Round 1**: kept, promoted from last.

### F13. Tables: table style, column widths, row height, icon cells, featured column, cell corner text (rank 21)

- **Closes** G41, N11, N18; RF09 (anchors to cells, with F14).
- **Reach** 91 slides (8 + 83), 76 decks. Value 96.9, calibrated 141.3, sample 97.5, lift 119. Full 51. **measured**
- **Recreated** (11): D04 s-09, D08 s-08, D09 s-07, D11 s-03, D12 s-11, D14 s-09, D17 s-11, E074 s-13, E114 s-02, E129 s-11, E197 s-06.
- **Evidence** (**measured** line counts): 1,160 lines (E074), 575 lines for 18 cells (E129), 1,361 lines for 40 cells (E197), because every cell restates its style; rating glyphs as overlay paths at measured cell centers (E197, E074); a raised featured column as four overlays (E074).
- **What**: `table.style: { header, body, banded }` (`TableCellStyle`); `columns[].width` (share); `rowHeight` or `fill: true`; `cellSpacing`; a cell value `{ icon }`; `table.featured: { columns: [n], raise, outline, gap }` (N11); a cell may hold paragraphs with their own alignment (N18's corner day number).

```yaml
table:
  style: { header: { fill: accent1, color: light1, bold: true }, body: { fill: light1, align: center }, banded: true }   # new
  columns: [ { name: "Feature", width: 0.3 }, "Ours", "Standard" ]                                                       # width: new
  rowHeight: 70                                                                                                         # new
  featured: { columns: [1], raise: 18, outline: accent1 }                                                               # new (N11)
  rows: [ ["Ability", { value: { icon: "lucide:thumbs-up" } }, { value: { icon: "lucide:thumbs-down" } }] ]             # icon cell: new
```

- **Cost**: renderer medium; PPTX small for widths and heights (`a:gridCol w`, `a:tr h`) and a real `a:tblStyle` (opf#1294); icon cells are not native in a table cell (a picture over the cell, kept with the table in a group): medium; the raised column is drawn shapes behind the table: medium; editor small (`setTableStyle` exists); importer small.
- **Not breaking.** **Existing**: opf#1294, FR-07 (done: `colorScale`). Program FR.
- **Round 1**: kept, widened with N11, N18 and icon cells.

### F12. Bubble chart, labeled scatter with quadrant lines, radial bar chart

- **Closes** G29, G30, N07, N29. Reach 75 slides (4 + 71), 61 decks; lift 88; single change on 4. **measured**
- **Recreated** (8): D07 s-08, D15 s-07, D16 s-06, D17 s-10, E039 s-03, E058 s-06, E093 s-08, E101 s-10. All four round 2 slides are close-drawn and would be close-minor as charts (**seen**).
- **What**: `type: bubble` with `mapping.size`; `type: radial-bar` (N07); on scatter `dataLabels.content: [label]` with `mapping.label`, `referenceLines` with `axis: x | y`, `quadrants: { labels }` (N29 axis-end labels).

```yaml
chart: { type: bubble, mapping: { x: Reach, y: Growth, size: Size, label: Name }, referenceLines: [ { axis: x, value: 0 }, { axis: y, value: 0 } ] }   # new
chart: { type: radial-bar, data: { columns: ["Channel", "Share"], rows: [["Web", 0.62], ["Store", 0.41]] } }                                        # new
```

- **Cost**: renderer medium; PPTX small (`c:bubbleChart` is native; quadrant lines as extra scatter series; a radial bar is a multi-series `c:doughnutChart` with transparent remainders, **inferred**, to verify); editor small; importer small. Program FR. Phase 3. **Round 1**: kept, widened with N07, N29.

### F20. Deck-level decoration on the slide master; footer furniture style

- **Closes** N01; RF13. Reach 97 slides, 13 of 200 decks (a deck-level gap: count decks, not slides). Lift 78. **measured**
- **Recreated** (6): E142 s-12, E162 s-02, E175 s-03, E194 s-04, E194 s-15, E199 s-09.
- **What**: `design.decoration: [OverlayShape]` on a deck, theme or layout `design`, drawn behind every slide's content; a slide's `design.decoration: []` turns it off. Footer items take `height` and a backing `chip` (F4) for a wordmark on a tag.

```yaml
design:
  decoration:                                                        # new
    - { shape: rect, x: 0, y: 0.06, width: 0.012, height: 0.1, fill: accent1 }
    - { path: { d: "M0 0 C40 10 80 60 120 40", viewBox: "0 0 120 60" }, x: 0.86, y: 0.84, width: 0.12, height: 0.12, stroke: { color: accent2, width: 2 }, fill: none }
  footer: { start: { image: "asset:wordmark", height: 28, chip: { shape: rect, fill: light1 } } }   # new height, chip
```

- **Cost**: renderer small; PPTX small (shapes in the slide master or layout `p:spTree`, native and editable once); editor medium (edit decoration for all slides); importer medium (master shapes read back as decoration, not dropped). **Not breaking.** **Existing**: CE-13 (brand-kit composition and drift). Program FR + CE. Phase 2. **Round 1**: new.

### F14. Overlay anchors: corners, outset, clip, table cells, a picture's drawn frame

- **Closes** G14, N32; RF07, RF09. Reach 73 slides (13 + 60), 56 decks; lift 91. **measured**
- **Recreated** (19): D01 s-07, D05 s-05, D05 s-07, D05 s-10, D11 s-05, D11 s-08, D15 s-10, D16 s-02, D17 s-04, E005 s-13, E027 s-01, E037 s-11, E052 s-11, E068 s-09, E074 s-13, E111 s-10, E147 s-01, E184 s-03, E197 s-06.
- **What**: `OverlayAnchor.edge` adds `top-start | top-end | bottom-start | bottom-end`; `at.outset` (px); `at.clip: true` clips the overlay to its block (N32, today done by clipping polygons in a script, E184); `at.cell: [row, column]` and `at.column` on a table block (RF09); an anchor at a contained picture uses its drawn frame, not the composed box (RF07, an engine fix).

```yaml
shapes:
  - { shape: ellipse, at: { block: card2, edge: top-start, offset: -20, widthPx: 40, heightPx: 40 }, text: "2" }   # new corner
  - { path: { d: "M0 0 L1 1", viewBox: "0 0 1 1" }, at: { block: card, edge: center, width: 1, height: 1, clip: true } }   # new clip
  - { icon: "lucide:check", at: { block: grid, cell: [2, 3], widthPx: 28, heightPx: 28 } }                         # new cell anchor
```

- **Cost**: small (anchor math; clipping precomputed into the path); PPTX small; editor small; importer none. **Existing**: SH-04, SH-25 (done). Program FR + SH. Phase 3 (F1 removes most of the outset need). **Round 1**: kept, widened.

### F16. Quote marks, frame and attribution mark

- **Closes** G51, N19. Reach 70 slides (5 + 65), 61 decks; lift 67. Recreated (7): D06 s-14, D08 s-09, D11 s-11, E041 s-16, E103 s-09, E179 s-15, E184 s-03. **measured**
- **What**: `quote.marks: hanging | inline | none | { color, size, hang }`; `quote.frame: ShapePreset`; `quote.mark` (an `asset:` picture beside the attribution, N19); `quote.attributionPlacement: below | bottom-end`.

```yaml
quote: { text: "...", attribution: "Name", marks: { color: accent1, size: 1.5, hang: true }, frame: wedgeRectCallout, mark: "asset:logo" }   # new
```

- **Cost**: small (renderer; PPTX native preset and `p:pic`; editor; importer). Program FR + LH. Phase 3. **Round 1**: kept, widened with N19.

### F15. Radial and path gradients on slide backgrounds

- **Closes** G22. Reach 55 slides (5 + 50), 24 decks; lift 55. Recreated (8): D01 s-01, D01 s-07, D14 s-01, D14 s-03, D14 s-09, E036 s-03, E121 s-01, E185 s-05. **measured**
- **Evidence**: back-layer ellipses with radial alpha gradients are exact and native, but the stops must end by about 0.62 because the gradient circle reaches past the ellipse (E185, E028 notes, **seen**).
- **What**: `GradientBackground.gradient.type: linear | radial | rectangle | shape` with a `center` (the schema says "a shape fill's Gradient also takes radial and path types; a background does not").

```yaml
background: { type: gradient, gradient: { type: radial, center: { x: 1, y: 0 }, stops: [ { color: "#FD8A21", position: 0 }, { color: "#24162C", position: 1 } ] } }   # radial on a background, center: new
```

- **Cost**: small (renderer; PPTX `a:gradFill` with `a:path path="circle"` on `p:bg`; editor; importer). Part of opf#1275 (one fill vocabulary, parked by the owner on 2026-11-25). Program FA. Phase 2. **Round 1**: kept.

### F22. Series style: dash, outline and translucent fills, stacked combo, emphasized slice

- **Closes** N04, N14, N17, N26. Reach 49 slides, 37 decks; lift 24. Recreated (2): E016 s-17, E164 s-17. **measured**
- **What**: `chart.series: [{ name, dash, fill: none | ColorRef, stroke, opacity, from }]` (`from` = the category from which a dashed or paler style applies: actuals then forecast); `chart.columnGrouping: stacked` on combo (N26); `explode` or `emphasis` per slice for N17.

```yaml
chart:
  type: combo
  lineSeries: ["Spend"]
  columnGrouping: stacked                                                          # new (N26)
  series: [ { name: "Forecast", dash: dash, from: "2027" }, { name: "Base", fill: none, stroke: accent1 } ]   # new (N04, N14)
```

- **Cost**: renderer medium; PPTX small (`c:spPr a:ln a:prstDash`, `a:noFill`, alpha, per-point `c:dPt` for "from"; stacked `c:barChart` in a combo); a slice with a larger radius has no DrawingML element: drawn, or left out (**inferred**); editor small; importer small. Program FR. Phase 2. **Round 1**: split out of F9; new gaps.

### F23. Pictogram (unit) chart

- **Closes** N02, N35. Reach 41 slides, 37 decks; lift 37; all three round 2 recreations are close-drawn (E040 s-16, E122 s-08, E199 s-09) and two reviewers named it the single change. **measured**, **seen**
- **Evidence**: 120 and 30 overlay glyph paths at computed positions; the partial glyph is a stroke with a hard-stop gradient (exact in preview and PPTX) (**seen**).
- **What**: `metric.pictogram: { icon, count, columns }` for one value, and `chart.type: pictogram` for several rows (value label at the start).

```yaml
metric: { value: 0.38, format: "0%", label: "Share", pictogram: { icon: "lucide:user", count: 60, columns: 10 } }   # new
```

- **Cost**: renderer medium; PPTX medium (a group of glyph `a:custGeom`; no native chart, so the data lives only in OPF); editor small; importer medium. Program FR. Phase 2.

### F24. Text on a curve

- **Closes** N21. Reach 6 slides; recreated E043 s-08, E117 s-10 (144 one-glyph rotated boxes on E117, **seen**). Lift 20.
- **What**: `textWarp: { preset: archUp | archDown | circle, adjust }` on shape blocks and overlays.
- **Cost**: renderer medium (warp geometry); PPTX small (`a:bodyPr/a:prstTxWarp`, native); editor small; importer small. Program SH. Phase 3.

### F18. Pattern scale: dropped

- G52: 13 slides, 10 decks (1 + 12). DrawingML preset patterns have no scale (**inferred**); a tiled picture background (`ImageBackground.fit: tile`, exists) at the wanted scale is the route. No key.

---

## 4. Layouts and records

### L3. Heading placement and cover records; start column share (rank 12)

- **Closes** G42, G50. Reach 273 slides (20 + 253), 136 decks. Value 162.2, calibrated 229.1, sample 183.1, lift 206. **measured**
- **Recreated** (38): D01 s-01, D01 s-08, D02 s-07, D03 s-06, D03 s-07, D04 s-01, D05 s-04, D05 s-07, D08 s-01, D09 s-01, D09 s-02, D10 s-01, D10 s-08, D10 s-12, D11 s-01, D11 s-09, D13 s-01, D14 s-02, D17 s-01, E009 s-14, E010 s-10, E022 s-12, E027 s-01, E078 s-09, E080 s-01, E081 s-01, E082 s-06, E089 s-05, E089 s-24, E108 s-41, E117 s-04, E132 s-01, E133 s-07, E169 s-19, E178 s-10, E182 s-03, E184 s-03, E195 s-07.
- **Evidence** (**seen**): custom layout records were written for a middle-anchored section without a rule (E010, E108: exact with it), a cover with headings at the top (E081), a title over the chart column only (E037, E089), a title column beside a side card (E178), and a centered cover beside a placed picture (E139). Bento and card boards hit the three-level nesting limit (E182, E184).
- **What**: catalog records: `section-centered` (middle, no rule), `cover-top`, `cover-middle`, `chart-under-title` (title over one column); `design.titlePosition: { position: start, size: 0.33 }`; raise the nesting limit to four or let a group carry its own composition inside a region (already the workaround).

```yaml
design: { titlePosition: { position: start, size: 0.33 } }   # object form: new
layout: section-centered                                     # new record
```

- **Cost**: records small; the share is a small renderer change; PPTX none (the layout's placeholders); editor small. **Breaking**: `titlePosition` string to string or object (additive). **Existing**: opf#1282 (side-title records). Program LH. **Round 1**: kept.

### L4. Timeline styles and gantt rows (rank 14; split from round 1 L2)

- **Closes** G36, G40, N10, N25, N28. Reach 138 slides (7 + 131), 107 decks. Value 204.0, calibrated 234.1, sample 132.7, lift 183. Full 67; single change on 6. **measured**
- **Recreated** (11): D01 s-12, D04 s-11, D11 s-04, D13 s-09, D15 s-06, E036 s-03, E044 s-10, E088 s-06, E119 s-12, E124 s-05, E178 s-10. Every round 2 one is close-drawn, drawn with 26 to 655 lines of overlays (**measured** `opfLines`).
- **Evidence**: the intended `timeline` gives a clean timeline in one line of data, in another style (E088, E119 probes, close-visible); Mermaid `gantt` draws native bars but in one color with a fixed look (E044, E124); a stacked-bar gantt failed because a transparent offset series is drawn gray (E044, E5).
- **What**: `timeline.style: { stems, axis: full | content, marker: dot | ring | badge, labels: start | center, alternate }`; `timeline.caps: { start, end }` (N10); `timeline.phases: [{ label, to }]` drawn as the axis band (N25); events take `color` and `icon` (N28); `timeline.style: gantt` draws events with `duration` as bars on rows, label inside, duration at the end.

```yaml
timeline:
  style: { stems: true, axis: full, marker: ring, labels: start, alternate: true }     # new
  caps: { start: "Start", end: "Goal" }                                                # new (N10)
  events:
    - { when: "Q1", what: "Pilot", color: accent2, icon: "lucide:rocket" }             # color, icon: new
---
timeline: { style: gantt, events: [ { what: "Preparation", when: "2026-07-01", duration: 45, color: accent2 } ] }   # gantt: new
```

- **Cost**: renderer medium; PPTX small (shapes); a gantt can be a native stacked bar chart with a no-fill first series (**inferred**), which needs E5's transparent-series fix; editor small; importer small. **Existing**: LH-16 (durations, review), LH-41, LH-121. Program LH + FR. **Round 1**: split out of L2; G36 moved from L1.

### L1. New arrangements (rank 16)

- **Closes** G32, G33, G34, G35, G37, G38, N09, N24. Reach 158 slides (22 + 136), 109 decks; lift 169. Per gap (both rounds, **measured**): stairs G37 72, hub and spoke G32 42, nested circles N09 16, path G38 11, linked rings G33 7, converging bands G34 6, funnel bands N24 4, honeycomb G35 2.
- **Recreated** (23): D02 s-04, D03 s-04, D04 s-10, D06 s-04, D07 s-07, D09 s-04, D10 s-06, D10 s-12, D12 s-06, D13 s-05, D15 s-03, D15 s-05, D17 s-03, D17 s-06, E012 s-15, E022 s-12, E029 s-09, E043 s-08, E117 s-10, E150 s-11, E166 s-18, E177 s-14, E188 s-05.
- **What**: `Region.arrangement` values `stairs`, `radial`, `nested`, `rings`, `converging`, `honeycomb`, `path`, `funnel`, each from a list of 3 to 8 entries (the first entry is the hub of `radial` and the core of `nested`). Start with **stairs, radial (hub and spoke) and nested circles** (130 slides).

```yaml
layout: radial                      # new record over Region.arrangement: radial
items:
  - { text: "Platform" }            # hub
  - { text: "Save hours", icon: "lucide:clock" }
  - { text: "Clear pricing", icon: "lucide:tag" }
```

- **Cost**: renderer medium each; PPTX native shapes and glued connectors (E188: glued connectors pick the facing sites already, **seen**), live SmartArt where OPF's drawing matches (SH-19); editor medium; importer medium. **Existing**: opf#1310, SH-19 and SH-24 (done). Program LH + SH. Phase 2. **Round 1**: kept, ranked third then; G36 moved to L4.

### L2. Richer arrangement entries and node styling (rank 18)

- **Closes** G39, N06, N16, N27. Reach 163 slides (8 + 155), 108 decks; lift 143. Recreated (11): D01 s-06, D03 s-06, D05 s-10, D06 s-07, D06 s-14, D11 s-08, D13 s-03, E070 s-07, E082 s-06, E177 s-14, E184 s-17. **measured**
- **Evidence**: the 0.37.1 `chevrons` layout already wraps five steps into two rows (E070 intended probe, close-visible); missing are the half-step offset, step fills and label weight; venn set sizes and outline color (E082) (**seen**).
- **What**: entries keep `description`, `icon`, `image` (N16) and take `color`; `arrangementStyle: { fill: ramp | per-entry, stroke, labelWeight, wrap: offset }`; `phases` under a flow (N27).

```yaml
layout: chevrons
design: { arrangementStyle: { fill: ramp, wrap: offset, stroke: accent2 } }   # new
items: [ { text: "Find", color: accent1 }, { text: "Win", image: "asset:face" } ]   # color, image: new
```

- **Cost**: renderer medium; PPTX small to medium (SmartArt carries per-node color and text); editor small; importer small. **Existing**: LH-198 (done), opf#1304. Program LH + SH. Phase 2. **Round 1**: kept without timelines.

### L5. Board and bento records

- **Closes** N15. Reach 11 slides, 6 decks; recreated E052 s-11 (65 overlays). Records over F1 and F11 (columns of groups with surfaces and spans). Phase 3. Program LH.

---

## 5. Engine fidelity

### E3. Shape and overlay text fit (rank 5)

- **Closes** G45. Corpus reach 16 slides (10 + 6), 13 decks, because predictions cannot see it: 0 predicted on the 19 recreated round 2 slides that show it; sample 507. Sample value 304.1. **measured**
- **Recreated** (29): D05 s-10, D06 s-04, D06 s-07, D08 s-04, D08 s-08, D10 s-08, D11 s-08, D15 s-05, D17 s-03, D17 s-06, E013 s-08, E036 s-03, E039 s-03, E044 s-10, E052 s-11, E058 s-06, E068 s-09, E088 s-06, E093 s-04, E093 s-08, E117 s-10, E124 s-05, E139 s-08, E150 s-11, E166 s-18, E177 s-14, E184 s-17, E197 s-06, E199 s-09.
- **Evidence** (**seen** by seven groups independently, numbers from their notes): an overlay box needs about 2.2 times the font size in height (1.6 to 1.8 in some notes); at 1.6 the engine reports `opf/text-overflow` and draws the run smaller (38 false findings on E052, 145 on E117, 12 on E093). Under the 12 pt floor the preview draws 12 pt and the PPTX writes the authored size (E124 9.6 pt, E036 15 pt drawn 11 pt in a short box, E068); confirmed in PowerPoint (`native/report.md`, finding 6; `native/report2.md`: 33 shapes in 4 decks, and shape text the preview fitted to its shape a different size in PowerPoint, up to a third, E177 s-14, E068 s-09; P7). Sibling shapes draw the same run size at 24 and 28 px (E177); table runs at 15 pt drawn about 11 pt (E197); text in an ellipse wraps in the inscribed rectangle (E150).
- **What**: a run size is honored in any box at least 1.3 times its line height (PowerPoint's own inset rule), and the overflow check measures the drawn lines, not a ratio; under the floor, draw the authored size and report it (preview equals export); one text size across sibling shapes of one arrangement or row; table runs keep their size.
- **Cost**: medium (renderer fit); PPTX small; no format change. **Existing**: LH-190, LH-191 (open), SH-11 (done: small shape text in PowerPoint). Program DD. Phase 1. **Round 1**: kept, ranked 16th then.

### E2. Big numerals and sized runs in groups reach display size

- **Closes** G07. Reach 75 slides (9 + 66), 50 decks; lift 53. Recreated (11): D05 s-04, D06 s-03, D07 s-02, D13 s-10, D14 s-03, D14 s-05, D16 s-08, E068 s-09, E080 s-05, E122 s-08, E185 s-05. **measured**
- **Evidence**: a 112 pt value run drawn about 85 px in a row group (E122); a lone metric drew the value at about 85% and the label small, so a statement layout with sized runs replaced it (E185) (**seen**).
- **What**: LH-101 and LH-188 finish (a lone metric fills its slide); an explicit run size in a group row is honored as F3 honors it in a title. Cost small to medium (renderer). Program DD + LH. Phase 1. **Round 1**: kept.

### E4. Group headings: no silent eyebrow, no silent icon drop

- **Closes** G09, G16. Reach 5 slides in the corpus; sample 60. Recreated (7): D01 s-07, D03 s-03, D08 s-10, D16 s-02, D17 s-04, E027 s-08, E078 s-09. **measured**
- **Evidence**: a date or heading over bullets becomes a small tracked caps eyebrow even with `bold: false` (E078, E027); giving the text as one run-sized block made all three icons drop though the slide had room (E027) (**seen**).
- **What**: a text block's `role: label | heading | body` overrides the inference; when room is short, shrink the chip to a floor or move the icon beside the heading before dropping it, and report the drop. Cost small to medium (renderer), editor small. **Existing**: opf#1307. Program DD + LH. Phase 1. **Round 1**: E4 kept, G09 moved here from E5.

### E5. Chart defects

- **Closes** G47; RF03. Reach 11 slides in the corpus; sample 239. Recreated (13): D05 s-08, D07 s-06, D10 s-08, D13 s-06, E012 s-15, E013 s-08, E044 s-10, E077 s-07, E089 s-24, E142 s-12, E164 s-17, E179 s-09, E194 s-04. **measured**
- **Defects** (**seen**; each small):
  - A literal in a number format prints its quotes or its backslash (`$#,##0"m"`, `0\k`): four groups, four decks (E077, E089 s-24, E179 s-09, E194 s-04); round 1 had it on one slide.
  - Sibling charts share one value axis unless their number formats differ (E142; round 1 D05 s-08).
  - A funnel ignores `chart.colors` (scheme names and hex) although the schema documents per-category colors (E012, **measured** in a probe).
  - `at.point` on a horizontal bar chart fails with `opf/shape-anchor-missing` as soon as `colors` or `highlight` is set, and on stacked-bar at all (E013).
  - Line breaks in category labels are ignored (E164).
  - A transparent series (`#FFFFFF00`) is drawn gray: alpha ignored and contrast-adjusted (E044).
  - A single-series bar auto-highlights a bar named in the subtitle and adds a caption the author did not write (E013).
  - A reference line is drawn as a short rule detached from the plot (E089 s-24).
- Program engine bugs (issues). Phase 1. **Round 1**: E5 split; chart defects stay here.

### E7. Picture and option defects

- **Closes** G46, G48; RF18. Reach 93 slides (20 + 73), 72 decks; lift 117. Recreated (24): D01 s-06, D02 s-01, D03 s-04, D04 s-09, D05 s-04, D07 s-02, D07 s-09, D08 s-01, D09 s-07, D12 s-06, D12 s-07, D12 s-11, D13 s-05, D13 s-09, D14 s-02, D16 s-09, E009 s-14, E027 s-01, E074 s-13, E081 s-01, E104 s-09, E129 s-11, E133 s-07, E188 s-05. **measured**
- **Defects** (**seen**): table header `bold: false` drawn bold in the preview and written `b="1"` (E074; round 1 D04, D12); `composition.maxFontSizePx` does not cap table text (E129); arrowheads drawn about 10 px in the preview while the PPTX writes `w="lg" len="lg"`, and glued connectors touch circles the design leaves a gap to (E188); `contentAlignment: center` not applied to a one-entry person list (E009); faint seams between filled cells of one column (E074); a quote stays high in a middle-anchored region (E103 s-09); the round 1 automatic scrim and rounded bled pictures (D02, D08, D12). Fixed since round 1: ellipse portraits with `portrait: top` (E133).
- Program engine bugs. Phase 1. **Round 1**: split from E5.

### E8. Line height follows the run size

- **Closes** RF02. Recreated (5): E016 s-17, E093 s-04, E124 s-02, E169 s-19, E178 s-05. Sample 129 slides, lift 51 (**inferred**).
- **Evidence** (**seen**): a 14.4 pt subtitle run keeps the subtitle role's pitch (lines 29 px apart against 20 px, E124); a 110 pt run's pitch leaks into the next paragraph (E016); a two-line title draws loose (E169), and a narrow five-line title cannot be set tight (E178).
- **What**: a paragraph's pitch comes from its largest run (and F5's `lineSpacing`), not the role. Cost small (renderer), PPTX small (`a:lnSpc` per paragraph). Program DD. Phase 1. **Round 1**: new.

### E9. Custom layout defects

- **Closes** RF04. Recreated (4): E086 s-16, E103 s-01, E139 s-01, E187 s-07. Lift 68 (sample).
- **Defects** (**seen**, E187 in a probe): a column layout with a media region (size 0.42 or 0.62) before the title region draws the picture over the whole slide with the title across it or dropped (E103, E187); `placement` and grid cells refuse each other (`opf/image-placement-invalid`) so a list cannot sit in a cell beside a bled band (E086, E139). Cost small. Program engine bugs. Phase 1. **Round 1**: new.

### E10. Wrapping and measure

- **Closes** RF05. Recreated (4): E026 s-18, E027 s-01, E139 s-08, E149 s-07. Lift 48 (sample).
- **Evidence** (**seen**): a display word wider than its box is broken mid-word with no hyphen and no finding (E027; an e-mail address on E026); a one-line subtitle wraps at half the content width (E139) and a full-width foot line at about 80 characters (E149): the reading measure (LH-10) applies to lines the design keeps on one.
- **What**: never break inside a word without `opf/text-overflow`; the measure cap applies to body paragraphs, not to a subtitle, a caption or a foot line of one sentence. Cost small. **Existing**: LH-10 (reopened). Program DD + LH. Phase 2.

### E11. The eyebrow follows the title alignment; its color is never replaced silently

- **Closes** RF06. Recreated (5): E081 s-01, E101 s-10, E111 s-10, E117 s-04, E132 s-01. Lift 55 (sample).
- **Evidence** (**seen**): the tag follows `contentAlignment`, so it is centered over a start-aligned title (E117); a tag in the primary is drawn black or white without a finding when the primary is under contrast (E081, E111, E132) or on a dark slide (E101).
- **What**: the tag takes `titleAlignment`; a replaced color is reported (V2). Cost small. Program DD. Phase 1. **Round 1**: new.

Round 1's **E1** is merged into F8 and **E6** is V1.

---

## 6. Export

### X1. Native numbering, chart-bound callouts, native body text, one title placeholder

- **Closes** G53, G54, G55. Reach 83 slides (10 + 73), 61 decks; lift 44. Recreated (14): D04 s-05, D07 s-02, D08 s-02, D10 s-02, D10 s-08, D13 s-06, D15 s-07, D16 s-06, D17 s-04, D17 s-10, E077 s-07, E169 s-19, E179 s-09, E194 s-04. **measured**
- **Evidence**: point-anchored callouts land exactly in the preview and export as free shapes (E179, E194, **seen**); a wrapped title is written as separate text boxes instead of the title placeholder (`pptx/native-body-fallback` on E169 s-19 and E178 s-05, **measured** from the export reports); a numbered `items` block exports native auto-numbering (E114, **seen**).
- **What**: agenda numbers as `a:buAutoNum`; callouts anchored to a point grouped with the chart frame (`p:grpSp`); the title placeholder always holds the title (one `p:sp` with line breaks); native body text by default once opf#1292 is decided.
- **Cost**: small to medium each (export); importer small. **Existing**: opf#1292, opf#1295, SH-25. Program SH + NT. Phase 2. **Round 1**: kept.

### X2. Overlay groups written as `p:grpSp`

- **Closes** RF08. Recreated (3): E040 s-16 (131 loose shapes), E052 s-11 (65), E117 s-10 (144) (**measured** from the notes).
- **What**: `group` on overlay shapes (`shapes: [{ group: [ ... ] }]`) and composed groups exported as `p:grpSp`, so a drawn figure moves as one object in PowerPoint. Cost small (renderer, PPTX `p:grpSp`, editor, importer). Program SH. Phase 3.

---

## 7. Importer

Two runs (**measured**): `native/report.md` (run 1: 44 PowerPoint copies imported with `opf convert`, 27 OPF exports imported directly) and `native/report2.md` (run 2: the 80 round 2 recreation exports, 99 slides; PowerPoint's copy and OPF's own export each imported, so the control separates the importer from PowerPoint). In run 2 the control import matches the PowerPoint round trip within 1.0 on every slide: every change is the importer's, except two slides that follow a provenance finding (I6). Imported decks against the original preview in run 2: 41 slides the same, 45 changed, 13 changed in background or layout, none became a picture.

| Id | Change | Evidence | Phase | Program | Existing |
|---|---|---|---|---|---|
| I1 | The deck's and slides' `variant` survive import: the largest round-trip defect | run 2: deck `light1` lost in 15 of 15 decks, `dark2` in 4 of 4, `dark1` in 1 of 22; slide variants 4 of 8 (E005 s-13, E103 s-09, E108 s-41, E179 s-09). All 13 slides changed in background or layout are light decks that come back dark, and text set explicitly dark vanishes (E013 s-08, E022 s-12, E028 s-10, E029 s-09, E039 s-03, E044 s-10, E060 s-13, E082 s-06, E083 s-02, E086 s-16, E122 s-08, E182 s-03, E183 s-08). Run 1: D04, D06, D11, D12, D13 (**measured + seen**) | 1 | SH + NT | SH-05 (done, shapes) |
| I7 | Custom geometry imports in command order; no custom-geometry shape dropped (new in run 2) | the importer regroups path commands by type (moves, then lines, then curves): outline icons drawn as overlay paths come back as zigzags (E022 s-12, E028 s-10, E044 s-10, E083 s-02, E122 s-08), a decorative band comes back skewed (E106 s-04); 22 `import/shape-property-dropped` in 6 decks, the same on OPF's own export (**measured** against the slide XML, **seen**). Every F4 workaround of round 2 (pasted icon paths) is lost this way | 1 | SH + NT | SH-05 |
| I3 | Chart colors, highlight, data labels and legend survive | run 2: 13 of 13 chart color lists dropped (bars silently, lines with a finding), 3 `dataLabels` and 3 `legend` settings changed, the highlight moves to the wrong bars (E013 s-08, E089 s-24, E106 s-04), a chart gains a title (E116 s-10); run 1: 24 `import/chart-option-adapted`, 9 `import/color-reference-changed` (D02 s-05, D04 s-03, D07 s-08, D08 s-05) | 1 | NT | NT-20 (series order) |
| I4 | Imported pictures resolve | 58 references in 28 decks (run 2) and 96 (run 1) keep the source deck's relative `assets/` paths (`render/unresolved-asset`), the same importing OPF's own export; E026 s-18 loses the photo behind its panel | 1 | NT | none |
| I6 | Harmless PowerPoint rewrites do not trip the importer's provenance checks | run 2: every table (3 of 3, E074, E129, E197; run 1: 8, D09, D11), a number format rewritten with an escaped `$` (E013 s-08 loses its axis format), zero `srcRect` edges dropped (E026 s-18, `import/design-reference-changed`); E164 s-17 loses its chart highlight after `import/chart-data-provenance-changed`. Compare after normalizing what PowerPoint rewrites without changing meaning | 1 | NT | none |
| I2 | Card groups and slide structure import as authored | run 1: 63 `import/content-card-reflow` (34 without PowerPoint), titled cards became title-only cards with the text on new slides (D03 s-02); run 2: 9 `import/content-structure-changed` in 8 decks, cards flatten into one row (E184 s-03, E093 s-04, E175 s-03, E027 s-01, E147 s-01), a list with sub-lines becomes two columns with rules (E086 s-16), a 228 pt accent metric comes back small and white (E185 s-05). Needs F1 as the target | 2 | SH + FR | none |
| I5 | Layout choices survive | cover picture side flips (D10 s-01, D13 s-01), a table moves to the top (D09 s-05); `import/unsupported-body-text-style` 42 (run 1) and 15 in 14 decks (run 2) | 2 | NT | opf#1292 |

For round-tripping the designs of this dataset, every format item above also needs its importer half (column "importer" in each cost line). Today a drawn workaround survives the round trip only as loose shapes, and, after I7, not even as the same shapes: the round trip of the 99 recreations is worse than their overlays, not as good as their intent (**measured** for I7, **inferred** for the rest).

---

## 8. PowerPoint fidelity

Sources: `native/report.md` (run 1: PowerPoint 16.0 on Windows through the repository's native-testing driver, 44 files, 304 slides: the study decks and probes) and `native/report2.md` (run 2: the 80 round 2 recreation exports, 99 slides, OPF 0.37.1, same build). Report2 arrived after the first draft of this file and is folded in here and in section 7 (**measured** unless marked).

- **Opens** (both runs): every file opened, every step finished, every file unchanged after the run; a repair prompt is not visible in that mode, so "no repair" is not established.
- **Native objects**: run 2 has 1,693 objects on 99 slides (picture 92, list 96, shape 566, text 785, connector 44, title 86, chart 15, footer 5, table 3, notes 1), every one native, none dropped or changed. The two slides graded "some native" (E077 s-07, E194 s-04: callouts as free shapes over the chart) are confirmed (X1). Run 1: 9 objects changed on 304 slides (8 table header flags, 1 letterboxed picture).
- **Looks**: mean absolute difference on a blurred grayscale at 1280 x 720: run 2 median 2.71, max 13.46 (E016 s-17), 4 slides above 8; run 1 median 3.96, max 15.13.

| Id | Change | Evidence | Phase | Program | Existing |
|---|---|---|---|---|---|
| P1 | Embed the bundled open faces a deck uses (opt-in: `opf convert --embed-fonts`, OFL, Apache and UFL faces only, never a proprietary family) | 0 of 80 run 2 exports embed a font. PowerPoint substitutes faces it has neither installed nor as an Office cloud font: Figtree (20 decks; seen on nine), Red Hat Display (E077, E182), Arimo (E187), Bitter and Gelasio (E147: the serif subtitle becomes sans), Carlito (E026, E040); run 1: Playfair Display titles about 24% wider, one running under the picture (D04). Line breaks held on the 47 run 2 slides opened (**seen**), but widths change | 2 | NT + FF | FF-13 (done: one audited embed through PowerPoint's own SaveAs, not an export path), FF-31 |
| P3 | Regular weight written where the placeholder is bold (`b="0"` on titles) | run 2: 17 `bold: false` title runs in 15 decks drawn bold (E013 s-08, E044 s-10, E089 s-05 and s-24, E103 s-01, E124 s-05, E142 s-12, E177 s-14) because the layout's title placeholder defaults to `b="1"`; run 1: proof-deck-B. The unreleased fragment `fix-native-body-alignment-weight-color.md` (opf#1552) writes `b="0"` on native body runs only (**inferred** from its wording: titles not named) | 1 | NT | opf#1552 (partial) |
| P7 | Shape text size and chart axis scale written as the preview draws them (new in run 2) | the preview fits shape text to the shape, the export writes the authored size with no autofit: E177 s-14 authored 18 pt, preview about 24 pt, ink 33% wider than PowerPoint; E013 s-08 badges; E068 s-09 210 pt letters 17% larger in PowerPoint. Overlay text under 12 pt (33 shapes in 4 decks, 9.6 to 11.5 pt): preview 12 pt, PowerPoint the authored size (E124 s-05, E044 s-10; run 1 probe confirmed). No value-axis maximum or major unit written, so PowerPoint picks its own scale (E016 s-17: 0 to 200,000 by 50,000 in the preview, 0 to 180,000 by 20,000 in PowerPoint). The fix is E3 (one size in both) and F9's `axes` written as `c:scaling/c:max` and `c:majorUnit` whenever the preview chose them | 1 | NT + DD | E3, F9 |
| P2 | Text colors on dark surfaces agree | run 2: eyebrow and tag colors on dark and accent slides **match** on every slide opened (E027, E089, E101, E108, E132, E177; run 1's eyebrow difference on probe-p1 s-01 and D01 s-04 did not recur); chart text written as black on a dark gradient (E179 s-09; run 1 probe-r1c) | 1 | NT + DD | none |
| (F8) | Chart colors darkened in the export | holds in run 2 on E013, E016, E106, E116, E139, E142, E179, E194; on the gradient slide E179 s-09 the series are written darkened (two series' hex values changed) while the preview keeps the authored colors | 1 | DD | F8 |
| P6 | First-line placement matches PowerPoint (new in run 2) | a whole-picture shift search finds PowerPoint's text 1 to 6 px higher (at 1280 x 720) on 36 of 99 slides and lower on none; on dark slides full of white text (E026 s-04, E027 s-08) the offset alone gives a large difference | 2 | NT + DD | NT-15 |
| P4 | Table header `bold: false` honored | header `bold: false` written `b="1"` (E074, D04, D12). Run 1's loss of the header-row flag (D09, D11) was **not reproduced** in run 2: the 3 tables keep `firstRow="1"`; the flag half is dropped, I6 keeps the importer half | 1 | NT | none |
| P5 | Font coverage for the families the dataset uses | Of the families the 200 decks embed most, the open ones missing from `spec/reference/font-policy.json`: Lato (21 decks), DM Sans (13), Inter (10), Space Grotesk (4), Space Mono (4), Epilogue (4), Geist (4), Roboto Slab (4), Sora (4), Manrope (3) (**measured** from `out2/features.md` and the policy file). Recreations used Carlito for Lato with runs 10% larger (E012, E146, E199), Figtree for DM Sans (four decks), and could not name light or black faces (E122, E133, E169, E177). Bold drawn regular where a family's bold face is missing on the machine (Source Sans 3 in 9 decks: E016 s-12 and s-17, E074 s-13, E093 s-08, E132 s-01). Weights 300, 500, 600, 800, 900 of the bundled families are what F5 needs | 2 | FF | FF-31, font tracker |
| (X1) | Wrapped titles as separate text boxes; callouts as free shapes over a chart | `pptx/native-body-fallback` (E169, E178); E077 s-07, E194 s-04 | 2 | SH | X1 |

Also seen in run 2, below the list's threshold: a chart annotation bracket drawn dotted instead of solid (E077 s-07, F21's export), plot area, axis label and legend marker size a few px off (E013, E089 s-24, E106, E142), Montserrat about 4% taller and Arial Black wider in PowerPoint (E185 s-05, E027 s-01).

Not checked in PowerPoint: repair prompts, editing (edit cases were off in both runs), round 1's finding 3 probe without its workaround, and a line-by-line check of every run 2 slide for changed line breaks (47 of 99 opened).

---

## 9. Validation

Findings that would have caught a recreation problem, or that misled one.

| Id | Change | Evidence | Phase | Program |
|---|---|---|---|---|
| V1 | Contrast checks see author surfaces and alpha (was E6; closes G04) | false warnings for text on back-layer panels (11 on D06 s-09; E037 2, E026 s-18, E184 s-17), no warning for dark text on a teal card (D12 s-09); a transparent fill `#00000000` checked as black, 3 false warnings (E129) (**seen**). With F1 the surface is known; without it, treat a back-layer overlay under a block as its background | 1 | DD |
| V2 | Silent substitutions become findings | a word broken mid-word (E027), an eyebrow color replaced (E081, E111, E132), a funnel's colors ignored (E012), a chart caption and highlight the author did not write (E013): none reported (**seen**) | 1 | DD (FR-11 shows how findings name versions) |
| V3 | An invalid custom layout is a finding, not `internal-error` | a reserved region name `top` (E104), a size outside 0 to 100 (E037), a fourth nesting level (E182) all made `opf validate` exit with internal-error; round 1 D14 confirmed again with 0.37.1 (**seen**, **measured** in `native/report.md`) | 1 | engine bugs |
| V4 | Unit hints | overlay `padding` given as fractions silently gives no inset (it is reference px, E005); a hint when every side is under 1 | 2 | DD |
| V5 | A drawn figure is reported | an info finding when a slide's core is many overlays with text (E117 s-10 reports only `opf/empty-slide`), naming the construct that would hold it (arrangement, chart, timeline) | 3 | DD |
| V6 | `opf convert` says why it did not write | it refuses to overwrite an existing `.pptx` (`output-exists`) and, in a script, gave too little to notice; `--force` was needed (four groups' notes, **seen**). Print the reason on stderr and exit non-zero | 1 | CLI |
| (E3) | No false `opf/text-overflow` on overlays | 38 (E052), 145 (E117), 12 (E093) findings for text drawn whole | 1 | DD |

---

## 10. Exclusions (decisions that exclude a feature today)

| Id | Feature | Round 2 numbers | Recommendation |
|---|---|---|---|
| D1 | Custom-path picture masks (`docs/image-treatments.md`) | G19: 17 slides, 12 decks; recreated 5 (D02 s-05, D03 s-01, D07 s-01, D17 s-01, E080 s-01). E080's slanted edge turned out to be a drawn line, no mask needed (**seen**) | keep excluded |
| D2 | Picture effects | G20 frosted panels, soft edges: 31 slides, 27 decks; N23 shadow on a picture or text: 5 slides, 4 decks; recreated D12 s-01, D13 s-11, E116 s-01, E179 s-15, E184 s-03, and E176 drew twin shapes for picture shadows | reopen **shadow only** (`a:outerShdw` on `p:pic` and on text is native; SH-03 already writes it for shapes); keep blur, backdrop blur, soft edge and reflection excluded (a backdrop blur has no DrawingML form, **inferred**). Phase 3 |
| G21 | Device frames | 71 slides, 51 decks | no longer an exclusion: F10 (overlay pictures) plus a gallery set of frame pictures |
| D4 | Word cloud (N13) | 11 slides, 11 decks, all close-drawn or not possible | no construct; overlay text is the route |
| D5 | Countdown timer (N33), full-bleed video playback (N36) | 1 slide each | out of scope for a still deck format; a countdown as a still is a row of metrics |
| F18 | Pattern scale (G52) | 13 slides, 10 decks | a tiled picture background is the route |

---

## 11. Ledger: round 1 items, N gaps and recreation findings

### Round 1 items

| Round 1 | Fate | Why |
|---|---|---|
| F1 | kept, + N03 | the picture surface is the same mechanism |
| F2 | kept | |
| F3 | kept, DD | the honored run size is a default, not only a key |
| F4 | kept, + N31, N34, numbering per level, bullet color | the list findings are markers too |
| F5 | kept, + N30 | |
| F6 | kept | |
| F7 | kept, + N22 | the thermometer is a gauge shape |
| F8 | kept, merged with E1 | one decision, one code path |
| F9 | kept; series styles split out to F22 | different keys and a different export path |
| F10 | kept, + G21 | a frame picture over a screenshot is an overlay picture |
| F11 | split: G43 stays (anchor first), G44 to F25 | different mechanism and cost; anchor is what reviewers asked for |
| F12 | kept, + N07, N29 | |
| F13 | kept, + N11, N18, icon cells | |
| F14 | kept, + N32, cell and frame anchors | |
| F15 | kept | |
| F16 | kept, + N19 | |
| F17 | kept, + `titlePosition: bottom` | 166 slides now |
| F18 | dropped | a tiled picture is the route |
| L1 | kept, + N09, N24; G36 to L4 | |
| L2 | split: arrangements stay (+ N06, N16, N27); timelines to L4 | timelines have their own keys and 138 slides |
| L3 | kept | |
| E1 | merged into F8 | |
| E2 | kept | |
| E3 | kept, raised | 19 of 99 recreated slides |
| E4 | kept, + G09 | the eyebrow inference and the icon drop are one group rule |
| E5 | split: E5 chart defects (+ new ones), E7 picture and option defects | different owners in the code |
| E6 | moved to V1 | it is a validator change |
| X1 | kept | |
| D (exclusions) | G19 kept; G20 kept except shadow (D2); G21 moved to F10 | |

### N gaps

| Gap | Item | | Gap | Item | | Gap | Item |
|---|---|---|---|---|---|---|---|
| N01 | F20 | | N13 | D4 | | N25 | L4 |
| N02 | F23 | | N14 | F22 | | N26 | F22 |
| N03 | F1 | | N15 | L5 | | N27 | L2 |
| N04 | F22 | | N16 | L2 | | N28 | L4 |
| N05 | F19 | | N17 | F22 | | N29 | F12 |
| N06 | L2 | | N18 | F13 | | N30 | F5 |
| N07 | F12 | | N19 | F16 | | N31 | F4 |
| N08 | F21 | | N20 | F9 | | N32 | F14 |
| N09 | L1 | | N21 | F24 | | N33 | D5 |
| N10 | L4 | | N22 | F7 | | N34 | F4 |
| N11 | F13 | | N23 | D2 | | N35 | F23 |
| N12 | F19 | | N24 | L1 | | N36 | D5 |

**F21. Chart annotations between two points** (N08: 19 slides, 18 decks; recreated E077 s-07): `chart.annotations: [{ type: bracket, from: { point }, to: { point }, label }]`, exported as shapes grouped with the chart frame (no native chart element, **inferred**). Program FR + SH, phase 3. **Existing**: SH-25 (point anchors, done), opf#1295.

Every G gap is assigned: G01 to G03 F1, G04 V1, G05 F7, G06 F3, G07 E2, G08 F5, G09 E4, G10 F2, G11 F6, G12 and G13 F4, G14 F14, G15 F4, G16 E4, G17 and G18 F10, G19 D1, G20 D2, G21 F10, G22 F15, G23 to G25 F8, G26 to G28 F9, G29 and G30 F12, G31 F7, G32 to G35 L1, G36 L4, G37 and G38 L1, G39 L2, G40 L4, G41 F13, G42 L3, G43 F11, G44 F25, G45 E3, G46 E7, G47 E5, G48 E7, G49 F17, G50 L3, G51 F16, G52 F18, G53 to G55 X1 (`items.py` checks that none is missing).

### Recreation findings without a gap id (round 2)

| Id | Finding | Slides | Item |
|---|---|---|---|
| RF01 | heading 13-30 px lower or further in; no inset, per-side margin or heading gap | 25 (F19 list) | F19 |
| RF02 | line height does not follow the run size | E016 s-17, E093 s-04, E124 s-02, E169 s-19, E178 s-05 | E8 |
| RF03 | chart defects (funnel colors, point anchors on bar charts, label breaks, transparent series, reference line) | E012 s-15, E013 s-08, E044 s-10, E089 s-24, E164 s-17 | E5 |
| RF04 | custom layout defects (media region before the title; placement with cells) | E086 s-16, E103 s-01, E139 s-01, E187 s-07 | E9 |
| RF05 | mid-word break without a finding; one-line lines wrapped at the measure | E026 s-18, E027 s-01, E139 s-08, E149 s-07 | E10, V2 |
| RF06 | eyebrow follows contentAlignment; color replaced silently | E081 s-01, E101 s-10, E111 s-10, E117 s-04, E132 s-01 | E11, F5, V2 |
| RF07 | overlays at a contained picture use the composed box | E111 s-10 | F14 |
| RF08 | overlays cannot be grouped | E040 s-16, E052 s-11, E117 s-10 | X2, V5 |
| RF09 | overlays cannot anchor to a table cell or column | E074 s-13, E197 s-06 | F13, F14 |
| RF10 | `opf convert` refuses to overwrite without `--force` | E028 s-10, E053 s-06, E080 s-01, E086 s-16 | V6 |
| RF11 | overlay padding fractions give no inset | E005 s-13 | V4 |
| RF12 | families and weights not in the policy or not bundled | 13 slides (P5 list) | P5, F5 |
| RF13 | footer image size fixed, no backing tag, slide number clipped by a frame | E142 s-12, E194 s-04, E194 s-15 | F20 |
| RF14 | numbering on every level; no sub-bullets in a description | E005 s-13, E110 s-07 | F4 |
| RF15 | transparent fill contrast-checked as black | E129 s-11 | V1 |
| RF16 | no solid icon style | E078 s-09 | F4 |
| RF17 | body text grows past the design size until `maxFontSizePx` is set | E026 s-04, E083 s-02, E195 s-11 | none: the LH-197 growth rules work as decided; the owner's call |
| RF18 | seams between filled cells | E074 s-13 | E7 |
| RF19 | chart text color on a gradient | E179 s-09 | F9, P2 |
| RF20 | invalid custom layout gives internal-error | E037 s-11, E104 s-09, E182 s-03 | V3 |

---

## 12. The proposed Design defaults program (DD)

Changes of an engine default that alter how existing decks look, with no key or with a key only as the escape: F3 (title run size honored), F8 (author chart colors kept), F19 (margin size and sides), E2, E3, E4, E8, E10, E11, the eyebrow half of F5, P2, V1, V2, V4, V5. Why a program: each is small in code and large in effect (E3 and F19 rank 5th and 6th on recreated evidence alone), each changes goldens and PowerPoint locks, and each is a picture decision. Suggested shape, like FR: one burndown, branches `codex/dd-<nn>-<slug>`, PR titles `DD-<nn>: `, each change landing with a before/after sheet from this study's recreated slides (the 99 compare pictures are the test set), the goldens regenerated through `golden.yml`, and the slide named in the changelog fragment's `native:` line.

---

## 13. What could not be checked

- `native/report2.md` arrived after the first draft; sections 7 and 8 use it, the ranking does not change with it (the importer and PowerPoint items are not ranked by lift). Repair prompts, editing in PowerPoint and a line-by-line check of every run 2 slide were not done in either PowerPoint run.
- Sample-extrapolated reach and value assume the 99 recreated slides stand for the 2,557; the sample is stratified (more charts, timelines and metrics than the corpus) (**measured** kinds, **inferred** effect).
- The DrawingML constructs marked **inferred** (radial bar as a multi-series doughnut, data label shapes, font embedding parts, a gantt from a no-fill series, a larger slice radius having no element) were not written and opened in PowerPoint.
- Editor costs are inferred from the editor's documentation, not exercised. No GitHub issue was searched; existing items are named from the burndowns and round 1's list only.
- The YAML snippets were checked against the schema's key names, not validated as decks.
