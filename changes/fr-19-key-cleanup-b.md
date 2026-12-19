---
type: changed
packages: [opf, cli, render, pptx, editor, gallery, mcp]
---
FR-19, key cleanup B (breaking, no aliases): keys 0.37 shipped are written another way, and `opf fix` rewrites each one safely, so the slide draws the same (docs/migrations/0.38.md, "Keys written another way").

- `design.listBullet` is `design.list.bullet` (deck, slide, theme and layout record); the gallery's `pillars`, `faq` and `team` records write `design.list.bullet: "none"`. The editor's design option is `list.bullet`.
- `design.listStyle` is `design.list.style`; the gallery's `list-beside` record writes `design.list.style: "rows"`.
- `design.imageFit` is `design.image.fit` (a new `DesignImage` definition); the editor's design option is `image.fit`.
- A chart reference line's `labelPosition` is `label: { text, position }`; the PowerPoint import writes a label at the start that way and one at the end as its text.
- A code block's `highlight` list is `highlight: { lines }`.
- A header or footer zone's `dateFormat` is `date: { format }` (`{ value, format }` for a fixed ISO date); a date problem is reported at `date.format` or `date.value`. The editor's `setHeaderFooterZone` takes `date: true | string | { value?, format? }`, and its controls write that form.
- A connector's `fromSite` and `toSite` are `from: { id, site }` and `to: { id, site }` (a new `ConnectorEnd` definition); the PowerPoint and ODP imports write the new form, and a site out of range is reported at `connector/from/site`.
- Padding sides are `start` and `end` instead of `left` and `right` on a shape and a table cell (one `Padding` definition, which replaces `opf.schema.json:$defs.ShapePadding` and `opf.schema.json:$defs.TableCellPadding`), and a table cell's `borders` take the same sides; `opf fix` swaps them in a right-to-left slide (`logical-sides`).
- `false` as "off" is `"none"` on exactly `design.logo`, `design.watermark`, `design.header`, `design.footer` and an image background's `overlay` (`false-to-none`). The editor's `setDesignOption` takes `"none"` for the logo and the watermark, and its header and footer switch writes it.
- A chart's `dataLabels` is `"none"`, `"all"`, `"highlighted"` or the object: `true` is `"all"` and `false` is `"none"` (`boolean-to-word`), and a word is short for `{ marks }`. The editor's `setChartOptions` takes the words.
