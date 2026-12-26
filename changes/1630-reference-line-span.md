---
type: added
packages: [opf, render, pptx]
native: [coverage-charts#35]
---
A chart's reference line can cross the whole plot: `referenceLines: [{ "value": 60, "label": "Target", "span": "plot" }]` draws it from edge to edge, in the preview and as an editable line in PowerPoint; without `span` it runs between the middles of the first and the last category, as before ([#1630](https://github.com/OpenPresentation/opf/issues/1630)).
