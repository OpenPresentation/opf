# Keynote differences

A PPTX opened in Keynote is not drawn like OPF's preview or PowerPoint. The 0.34.0 qualification corpus (67 files, 592 slides) was opened in Keynote 15.1.1 on macOS 26.6: every file opened without a repair prompt, and the rows below are what its slides showed against the preview. The 0.36.0 round opened 154 files in Keynote 16.0 on macOS 26.6.2, all without an alert, checked those rows again and added the rows from "Fonts the Mac lacks" on. A re-check on 2026-11-23 (the 0.35.1 fixes) compared Keynote's images after applying their Display P3 profile and alpha, and the same slides in PowerPoint on Windows; a row says when it rests on that. They are observations of those versions, not promises of a fix, and the export is unchanged for them. If the deck will be read in Keynote, say which of these apply to it.

Keynote's exported images carry a Display P3 profile and an alpha channel. A comparison that ignores the profile reads colors as grayer and a gradient as shifted, and one that drops alpha without compositing reads a transparent fill as opaque. The first pass did both, so its "gradients shift" and "saturated fills grayer" rows are not differences and are not listed; no remaining row about color has evidence that survives the correction.

<!-- native-known:keynote:start -->
These rows were seen in Keynote 15.1.1 and 16.0, opening the PPTX export of OPF 0.34.0 to 0.40.0.

| What the deck has | What an author sees in Keynote | What to do |
| --- | --- | --- |
| Slide number beside footer text | The whole footer shows only the number ("Page 1 of 4" reads "1") | Export with `--slide-numbers static` |
| Right-to-left table | All columns are drawn, but the table sits one table width too far left, over what is beside it (PowerPoint draws it in its frame) | Export with `--reader keynote`: Keynote then draws the table in its frame, and PowerPoint keeps its right-to-left table |
| Extended chart (histogram, Pareto, waterfall, box and whisker, funnel, treemap) | A picture of OPF's preview in the chart's frame, not a live chart | None; the live chart stays for PowerPoint |
| Bar chart with negative values | Category labels clipped at the frame's left edge (measured on 0.34.0; PowerPoint draws them whole) | Fixed after 0.35.1: the export now writes the plot area as the plot itself, which keeps the labels inside the frame. Not yet checked in Keynote |
| Sketch outline (`stroke.sketch`: curved, freehand, scribble) | A plain outline (PowerPoint draws it) | None measured |
| Compound line (double, thick-thin, thin-thick, triple) | One single line (PowerPoint draws it) | None measured |
| Solid background color with transparency (85% in the test) | Keynote keeps the 85% alpha (its exported image has it). What shows through in Keynote's window and in Play has not been observed | Not yet observed |
| Tiled picture background | One tile stretched over the frame, exactly twice the preview's tile (PowerPoint draws the 2 by 2 tiles as the preview does) | None measured |
| Radar chart with lines only | Drawn filled, and the axis labels can collide and clip at the right edge. Each series also carries an area fill beside its line, and Keynote fills the marker radar as well, so that fill is the likely cause; cause not confirmed | Not tested: variants with the area fill set to no fill look the same in PowerPoint and have not been opened in Keynote |
| Area chart with a gap in the data | The gap is bridged by the area (PowerPoint shows the gap) | None measured |
| Secondary value axis | Only its 0% and 40% labels, and the legend overlaps them (PowerPoint shows 0% to 40% in steps of 10%); cause not confirmed | Not tested: variants without the major unit and with the General number format have not been opened in Keynote |
| A chart with bands, and a bullet chart | Only one group of the combination chart is kept: the ranges are drawn as stacked segments on each bar (or as stacked areas under a line), the range labels and the bullet target marks are dropped, and the axis is rescaled (a bullet chart's 100% axis runs to 200%); on a line chart with bands the dashed target line and its label are gone | None |
| Reference line | The line is drawn at the right value; its label is not (the legend names it). On one bar chart the label collided with a bar value, because Keynote lays the bars out on the tick marks | Name the line; do not rely on the label |
| Direct line labels | Dropped | None measured |
| Stacked lines | Drawn unstacked (values 18 to 55 where the preview stacks to 122) | None measured |
| Elbow connector | Keynote reroutes around the target box; PowerPoint draws the route as the preview does, through the box to its top edge | None measured |
| Curved connector | Drawn straight | None |
| Text on a curve (`textCurve`) | Straight text in the middle of the shape; text on a full circle stands upright as one line (PowerPoint draws the curve) | Keep the words readable without the curve, and nothing on top of the middle of the shape |
| Overlay picture with a line, cut off by `at.clip` | The cut and the line are right, but the whole picture is squeezed into the part that is left, because Keynote ignores the crop of a picture fill | Leave out the line |
| Quote beside a portrait | Ran off the right edge, because Helvetica replaces Aptos on a Mac without Office fonts and is wider (PowerPoint fits it) | Install the deck's fonts on the Mac |
| Link text in a footer, or a video link label | Drawn in the theme's hyperlink color (blue), because Keynote ignores the hyperlink color extension; low contrast on a dark ground | None measured |
| Chart title | Centered, not left aligned | None |
| Vertical text | Rotated, not stacked letters | None |
| Per-point bar colors, the language's digits in charts, a right-to-left chart's value axis on the right | Not drawn | None |
| Inner shadow, glow, soft edge, blur | Not drawn | None |
| Monospace and light faces | Replaced by Helvetica when the Mac lacks the face | Install the fonts |
| Rotated narrow text (notes labels) or a callout | Wrapped mid-word | None measured |
| Fonts the Mac lacks (Aptos without Office) | Helvetica, which is wider: long titles gain a line over the content, side-by-side text touches, table headers break mid-word, bullet dots are smaller; the Warnings window names the missing fonts | Export with `--typefaces safe` (it removes the warning; whether it removes the overlaps is not yet measured), or install the fonts on the Mac. A Keynote export profile is planned (OpenPresentation/opf#1298) |
| Hidden slides and a live slide number | The number skips each hidden slide | Export with `--slide-numbers static` (not yet tried in Keynote) |
| Footer over a full-bleed picture | The footer text is drawn behind the picture | Keep the footer off full-bleed pictures (not yet tried in Keynote) |
| Data labels with the category name; pie labels with a separator | The category is dropped ("42" for "North: 42"), so a label that is only the category name is not drawn; a pie label loses its separator and takes two lines | Name the category on the axis or in the legend (not yet tried in Keynote) |
| Long category names on a column chart | Every other name is drawn, each on one line | Shorter names, or a bar chart (not yet tried in Keynote) |
| Labels on some points of a stacked area chart | The labels between the labeled points are dropped in every series | Label every point or none (not yet tried in Keynote) |
| Long legend entries | The legend leaves the chart frame, over the block beside it, or is cut | Shorter series names, or the legend at the bottom (not yet tried in Keynote) |
| Picture alt text | Not shown: the image Description is the object name ("OPF image 1"), and Keynote's PowerPoint export writes that name back as the alt | Check the alt text after a round trip through Keynote (not yet tried in Keynote) |
| Value labels on an area chart | The first and last values are cut off at the plot's edges. Keynote draws the area out to the edges and centers the end labels there | Use a line chart, or put the first and last values in the text (not yet tried in Keynote) |
| Value labels on a 100% stacked area chart | The labels show each value's share (63%) instead of the value (1,200) | None |
| Doughnut chart with two series | Only one ring; the second series is not drawn, though Keynote keeps its numbers | Use one doughnut for each series, or a bar chart (not yet tried in Keynote) |
| Background picture with an opacity | The picture at full strength, over which text can be hard to read | Use a picture that is already pale (not yet tried in Keynote) |
| Pattern background with see-through colors | The pattern at full strength, behind all text | Use pale colors without transparency (not yet tried in Keynote) |
| Picture bullet from a wide picture, such as a logo | The bullet as wide as the picture, which pushes the text to the right and can push it off the slide | Use a square picture (not yet tried in Keynote) |
<!-- native-known:keynote:end -->

Pattern fills are not a difference in Keynote 16.0, and it applies the tight letter spacing of the large display text (`spc` -63 to -283). Its navigator, outline and notes page size were not run, and PowerPoint for Mac was not tested.
