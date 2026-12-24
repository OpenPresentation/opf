---
type: fixed
packages: [opf, render, pptx]
---
opf#1895 (output-changing for area charts with value labels): the first and last value of an area stand inside the area, in the preview and in PowerPoint. Half of each label lay outside, in a color that could not be read there. A lone value between two gaps, which has no area behind it, shows its label in the chart's text color. Keynote ignores both and still cuts the end labels off.
