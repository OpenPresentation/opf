---
type: changed
packages: [opf, render, pptx, editor]
---
FR-13's `lineSpacing` is `lineHeight` (the distance from one baseline to the next as a multiple of the size), on a text block, a shape block and an overlay shape, and its definition is `LineHeight`. The key is new in 0.38, so no released deck has it and there is nothing to migrate. Rendering is unchanged.
