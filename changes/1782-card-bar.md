---
type: added
packages: [opf, render, pptx]
native: [coverage-design#56]
---
A colored bar along one edge of a card or surface, as one key: `bar` with `edge` (`start`, `end`, `top` or `bottom`), `width` and `color`. A surface object takes it, and `design.card` gives it to every card of a theme, a deck, a layout or a slide; `"none"` takes it off. It follows the card's corners, is mirrored in right-to-left decks, and PowerPoint gets a native shape ([#1782](https://github.com/OpenPresentation/opf/issues/1782)).
