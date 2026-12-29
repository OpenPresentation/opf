---
type: added
packages: [opf, render, pptx]
---
A background can be a drawing in the deck's colors. An asset, or a picture of a library, may hold `drawing: { light, dark }` beside `src`: SVG whose colors are names of the color scheme, such as `var(--accent1)`. It follows the deck's color scheme and each slide's light or dark background, in the preview and in PowerPoint, where it is native shapes on the slide's layout and changes with Design > Variants. An import gives the drawing back. A drawing that cannot be drawn this way is reported as `opf/asset-drawing` and shown as its `src` ([Pictures](docs/pictures.md#drawings-in-the-decks-colors)).
