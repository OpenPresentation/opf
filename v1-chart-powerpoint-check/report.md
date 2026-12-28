# charts-4.pptx in PowerPoint for Windows

- Date: 2026-12-28. PowerPoint 16.0, build 20625 (file version 16.0.20625.20254), Windows 11.
- Input: `v1-chart-table-trials/built/charts4/charts-4.pptx` at `bf0ae1df9b015888b9043b31f447b825b6de2768`,
  SHA-256 `9cdf6bb215db0cd081aacd9c1c0ce8cbd7a253ea81e8efaf34fe70c6769cb996`. Unchanged after the run.
- Pictures: `SaveCopyAs` PNG (2933 x 1650) and PDF, never `Slide.Export`. Sizes below are in pixels of a 1280 x 720 slide.

## Result

The file opened with alerts on, without a repair message, with all 33 slides. The gridlines, hidden axis numbers, steps,
forecast dashes and outlines, markers, transparency and front-to-back order match the previews. Five slides have a visible
difference in the chart: 10, 19, 21, 22 and 29. Three have a slight one: 15, 17 and 23.
One difference is on every slide: **axis text is drawn in Arial, not Figtree**.

## On every slide

1. **Axis text and native legends are drawn in Arial.** This is in the PNG and in the PDF (every page uses an Arial font).
   Titles, data labels, line-end names and the side names on 15 and 20 are drawn in Figtree. The chart XML names the theme
   font (`+mn-lt`, Figtree) for both kinds of text, the deck embeds Figtree, and PowerPoint reports "Figtree" for the axis
   font (read on slides 1, 3, 15 and 20). Figtree is not installed on this computer. Showing every slide in the window first
   changed nothing: the second set of pictures is pixel-identical. Not checked: what the editing window itself shows, and a
   computer with Figtree installed. Picture: `pairs/zoom-01.png`.
2. Axis numbers stand about 10 px further from the axis. Category names are 2 to 9 px lower. Labels above columns are 3 to 4 px higher.
3. Legends at the top left start about 20 to 28 px further right, with less space between key and name. No entry is missing or cut.

## Slide by slide

"Right" means right apart from the three points above.

| Slide | Finding |
| --- | --- |
| 1 | Right. Dotted gridlines, green category names |
| 2 | Right. No gridlines, no numbers, no value axis line |
| 3 | Right. Step 25; Orders is dashed from Q4 26, the point before the forecast; Target dotted; line-end names complete |
| 4 | Right. Curve matches; diamonds; white squares, same size; Leads half see-through |
| 5 | Right. Q4 Actual is an outline |
| 6 | Right. Steps 25 and 5; label chips 2 to 3 px larger |
| 7 | Right. Shop (dashed outline) is in front of Web; dotted lines between categories |
| 8 | Right. Plot and points in place, steps 10 and 1 |
| 9 | Right. 2027 is an outline with square corners in both; the other bars are rounded in both |
| 10 | **Differs.** Bubbles are 9 to 11% smaller across (largest 62 px, preview 68). Outlines, centers and plot are right. The file says `bubbleScale` 48 |
| 11 | Right. Dashed red line over see-through columns |
| 12 | Right. Dashed from Q2, the point before the forecast; squares right; line-end names 3 to 7 px further from the line |
| 13 | Right. This is a column chart, so there is no dashed line: Q4 is a gray outline, Q3 is highlighted |
| 14 | Right. Both Q4 parts are outlines, labels readable |
| 15 | **Slight.** The preview draws the dashed 0% gridline over the axis line; PowerPoint shows only the solid axis line |
| 16 | Right. Labels on Actual only |
| 17 | **Slight.** Labels on Actual only, but the yellow chips float 4 px above the bars (they touch them in the preview) and are 4 px wider and 2 px taller |
| 18 | Right. Labels on Actual only, curve matches. In both pictures the red 49 on the green column is hard to read |
| 19 | **Differs.** The solid part of the smooth line (Q1 to Q2) is curved in PowerPoint and straight in the preview. The dashed part, Q2 to Q4, matches. Slides 18 and 27 have the same data without a forecast, and their previews curve here as PowerPoint does, so the preview looks wrong |
| 20 | Right. Actual lies on top of Plan (stacked) and is see-through; dashed category lines; heavy axis line |
| 21 | **Differs.** The plot is 16 px wider (right end 1095, preview 1079), so points move right by up to 14 px. PowerPoint follows the size written in the file; the preview draws a narrower plot. The Rating legend key has a larger square. Nothing is cut |
| 22 | **Differs.** The first name is cut to "United Kin…", in the preview to "United Kingd…". The other eleven names are complete in both |
| 23 | **Slight.** Blue dotted lines and step 25 are right. As on 15, the preview draws the 0 gridline over the axis. The label 72 sits on the 75 line in both; in PowerPoint 70 touches it too |
| 24 | Right |
| 25 | Right. Dashed from Q2, the point before the forecast; Plan dashed throughout, without markers |
| 26 | Right. Plan outlined; Q4 Actual is an outline |
| 27 | Right. Curve matches; label chips on Actual only |
| 28 | Right. Actual, the later series, is in front and see-through |
| 29 | **Differs in the legend only.** Its marks are clearly smaller than in the preview, which draws them at chart size. Plot and points are right |
| 30 | Right. The gridline dash styles match |
| 31 | Right. The gridline dash styles match; the two overlaid horizontal patterns drift slightly |
| 32 | Right. The gridline dash styles match |
| 33 | Right. White round marks on Actual, none on Plan |

## Edits in PowerPoint, on a copy

| Slide | Edit through the chart's data sheet | Result |
| --- | --- | --- |
| 3 | Orders, Q1 27: 178 to 140 | Right. Q1 27 and Q2 27 stay dashed, the four quarters before stay solid (`pairs/edit-03.png`) |
| 26 | Actual, Q4: 70 to 40 | Right. Q4 stays an outline, Q1 to Q3 stay filled, the label shows 40 (`pairs/edit-26.png`) |
| 4 | None, read only | `Series.Smooth` is true for Visits and false for Leads |

The untouched and the edited copy both open again without a repair message, with the same dashes and outlines.

## Files

- `charts-4-saved.pptx`: PowerPoint's own copy of the untouched file. `charts-4-edited.pptx`: the copy with the two edits.
  In both, the "last modified by" name in the document properties was replaced after saving, because this repository is
  public. The files were packed again for that; nothing else was changed, and both open in PowerPoint.
- `charts-4.pdf`: PowerPoint's PDF of the untouched file.
- `contact-sheet.jpg`: all 33 slides, preview left and PowerPoint right.
- `pairs/slide-NN.png`: every slide side by side. `pairs/zoom-*.png`: details of 1, 15 and 19.
