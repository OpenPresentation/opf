---
type: fixed
packages: [opf, pptx]
native: [technical/block-size#4]
---
FR-21 with FR-15 (output-changing for sized blocks only): a picture or shape block with `size` follows its container's `composition.anchor` as every other block does (a row anchored `y: middle` drew its text in the middle and the sized picture at the top, with `opf/reading-order` as a side effect; a column's `anchor.x` was reported as ignored). With no anchor anywhere, a sized block now sits where the engine places the other blocks of its cell instead of at the top, so a sized badge beside a short paragraph in an automatic row shares its middle (`examples/technical/block-size.opf.json` slide 4). The block's own `anchor` and a layout region's `anchor` place it as before. The PPTX export follows the composed frames.
