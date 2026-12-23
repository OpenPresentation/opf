---
type: fixed
packages: [render]
---
opf#1559 (output-changing for shapes with a dashed outline and straight sides): in the preview, the dash pattern of a rectangle, diamond or other straight-sided shape starts again on each side, so every corner is drawn, as in PowerPoint. Before, one pattern ran around the whole outline and some corners fell in a gap.
