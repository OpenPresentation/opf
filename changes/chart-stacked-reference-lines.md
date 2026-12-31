---
type: added
packages: [opf, render, pptx, editor]
---
Reference lines (`chart.referenceLines`) work on stacked and 100% stacked column, bar, line and area charts. On a stacked chart the value is a total of the stack; on a 100% chart it is a share, so `0.5` is the 50% line. The preview and PowerPoint draw the same line, and it survives a round trip through PowerPoint.
