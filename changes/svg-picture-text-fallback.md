---
type: fixed
packages: [render, cli]
native: [technical/variable-translations#2, technical/variable-translations#4]
---
Words inside an SVG picture, such as a logo set in Arial, and the labels of a diagram exported with `--diagrams picture` are drawn again in PNG files, raster PDFs and the picture fallbacks of PowerPoint files. When the deck's own fonts left out Roboto, the picture stayed and its words were missing.
