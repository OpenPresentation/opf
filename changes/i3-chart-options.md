---
type: fixed
packages: [pptx]
native: none
native-reason: The drawn slides are unchanged; a chart that states colors, data labels or a legend gets a data record (OPF_DATA_V1) with the stated keys and a hash of what the chart part shows of them.
---
I3 (decks study): a chart's stated `colors`, `dataLabels` and `legend` survive a PowerPoint round trip. The chart's data record keeps them as written, and import restores them while the chart part still shows them as exported, so color lists are no longer dropped and a stated `dataLabels: false` or `legend: "none"` is no longer lost. A chart recolored in PowerPoint imports the series colors it now shows and reports `chart-option-adapted`.
