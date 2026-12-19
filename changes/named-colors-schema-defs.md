---
type: changed
packages: [opf]
---
The color-name lists of the document schema moved into two shared definitions, with no value added or removed: the slots and roles of `opf.schema.json:$defs.ColorRef.anyOf.1` and the scheme color names of `opf.schema.json:$defs.SchemeColorName` are unchanged and now live in `$defs.SlotOrRoleName` (the twelve slots and eight roles) and `$defs.NamedColorName` (`positive`, `negative`, `neutral`, `highlight`, `muted`), which ColorRef, SchemeColorName and the color-scheme record's NamedColorValue reference. A document that validated before validates the same.
