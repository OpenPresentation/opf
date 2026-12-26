---
type: changed
packages: [opf, render, pptx]
native: [coverage-design#38, coverage-design#39]
---
Colors that mean something stay readable on dark slides (output-changing; [#1732](https://github.com/OpenPresentation/opf/issues/1732), [#1527](https://github.com/OpenPresentation/opf/issues/1527), [#1730](https://github.com/OpenPresentation/opf/issues/1730)). Text in `positive`, `negative`, `neutral` or `highlight` is made lighter or darker, in its own hue, until it has 4.5:1 against the slide, panel, shape or table cell it stands on, as a metric's trend already was, and a chart mark in `positive`, `negative` or `neutral` until it has 3:1. The color schemes do not change. A chart or gauge band with a color keeps 1.5:1 against a dark slide and 1.15:1 against a light one. A color written as a hex value or a slot, and the fill of a panel or shape, are drawn as written. The `opf/text-contrast` check judges the color that is drawn, so it no longer warns about these names.
