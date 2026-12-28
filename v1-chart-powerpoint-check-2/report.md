# charts-5.pptx in PowerPoint for Windows

- Date: 2026-12-28. PowerPoint 16.0, build 20625, Windows 11.
- Input: `v1-chart-table-trials/built/charts5/charts-5.pptx` at `9ede787620a87817388ceef05a070169c4fd44d1`,
  SHA-256 `b2a289b39f9bc8e100ec04854ba2dc97c95a7bbca4aaa72194b42a127e5ed562`.
- Pictures: `SaveCopyAs` PNG (PowerPoint wrote 2933 x 1650, not 1920 wide) and PDF, never `Slide.Export`.
  Sizes below are in pixels of a 1280 x 720 slide. The previews are 960 x 540, so differences under 1 px are not reported.

## Result

- The file opens with alerts on and **no repair message**, with all 31 slides.
- Nothing is missing or doubled. Quadrants, brackets, rings and callouts sit where the preview puts them, within 1 px.
- **One slide clearly differs: 17.** PowerPoint draws the ring names at 9.2 pt, the preview at about 12 pt.
- Small differences: 3, 24, 25, 26, 29, 30. A problem that is the same in the preview and in PowerPoint: 31, and less so 29.
- The data edits and the group moves work. The names, the pill and the bracket are plain shapes, so they
  **do not follow the data** (see "Edits").

## On every slide it applies to

1. Known: titles a little higher; axis text and native legends in Arial (also in the PDF).
2. Axis numbers at the left stand 8 to 10 px further from the axis; numbers under scatter and bubble charts are 7 to 9 px lower.
3. Labels above columns are 3 to 4 px higher. Chart titles start about 4 px further right.
4. Legends at the top left (6, 27) start about 25 px further right.
5. Arrowheads of the brackets are slightly smaller: 8 px wide, in the preview 9 px. The tip is in the same place (`pairs/zoom-04.png`).

## Slide by slide

"Right" means right apart from the points above.

| Slide | Finding |
| --- | --- |
| 1 | Right. Both lines at 50, four corner names in place, bubbles the same size. "Effort" is 3 px higher, so it is closer to the numbers |
| 2 | Right. Lines at 30 and 70, names in place |
| 3 | **Slight.** Both lines are in place. The pale axis line lies over the line at 0 in both. In PowerPoint a thin dark edge stays visible below it; in the preview the line is evenly gray. In both, the line at 0 is weaker than the line at 30 (`pairs/zoom-03.png`) |
| 4 | Right. The bracket starts above 2022, the arrow ends above 2025, pill +63% |
| 5 | Right. Three brackets, +63%, +6, +8 |
| 6 | Right. Starts and ends above the Actual columns, +59% |
| 7 | Right. Starts and ends above the whole stack, +69% |
| 8 | Right. "Down a third" |
| 9 | Right. From 2023 to 2025, +37% |
| 10 | Right. Runs from 2025 back to 2022, yellow pill with dark text |
| 11 | Right. White lines and light names on the dark slide |
| 12 to 16 | Right. Each name is in line with the middle of its ring; ring thickness, gaps and hole are the same within 1 px; the last quarter is empty; colors match |
| 17 | **Differs.** Names are 61 px wide, in the preview 79 px. The file says 9.21 pt; the preview draws about 12 pt, so its lines almost touch and sit 2 px below the middle of the rings. In PowerPoint they are small but centered on the rings. The rings themselves match (`pairs/zoom-17.png`) |
| 18 to 20 | Right, as 12. On 19 and 20 the negative and the empty value show an empty ring in both |
| 21 | Right. Dashed from Q4 26, the point before the forecast; Target dotted. Line-end names 3 px further right |
| 22 | Right. Diamond and square in the legend have the same size as in the preview |
| 23 | Right |
| 24 | **Slight.** Bubbles are about 2 px smaller across (largest 66 px, preview 68). The three filled-bubble slides 1, 2 and 11 match (`pairs/zoom-24.png`) |
| 25 | **Slight.** The solid part before the dashes is now curved in both. The dashes have a slightly different rhythm, so they drift apart after Q3. "72 Plan" stands 7 px further right; in the preview it touches its diamond (`pairs/zoom-25.png`) |
| 26 | **Slight, legend only.** The plot is now equally wide. The square in the key of "Rating" is larger and complete; in the preview it is smaller and merges with a dot of the line. Names start 5 to 7 px further right (`pairs/zoom-26.png`) |
| 27 | Right. The lowest line is the plain axis line in both. The labels are higher, so the dotted 75 line runs through "72" |
| 28 | Right. Legend marks have the right shape and size and sit about 12 px further right |
| 29 | **Slight.** Callout and circle are in place. The labels are 3 to 4 px higher, so the circle cuts "28" and the callout covers more of "24". In both, the tail does not point at the column but 32 px left of its middle, beside "24" (`pairs/zoom-29.png`) |
| 30 | **Slight.** Bracket and circle are in place; the circle cuts "41" |
| 31 | **Same in both, but looks wrong.** The callout covers its own point and half of the label "28", and the tail points down into empty space. The offset of 44 moved it to the right here; on 29 it moved it up (`pairs/zoom-31.png`) |

## Edits in PowerPoint, on a copy

| Slide | Edit | Result |
| --- | --- | --- |
| 12 | Finance (B5) 0.41 to 0.8 | C5 recalculates from 0.59 to 0.2. The innermost ring fills to 79% of three quarters of a turn (measured in the picture; the gap takes the rest). **The name still says "Finance 41%"** (`pairs/edit-12.png`) |
| 4 | 2025 (B5) 52 to 40 | The column and its label follow. **The pill still says +63%** (it would be +25%) and the arrow stays at its old height (`pairs/edit-04.png`) |
| 29 | Q1 (B2) 20 to 30, then back to 20 | The chart follows both times |
| 4, 12, 29 | Group moved 1 cm to the right | Chart, bracket, pill, names, callout and circle all move by the same 1 cm (`pairs/move-*.png`) |
| 4, 12, 29 | Chart selected inside the group | Works; its data can be edited while it is grouped |

These steps were done through PowerPoint's automation interface, not by hand with the mouse.

## Save and reopen

- `charts-5-saved.pptx` (SaveAs of the untouched file) reopens without a repair message.
- `charts-5-edited.pptx` reopens without a repair message.
  Once, PowerPoint asked about this file: "The last time you opened it, it caused a serious error". That came from the
  test, not from the file: an earlier script run had been stopped while PowerPoint was looking for that file name before
  the file existed. Afterwards it opened without a question, also as a copy under a new name.
- After saving and reopening, 28 of 31 slides are pixel-identical to the pictures before. On 8 and 21 the labels move by less
  than 1 px, and on 25 a few edge pixels of the line change.

## Files

- `charts-5-saved.pptx`, `charts-5-edited.pptx`: in both, the "last modified by" name was replaced after saving, because
  this repository is public. They were packed again for that and still open in PowerPoint without a message.
- `charts-5.pdf`: PowerPoint's PDF of the untouched file.
- `contact-sheet.jpg`: all 31 slides, preview left and PowerPoint right.
- `pairs/`: whole slides that differ, details (`zoom-*`), and before and after for the edits and moves.
