---
type: changed
packages: [opf, gallery, render, pptx, editor]
---
**Breaking:** a font scheme names its fonts `heading`, `body`, `accent` and `code`. `major` and `minor` are gone (font-scheme.schema.json:properties.major, font-scheme.schema.json:properties.minor); the script fonts under `eastAsian` and `complexScript` take `heading` and `body` too. `opf fix` renames them and the fonts stay the same.
