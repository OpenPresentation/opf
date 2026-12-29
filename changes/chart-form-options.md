---
type: added
packages: [opf, render, pptx, editor]
---
Charts take a form of their own (opf#1953). `chart.bars` sets the `width` of the bars, a `radius` that rounds their ends, and `arrange: "stacked"` for a combo's columns. `chart.slices` sets a doughnut's `hole`, the `startAngle` of the first slice and the slices `pulled` out. `dataLabels` takes a `fontSize`, a `color` and a `chip` (a rounded box behind each label), and `position: "outside-end"` on a doughnut sets the labels around the ring. All of it exports to PowerPoint as a native, editable chart and reads back; import now also keeps the gap width, hole size, slice angle and exploded slices of a chart made in PowerPoint. A chart that uses none of these draws and exports as before.
