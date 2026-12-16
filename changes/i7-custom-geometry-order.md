---
type: fixed
packages: [pptx]
native: none
native-reason: Import only. The export writes the same custom geometry as before; the importer now reads it in command order.
---
I7 (decks study): PowerPoint import reads custom geometry (`a:custGeom`) in its command order, with every subpath and every `a:path` of the geometry, so an outline icon no longer comes back as a zigzag. Each path's `fill="none"` and `stroke="0"` decide whether the imported shape is an outline or has no line; paths that paint differently are reported (`shape-property-dropped`) and the shape still imports.
