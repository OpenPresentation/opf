# Keynote check of the new tables, charts, metrics and quotes: round 2

Checked on 2026-12-29 in Keynote 16.0 on macOS. The 8 files come from commit `043cd748851e80e64eef663b6a5315a4450a9ca5`, folder
`v1-chart-keynote-check`. They were handled as in round 1, and every slide was compared by eye with `expected/<name>/`. All 8 files
(116 slides) opened. This folder has one subfolder per file with `slide-NN.jpg` and `<name>-from-keynote.pptx`.

Text is in Arial, which these files ask for, and not in Figtree as in the expected pictures. Differences that only come from the font are not listed.

## 1. Do the chart slides look like the expected pictures?

**All 66 slides with a picture do.** The picture is in the right place and size, and nothing is missing or drawn twice.

The charts in a group on charts-5 were checked one by one:

| Slides | Result |
| --- | --- |
| 1 | Right: bubble names, quadrant lines and corner names are there once. |
| 4 to 10 | Right: brackets, arrows, labels and highlight colors are there once, and the chart title is free. On slide 4 the top of the chart is about 4 px higher than expected, and the slide title is slightly smaller. |
| 12 to 15, 17 to 20 | Right: all rings, colors, names and values are there once. |
| 29, 30 | Right: picture, callout, circle and bracket fit together. The callouts are still separate objects in a group with the picture; the bracket on slide 30 is part of the picture. |

In place of the whole group, slides 1, 4 to 10, 12 to 15 and 17 to 20 have one picture, so brackets, lines and ring names cannot be selected there.

**These live charts still differ** (the same as in round 1):

| Slide | Difference |
| --- | --- |
| charts-4 slide 7 | Areas run from edge to edge of the plot, the dashed outline is only on top, the legend order is reversed. |
| charts-4 slide 28 | Areas run from edge to edge of the plot, the legend order is reversed. |
| charts-4 slide 24 | The dark, thick axis line is thin and light gray. |
| charts-4 slides 1, 22; charts-5 slide 31 | The chart title is centered, not at the left. |
| charts-4 slide 4; charts-5 slide 22 | The legend is on two lines. |
| charts-1 slide 6 | Labels are on two lines, and "Other 10%" touches the ring. |
| charts-5 slide 16 | A thin second outline shows around the ring. |
| charts-1 slide 5; charts-2 slide 9 | The ring is about a tenth smaller. |
| charts-4 slide 10; charts-5 slides 2, 11, 24 | Bubbles are slightly smaller. |

The other live charts are right: charts-1 slides 7, 9, 10; charts-2 slide 10; charts-4 slides 2, 8, 11, 15, 23, 29; charts-5 slides 3, 23, 27, 28.

## 2. Live charts and pictures

Exactly as planned. In Keynote's object list these 30 slides have a chart, and the other 66 have a picture and no chart:

- charts-1: 5, 6, 7, 9, 10
- charts-2: 9, 10
- charts-3: none
- charts-4: 1, 2, 4, 7, 8, 10, 11, 15, 22, 23, 24, 28, 29
- charts-5: 2, 3, 11, 16, 22, 23, 24, 27, 28, 31

In the PowerPoint file that Keynote saves, the 30 are charts with a workbook again. The 66 are only pictures there; the chart and its data are gone.

## 3. The table with icons

**The indent trial does not help.** On slide 6 of `tables-indent-trial`, "Shipped", "Waiting" and "Delivered" still stand under their icons, as on
slide 6 of `tables-keynote`. The two slides look the same.

The trial file has a paragraph indent (`marL="490728"`) in these cells. In Keynote's PowerPoint copy the indent is gone, and every cell checked
has a margin of 57150 on all sides, in both files. So Keynote drops the paragraph indent and the wider cell margin.

The other table slides are right in both files, apart from hairlines between the columns in the filled rows on slides 1 and 6.

metrics-quotes: all 8 slides are right. The quotes on slides 6 to 8 are bold, where the expected pictures have a medium weight.

## 4. Import warnings, word for word

Every file shows this window: "This PowerPoint presentation may look different. Here's a list of what changed when you opened it in Keynote."

- All 8 files: "Unsupported media were removed. Slide Layout(s): Agenda beside, Cover, Cover middle, Cover split, Cover top, Gallery, Hero,
  Image, Image beside, Section picture"
- metrics-quotes-keynote also: "SVG images were converted to PNG."

The font warnings and the mixed-chart warning of round 1 are gone.
