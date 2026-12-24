---
type: fixed
packages: [opf, render, pptx]
native: [layouts-lots#30, layouts-lots#31, layouts-lots#36, coverage-design#40]
---
A small column, bar, line or area chart with five or more series shows every series name in PowerPoint. The legend beside the chart wrapped long names and left the last one out (#1874). Names too long to lie flat under a chart now all stand upright, cut with "…", instead of most of them being left out; names that a cut would make equal stay flat in the preview, and lose their beginning instead in PowerPoint ("…name number 7"). An exported chart stores the shortened names, because Keynote draws an upright name in full, over the text below; its workbook and an import keep the whole names. A legend beside a stacked column, line or area chart lists the series, and any shaded bands, from the top of the stack down, in the preview as in PowerPoint, and in PowerPoint names that lie flat under the columns stand as close as in the preview.
