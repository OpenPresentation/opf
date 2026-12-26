---
type: changed
packages: [opf, render, pptx]
---
Long category names that begin alike are all drawn (output-changing, [#1910](https://github.com/OpenPresentation/opf/issues/1910)): where names under a chart must be cut and would look the same cut at their end, they are cut at their start and stand upright ("…center number 7"). The PowerPoint export writes them the same way for every column, line and area chart, not only beside a legend: there Keynote drew every fourth of twelve long names, flat and cut off. A name the preview shows whole is no longer shortened in the file. Before, the preview named one column in three or fewer. New in core: `categoryLabelEnd`.
