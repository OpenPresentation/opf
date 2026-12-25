---
type: changed
packages: [opf, render, pptx]
---
Long category names that begin alike are all drawn (output-changing, [#1910](https://github.com/OpenPresentation/opf/issues/1910)): where names under a chart must be cut and would look the same cut at their end, they are cut at their start and stand upright ("…center number 7"), as the PowerPoint export already wrote them. Before, the preview named one column in three or fewer. New in core: `categoryLabelEnd`.
