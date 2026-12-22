---
type: changed
packages: [pptx]
---
Column and bar charts (clustered, stacked and 100% stacked) and their embedded workbooks are written by OPF's own chart writer instead of the vendored PptxGenJS fork. Exported files are byte-identical, except for the corrected category names of a chart with a blank category. The other chart types still come from the fork.
