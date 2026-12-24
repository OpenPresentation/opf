---
type: fixed
packages: [opf, render, pptx]
---
opf#1590 (output-changing for text whose runs set a `fontSize` smaller than its role's): the line spacing of a paragraph follows its largest run. A subtitle or a title of small runs is no longer spread out at its role's spacing, and takes only the room it needs. With `--body-text native`, a large first line no longer spreads the paragraphs after it in PowerPoint.
