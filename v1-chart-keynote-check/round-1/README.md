# Keynote check of the new tables, charts, metrics and quotes: round 1

Checked on 2026-12-29 in Keynote 16.0 on macOS, with files from the unreleased exporter. Each deck was opened as a copy,
every slide exported as a picture, the document exported back to PowerPoint, and closed without saving. Every slide picture
was compared by eye with OPF's preview picture. This folder has one subfolder per deck with `slide-NN.jpg` and
`<deck>-from-keynote.pptx`.

All 7 decks (110 slides) opened. No deck has hidden slides. Figtree is not installed on this Mac, so all text is in a
substitute font; small spacing differences are not listed.

| Deck | Source commit |
| --- | --- |
| tables | `ffeb6fa40a9b9304c7e06ab2c35a15a93f834254` |
| metrics-quotes | `6b6760802702d9ad7bb21101ec2ec53c5a80d0ef` |
| charts-1 | `09fb728cd8764fce1f8f73dccc7cc723afa99da5` |
| charts-2 | `541a8acc599bbff5cf38c3e512c17be0007efdb0` |
| charts-3 | `406e181be75f72b9e8868d4b213d02cb064614ee` |
| charts-4 | `bf0ae1df9b015888b9043b31f447b825b6de2768` |
| charts-5 | `9ede787620a87817388ceef05a070169c4fd44d1` |

## Worst problems first

1. **Icon charts are unreadable** (charts-2 slides 1 to 8, charts-3 slides 1 to 11). Icons are drawn far too large and cropped.
2. **Charts with several rings show only one ring** (charts-1 slide 11; charts-5 slides 12 to 15 and 17 to 20). The one ring is the
   innermost series, stretched to the full width, so the picture is wrong and not only plainer.
3. **A line over stacked columns becomes a third stacked column** (charts-1 slide 4), and the second axis is gone.
4. **Labels in boxes lose the box** (charts-1 slide 8; charts-2 slide 7; charts-3 slide 10; charts-4 slides 6, 17 and 27). White label text
   is then almost invisible on the light slide. On charts-4 slide 17 the text is dark and stays readable.
5. **Icons cover the words in a table cell with an icon and a word** (tables slide 6).
6. **The change bracket's label covers the chart title** (charts-5 slides 4, 8, 9 and 10).
7. **Highlight colors and forecast styles are lost** (charts-2 slides 5 and 6; charts-4 slides 3, 5, 12, 14, 19, 25 and 26; charts-5 slides 4, 5, 9, 21, 25,
   29 and 30).
8. **Labels at the end of lines are missing** (charts-4 slides 3, 12, 19, 25 and 33; charts-5 slides 21 and 25). These charts have no legend, so
   nothing names the lines.

## Import warnings, word for word

Every deck shows this window: "This PowerPoint presentation may look different. Here's a list of what changed when you opened it in
Keynote."

- All 7 decks: "Unsupported media were removed. Slide Layout(s): Agenda beside, Cover, Cover middle, Cover split, Cover top,
  Gallery, Hero, Image, Image beside, Section picture"
- All 7 decks: "The font Figtree is missing. Your text might look different."
- metrics-quotes also: "The font Figtree SemiBold is missing. Your text might look different."
- charts-1 also: "Mixed-type chart has an unsupported sub-type. Chart was imported as a single type chart."

Keynote gives no warning for any of the other losses on this page.

## Findings per slide

"OK" means nothing wrong or missing was seen.

### tables

| Slide | Finding |
| --- | --- |
| 1 | OK. Hairline gaps show between the columns in the filled rows. |
| 2, 3, 5 | OK: borders, header line, gaps and two-line headers are right. |
| 4 | OK: icons, highlighted column and row lines are right. |
| 6 | The truck, clock and check icons sit on top of "Shipped", "Waiting" and "Delivered". A thin line shows between the two columns. |

### metrics-quotes

| Slide | Finding |
| --- | --- |
| 1 to 5 | OK: rings, bars, bands, targets, icons and colors are right. |
| 6 to 8 | OK. The quote is in regular weight, because Figtree SemiBold is missing. |

### charts-1

| Slide | Finding |
| --- | --- |
| 1 | Rounded tops are missing; the columns are square. |
| 2 | Rounded ends are right. The first and last columns touch the edges of the plot, the axis line is at the bottom and not at zero, and the chart title is centered. |
| 3 | The same as slide 2, with bars: the axis line is at the left and not at zero. |
| 4 | Wrong chart: the Margin line is a third stacked column. The second axis is gone and the first runs to 120, not 80. |
| 5, 9, 10 | OK. |
| 6 | Labels are on two lines, and "Other 10%" touches the ring. |
| 7 | OK. The pie is slightly larger. |
| 8 | Label boxes are missing; the white numbers are almost invisible. |
| 11 | Only one of two rings (the 2025 data), and the ring labels "2025" and "2026" are missing. |

### charts-2

| Slide | Finding |
| --- | --- |
| 1, 3 | Icons or circles too large and cropped, about 3 in a row where 10 belong. The gray row sits above the colored one, not behind it. Value labels follow the end of the bar and are not in a column at the right. |
| 2, 4 | Icons too large and cropped. On slide 4 the label 12.5 reads 13. |
| 5 | As slide 1, and the highlighted row is gray. |
| 6 | As slide 1, only thin slivers of the hearts show, and all rows have one color. |
| 7 | As slide 1, and the label boxes are missing, so the numbers are almost invisible. |
| 8 | No icons at all; only names and numbers. |
| 9 | OK. The ring is slightly smaller. |
| 10 | OK. |

### charts-3

| Slide | Finding |
| --- | --- |
| 1 to 9, 11 | Icons too large and cropped, too few in a row, gray row above the colored one, labels at the end of the bar. |
| 10 | The same, and the label boxes are missing, so the numbers are almost invisible. |

### charts-4

| Slide | Finding |
| --- | --- |
| 1, 22 | OK. The chart title is centered. |
| 2, 8, 11, 15, 23, 29 | OK: gridlines, dashes, see-through fills and marks are right. |
| 3 | The forecast part of the line is solid, not dashed. End labels are missing. |
| 4 | OK. The legend is on two lines. |
| 5 | The forecast column (Actual, Q4) is filled, not an outline. |
| 6 | Label boxes are missing; the white numbers are almost invisible. |
| 7, 28 | Areas run from edge to edge of the plot, and the legend order is reversed. |
| 9 | OK: rounded bars and the forecast outline are right. The chart title is centered, and the bars are slightly thicker. |
| 10 | OK. Bubbles are slightly smaller. |
| 12, 25 | The forecast part of the line is solid. End labels are missing. |
| 13 | Highlight and forecast are right. The first and last columns touch the edges of the plot, and the chart title is centered. |
| 14 | The forecast column (Q4) is filled, not an outline. |
| 16 | Labels sit closer to the line; "49" and "70" have a line through them. |
| 17 | Yellow label boxes are missing; the numbers are readable. |
| 18 | Labels sit on the line and the column edge; "49" and "70" are hard to read. |
| 19 | The forecast part of the line is solid. End labels are missing. |
| 20 | Labels in the middle are missing (49, 66, 52 and 60); only the first and last show. |
| 21 | The horizontal axis reads 0, 9, 18, 26, 35 and not 0, 10, 20, 30. |
| 24 | The dark, thick axis line is thin and light gray. |
| 26 | The forecast column (Actual, Q4) is filled, not an outline. |
| 27 | Label boxes are missing; the white numbers are almost invisible. |
| 30 to 32 | The second axis shows only 0 and 0.4; 0.1, 0.2 and 0.3 are missing. The kinds of dashes are right. |
| 33 | End labels are missing. Marks are right. |

### charts-5

| Slide | Finding |
| --- | --- |
| 1 | Names on the bubbles are replaced by numbers (24, 38, 72...), which are the horizontal values. Lines and corner names are right. Bubbles are smaller. |
| 2, 11 | OK. Bubbles are slightly smaller. |
| 3 | OK. |
| 4 | The highlighted column is gray. The "+63%" label covers the chart title. |
| 5 | The highlighted column has the color of the others. The chart title is inside the brackets, but not covered. |
| 6, 7 | OK. The bracket's arrowhead is smaller, as on every slide with a bracket. |
| 8 | "Down a third" covers the chart title. |
| 9 | The highlighted column has the color of the others. "+37%" covers the chart title. |
| 10 | "-38%" covers the chart title. |
| 12, 14, 18 | One ring only, the innermost team. The highlight (12, 18) or the other colors (14) are gone. |
| 13, 17 | One ring only, the innermost team. The labels of all teams are there. |
| 15 | One gray ring only, because the innermost team is zero; the two green rings are gone. |
| 16 | OK (one ring). A faint second outline shows around it. |
| 19, 20 | One ring only, the innermost team. |
| 21, 25 | The forecast part of the line is solid. End labels are missing. |
| 22 | OK. The legend is on two lines. |
| 23, 24, 27, 28 | OK. |
| 26 | The horizontal axis reads 0, 9, 18, 26, 35 and not 0, 10, 20, 30. |
| 29, 30 | The highlighted column has the color of the others. Callouts, ring and bracket are right. |
| 31 | OK. The callout covers the label "28", as in the preview. |

## Are they still charts, tables and groups?

Read from Keynote's own object list through AppleScript, and from the PowerPoint copies Keynote wrote.

- **Charts stay native.** All 96 charts are chart objects in Keynote, none is a picture, and in Keynote's PowerPoint copy each one is
  again a chart with a workbook. No chart data was edited in this round.
- **Radial bars are native ring charts.** On slides 12 to 15, 17 and 18 of charts-5, and on slide 11 of charts-1, Keynote's PowerPoint copy still has
  every series, so Keynote keeps the hidden rings' data and only does not draw it. On charts-5 slides 19 and 20 it has 3 of the 4 series.
- **Groups stay groups.** On charts-5 slides 1 to 20 and 29 to 31 the chart and its lines, brackets, ring labels or callouts are one group. The
  parts can be reached one by one inside it. Brackets and callouts with text are a group inside that group. Moving a group was not tried.
- **Charts-4 has no groups**, in the source file either.
- **Tables stay native.** On tables slides 4 and 6 the table and its icons are one group. Moving it and editing a cell were not tried.
- **Styles of single points do not come back.** Where Keynote dropped a highlight or forecast style, its PowerPoint copy does not have it
  either.

## Likely causes

These come from comparing the slides with the XML of the exported files. They are not proven by a changed file.

- **Highlight of one column.** In charts with one series, Keynote kept the point styles when two or more points had one (charts-1 slides
  2 and 3, charts-4 slides 9 and 13) and dropped them when exactly one had (charts-5 slides 4, 5, 9, 29 and 30). On three of the four kept
  slides (not charts-4 slide 9, where the bars only got thicker) the outer columns also moved to the edges of the plot. In column, bar and line
  charts with two series, point styles were always dropped. Writing a style for every point is worth a try for the single highlight.
- **Icon charts.** The file asks for one picture per unit (`stackScale`). Keynote seems to repeat the picture at its own size instead,
  and it does not put the two series on top of each other (`overlap` 100).
- **Line over stacked columns.** The combination charts on charts-4 slides 6, 11, 18 and 30 to 32 stayed combination charts; their columns
  are not stacked. The one with stacked columns did not, and it is the one with a warning.
- **Table slide 6.** The room for the icon is a left margin on single cells (`marL`). Keynote seems to use one margin for the
  whole table.
- **Chart title over the bracket.** Keynote centers the chart title above the plot and ignores the place written in the file.
