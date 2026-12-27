---
type: changed
packages: [opf, cli, render, pptx, editor, gallery, mcp]
---
**A list is `list`, and 1, 2, 3 numbering is `numbers` (breaking).** A slide's or block's list was `items`; it is `list` now, with the same entries. `bullets` keeps its name. The numbering style `arabic` is `numbers`; the other styles keep their names. Slides draw the same. A deck that writes an old name fails validation with the new name in the message, and `opf fix` rewrites it. PowerPoint files exported before 0.39 still import. Hosts: a path to a list entry reads `slides.N.list.M`, a composed list's `field` is `list`, and `opf stats` reports `payloads.list`. See [Updating from 0.38 to 0.39](docs/migrations/0.39.md).

Removed from the schemas: `opf.schema.json:$defs.Slide.properties.items`, `opf.schema.json:$defs.ContentPayload.properties.items`. Each is `properties.list` now.

Removed value: `arabic` of `opf.schema.json:$defs.NumberingStyle`. It is `numbers` now.
