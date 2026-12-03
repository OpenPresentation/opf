# E074 s-13 (comparison table with a raised column): recreation notes

Deck `E074.opf.json` (built by `tools2/rc/g8/e074_build.py`, overlays by `e074_overlays.py` from coordinates measured on a first render), `render/s.png`, `compare/s-13.png`, `E074.pptx`, `draft.json`.

## Fonts and colors

| | Original (measured) | Used |
| --- | --- | --- |
| All text | Source Sans Pro SemiBold 37.5 pt title, Regular 18.8 / 15 pt | Source Sans 3 (bundled; the old name resolves to it) |
| Colors | slide #231123, header #BADEF0 / text #3E3354, raised column #494456 with outline #CBE6F3, grid #665966, subtitle #D3CFD3 | same |

## What OPF made easy

- A native table with per-cell fill, text color, alignment, borders and padding; cell `padding` top/bottom (21 px) gives the original's 70 px rows, a workable answer to "row height" in G41.
- A custom layout with empty `keep` spacer regions narrows and places the table.

## Gaps

- New (F): a highlighted column drawn as a raised, outlined panel separated from the rest by a gap. Four overlays (raised strip, foot strip, outline, a background-colored bar as the gap).
- G41 (F): no icon in a cell; 16 thumb overlays (one path, `flip: vertical` for down). An emoji in the cell drew a white outline glyph in the preview (Noto fallback) and would draw a color emoji in PowerPoint, so it was dropped.
- New (F): overlays cannot anchor to a table cell or column, so all overlays use coordinates measured from a render and break on reflow.
- G48 (R): header `bold: false` ignored in preview and PPTX (b=1).
- G41 (F): 1160 lines, every cell restates its style.
- New (R, minor): faint seams between filled cells of one column.

## Techniques worth reusing

- Row height through cell padding; measure the drawn table from the PNG (bounding boxes by color) and generate overlays from those numbers.
