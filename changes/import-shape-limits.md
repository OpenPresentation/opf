---
type: fixed
packages: [pptx]
---
Importing a PowerPoint file no longer fails when a shape holds a value the format has no room for. A negative text margin, which LibreOffice writes where the text is taller than its shape, becomes 0, and a shape wider than 10 to 1 gets the widest `aspectRatio`, 10. Each is reported as dropped (`shape-property-dropped`); before, the whole deck was refused with `invalid-import-opf`.
