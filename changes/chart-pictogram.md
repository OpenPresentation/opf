---
type: added
packages: [opf, render, pptx, editor, gallery]
---
A new chart type, `pictogram`, draws a row of icons per category, filled up to its value (opf#1953). `chart.pictogram` names the `icon`, what one icon stands for (`per`) and the icons of a full row (`total`), whose rest is drawn in gray. In PowerPoint it is a native, editable bar chart filled with stacked pictures of the icon: a value edited there draws its icons, and the import gives the chart back. See `docs/chart-table-data.md`, "Pictogram charts".
