---
type: changed
packages: [pptx]
---
Classic charts (column, bar, line, area, radar, pie, doughnut, scatter, bubble, stock, combo and bullet charts, with reference lines and bands), their embedded workbooks and the workbook of a sunburst are written by OPF's own chart writer instead of the vendored PptxGenJS fork. Exported files are byte-identical, except for the corrected category names of a chart with a blank category. A chart with more lines or slices than its palette has colors still comes from the fork.
