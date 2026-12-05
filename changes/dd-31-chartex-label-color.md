---
type: fixed
packages: [opf, render, pptx]
---

Native extended charts (treemap, histogram, Pareto, box and whisker, waterfall, funnel) keep the label colors the preview draws in
PowerPoint. Their text is written as the resolved color rather than a mapped theme color (PowerPoint drew a funnel's `bg1` labels yellow),
their theme-colored fills and lines name the theme slot after the slide's color map, and the chart style part carries each chart's label
color, which PowerPoint uses for waterfall, histogram, Pareto and funnel labels. PowerPoint picks a funnel label's lightness from its bar,
whatever color the file writes: white on a bar whose relative luminance is below 0.45, dark on any other. The preview now draws the same
label on every bar (core `funnelLabelColor`: white there, else the deck's text color when it is dark and not close to the slide ground,
else #111111), and the export writes the one color that makes PowerPoint draw exactly that, so stages with their own colors
(`chart.colors`) match the preview. A stage whose label reads under 3:1 on its bar is reported by both engines as `funnel-label-contrast`
(info). The `export-lossy` `funnel-label-color` notice is gone (#1628).
