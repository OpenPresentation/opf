---
type: fixed
packages: [opf, render, pptx]
---
opf#1895 (output-changing for area charts with value labels): the first and last value of an area stand inside the area, in the preview and in PowerPoint. Half of each label lay outside, in a color that could not be read there. A lone value between two gaps, which has no area behind it, shows its label in the chart's text color. Where an area crosses zero beside a value, that value moves away from the crossing: a loss's minus sign stood outside the area. Keynote ignores the new places and still cuts the end labels off.
