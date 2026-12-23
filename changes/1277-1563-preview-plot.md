---
type: fixed
packages: [pptx]
---
opf#1563, opf#1277 (output-changing for PowerPoint files with these charts): a combo chart, and every column, bar, line and area chart, writes the plot the preview draws. Before, PowerPoint sized the plot of a combo chart and of charts with a legend or other options itself, and Keynote drew a combo chart's category names below the chart. A column or bar chart with `legend: "none"` and no data labels still leaves its plot to PowerPoint (opf#1536).
