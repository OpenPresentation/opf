---
type: fixed
packages: [pptx]
native: none
native-reason: The drawn slides are unchanged; a chart that states colors or shown data labels gets a data record (OPF_DATA_V1) with those keys and what the chart part shows of them.
---
A chart's stated `colors` and `dataLabels`, and the `legend` stated with them, survive a PowerPoint round trip (#1847). They were lost or read back only as drawn, mostly without a warning. A series or slice recolored in PowerPoint imports the color it now shows, and the others stay as stated. A changed label or legend stays changed, and the new `chart-look-changed` diagnostic names what was not restored. This needs a file exported with full provenance (the default).
