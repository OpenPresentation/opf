---
type: added
packages: [opf, render, pptx, editor]
---
Metrics and quotes take new looks (opf#1953). A gauge is an `arc` (as before), a `ring`, a `bar` or `icons` (`gauge.style`, with `gauge.icon`). `metric.color` colors a value and its gauge, `metric.order` puts the label on top, and a group's `rule: "between"` draws thin lines between its blocks. A quote's `marks` are `inline` (as before), `none` or one `large` mark, `logo` adds the organization's logo and `order` can put the name first. PowerPoint gets native, editable shapes, and import reads all of it back. The editor has controls for each. A metric or quote that uses none of these draws and exports as before.
