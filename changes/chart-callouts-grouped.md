---
type: changed
packages: [pptx]
---
In PowerPoint, a shape at a point of a chart (`at: { block, point }`) is in one group with that chart, so the callout moves and resizes with it (opf#1955). It stays on the slide where another object lies between the two and touches it, or where the shape has an icon. The import gives the chart and the shape back as they were written.
