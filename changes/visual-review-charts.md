---
type: changed
packages: [opf, render, pptx]
native: [technical/stock-and-sunburst#1, technical/chart-highlight#1]
---
Chart defaults (output-changing): clustered bars are wider (gap width 80, was 150); a chart's caption and legend start at the chart's own edge, under the title; a filled radar is see-through with an outline, so no series hides another; two or more muted series or slices take one gray each, so the legend still reads; a stock chart's wicks are 1.5 pt in the neutral color; a reference line stops at a value label it would cross.
