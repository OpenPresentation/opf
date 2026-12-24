---
type: fixed
packages: [render]
---
opf#1530: a space that the chosen font lacks (such as the narrow no-break space OPF writes in a Russian or Ukrainian long date) no longer raises a `font-glyph-fallback` note. Nothing is drawn differently, and the author could not act on the note.
