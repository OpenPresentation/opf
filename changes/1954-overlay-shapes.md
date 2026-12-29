---
type: added
packages: [opf, render, pptx, editor]
native: [technical/overlay-shape-options#1, technical/overlay-shape-options#2, technical/overlay-shape-options#3, technical/overlay-shape-options#4, technical/overlay-shape-options#5, technical/overlay-shape-options#6, technical/overlay-shape-options#7]
---
**Overlay shapes on corners and table cells, cut at an edge, grouped, with text along a curve, and picture shadows.** `at.edge` takes the four corners of a block, `at.column` and `at.row` follow a table's column, row or cell by its text or number, and `at.clip: true` cuts a shape at the block's edges, as a ribbon across a photo. Entries of `shapes` with the same `group` name are one PowerPoint group. `shape.textCurve` (`circle`, `arch-up`, `arch-down`, `wave`) runs a shape's text along a curve, written as PowerPoint's own editable text effect. `image.shadow` gives a picture a shape's shadow. PowerPoint files bring all of it back, and any picture shadow or group of shapes in a deck made in PowerPoint is now read. The editor has a control for each. A deck without these keys draws as before. (#1954)
