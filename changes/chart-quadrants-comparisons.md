---
type: added
packages: [opf, render, pptx, editor]
---
Charts explain themselves with two new marks (opf#1955). `chart.quadrants` divides a scatter or bubble chart into four named fields, at the values `x` and `y` or in the middle. `chart.comparisons` states the change between two categories of a column, line or area chart as a bracket with a label such as "+63%", computed from the data. In PowerPoint both are native shapes in one group with the native chart, and they read back, also after an edit there. See `docs/chart-options.md`, "Four fields and changes".
