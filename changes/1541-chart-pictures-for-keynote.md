---
type: fixed
packages: [pptx, opf]
---
In a file written for Keynote (`reader: "keynote"`), a chart with bands, a bullet target, reference lines or highlighted columns also carries a picture of its preview, which Keynote shows. Keynote drew such charts wrong: bands stacked on the data, targets missing, highlighted columns at half their width. PowerPoint shows the live, editable chart of the same file, and an import reads that one. A copy saved in PowerPoint loses the pictures. The option alone is `mixedCharts: "picture"` ([#1541](https://github.com/OpenPresentation/opf/issues/1541), [#1494](https://github.com/OpenPresentation/opf/issues/1494)).
