# Keynote check of v040-app-trials-4

Source: the five `.pptx` files at commit d1fdb5af84dcb2391f84730bc6461cdf8a6ef287.
Run on 2026-12-28 with Keynote 16.0 (Keynote Creator Studio, build 7052.0.68) on macOS 26.6.2 (25G83).

## Result

All five files opened in Keynote with the right number of slides, and all five exported to PNG and back to `.pptx`.
Of 37 slides, 5 have a clear defect: cut-picture 1, overlay-shape-options 4, 5 and 7, title-placement 1.

| File | Opens | Slides | PNG export | PPTX export |
| --- | --- | --- | --- | --- |
| cut-picture | yes | 1 | 1 | yes |
| list-diagrams | yes (see note) | 17 | 17 | yes |
| overlay-shape-options | yes | 7 | 7 | yes |
| timeline-options | yes | 8 | 8 | yes |
| title-placement | yes | 4 | 4 | yes |

Note: on the first try with list-diagrams, Keynote opened the file but did not answer the AppleScript `open` command within
300 seconds. The document was complete, and the exports then ran from that open document. The later opens were sent without
waiting for an answer. The cause is not known.

## Not checked

- **Warning text was not read.** The Mac's screen was locked for the whole run, and Keynote shows its Warnings window only when
  it is in front. No claim is made that there were no warnings.
- Fonts: the files ask for Figtree (plus Figtree SemiBold and Figtree Medium in timeline-options). Keynote's PDF export contains
  only Helvetica and Helvetica Bold, so every slide was drawn with substitute fonts. The fonts embedded in four of the files (all but cut-picture) were not used.
- The re-exported `.pptx` files were not opened in PowerPoint. They were checked as zip files, for slide count and for text:
  the only text missing is the static page number, which Keynote's copy no longer stores as text.
- There was no OPF preview or PowerPoint picture to compare with. "Expected" below means what the file's XML says.

## Defects

1. **cut-picture 1: the cut picture is squeezed.** The round picture at the right edge is cut at the edge, and the red line follows
   the arc and is open along the cut, as wanted. But the picture inside is wrong: Keynote ignores the crop
   (`a:srcRect l=16667 t=4178 r=63333 b=4177`) on a picture used as a shape fill, and squeezes the whole picture into the half circle.
   Its own copy writes `srcRect` as 0. The uncut round picture on the left, a real `p:pic`, is cropped correctly.
2. **overlay-shape-options 4: the text around the circle is not curved.** "TESTED AND APPROVED" (twice) is one straight line
   turned to run bottom to top through the center. The inner disc covers its middle; only "TESTED A" and "PROVED •" show. (`textCircle`)
3. **overlay-shape-options 5: no text follows a curve.** "Over the top" (`textArchUp`), "Along the bottom" (`textArchDown`) and
   "On a wave" (`textWave1`) are straight and horizontal. All are readable; the first two sit in the middle of their circles.
4. **overlay-shape-options 7: the same on the badges.** "NEW • NEW • NEW • NEW •" is a tiny straight vertical line; "Built to last",
   "Close to town" and "Open to all" are straight. In Keynote's copy no text on slides 4, 5 and 7 has a curve any more.
5. **title-placement 1: the highlighted bar is lost.** The chart gives Q3 its own color (`c:dPt` 2, accent 1, green). Keynote
   draws all four bars gray, and its copy has no `c:dPt`.

## Minor

- **list-diagrams 9 and 17:** "Design" in the center hexagon almost touches the right edge (Helvetica Bold is wider than the text
  box). Not cut.
- **timeline-options, all slides:** labels in Figtree SemiBold and Figtree Medium are drawn in regular weight, so step names lose
  their emphasis. The names with `b="1"` ("Pilot" on 6, "Build" on 5) are bold.
- **timeline-options 2, 3 and list-diagrams 4, 14:** some lines of centered, wrapped labels sit a few pixels to the side of each other
  ("Screens" / "agreed"). On timeline-options 2 the file gives the lines slightly different positions and keeps a space at the
  line end.

## Every slide

| Slide | Finding |
| --- | --- |
| cut-picture 1 | Defect 1. Cut and red line correct |
| list-diagrams 1 stairs | OK |
| list-diagrams 2 hub | OK, all five lines present |
| list-diagrams 3 nested circles | OK, leader lines and dots present |
| list-diagrams 4 cards with arrows | OK, icons present; minor offset |
| list-diagrams 5 chevrons | OK |
| list-diagrams 6 chevrons with groups | OK, three group lines present |
| list-diagrams 7 linked rings | OK, the over and under crossings are right |
| list-diagrams 8 converging arrows | OK, four bands lead to the box |
| list-diagrams 9 honeycomb | Minor: "Design" almost touches the edge |
| list-diagrams 10 path | OK, dashed line and five numbers present |
| list-diagrams 11 funnel | OK; the dark text on "Buy a plan" is in the file |
| list-diagrams 12 pictures on a diamond | OK, four pictures present |
| list-diagrams 13 pyramid of blocks | OK |
| list-diagrams 14 path with icons | OK; minor offset |
| list-diagrams 15 shaded chevrons | OK |
| list-diagrams 16 hub with icons | OK; the lighter outline of "Delivery" is in the file (accent 2) |
| list-diagrams 17 honeycomb of five | Minor: "Design" almost touches the edge |
| overlay-shape-options 1 table highlight | OK, column frame, cell frame and "Most popular" present |
| overlay-shape-options 2 corner ribbon | OK, cut at the picture's edge |
| overlay-shape-options 3 target | OK |
| overlay-shape-options 4 seal | Defect 2 |
| overlay-shape-options 5 curved words | Defect 3 |
| overlay-shape-options 6 shadows | OK, soft and hard shadow both present |
| overlay-shape-options 7 four badges | Defect 4. "Open to all" reaching past the picture is in the file |
| timeline-options 1 stems | OK, five stems, line runs off both edges |
| timeline-options 2 icon badges | OK, five icons, "Launch" in its own color; minor offset |
| timeline-options 3 phase bands | OK; minor offset |
| timeline-options 4 bars | OK |
| timeline-options 5 bars with phases | OK, icons and bar texts present |
| timeline-options 6 numbered badges | OK, done, current and open marks differ |
| timeline-options 7 rings beside text | OK |
| timeline-options 8 periods | OK; "Expand" below its short bar is in the file |
| title-placement 1 title below chart | Defect 5. Title and subtitle are below the chart |
| title-placement 2 title at the side | OK |
| title-placement 3 hidden title | OK, the title does not show (it is above the slide, y = -67 pt) |
| title-placement 4 title on top | OK |

## Files

- `<deck>/slide-NNN.jpg`: Keynote's slide pictures, enlarged from its 960 x 540 PNG export to 1280 x 720.
- `<deck>.keynote.pptx`: Keynote's own PowerPoint copy.
