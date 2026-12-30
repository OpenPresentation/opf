/**
 * The hand-written `fix` and example of the format, references and policy rules, for `explain` (`finding-text-explain.ts`). Internal module.
 * Examples are slide-level objects unless they carry `slides` (a whole deck) or are listed as deck-level in the test; the test checks that each
 * `problem` triggers its rule and each `fixed` does not.
 */
import { CHART, type ExplainDetail, ex } from "./finding-text-explain-util.js";

const IMG = (name: string) => ({ src: `https://example.com/${name}.png`, alt: "Team at the offsite" });

export const FORMAT_EXPLAIN: Readonly<Record<string, ExplainDetail>> = {
  "opf/json-syntax": ex(
    "Fix the error at the marked position; the message names the root cause (a missing comma, a quote, a bracket that is never closed), and later errors usually disappear with it.",
    '{\n  "name": "Q3 review"\n  "slides": [{ "title": "Revenue" }]\n}',
    '{\n  "name": "Q3 review",\n  "slides": [{ "title": "Revenue" }]\n}',
  ),
  "opf/duplicate-key": ex(
    "Keep one of the two keys, or merge their values into one. JSON keeps only the last value, so the earlier one is ignored.",
    '{\n  "name": "Q3 review",\n  "slides": [{ "title": "Revenue" }],\n  "name": "Q4 review"\n}',
    '{\n  "name": "Q4 review",\n  "slides": [{ "title": "Revenue" }]\n}',
  ),
  "opf/schema": ex(
    "Change the value to the form the message names (its type, one of the allowed values, or the missing field). The message says which field and what it should be.",
    { title: "Revenue", list: "Grew 12%" },
    { title: "Revenue", list: ["Grew 12%"] },
  ),
  "opf/reference-id-duplicate": ex(
    "Give each reference its own id. Runs cite a reference by its id, so two with the same id cannot be told apart.",
    { references: [{ id: "gartner", text: "Gartner, 2026" }, { id: "gartner", text: "IDC, 2026" }], slides: [{ title: "Market", text: [{ text: "Up 12%", cite: "gartner" }] }] },
    { references: [{ id: "gartner", text: "Gartner, 2026" }, { id: "idc", text: "IDC, 2026" }], slides: [{ title: "Market", text: [{ text: "Up 12%", cite: "gartner" }] }] },
  ),
  "opf/cite-unknown-reference": ex(
    "Change `cite` to the id of a reference under `references`, or add the reference it names.",
    { references: [{ id: "gartner", text: "Gartner, 2026" }], slides: [{ title: "Market", text: [{ text: "Up 12%", cite: "gartnr" }] }] },
    { references: [{ id: "gartner", text: "Gartner, 2026" }], slides: [{ title: "Market", text: [{ text: "Up 12%", cite: "gartner" }] }] },
  ),
  "opf/slide-link-unknown": ex(
    "Change the link to `slide:<id>` with the id of a slide of this document, or give the slide it means that id (`assignIds` gives every slide one).",
    { slides: [{ id: "pricing", title: "Pricing" }, { title: "Agenda", text: [{ text: "Pricing", link: "slide:prices" }] }] },
    { slides: [{ id: "pricing", title: "Pricing" }, { title: "Agenda", text: [{ text: "Pricing", link: "slide:pricing" }] }] },
  ),
  "opf/cite-unsupported-location": ex(
    "Move the cited run into a text block, bullets or a list item (titles and quotes work too). Table cells, captions and reference text do not draw citation markers.",
    { references: [{ id: "gartner", text: "Gartner, 2026" }], slides: [{ title: "Market", table: { columns: ["Region", "Growth"], rows: [["EMEA", [{ text: "12%", cite: "gartner" }]]] } }] },
    { references: [{ id: "gartner", text: "Gartner, 2026" }], slides: [{ title: "Market", text: [{ text: "EMEA grew 12%", cite: "gartner" }], table: { columns: ["Region", "Growth"], rows: [["EMEA", "12%"]] } }] },
  ),
  "opf/caption-unsupported-payload": ex(
    "Put the `caption` on the image, chart, table, video, views, embed, model or diagram it describes, or remove it.",
    { title: "Revenue", blocks: [{ text: "Revenue grew", caption: "Source: finance" }] },
    { title: "Revenue", blocks: [{ chart: CHART, caption: "Source: finance" }] },
  ),
  "opf/image-option-unsupported-payload": ex(
    "Remove the option, or move it onto an image or shape block. To cut a picture to an outline, write `shape` inside `image`.",
    { title: "Revenue", blocks: [{ image: IMG("team"), shape: "ellipse" }] },
    { title: "Revenue", blocks: [{ image: { ...IMG("team"), shape: "ellipse" } }] },
  ),
  "opf/chip-unsupported-payload": ex(
    "Put the icon look on the list, metric or group whose icons it styles, or remove it. A shape's icon has no chip; its color is `icon.color`.",
    { title: "Plan", blocks: [{ text: "Launch in March", icon: { chip: { shape: "roundedRectangle" } } }] },
    { title: "Plan", blocks: [{ list: ["Launch in March", "Grow in April"], icon: { chip: { shape: "roundedRectangle" } } }] },
  ),
  "opf/align-unsupported-payload": ex(
    "Put `align` on a text, quote, metric, shape or group block, or remove it: a list keeps its bullets at the start edge, so centered lines are written as one-line text blocks in a group with `align`.",
    { title: "Plan", blocks: [{ list: ["Scope", "Budget"], align: "center" }] },
    { title: "Plan", blocks: [{ align: "center", blocks: [{ text: "Scope" }, { text: "Budget" }] }] },
  ),
  "opf/run-align-ignored": ex(
    "A run's `align` only aligns its paragraph in the text of a text block, a shape block or an overlay shape. Remove it, or align a table cell with `style.align`.",
    { title: "Plan", list: [[{ text: "Scope", align: "center" }]] },
    { title: "Plan", blocks: [{ text: [{ text: "Scope", align: "center" }] }] },
  ),
  "opf/run-align-conflict": ex(
    "A paragraph takes the `align` of its first aligned run; set it there and drop it from the later runs.",
    { title: "Plan", blocks: [{ text: [{ text: "Fast ", align: "center" }, { text: "and calm", align: "end" }] }] },
    { title: "Plan", blocks: [{ text: [{ text: "Fast ", align: "center" }, "and calm"] }] },
  ),
  "opf/shape-option-unsupported-payload": ex(
    "Remove `hidden`, or make the block a shape (`\"shape\": \"roundedRectangle\"`). Only a shape can stay in the file without being drawn.",
    { title: "Plan", blocks: [{ text: "Launch", hidden: true }] },
    { title: "Plan", blocks: [{ shape: "roundedRectangle", text: "Launch", hidden: true }] },
  ),
  "opf/text-option-unsupported-payload": ex(
    "Move the typography option onto a block with text (or a list, for `fontWeight`, `letterSpacing` and `caps`), or onto a run of that text. A picture, chart, table or metric has no text for it to set.",
    { title: "Revenue", blocks: [{ chart: CHART, fontWeight: 300 }] },
    { title: "Revenue", blocks: [{ chart: CHART }, { text: "Up 12% on the year", fontWeight: 300 }] },
  ),
  "opf/shape-adjust-unknown": ex(
    "Use an adjust name the preset has (docs/shapes.md lists them; roundedRectangle has `adj`, rightArrow `adj1` and `adj2`), or remove it.",
    { title: "Plan", blocks: [{ shape: { name: "roundedRectangle", adjust: { adj1: 0.3 } } }] },
    { title: "Plan", blocks: [{ shape: { name: "roundedRectangle", adjust: { adj: 0.3 } } }] },
  ),
  "opf/shape-adjust-range": ex(
    "Set the adjust value inside its handle's range: roundedRectangle's corner `adj` runs from 0 to 0.5 of the shorter side.",
    { title: "Plan", blocks: [{ shape: { name: "roundedRectangle", adjust: { adj: 0.8 } } }] },
    { title: "Plan", blocks: [{ shape: { name: "roundedRectangle", adjust: { adj: 0.5 } } }] },
  ),
  "opf/surface-ignored": ex(
    "Write a surface only where it is drawn: not inside the emphasis surface, on a shape block or on a placed picture.",
    { title: "Plan", blocks: [{ text: "Pricing" }, { surface: "emphasis", blocks: [{ text: "Pilot", surface: { fill: "light2" } }] }] },
    { title: "Plan", blocks: [{ text: "Pricing" }, { surface: "emphasis", blocks: [{ text: "Pilot" }] }] },
  ),
  "opf/shape-link-hidden": ex(
    "Show the shape, or drop its link: a hidden shape cannot be clicked.",
    { title: "Plan", blocks: [{ shape: { name: "rectangle", link: "https://example.com/pricing" }, text: "Pricing", hidden: true }] },
    { title: "Plan", blocks: [{ shape: { name: "rectangle", link: "https://example.com/pricing" }, text: "Pricing" }] },
  ),
  "opf/shape-path-units": ex(
    "Write the path in the 0 to 1 box, or give it a `viewBox` for the grid it is drawn on.",
    { title: "Plan", blocks: [{ path: "M0 0 L100 0 L50 100 Z" }] },
    { title: "Plan", blocks: [{ path: { d: "M0 0 L100 0 L50 100 Z", viewBox: "0 0 100 100" } }] },
  ),
  "opf/shape-anchor-size-unit": ex(
    "Write pixels as `widthPx`; `width` is a fraction.",
    { title: "T", blocks: [{ id: "a", text: "x" }], shapes: [{ shape: "ellipse", at: { block: "a", edge: "top", width: 6 } }] },
    { title: "T", blocks: [{ id: "a", text: "x" }], shapes: [{ shape: "ellipse", at: { block: "a", edge: "top", widthPx: 6 } }] },
  ),
  "opf/shape-anchor-missing": ex(
    "Name a block of the slide in `at.block` (give the block an `id`), or place the shape by `x`, `y`, `width` and `height`.",
    { title: "Team", blocks: [{ id: "photo", image: IMG("team") }], shapes: [{ shape: "ellipse", text: "New", at: { block: "phot", edge: "top" } }] },
    { title: "Team", blocks: [{ id: "photo", image: IMG("team") }], shapes: [{ shape: "ellipse", text: "New", at: { block: "photo", edge: "top" } }] },
  ),
  "opf/connector-end-missing": ex(
    "Name a block or an overlay shape of the slide in `from` and `to` (give it an `id`).",
    { title: "Plan", blocks: [{ id: "plan", shape: "roundedRectangle", text: "Plan" }, { id: "ship", shape: "roundedRectangle", text: "Ship" }], shapes: [{ connector: { from: "plan", to: "shipping", route: "elbow" } }] },
    { title: "Plan", blocks: [{ id: "plan", shape: "roundedRectangle", text: "Plan" }, { id: "ship", shape: "roundedRectangle", text: "Ship" }], shapes: [{ connector: { from: "plan", to: "ship", route: "elbow" } }] },
  ),
  "opf/image-placement-invalid": ex(
    "Use `placement` on a top-level block of the slide, with one placed image per slide edge.",
    { title: "Team", blocks: [{ image: { ...IMG("a"), placement: { edge: "start" } } }, { image: { ...IMG("b"), placement: { edge: "start" } } }] },
    { title: "Team", blocks: [{ image: { ...IMG("a"), placement: { edge: "start" } } }, { image: { ...IMG("b"), placement: { edge: "end" } } }] },
  ),
  "opf/layout-placeholder-group": ex(
    "Flatten the group so it nests at most three levels, and keep the headings (title, subtitle, tag) at the record's top level. Layout records written for current versions use `regions`. Region lists nest at most four levels: the record's own list is level 1, so splits nest at most three deep.",
    { placeholders: [{ type: "group", placeholders: [{ type: "title" }, { type: "text" }] }] },
    { placeholders: [{ type: "title" }, { type: "group", placeholders: [{ type: "text" }, { type: "chart" }] }] },
  ),
  "opf/dataset-unknown": ex(
    "Name a dataset that exists under `datasets`, or add the one the chart or table asks for.",
    { datasets: { sales: { columns: ["Quarter", "Revenue"], rows: [["Q1", 12]] } }, slides: [{ title: "Revenue", chart: { type: "column", data: { dataset: "sale" } } }] },
    { datasets: { sales: { columns: ["Quarter", "Revenue"], rows: [["Q1", 12]] } }, slides: [{ title: "Revenue", chart: { type: "column", data: { dataset: "sales" } } }] },
  ),
  "opf/datasource-unknown": ex(
    "Name a data source that exists under `datasources`, add the one the dataset asks for, or write the data source inline as an object such as `{ \"src\": \"./data.csv\" }`. A string `datasource` is only ever an id.",
    { datasources: { warehouse: { kind: "postgres" } }, datasets: { sales: { datasource: "wharehouse", columns: ["Quarter", "Revenue"], rows: [["Q1", 12]] } }, slides: [{ title: "Revenue", table: { data: { dataset: "sales" } } }] },
    { datasources: { warehouse: { kind: "postgres" } }, datasets: { sales: { datasource: "warehouse", columns: ["Quarter", "Revenue"], rows: [["Q1", 12]] } }, slides: [{ title: "Revenue", table: { data: { dataset: "sales" } } }] },
  ),
  "opf/dataset-field-unknown": ex(
    "Name only columns the dataset has. The message lists them.",
    { datasets: { sales: { columns: ["Region", "Revenue"], rows: [["EMEA", 12]] } }, slides: [{ title: "Revenue", table: { data: { dataset: "sales", fields: ["Regon"] } } }] },
    { datasets: { sales: { columns: ["Region", "Revenue"], rows: [["EMEA", 12]] } }, slides: [{ title: "Revenue", table: { data: { dataset: "sales", fields: ["Region"] } } }] },
  ),
  "opf/data-column-duplicate": ex(
    "Rename one of the columns so every name is unique. Series, mappings and fields address columns by name.",
    { datasets: { sales: { columns: ["Region", "Region"], rows: [["EMEA", 12]] } }, slides: [{ title: "Revenue", table: { data: { dataset: "sales" } } }] },
    { datasets: { sales: { columns: ["Region", "Region-2"], rows: [["EMEA", 12]] } }, slides: [{ title: "Revenue", table: { data: { dataset: "sales" } } }] },
  ),
  "opf/chart-mapping-unknown-column": ex(
    "Name a column the chart data has in `mapping`. The message lists them.",
    { title: "Revenue", chart: { type: "column", data: { columns: ["Quarter", "Revenue"], rows: [["Q1", 12]] }, mapping: { series: ["Profit"] } } },
    { title: "Revenue", chart: { type: "column", data: { columns: ["Quarter", "Revenue"], rows: [["Q1", 12]] }, mapping: { series: ["Revenue"] } } },
  ),
  "opf/chart-stock-series": ex(
    "Give the stock chart four value columns, open, high, low and close, or three, high, low and close, in that order, or name them in `mapping.series`.",
    { title: "Price", chart: { type: "stock", data: { columns: ["Week", "Open", "Close"], rows: [["W1", 10, 12]] } } },
    { title: "Price", chart: { type: "stock", data: { columns: ["Week", "Open", "High", "Low", "Close"], rows: [["W1", 10, 13, 9, 12]] } } },
  ),
  "opf/chart-reference-axis-unavailable": ex(
    "Use axis value, or add an actual secondary line series to a combo chart before using a secondary reference.",
    { title: "Revenue", chart: {...CHART, referenceLines: [{value: 20, axis: "secondary"}]} },
    { title: "Revenue", chart: {...CHART, referenceLines: [{value: 20, axis: "value"}]} },
  ),
  "opf/chart-reference-unsupported-type": ex(
    "Remove `referenceLines`, or change the chart to a type with one value axis for every series: a column, bar, line or area chart (stacked and 100% stacked ones too) or a combo chart.",
    { title: "Share", chart: { type: "pie", data: { columns: ["Region", "Share"], rows: [["North", 60], ["South", 40]] }, referenceLines: [{ value: 50 }] } },
    { title: "Share", chart: { type: "column", data: { columns: ["Region", "Share"], rows: [["North", 60], ["South", 40]] }, referenceLines: [{ value: 50 }] } },
  ),
  "opf/number-format-invalid": ex(
    "Write the format as an Excel-style pattern with a numeric part, such as `0.0`, `#,##0`, `0%` or `$#,##0.00`.",
    { title: "Revenue", table: { columns: [{ name: "Revenue", format: "units" }], rows: [[12]] } },
    { title: "Revenue", table: { columns: [{ name: "Revenue", format: "$#,##0" }], rows: [[12]] } },
  ),
  "opf/variable-invalid-value": ex(
    "Give the variable a value of its declared type: a plain number for `number`, a date for `date`, a hex color for `color`. The values are what a host passes when it fills the deck (`validate` option `values`, `opf fill`); a declared `value` of the wrong type is reported by the schema.",
    { values: { seats: "many" } },
    { values: { seats: 40 } },
  ),
  "opf/variable-unknown-builtin": ex(
    "Use a built-in that exists (`deck.name`, `deck.description`, `deck.author`, `speaker.name`, `organization.name`, `slide.number`, ...), or declare your own variable under `variables`.",
    { slides: [{ title: "{{deck.nmae}}" }] },
    { name: "Q3 review", slides: [{ title: "{{deck.name}}" }] },
  ),
  "opf/diagram-highlight-unknown-name": ex(
    "Name a node or set by its id or label as the diagram draws it, and a link by its two ends.",
    { title: "Release flow", diagram: { source: "flowchart LR\n  A[Plan] --> B[Build] --> C[Ship]", highlight: { nodes: ["Launch"] } } },
    { title: "Release flow", diagram: { source: "flowchart LR\n  A[Plan] --> B[Build] --> C[Ship]", highlight: { nodes: ["Ship"] } } },
  ),
  "opf/chart-highlight-unknown-name": ex(
    "Name a series or category the chart data has in `highlight`; a name that matches nothing highlights nothing.",
    { title: "Revenue", chart: { type: "column", data: { columns: ["Quarter", "Revenue"], rows: [["Q1", 12], ["Q2", 15]] }, highlight: { categories: ["Q9"] } } },
    { title: "Revenue", chart: { type: "column", data: { columns: ["Quarter", "Revenue"], rows: [["Q1", 12], ["Q2", 15]] }, highlight: { categories: ["Q2"] } } },
  ),
  "opf/table-highlight-unknown-name": ex(
    "Name a row of the table in `highlight.rows` by the text of its first cell; a name that matches no row highlights nothing.",
    { title: "Pricing", table: { columns: ["Region", "Change"], rows: [["Northeast", "Hold"], ["Southeast", "+3%"]], highlight: { rows: ["South"] } } },
    { title: "Pricing", table: { columns: ["Region", "Change"], rows: [["Northeast", "Hold"], ["Southeast", "+3%"]], highlight: { rows: ["Southeast"] } } },
  ),
  "opf/table-color-scale-unknown-column": ex(
    "Name a column of the table in `colorScale.columns` by its header text; a name that matches no column shades nothing.",
    { title: "Win rate", table: { columns: ["Region", "Q1"], rows: [["EMEA", 0.22]], colorScale: { columns: ["Q4"] } } },
    { title: "Win rate", table: { columns: ["Region", "Q1"], rows: [["EMEA", 0.22]], colorScale: { columns: ["Q1"] } } },
  ),
  "opf/variable-format": ex(
    "Give the variable a `format` that fits its type and its values: `#,##0.0` for a number, a date pattern for a date.",
    { variables: { amount: { type: "number", value: 1e308, format: "0%" } }, slides: [{ title: "Value {{amount}}" }] },
    { variables: { amount: { type: "number", value: 12.5, format: "#,##0.0" } }, slides: [{ title: "Value {{amount}}" }] },
  ),
  "opf/variable-formula": ex(
    "Name variables as `{{id}}`, tables and charts by their `id` and columns by their header text, and check that no formula depends on itself.",
    { variables: { saved: { type: "number", value: 61500 }, each: { type: "number", formula: "{{saved}} / {{shops}}" } }, slides: [{ title: "{{each}} per store" }] },
    { variables: { saved: { type: "number", value: 61500 }, stores: { type: "number", value: 15 }, each: { type: "number", formula: "{{saved}} / {{stores}}" } }, slides: [{ title: "{{each}} per store" }] },
  ),
  "opf/variable-formula-result": ex(
    "Check the values the formula reads, or use `if` to say what the slide shows when there is no answer. Write the cells of a total as plain numbers with a column `format`.",
    { variables: { saved: { type: "number", value: 61500 }, stores: { type: "number", value: 0 }, each: { type: "number", formula: "{{saved}} / {{stores}}" } }, slides: [{ title: "{{each}} per store" }] },
    { variables: { saved: { type: "number", value: 61500 }, stores: { type: "number", value: 0 }, each: { type: "number", formula: "if({{stores}} = 0, 0, {{saved}} / {{stores}})" } }, slides: [{ title: "{{each}} per store" }] },
  ),
  "opf/variable-unfilled": ex(
    "Give the variable a `value`, fill the deck before use, or mark the deck as a template with `template: true`. Otherwise the `{{token}}` would show as typed.",
    { variables: { client: { type: "text", label: "Client" } }, slides: [{ title: "Proposal for {{client}}" }] },
    { variables: { client: { type: "text", label: "Client", value: "Acme" } }, slides: [{ title: "Proposal for {{client}}" }] },
  ),
};
