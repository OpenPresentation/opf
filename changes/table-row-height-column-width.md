---
type: added
packages: [opf, render, pptx]
---
A table can set its own sizes: `table.rowHeight` is the height of every row and `table.columnWidth` the width of every column (one number) or of each column (a list, where `null` leaves a column to its content), in reference pixels. A table whose columns all have a width is as wide as their total, so the two keys together draw a grid of equal cells, such as a 10 by 10 grid that shows 37 of 100. The preview and the PPTX export draw the same sizes; in PowerPoint they are the table's own rows and columns, and they survive a round trip.
