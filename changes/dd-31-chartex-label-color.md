---
type: fixed
packages: [opf, render, pptx]
---

Native extended charts (treemap, histogram, Pareto, box and whisker, waterfall, funnel) keep the label colors the preview draws in
PowerPoint. Their text is written as the resolved color rather than a mapped theme color (PowerPoint drew a funnel's `bg1` labels yellow),
their theme-colored fills and lines name the theme slot after the slide's color map, and the chart style part carries each chart's label
color, which PowerPoint uses for waterfall, histogram, Pareto and funnel labels. PowerPoint picks a funnel label's lightness from its bar,
whatever color the file writes: white on a bar whose relative luminance is below 0.45, dark on any other. The preview now draws the same
label on every bar (core `funnelLabelColor`: white there, else #111111, never the deck's text color, which PowerPoint recolors), and
the export writes the one color that makes PowerPoint draw exactly that, so stages with their own colors
(`chart.colors`) match the preview.
A funnel stage color the scheme supplies whose lightness would leave its label hard to read (relative luminance between about
0.183 and 0.462) is drawn lighter on a dark ground or darker on a light one, keeping its hue, so its label reads at 4.5:1 or more.
The cost: on a dark ground a vivid default step turns paler (for example orange toward peach) so its label is readable; write the
color in `chart.colors` to keep it as written. A written stage color is drawn as written, and a stage whose label reads under 4.5:1
on it is reported by both engines as `funnel-label-contrast` (info).
Value labels an author turns on for a waterfall, histogram or Pareto chart are written in the chart's full text color, as the
preview draws them, rather than the muted axis color PowerPoint drew them in before. The `export-lossy` `funnel-label-color` notice is gone (#1628).
