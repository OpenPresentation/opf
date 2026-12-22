---
type: changed
packages: [opf, render, pptx, editor]
---
`dataLabels.marks` chooses which marks carry a label on column, bar, line, area, pie, doughnut and radar charts as well as the XY types: `"highlighted"`, the new `"related"` (the highlighted marks and the ones `highlight.related` names), or an object `{ "tier"?, "series"?, "categories"? }` that labels a tier and named marks together, such as the story mark and one context bar. A label never changes a mark's color. The PPTX export keeps PowerPoint's own labels and deletes the ones not chosen, and the choice survives a round trip. A chart that labels only some marks keeps its value axis. `dataLabels.content` also takes one part as a bare string (`"content": "category"`). The schema of `marks` is now a choice between the words and the object, so the breaking-change check sees its enum move (`opf.schema.json:$defs.ChartDataLabels.properties.marks`); every 0.38.0 value is still valid.
