---
type: changed
packages: [opf, render, pptx, editor]
---
**Breaking:** a background is written as a shape's fill is, without `type`: a color, a picture's source, or `{ color }`, `{ gradient }`, `{ pattern }` or `{ image }` (opf.schema.json:$defs.ThemeBackground, opf.schema.json:$defs.SolidBackground). It now takes every color name, such as `accent1`, and round gradients (`radial`, `rectangle`, `shape`). `opf fix` rewrites old backgrounds; nothing draws differently (#1275).
