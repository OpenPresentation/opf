---
type: added
packages: [opf, render, pptx]
---
Reveals ([#250](https://github.com/OpenPresentation/opf/issues/250)): `"reveal": "items"` shows a slide a point at a time while it is presented; `"blocks"`, `"series"` and `"categories"` do the same for blocks and charts, and a block sets its own click with `step` ([docs/reveals.md](https://github.com/OpenPresentation/opf/blob/main/docs/reveals.md)).
- The effect is a fade; `"appear"` and `"wipe"` are the other two. PDFs, pictures and thumbnails show the finished slide.
- The slideshow, its speaker view, web pages and videos play the steps. On a slide that moves on by itself they share its time.
- PowerPoint files carry the steps as PowerPoint's own animations, and an import reads entrance animations back, also from files that OPF did not write.
- New: `slideReveal` and `revealPlace` say which click shows a part, `session.step`, `session.steps` and the `stepchange` event how far the slideshow is.
- `opf validate` warns when a slide has nothing to reveal in the way it asks (`opf/reveal-empty`).
