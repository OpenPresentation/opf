---
type: changed
packages: [render, editor]
---
Typing on the canvas is faster: a redraw composes the slide once, where it composed it three times (the SVG, the selection geometry, and again to place the text input), a keystroke checks the whole deck twice instead of six times, and saving a text edit shows the drawing that checked it instead of drawing the slide again. Dense tables and long decks gain most; what is drawn does not change. The renderer has a new entry for this, `drawSlide(deck, slide, options)`, which returns `{ svg, geometry }`: the string `toSvg` gives and the geometry it was drawn from. `@openpresentation/opf-editor/canvas` needs an `@openpresentation/opf-render` that has it (the shared version).
