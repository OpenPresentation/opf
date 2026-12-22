---
type: changed
packages: [pptx]
---
Column, bar, line and area charts, stacked and 100% stacked ones included, and charts that combine them (combo and Pareto charts, reference lines, bands), are written with their embedded workbooks by OPF's own chart writer instead of the vendored PptxGenJS fork. Exported files are byte-identical, except for the corrected category names of a chart with a blank category. The other chart types still come from the fork.
