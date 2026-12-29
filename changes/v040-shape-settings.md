---
type: changed
packages: [opf, render, pptx, editor]
---
**Breaking:** a shape's settings are written inside `shape` (`"shape": { "name": "chevron", "fill": "accent2" }`), and a connector's inside `connector`. The text and how it is set, `icon`, `size` and `hidden` stay beside it, and a shape without settings is still its name alone. `opf fix` moves them; nothing draws differently.
