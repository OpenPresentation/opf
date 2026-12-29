---
type: changed
packages: [opf, render, pptx, editor, cli, gallery]
---
**Breaking:** a chart describes each axis in `axes` and each series in `series`. `axisTitles: { value: "Revenue" }` is now `axes: { value: { title: "Revenue" } }`, and a combo chart's `lineSeries` and `secondaryAxis` are now `series: [{ name: "Margin", draw: "line", axis: "secondary" }]`. `opf fix` moves the keys and the charts draw the same. Removed from the schema: `opf.schema.json:$defs.Chart.axisTitles`, `opf.schema.json:$defs.Chart.lineSeries`, `opf.schema.json:$defs.Chart.secondaryAxis`, `opf.schema.json:$defs.ChartAxisTitles`.
