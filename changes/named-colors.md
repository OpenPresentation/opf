---
type: added
packages: [opf, render, pptx, editor, gallery]
---
Five named colors in the color scheme: `good`, `bad`, `neutral`, `highlight` and `muted` are flat keys beside the twelve slots, each a hex color or the name of a slot or role, and a ColorRef can name them anywhere a color is taken (chart colors, highlights, bands, shapes, lines, text runs). A scheme that leaves one out takes its default: `good` is accent5, `bad` accent4, `neutral` accent6 and `highlight` accent1; `muted` is the background mixed towards the text color through the color map, so it follows a dark variant. The PPTX export writes the color a name resolves to (as `a:schemeClr` when it points at a slot), and a text run's name is restored on import while it still resolves to the run's color. Every built-in color scheme now sets `good`, `bad`, `neutral` and `highlight` (a slot where one of its accents fits, a hex otherwise). Decks that use none of the names validate and draw exactly as before.
