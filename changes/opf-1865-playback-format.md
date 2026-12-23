---
type: added
packages: [opf]
---
opf#1865: a slide or block can hold `views`, two or more labelled pictures, clips or diagrams that share one frame. A `video` takes `preview`, `captions`, `play`, `trim`, `speed`, `loop` and `muted`. `design.advance` says when a slide moves on and `design.transition` how it arrives, each field from the slide, its layout record, the deck or the theme. `selectViews`, `slideAdvance`, `slideTransition`, `slideLength` and `presentationTimeline` read them for every engine. Validation reports a repeated view label (`opf/view-label-duplicate`), a trim that ends before it starts (`opf/video-trim-order`), a clip written into the document (`opf/video-data-uri`) and a timed slide with no length (`opf/slide-timing`).
