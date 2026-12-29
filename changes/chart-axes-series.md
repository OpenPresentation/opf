---
type: added
packages: [opf, render, pptx, editor]
---
Charts style their axes and single series (opf#1953). `chart.axes` sets the `gridlines`, `labels`, `step` and `line` of the category, value and secondary axis. `chart.series` names a series and sets its `stroke`, `fill`, `opacity`, `marker`, a smooth `curve`, the look of its `dataLabels`, and `forecastFrom`, the category from which its line is dashed or its bars are outlines. All of it exports to PowerPoint as a native, editable chart and reads back. A scatter or bubble chart's exported plot now starts at its axis: it stood up to 17 pixels too far right when the numbers of its value axis were wide. A chart that uses neither key otherwise draws and exports as before. See `docs/chart-options.md`, "The look of axes and single series".
