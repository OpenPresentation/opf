# PowerPoint check of charts-2.pptx (do not merge)

PowerPoint for Windows 16.0 build 20625, 2026-12-28. Input: commit 541a8acc5, sha256 b21b301b... Sizes are px at 1280x720.

- Opened editable with alerts on: no repair message, no dialog.
- Slide 8 is wrong in the PDF only: 3.7 big cropped icons per row instead of 10. PowerPoint's PNG export is right. With the icon PNGs at 120 or 480 px instead of 240 px the PDF is right too (`slide-8-and-names-tests.png`).
- Category names on slides 1 to 8 are drawn in Arial, not Figtree, and the longest ones break inside the word.
- Slide 7: the 8.5 box sits 13 px further left, 5 px from the last star, with square corners.
- Everything else measured is within 5 px, except the title of slide 1 (8 px wider) and the category names (right edge 7 to 8 px further left on slides 1 to 7).
- The saved copy keeps pictures, picture options, extension data and label positions.

`slides-pdf/` PDF pages, `compare/` preview left and PowerPoint right, `edits/` data edits and recolor (PowerPoint PNG export), `measure.txt` and `saved.txt` raw numbers.
