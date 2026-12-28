---
type: changed
packages: [opf, render, pptx, editor, cli]
---
**Breaking:** a table names its shared data the way a chart does: `table: { data: { dataset, fields } }`. It was `table: { dataset, fields }`. `opf fix` moves the keys, a PowerPoint file saved by an older version imports with the new form, and the table draws the same.
