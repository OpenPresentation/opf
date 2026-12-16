---
type: fixed
packages: [opf]
---
DD-47 (opf#1702): a picture with a surface of its own (FR-14) beside one text on a slide with no layout is drawn on its surface. It took the automatic picture track (LH-80), bled to the slide edge, where its `card` or `SurfaceStyle` was dropped with no finding; a surface other than `"none"` now keeps the picture out of the track, as a `size` (FR-21), a frame shape or a `contain` fit already did, so the slide composes as without a track and the preview and the PPTX export draw the surface behind the picture. `"none"` draws nothing and still takes the track. A picture without a surface composes exactly as before.
