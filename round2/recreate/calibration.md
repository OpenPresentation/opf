# Round 2 calibration: one grading rule across the 99 recreated slides

Rule (round 1, applied as one rule): a slide whose core element (chart, diagram, arrangement, title of a cover, section or statement slide, quote of a quote slide, metric of a metric slide) is overlays, free paths or text outside the format's construct is close-drawn whatever the picture; a slide where only secondary parts are drawn is graded on the picture. The reviewers' files are unchanged; `calibration.json` holds the changes and the route grades.

## Counts (seen: grades from the compare pictures)

| | exact | close-minor | close-visible | close-drawn | not-possible | all |
|---|---|---|---|---|---|---|
| before | 3 | 21 | 43 | 32 | 0 | 99 |
| after | 2 | 15 | 43 | 39 | 0 | 99 |

## Changes (9)

- E016 s-12: close-minor to close-drawn. The one very large icon, the picture of this picture-text slide, is a pasted overlay path on an empty anchor block (same case as E083 s-02). Picture alone: close-minor.
- E027 s-01: close-minor to close-drawn. Cover title is a text block in a custom region (no slide title); collage shapes are hand-set overlays. Picture alone: close-minor.
- E043 s-08: close-visible to close-drawn. The concentric diagram is one shape block plus two overlay ellipses and three overlay labels; not a diagram the format understands. Picture alone: close-visible.
- E074 s-13: close-drawn to close-visible. Native table carries the design; cell glyphs and highlight-column overlays are secondary (same case as E197 s-06). Picture: larger bold header text, larger row labels, lower heading.
- E126 s-25: close-minor to close-drawn. Statement is a body text block, not the slide title. Picture alone: close-minor.
- E139 s-01: exact to close-drawn. Cover title is a text block with run sizes in a one-region custom layout. Picture alone: exact.
- E147 s-01: close-minor to close-drawn. Cover title is a text block with run sizes; rule and sticker are overlays. Picture alone: close-minor.
- E185 s-05: close-minor to close-drawn. The one score and its label are a text block in the statement layout, neither a metric block nor the slide title. Picture alone: close-minor. Least certain change: the text block is composed, not hand-set.
- E187 s-07: close-minor to close-drawn. Closing slide built as a statement; the statement is a text block, not the slide title. Picture alone: close-minor.

## Kept after a look at the picture

- E083 s-02, E121 s-01, E179 s-15, E111 s-10 stay close-drawn: the icons, the cover title, the quote and the device frame are the core element and are overlays.
- E197 s-06 stays close-visible: native table, glyphs secondary.
- E122 s-08 stays close-visible: the pictogram faces are composed shape blocks with a path, not overlays; the share is still not data.
- E005 s-13 stays close-visible (borderline): the headline sits on an overlay card over the picture, but this is a content slide and its fact list is native.
- E068 s-09 stays close-minor (borderline): the two giant letters are hand-placed overlay text, the two specimens are composed text.

## Kept from the reviewers' files (inferred: compare picture not reopened)

- E041 s-16, E184 s-03, E103 s-09 stay close-visible: the quotes are composed text or shape text, not overlays; rule 3 names titles only, so a quote set as a composed text block was not regraded.
- E010 s-10, E116 s-01: native slide title; the plate and panel behind it are secondary overlays.
- E013 s-08, E058 s-05, E077 s-07, E089 s-05, E106 s-04, E179 s-09, E194 s-04: native chart; drawn labels, callouts, banner title and frames are secondary.
- All other slides: nothing in `differences`, `reviewNote` or `notes.md` puts the core element outside a format construct.

## Route grades (the format-native route as a reviewer graded it)

- E027 s-01: close-visible
- E070 s-07: close-visible
- E080 s-05: close-visible (inferred by the reviewer from the author's description; no probe picture)
- E083 s-02: close-visible
- E119 s-12: close-visible
- E139 s-01: close-visible
- E147 s-01: close-visible
- E149 s-07: close-visible (at best, bordering on not-possible)

All eight delivered slides are close-drawn after calibration; with the route grade in their place the counts would be exact 2, close-minor 15, close-visible 51, close-drawn 31.
