---
type: changed
packages: [opf, render, pptx, editor, mcp]
---
**Breaking:** the 28 shape names that PowerPoint's file format abbreviates are spelled out: `rect` is `rectangle`, `roundRect` is `roundedRectangle`, `can` is `cylinder` (opf.schema.json:$defs.ShapePreset, opf.schema.json:$defs.SurfaceBarRule.properties.shape). PowerPoint files keep PowerPoint's names, the shape search finds either, and `opf fix` renames them.
