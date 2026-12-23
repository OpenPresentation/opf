---
type: fixed
packages: [editor]
---
opf#1701: an edit, an undo or a redo that fails while a session with `idPaths` writes its id-addressed patches changes nothing. Before, the document had already changed while `snapshot()` still returned the previous version and no event was sent.
