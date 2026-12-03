# Round 2: grading rules and regrades

Fourteen reviewers graded 2,557 round 2 slides of 183 decks (**measured**, `slides.json`). They applied the grade definitions of `CLASSIFY.md` slightly differently. This page settles each difference with one rule. Every slide whose grade changes is in `regrades.json` (69 slides, **measured**); the rule id there is the heading here.

Judgments are marked **seen** (I opened the slide picture) or **rows** (decided from the reviewer's row); counts are **measured**.

## What changes

| grade | as classified | after the regrades |
|---|---|---|
| exact | 214 | 226 |
| close-minor | 1046 | 1053 |
| close-visible | 987 | 970 |
| close-drawn | 294 | 304 |
| not-possible | 16 | 4 |

Moves: close-visible to close-minor 28, close-minor to exact 16, not-possible to close-drawn 9, close-minor to close-visible 8, exact to close-minor 4, not-possible to close-visible 3, close-minor to close-drawn 1. The four slides that stay not-possible are E082 s-01 (one picture seen through six masks), E093 s-08 and E141 s-08 (logos as points on a chart), E117 s-10 (labels on arcs).

## The rules

### R1. `exact` means no gap that changes the picture (14 slides)

A grade says how the drawn slide compares with the design. A gap says what the format lacks. Most gaps change the picture; a few do not, because a documented workaround draws the same picture natively. These are the **non-visual gaps**:

- G49 (a slide without a title warns; the author hides the title),
- G22 (a corner glow is a back-layer overlay with a radial gradient),
- G46 only for the automatic scrim on a picture background (switched off with overlay opacity 0); the other G46 defects change the picture,
- the export-only gaps G53, G54 and G55 (the preview is the same),
- N01, decoration at master level (rule R2).

**R1a.** A slide that lists any other gap is at most close-minor. 24 slides were graded exact with a gap or new gap listed; 20 of them list only non-visual gaps and stay exact. Four list a visible gap and go to close-minor: E074 s-03, E074 s-04, E144 s-15 (G08, eyebrow style) and E199 s-08 (G18). (**rows**)

**R1b.** A slide whose only gaps are non-visual is exact, unless its row names another difference. 15 slides list only G49 and were graded close-minor; 8 of them name nothing else and go to exact, 2 are video slides (R3), 5 name an engine-decided position or color and stay. One more for the scrim (E180 s-02) and one for the glow (E149 s-11). (**rows**)

The gaps stay on the rows: they are real format gaps and keep their reach. Only the grade stops counting them.

### R2. Decoration repeated on every slide is a deck-level gap (1 slide)

A shape set that repeats on every slide (N01) is copied into each slide's overlay shapes and draws and exports the same. It does not lower a slide's grade. It is counted once per deck: 13 of 183 decks (**measured**), not its 97 slide mentions, 57 of which come from one deck whose reviewer tagged every slide. Reviewers already graded this way (5 slides with only this gap were exact); E162 s-04 goes from close-minor to exact. (**seen**: E108, E193, E139, E103, E001, E199, E112, one or two slides each)

### R3. Kinds outside the vocabulary are graded by how their picture can be drawn (9 slides)

- **Word cloud** (N13, 11 slides): close-drawn. Every word is an overlay text shape with its own size and rotation, all native in PowerPoint. The number of shapes does not decide a grade (R6), and a picture of the cloud is not a recreation, because the words are content. Six slides go from not-possible to close-drawn, one from close-minor (E125 s-11, graded as a picture of the cloud) to close-drawn; four were already close-drawn. (**seen**: E007 s-08, E039 s-10, E125 s-11)
- **Video slide** (9 slides): graded as its still picture. The video block is a placeholder; playback is outside a study of looks and is counted once as N36. E075 s-11 and E192 s-11 go to exact; the other seven keep their grades (three exact, four close-minor for other differences).
- **Quiz, countdown, embed** (E159 s-16, E133 s-14, E067 s-05): graded by the blocks that draw them (a panel with a list, a row of metrics, a linked card). No change.
- The reviewers filed these under the nearest kind (statement, picture-text, metrics). Keep that; do not add kinds for one to eleven slides.

### R4. A mesh or picture-like background is a picture background (3 slides)

A background that reads as artwork (a mesh of several blended colors, grain, a blurred photo, line art) is placed as a background picture. Pictures never count against a grade, so it does not lower the grade and G22 is not tagged. G22 stays for a plain glow of one color in a corner or the center, which is non-visual (R1). E065 s-01, E172 s-01 (**seen**) and E155 s-15 go to exact; E090 s-01 was already graded this way.

### R5. Near-empty placeholder slides stay as graded and are flagged

A slide with nothing but one small picture or mark (E106 s-02, **seen**: a lone glyph on an empty slide) has nothing to lose and is exact. It says nothing about design, so leave it out of the denominators when the shares are published, like the 79 excluded vendor closing slides. I found one such slide by searching the rows; the closing slides with one centered picture are designs (a logo sign-off) and stay in.

### R6. `not-possible` only when no key and no overlay can draw an essential part (6 slides)

How many shapes a drawing takes is not a criterion; that is what close-drawn means. Not-possible is kept for a part that nothing draws: a picture at free coordinates (logos as chart points), text on a curve that carries the reading, one picture continued through several masks.

- Drawable by overlays, so close-drawn: E040 s-16 (pictogram of 120 glyphs), E153 s-03 (area stages as custom paths), E077 s-04 (an icon list on a picture card, as overlay text and glyph paths anchored to the picture). (**seen**)
- Pictures as diagram nodes (N16), so close-visible: a tree or ring of composed picture-and-name groups joined by connectors glued to the blocks, or the org-chart arrangement without portraits, carries the structure. E122 s-04, E157 s-02, E111 s-09 (**seen**). Another reviewer had graded the same design close-visible (E144 s-16).

### R7. A device frame is part of the picture (16 slides)

A laptop, phone or monitor holding a screenshot is supplied as one picture, and pictures never count. G21 stays tagged (the screenshot cannot be swapped without redrawing the artwork) but on its own gives close-minor, not close-visible. Reviewers were split: G21 alone was close-minor 3 times and close-visible 10 times (**measured**). The 10, plus 6 slides where G21 came with one gap that is close-minor on its own (G12, G08, G42, G49), go to close-minor. Slides where G21 comes with a visible gap keep their grade. (**seen**: E028 s-08, E034 s-05, E010 s-11; the rest **rows**)

### R8. A different marker look alone is close-minor (4 slides)

A numbered list or agenda whose marker differs (a small numeral with a bar, an outlined ring, a colored bullet) reads the same. G12 alone was close-minor 61 times and close-visible 3 times (**measured**). Three shards graded the same numeral-and-bar agenda differently (**seen**: E169 s-02 and E032 s-02 close-minor, E117 s-02 close-visible). E019 s-02, E028 s-02, E112 s-02 and E117 s-02 go to close-minor.

### R9. A display title drawn under about two thirds of its size is close-visible (3 slides)

G06 alone was close-minor 13 times and close-visible 10 times (**measured**). Use the catalog's caps (one line about 110 pt, two lines 76 px, three 50 px, four 37 px; half the width beside a picture): at or above two thirds of the designed size is close-minor, below is close-visible. E054 s-01 (two lines near 150 px), E192 s-01 (two lines near 160 px) and E093 s-15 (five lines at 52 px; the same design was close-visible on E166 s-03) go to close-visible. (**rows**)

### R10. Icon chips: size and role decide (12 slides)

G13 alone was close-minor 83 times and close-visible 57 times, and the split differs by shard (shard 3: 9 visible of 12; shard 11: 2 of 20) (**measured**).

- A small icon in an icon list whose chip differs in shape, tint or fill, or has no chip: close-minor.
- Icons that are the main visual of each column (large solid chips, a color per item, a row of large chipless glyphs): close-visible, because OPF draws a small tinted chip.
- One large glyph beside text (an illustration): it is an SVG picture block, so close-minor.

Eight lone-glyph slides go to close-minor (E010 s-17 to s-21, E028 s-03 to s-05; **seen** E010 s-17, E028 s-03, the others **rows**). Four rows of large chipless glyphs go to close-visible (E024 s-12, E160 s-03, E122 s-05, E190 s-16; **seen**).

### S. Sample review (1 slide)

E080 s-09: a table whose three rows are stretched over the slide height and bled off the top edge (**seen**). OPF draws short rows inside the margins, a clear loss; close-visible.

## Other drift seen, no regrade

- **Label above the value** (G05) with a tile tint was close-minor in one shard (E138 s-09) and close-visible with dark author tiles in another (E020 s-06). Both are defensible: G05 alone is close-minor, and it turns close-visible with G01 and G03 (author-colored tiles).
- **Per-step tint on chevrons** (G39 alone): 6 close-minor rows lose only the tint, 27 close-visible rows lose descriptions or icons. Consistent.
- **Progress ring** (G31), **timeline style** (G40), **gantt look** (G36): always close-visible. Consistent.
- **Gap lists are less even than grades.** One shard tagged the master decoration on 57 slides, others once per deck or not at all. Tags per slide run from 1.72 (shard 10) to 2.37 (shard 8) (**measured**). New gaps are under-tagged where a catalog gap already explained the grade.
- **Team portraits** (G46 alone, 22 slides) are all close-minor on the strength of round 1's measured defects. If the ellipse mask is still ignored in 0.37.1 they are close-visible; this needs one probe, not a rule.

## Sample: 70 slides, five per shard

Drawn at random from each shard (seed 20261203), every picture opened with its row. "Agree" is about the grade as classified, before the rules above.

| shard | slides | agree | rate | disagree |
|---|---|---|---|---|
| 1 | E077 s-08, E035 s-12, E096 s-03, E108 s-24, E108 s-14 | 5 | 100% | |
| 2 | E100 s-11, E034 s-05, E169 s-02, E101 s-10, E043 s-09 | 5 | 100% | |
| 3 | E010 s-24, E167 s-08, E135 s-04, E080 s-05, E080 s-09 | 4 | 80% | E080 s-09 close-minor, should be close-visible (S) |
| 4 | E181 s-15, E181 s-13, E071 s-04, E093 s-01, E088 s-09 | 5 | 100% | |
| 5 | E055 s-07, E126 s-19, E078 s-15, E126 s-20, E119 s-08 | 5 | 100% | |
| 6 | E163 s-09, E031 s-09, E177 s-17, E129 s-08, E009 s-10 | 5 | 100% | |
| 7 | E103 s-04, E137 s-15, E137 s-01, E013 s-03, E105 s-09 | 5 | 100% | |
| 8 | E018 s-01, E171 s-12, E138 s-09, E039 s-08, E106 s-05 | 5 | 100% | |
| 9 | E117 s-13, E164 s-20, E117 s-02, E117 s-08, E118 s-05 | 4 | 80% | E117 s-02 close-visible, should be close-minor (R8) |
| 10 | E122 s-04, E146 s-04, E032 s-02, E040 s-05, E146 s-08 | 4 | 80% | E122 s-04 not-possible, should be close-visible (R6) |
| 11 | E023 s-10, E020 s-06, E067 s-01, E020 s-01, E152 s-09 | 5 | 100% | |
| 12 | E053 s-12, E026 s-01, E053 s-04, E053 s-01, E184 s-15 | 5 | 100% | |
| 13 | E150 s-02, E186 s-07, E007 s-11, E028 s-08, E170 s-05 | 4 | 80% | E028 s-08 close-visible, should be close-minor (R7) |
| 14 | E001 s-06, E144 s-16, E123 s-10, E041 s-15, E041 s-08 | 5 | 100% | |
| all | 70 | 66 | 94% | every disagreement is one grade step, except E122 s-04 |

Five per shard cannot rank the shards: one disagreement moves a shard from 100% to 80%. Read the table as "no shard is off", not as a ranking.

Gap lists in the same sample: I agree with 65 of 70. E167 s-08 does not name the nested circles (N09); E106 s-05 does not name the dashed target series (N04); E103 s-04 does not tag the value color (G05); E164 s-20 tags G49 although the slide has a title; E035 s-12 names a pin marker as a new gap, which an overlay anchored to the picture draws (dropped).

## Limits

- R7 to R10 were applied to the rows where the gap stands alone (or with one minor gap) and the row's text decides. Rows with several gaps were not re-read; their grades rest on the other gaps.
- R10 rests on the reviewers' words ("large", "chipless", "per item") for 128 of the 140 single-gap rows; I opened pictures for 6 of the 12 that change and for the G13 slides in the sample.
- The regrades do not change any gap list. Adding the catalog gap to the rows whose free-text phrase belongs to it (`newgaps.md`, second table) is a separate recount.
