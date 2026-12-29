---
type: changed
packages: [opf, render, pptx, editor]
---
**Breaking:** a picture's settings (`fit`, `focus`, `shape`, `stroke`, `opacity`, `recolor`, `overlay`, `placement`, ...) are written inside `image`, on blocks, overlays and surfaces, and a slide's own `image` now takes them too (opf.schema.json:$defs.ImageBlockOption). `placement.inset` is a length in reference pixels, one for every side or one for each, instead of yes or no. `opf fix` moves them; nothing draws differently.
