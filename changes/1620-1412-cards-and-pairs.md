---
type: changed
packages: [opf]
native: [coverage-composition#17]
---
Cards and short bodies use their space better on existing decks (output-changing):
- Cards that share a column by weights or a layout's regions, at different heights, start their text on one left edge; before, a low card set it 12 px from its edge and the tall card above it 24 px ([#1620](https://github.com/OpenPresentation/opf/issues/1620)). `design.card.padding` still replaces the inset.
- On a slide without a layout, a short text or list beside one metric or one table grows with it, as such a pair does in a layout ([#1412](https://github.com/OpenPresentation/opf/issues/1412)).
- A metric's figure ("40%") no longer breaks over two lines in a narrow tile: the tiles take another arrangement when one keeps every figure whole.
