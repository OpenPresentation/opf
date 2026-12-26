---
type: changed
packages: [opf, render, pptx]
---
Code beside one text or list takes the width its lines need, up to about two thirds of the row, and is no longer enlarged until its lines break. A snippet of a few lines over or under a text or list is drawn larger, together with it ([#1412](https://github.com/OpenPresentation/opf/issues/1412)). A slide with its own `composition.weights` keeps its widths.
