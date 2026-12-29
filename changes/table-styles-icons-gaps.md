---
type: added
packages: [opf, render, pptx, editor]
---
Tables take a look, icons, highlighted columns, cells of several paragraphs and room between their cells (opf#1953). `table.style`, or `design.table` for a whole deck, layout, slide or theme, is `lines` (as before), `banded`, `grid`, `plain`, or an object with header and body colors. A cell is `{ "icon": "lucide:check", "alt": "Yes" }`, an icon before its `value`, or `paragraphs` with their own sizes. `highlight.columns` marks a column by its header text and `gap` turns the cells into tiles. PowerPoint gets a real table style, so its Banded Rows switch works, with the icons grouped with their table, and import reads all of it back. The editor's table panel sets the style of the whole table. A table that uses none of these draws and exports as before.
