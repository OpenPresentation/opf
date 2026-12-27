---
type: added
packages: [opf, render, pptx]
---
opf#1965: PNG, PDF and PowerPoint files on an edge server such as a Cloudflare Worker, byte for byte the files Node makes. `convert` and `open` of `@openpresentation/opf` now work on decks and bytes in memory in a browser and a worker: pass `engines: { render, pptx, rasterizer }`, `fonts` and, for pictures that are not data URIs, `readPicture`. `from` says what bytes hold (`pptx`, `json`, `yaml` or `markdown`). opf-render adds `/export-edge` (`toPng`, `toPdf`, `loadRasterizer`, `loadPreviewFonts`) and `/raster.wasm`, the PNG engine Node uses built as WebAssembly. A file name, `save`, HTML and MP4 still need Node. See "Exports without a file system" in docs/node.md.
