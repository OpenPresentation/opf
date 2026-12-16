---
type: fixed
packages: [opf, render, pptx]
---
FR-20 (output-changing for funnels with colors, category names with line breaks, transparent series, sibling charts and point anchors on bar charts): chart defects fixed in the preview and the export. Sibling charts of two different dimensions keep their own value axes; a funnel takes `chart.colors` per bar; a point anchor (`at.point`) works on horizontal and stacked bar charts with chart options; a line break in a category name starts a new line; a color with alpha (`#FFFFFF00`) stays transparent instead of gray (`<a:alpha>` in PowerPoint).
