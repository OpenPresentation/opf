---
type: changed
packages: [opf, render, pptx, editor]
---

Number badges are softer by default, and one on a card always shows.

- A list number on a badge (`numbering[].chip` without a `fill`) is now a pale tint of the primary color with the number in the primary on a light ground, and a muted tone with a light number on a dark one, instead of a solid block. The colors are matched to the card, group or region behind the list, not only to the slide, so a badge no longer vanishes on a card that contrasts with its slide.
- An arabic number on a badge has no period by default. Write `"suffix": "period"` to keep it.
- The PowerPoint export writes the badge as a theme color, so it follows a theme change, and the import gives the badge back as written. Colors you set yourself stay as they are.
