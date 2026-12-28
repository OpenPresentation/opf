---
type: fixed
packages: [pptx]
---
Importing a PowerPoint file no longer fails when a shape has a negative text margin, which LibreOffice writes where the text is taller than its shape. The margin becomes 0 and is reported as dropped (`shape-property-dropped`); before, the whole deck was refused with `invalid-import-opf`.
