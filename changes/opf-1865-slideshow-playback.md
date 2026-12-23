---
type: added
packages: [render]
---
opf#1865: the slideshow plays a deck's clips, moves slides on by time and shows their transitions, and a slide with `views` gets a switch between them (`setView`, `viewchange`, key V). K pauses. A blank screen, a paused show or a page in the background holds clips and timers, and reduced motion shows previews and cuts on the same schedule. `<opf-deck>` and `present` load pictures, clips and captions the deck names by a relative path or an https address (`base`, `baseUrl`); one that does not load is drawn as its placeholder and reported by a `diagnostic` event.
