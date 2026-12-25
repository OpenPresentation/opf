---
type: changed
packages: [opf, render, pptx, editor, mcp]
---
A picture at a file path or a web address is placed exactly as the same picture embedded in the deck (output-changing, [#1777](https://github.com/OpenPresentation/opf/issues/1777)): its card and its line hug it, a tall picture shown whole stands beside the text instead of under it, and `fit: "auto"` chooses by its proportions. Before, such a picture kept its whole cell. `opf convert`, `convert()` and the editor read the sizes themselves; other hosts pass `pictureSizes` to `toSvg`, `toPptx` and the pagination calls. New in core: `ComposeSlideOptions.pictureSizes` and `pictureSizesFrom(imageResolver)`.
