---
type: fixed
packages: [opf]
---
opf#1965 (output-changing for PDF files of decks with an SVG picture whose words name a font OPF does not hold): the words are drawn in the deck's body font, as in PNG and PowerPoint files (opf#1989). They took the first font that happened to be loaded.
