---
type: changed
packages: [opf]
---
FR-15 with FR-14: a block or group on a surface of its own (or `surface: "card"`) that its `anchor` places takes the height it needs, and its surface hugs it at the anchored place, as the FR-14 review decided (Q7); a lone block keeps the type size it has without the anchor. A sized picture's own surface is its sized box with the surface's padding around it. `stretch` on both axes gives the block and its surface the cell. A sized block's anchor is no longer reported as `opf/anchor-ignored`.

`stretch` sets text at the size it has without the anchor, as top, middle and bottom do (a row beside a block with `{ y: "stretch" }` no longer grows).
