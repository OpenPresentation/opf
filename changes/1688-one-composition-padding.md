---
type: changed
packages: [opf]
---
opf#1688: `layout.schema.json` no longer carries its own copy of `CompositionPadding` (`layout.schema.json:$defs.CompositionPadding`). It refers to the definition in the presentation schema, as its other shared definitions do. The same layouts are valid. A tool that read the copy reads `$defs.CompositionPadding` of `opf.schema.json` instead.
