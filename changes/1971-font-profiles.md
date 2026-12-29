---
type: added
packages: [opf, cli, render]
---
opf#1971: font profiles. One checked JSON file (`brand.opf-fonts.json`) says which font files an app may load and what to draw when a family is missing. `--fonts` and the `fonts` option take it wherever they take a folder, and opf-render's new `/font-profile` entry reads it (`readFontProfile`), turns it into `loadFonts` options (`fontProfileOptions`) and reports per font and style what a deck asked for and what was drawn (`fontReport`). `opf doctor <deck>` prints that report and takes `--fonts`. The guide is docs/custom-fonts.md.
