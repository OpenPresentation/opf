---
type: fixed
packages: [pptx]
---

Native extended charts (treemap, histogram, Pareto, box and whisker, waterfall, funnel) keep the label colors the preview draws in
PowerPoint. Their text is written as the resolved color rather than a mapped theme color (PowerPoint drew a funnel's `bg1` labels yellow),
their theme-colored fills and lines name the theme slot after the slide's color map, and a funnel labels each bar in the color that reads
on that bar's own fill, so stages with their own colors (`chart.colors`) get readable labels (#1628).
