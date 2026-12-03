# E089 s-05, s-24: recreation notes

Files: `E089.opf.json` (built by `tools2/rc/g5/build_E089.py`), `render/`, `compare/`, `E089.pptx`, `validate.json`, `render-convert.json`, `pptx-convert.json`, `draft.json`. Validation: `opf validate` exit 0; PPTX export prints only `pptx/typeface-not-office-safe` (info).

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Type | Euclid Circular A Medium / Regular (SemiBold, Bold on a few) | Figtree Regular (titles as runs with `bold: false`) |
| Colors | background #1B1B1B, blue #37A5F6, green #1DE3AB, purple #A661FF, mint #A2FDF6, hairlines #4A4A4A | same, one color scheme |

## What OPF made easy

- Title over the chart column only (catalog gap G42) is reachable: a custom layout record nests the `title` heading region in a column split beside the metrics region (`chart-under-title`). Both slides use it.
- A region with `flow: column, anchor: middle` stacks the three metrics and centers them vertically.
- Doughnut and clustered columns with a null-valued series export as native charts with per-slice colors.
- Overlays anchored at chart points (`at: {block, point, edge: end, offset}`) place outside doughnut labels well.

## Gaps

- G08 (both): the tag is always caps, tracked, bold.
- G26 (s-05): outside two-level doughnut labels; overlays at points instead (and they export as free shapes, G54).
- G05/G11 (both): metric label above the value and hairlines between metrics: text blocks with runs and overlays.
- G28 (s-24): no value axis or gridlines with data labels on, no axis max, no rounded bars, square legend markers. A `referenceLines` entry at 100 forces the range and looks like the top gridline (it exports as a line series).
- G47 (s-24): number format literals print their quotes or backslash, so "23k" labels became "21".

## Techniques worth reusing

- `referenceLines: [{value: 100, stroke: {dash: solid}}]` to force a value-axis maximum.
- Heading region inside a split to put the title over one column.
