---
type: fixed
packages: [opf]
---
Two faults of blocks on cards (output-changing):
- With `design.card.shape` other than a box (an ellipse, a hexagon), the content of every card keeps its inset from the shape's text rectangle, so no line crosses the outline; before, only a surface that wrote the shape itself did ([#1920](https://github.com/OpenPresentation/opf/issues/1920)).
- A block of `surface: "emphasis"` beside other blocks on cards is drawn on the emphasis surface; before, its card covered the surface and left light text on a light card ([#1921](https://github.com/OpenPresentation/opf/issues/1921)).
