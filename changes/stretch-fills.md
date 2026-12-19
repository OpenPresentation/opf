---
type: changed
packages: [opf]
---
`stretch` means "fill this direction" wherever an anchor is written. A layout record's, a split's or a body region's `anchor.y` `stretch` no longer reads as `top`: a region's lone body takes the region's whole height and a stack of blocks shares it. A lone block's own `anchor.y` `stretch` in a layout region fills the region the same way, and `composition.anchor.y` `stretch` gives the blocks of a column an equal share of the height they leave, where it kept the automatic sizes. `anchor.x` `stretch` keeps the region's or the cell's whole width (it is not "the automatic place"). A block's own `stretch` where its `size` or fixed proportions keep it smaller than its space cannot fill it: `validate` reports it as `opf/anchor-ignored` and the block is placed as if the key were not written. The type size never changes. No deck or gallery record used `stretch`, so no slide draws differently.
