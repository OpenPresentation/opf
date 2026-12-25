---
type: changed
packages: [opf, render, pptx]
---
Two sparse slides read better (output-changing):
- The label, description and delta of a slide's only number are drawn larger beside it: a label up to 40 px instead of 28, a description up to 28 instead of 22 ([#1593](https://github.com/OpenPresentation/opf/issues/1593)).
- Two to five blocks that each hold a list of one plain entry stand under each other as one list does, instead of in a grid of single bullets ([#1402](https://github.com/OpenPresentation/opf/issues/1402)). A slide that sets its `composition` keeps it.
