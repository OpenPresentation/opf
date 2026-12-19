---
type: added
packages: [opf]
---
`validate` reports an `anchor` in the direction a container's `distribute` places its blocks (`anchor.y` down a column, `anchor.x` across a single row, the container's or one of its blocks') as `opf/anchor-ignored`. `distribute` still wins and the slide draws as before; the warning says which key has no effect and how to keep the other.
