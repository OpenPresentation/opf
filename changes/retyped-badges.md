---
type: fixed
packages: [opf, pptx]
native: none
native-reason: the export only adds the label's own words to its hidden record, the slide stays the same
---
Text typed into a numbered badge in PowerPoint, Keynote or LibreOffice is kept when the file is read back: the badge stays on the slide as a shape with that text. It was lost without a word. For a label beside a chart (the names of a stacked chart, a ring's value list), which OPF draws from the chart's data, the import now says that the change is not kept (`chart-label-retyped`).
