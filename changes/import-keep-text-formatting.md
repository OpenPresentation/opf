---
type: changed
packages: [pptx, opf]
---
A slide made in PowerPoint that keeps its arrangement in `fromPptx` also keeps the text formatting it inherits from its slide layout, master and the deck's defaults: headings take their color, size, weight, letter spacing, capitals and alignment as `design.title` and `design.subtitle`, other text takes them on its runs, and the theme fonts become `design.fontScheme`. A second content placeholder no longer reads the formatting of the date placeholder of the master. A title that wraps past its frame gets free space or a size that fits. An inherited color that could not be read on the imported background is left out and reported as `inherited-color-not-kept`. `arrangement: 'restyle'` and slides exported by OPF import unchanged.
