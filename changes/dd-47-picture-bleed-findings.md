---
type: fixed
packages: [opf]
---
DD-47 (opf#1702): a picture on a surface of its own (FR-14) beside one text on a slide with no layout is drawn on its surface. It took the automatic picture track (LH-80), bled to the slide edge, where its `card` or `SurfaceStyle` was dropped with no finding. It now keeps the track's half unbled: the surface hugs the picture (whole, at its own proportions) and its caption, inset as a card or by the surface's padding, in the middle of the half inside the slide padding, and the text beside it keeps the size it has beside the bled picture; the preview and the PPTX export draw the surface behind the picture. `"none"` draws nothing and the picture still bleeds; an `emphasis` surface keeps the picture out of the track. A picture without a surface composes exactly as before.
