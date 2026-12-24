---
type: added
packages: [opf, render, pptx, editor]
---
Shapes and pictures behind every slide, written once: `design.decoration` on a deck, slide, theme or layout record is a list of overlay shapes and placed pictures drawn above the background and below everything else. A slide replaces the list with its own, and an empty list hides it. The PowerPoint export writes it on the slide master or a slide layout, and it imports as the same list. In the editor, Repeat on every slide moves a selected shape there, and a slide can hide the shapes. Existing decks do not change.
