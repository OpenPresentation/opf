---
type: fixed
packages: [opf, render, pptx]
---
opf#1638 (output-changing for a `surface` with a `shape` other than `rect`, an `adjust` or a `radius` over 8): the surface's padding is measured from its shape's text rectangle, as PowerPoint insets a shape's text. Text stays inside an ellipse, a hexagon or a very round corner. Before, it was measured from the frame's box and the first and last lines could cross the outline.
