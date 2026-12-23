---
type: added
packages: [opf, render, pptx, cli, mcp, editor]
---
A metric can write a big number with K, M or B: `"format": "short"` draws 1250000 as 1.25M, and `"$short"` as $1.25M. It works in `metric.format` and in the format of a computed change. A new warning, `opf/metric-format-unscaled`, reports a format such as `$#,##0.0M` on a number it doesn't scale (it draws $1,250,000.0M).
