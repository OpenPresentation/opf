---
type: changed
packages: [opf, render, pptx, editor]
---
**Breaking:** a color scheme sets only its 12 slots and the six named colors. `primary`, `secondary`, `accent`, `background`, `surface`, `text` and `textSecondary` are no longer keys of `design.colorScheme` (opf.schema.json:$defs.ColorScheme.properties.primary, opf.schema.json:$defs.ColorScheme.properties.secondary, opf.schema.json:$defs.ColorScheme.properties.accent, opf.schema.json:$defs.ColorScheme.properties.background, opf.schema.json:$defs.ColorScheme.properties.surface, opf.schema.json:$defs.ColorScheme.properties.text, opf.schema.json:$defs.ColorScheme.properties.textSecondary); text, shapes and charts still name them, and each one is a slot. `opf fix` moves every color to its slot and marks the slides it can change, such as charts that did not follow `primary` before.
