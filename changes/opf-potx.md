---
type: added
packages: [opf, cli, pptx]
---
PowerPoint templates, both ways ([#1950](https://github.com/OpenPresentation/opf/issues/1950)): `opf convert deck.opf.json brand.potx` (`toPotx`) saves a deck's design as a template, with a native layout for every OPF layout and none of the deck's slides; `opf convert brand.potx deck.opf.json` (`fromPotx`) starts a deck from any template, with its design and its slide layouts. `--template-slides keep` (`templateSlides`) keeps the slides. PowerPoint shows (`.ppsx`) and files with macros (`.pptm`, `.potm`, `.ppsm`) open too; macros are left out and reported.
