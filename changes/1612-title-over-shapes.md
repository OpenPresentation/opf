---
type: fixed
packages: [opf, render, pptx]
---
opf#1612 (output-changing for slides with a title, shapes and no other content): a low row of `shapes` across the middle of the slide (chevrons, a drawn process) keeps the title on top. Before, the slide was composed as a cover and the title was drawn under the shapes, unless another shape made the drawing taller.
