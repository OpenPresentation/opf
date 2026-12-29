---
type: changed
packages: [opf, render, pptx, editor]
---
**Breaking:** a composition's smallest and largest text size are written in points, like every other font size: `minFontSize` (default 12) and `maxFontSize`. They were `minFontSizePx` (default 16) and `maxFontSizePx`, in reference pixels. `opf fix` converts the numbers and the slides draw the same. The options of the layout functions, such as `minFontSizePx` of `paginateSlide`, stay in pixels.
