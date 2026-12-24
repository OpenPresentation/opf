---
type: added
packages: [opf, render, pptx, editor]
---
A picture can be placed freely on a slide: an entry of a slide's `shapes` takes `image`, with `x`, `y`, `width` and `height` (or `at`), `layer`, `fit`, `focus`, `recolor`, `opacity`, `stroke` and a `shape` or `path` as its mask. The preview draws it, the PowerPoint export writes a native picture that imports as the same entry, and the editor moves, resizes and stacks it. Existing decks do not change.
