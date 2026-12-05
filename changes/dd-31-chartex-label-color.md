---
type: fixed
packages: [opf, render, pptx]
---

Native extended charts (treemap, histogram, Pareto, box and whisker, waterfall, funnel) keep the label colors the preview draws in
PowerPoint. Their text is written as the resolved color rather than a mapped theme color (PowerPoint drew a funnel's `bg1` labels yellow),
their theme-colored fills and lines name the theme slot after the slide's color map, and the chart style part carries each chart's label
color, which PowerPoint uses for waterfall, histogram, Pareto and funnel labels. A funnel labels all its bars in one color, the one that
reads best on its weakest stage (core `funnelLabelColor`), in the preview and the export alike, so stages with their own colors
(`chart.colors`) keep readable labels. When no color reaches 4.5:1 on every stage, the export reports `export-lossy`
`funnel-label-color`: PowerPoint replaces such a label with a color of its own (#1628).
