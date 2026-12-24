---
type: fixed
packages: [pptx, opf]
---
opf#1734 (output-changing for PowerPoint files with bubble charts): PowerPoint draws the bubbles at the size of the preview. It sizes them by the chart frame, not by the plot, and drew them about 15% larger. The preview is unchanged.
