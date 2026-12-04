---
type: fixed
packages: [pptx]
native: none
native-reason: Import evidence only; the drawn slides are unchanged. The chart data record also stores a hash of the cached values without their format codes.
---
I6 (decks study): an OPF export saved in PowerPoint without changes restores its tables, charts and slide backgrounds again. The provenance checks now compare after normalizing what a PowerPoint save rewrites without changing what it shows: chart cache format codes the chart does not show (a `$` code rewritten as `\$` or `General`), CR LF line breaks in cached categories (a chart highlight that names one returns), shared table cell edges that PowerPoint makes one line, and a background picture's zero crop edges and whitespace.
