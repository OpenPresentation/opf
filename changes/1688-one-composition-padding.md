---
type: changed
packages: [opf]
---
opf#1688: `layout.schema.json` no longer carries its own copy of `CompositionPadding`. The name stays and refers to the definition in the presentation schema, as its other shared definitions do. The same layouts are valid, and a schema that refers to the name keeps working.
