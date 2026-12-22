---
type: changed
packages: [opf, cli, render, pptx, editor]
---
PNG output, raster PDF and the picture fallbacks in PowerPoint files are drawn by `resvg-napi` 0.15.2 (resvg 0.50) in place of `@resvg/resvg-js` (resvg 0.34). Install `resvg-napi@0.15.2` where you installed `@resvg/resvg-js`; the old package is no longer used. Picture sizes stay the same and slides look the same: of 2,080 example slides, 82 differ at review scale, mostly in the edges of blurred shadows and scaled pictures. An SVG passed to `toPng` or `toPdf` no longer loads pictures from file paths, only from `data:` URLs. Text inside an SVG picture is drawn with the slide instead of being flattened to a bitmap first, so it is smoother.
