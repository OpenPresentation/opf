# Content shape guide

Consult the installed schema for optional fields and constraints. This guide selects the common forms; it is not a second schema.

| Intent | OPF shape |
| --- | --- |
| Plain text | `{"text":"A useful assertion"}` |
| Rich text | `{"text":[{"text":"Important","bold":true}," detail"]}` |
| Inline code | `{"text":["Run ",{"text":"git status","code":true}]}` (the design's code font; Markdown `` `backticks` `` are the same thing) |
| Run in another language | `{"text":["The word ",{"text":"Zeitgeist","language":"de"}]}` (BCP-47 tag; sets proofing and script fonts for that run) |
| List | `{"list":["First point","Second point"]}` (a `list` payload for entries that share a shape or may need a `description`) |
| Prose bullets | `{"bullets":["A talking point","Another one"]}` (a `text` payload for plain talking points that each stand alone; `bullets` entries have no `description`) |
| List with detail | `{"list":[{"text":"Faster onboarding","description":"First value in under a day."}]}` (`description` exists only on `list`; use `list` whenever any entry needs detail) |
| Numbered list | `{"list":["First step","Second step"],"numbering":"numbers"}` (also `roman-upper`, `roman-lower`, `alpha-upper`, `alpha-lower`; `{"style":"alpha-lower","start":3,"suffix":"paren"}`; an array is one entry per level; works on `bullets` too) |
| Image | `{"image":{"src":"asset:diagram","alt":"Description of the diagram"}}` |
| Video | `{"video":{"src":"asset:demo","title":"Demo"}}` |
| 3D model | `{"model":{"src":"./media/speaker.glb","alt":"A portable speaker","view":{"turn":36,"tilt":14}}}` |
| Embed | `{"embed":{"src":"https://app.example.com/dashboards/revenue","title":"Revenue dashboard","preview":"asset:dashboard"}}` |
| Table | `{"table":{"columns":["Quarter","Revenue"],"rows":[["Q1",12],["Q2",18]]}}`; an optional `alt` is a summary of what a large or dense table shows, read before its cells (`""` hides a purely decorative table) |
| Metric | `{"metric":{"value":98,"unit":"%","label":"Retention"}}`; `trend` (`up`, `down`, `flat`) draws an arrow, and `sentiment` (`positive`, `negative`, `neutral`) says whether the change is good news, so a falling churn is `"trend":"down","sentiment":"positive"` (absent: up green, down red, flat neutral) |
| Metric computed from data | A figure the deck also holds as data is linked to it, so it cannot disagree: `{"metric":{"label":"EMEA ARR","value":4.4,"delta":0.2,"data":{"dataset":"arr","field":"ARR","aggregate":"last","filter":[{"field":"Region","op":"=","value":"EMEA"}],"delta":{"compare":"previous"}}}}` draws the last EMEA row's ARR in the column's number format with the change against the previous row, and the arrow follows the change. `better` says which direction is good news, so churn is `{"metric":{"label":"Monthly churn","value":0.044,"better":"down","format":"0.0%","data":{"dataset":"arr","field":"Churn","aggregate":"last","delta":{"compare":"previous","as":"percent"}}}}` (a rise draws an up arrow in red). `value` and `delta` stay as the last computed numbers (validate warns and offers the fix when they drift). A change is `compare: "previous"`, a baseline `{"filter":[...]}`, a fixed `{"value":4}`, or `{"field":"Change column"}`; docs/chart-table-data.md has the aggregates and the rules |
| Chart | `{"chart":{"type":"column","alt":"Revenue rose from $12M in Q1 to $18M in Q2.","data":{"columns":["Quarter","Revenue"],"rows":[["Q1",12],["Q2",18]]}}}` |
| Quote | `{"quote":{"text":"Quoted words","attribution":"Source speaker","source":"Source reference"}}`; a testimonial adds `"role":"VP Operations, Acme"` (title and organization, drawn on its own line under the attribution) and `"photo":{"src":"asset:speaker","alt":"Name"}` (a headshot; give it alt text): a wide quote draws it as a tall portrait beside the text, a narrow one as a circle beside the attribution; `"portrait":"side"` or `"avatar"` chooses |
| Code | `{"code":{"source":"const answer = 42;","language":"javascript"}}` |
| Code with emphasized lines | `{"code":{"source":"a\nb\nc\nd","language":"javascript","highlight":[2,[3,4]]}}` (1-based lines and inclusive ranges; the rest is dimmed) |
| Timeline | `{"timeline":[{"when":"Now","what":"Prototype"},{"when":"Next","what":"Review"}]}` |
| Gantt chart | `{"timeline":{"columns":["Jan","Feb","Mar"],"events":[{"what":"Research","start":1,"duration":2},{"what":"Build","start":2,"duration":2}]}}` |
| Timeline with progress | `{"timeline":[{"when":"Q1","what":"Discovery","status":"done"},{"when":"Q2","what":"Pilot","status":"current"},{"when":"Q3","what":"Rollout","status":"planned"}]}` |
| Diagram | `{"diagram":"flowchart LR\n  A[Brief] --> B[Review]"}` (Mermaid source; the object form `{"source":"...","alt":"..."}` adds a text alternative) |
| Nested group | `{"composition":{"mode":"column"},"blocks":[{"text":"One"},{"text":"Two"}]}` |

## Overlay shapes and connectors

A slide's `shapes` draws over the composed slide without moving it: a callout, badge or stamp (any shape block vocabulary: `shape`, `text`, `fill`, `style` ...) placed by `x`, `y`, `width`, `height` (fractions of the slide: `0.2` is 20%, never `20`; `x` and `y` may be negative or above 1 to hang over an edge) or `at` a block (`{ "block": "<id>", "edge": "top" | "bottom" | "start" | "end" | "center", "offset": 8 }`, sized by `width` and `height` as fractions of the block or by `widthPx` and `heightPx` in reference pixels; from OPF 0.40 `edge` is also a corner such as `"top-end"`, `column` and `row` follow a table's column, row or cell by its text, and `clip: true` cuts a ribbon at the picture's edge), and connectors (`{ "connector": { "from": "<id>", "to": "<id>", "route": "straight" | "elbow" | "curved", "stroke": { "end": { "type": "triangle" } } } }`) between blocks and overlay shapes named by `id`. Give every block a connector or `at` names an `id`. Shapes that make one thing (a target, a badge) share a `group` name, so PowerPoint moves them together. `shape.textCurve` (`circle`, `arch-up`, `arch-down`, `wave`) runs a seal's or badge's words along a curve, and `image.shadow` (`"soft"`, `"hard"`) lifts a picture off the slide. Keep overlays few and purposeful (a callout that points at the figure it explains, a badge that marks something new); a structure of many boxes and arrows is a `diagram`. Write `alt` for a connector that carries meaning ("Review sends the work back to planning"); mark a purely visual one `decorative`.

## Diagrams

A `diagram` is Mermaid (version 12.1 syntax), Graphviz DOT or PlantUML source that the engines parse, lay out with the deck's measured fonts and draw in the deck's colors. Pick the payload by what the content is: a `chart` for numbers on axes, a `timeline` for dated or ordered events (with `status`), a `diagram` for structure and flow. A string is shorthand for `{"source": ...}`; the object form takes `alt` and `syntax` (`mermaid`, the default, `dot` or `plantuml`). For Mermaid, the first line of the source names the family: `flowchart`, `sequenceDiagram`, `classDiagram`, `stateDiagram-v2`, `erDiagram`, `gantt`, `pie`, `quadrantChart`, `mindmap`, `timeline`, `journey`, `xychart`, `sankey`, `gitGraph`, `C4Context`, `block`, `architecture-beta`, `kanban`, `packet`, `radar-beta`, `treemap`, `venn-beta`, `ishikawa`, `requirementDiagram` and the other built-in families; ZenUML is not supported. Four more families are OPF's own, not Mermaid diagrams. The first line is the family name alone: `chord` (`source,target,value` rows), `circlepack` (circle packing: quoted names nested by indent, leaves with `: value`), `arc` (an optional `nodes A, B, C` line, then `source,target[,value]` rows) and `tilemap` (`label,column,row[,value]` rows on a grid); see docs/diagrams.md.

```json
{ "slides": [
  {"title": "A rejected brief returns to its author",
   "diagram": {"source": "flowchart LR\n  A[Brief] --> B{Approved?}\n  B -->|yes| C[Build]\n  B -->|no| A", "alt": "A brief goes to review; approved work is built, rejected work returns to the brief."},
   "caption": "Figure 1. The review loop"}
] }
```

- Write `alt` for every diagram: what it shows, not that it is a diagram. Without one, engines derive a text from the diagram type and its labels. A `caption` works as on an image or chart.
- The deck decides colors and fonts: node fills are tints of the slide variant's first accent, data series (pie, xychart, timeline sections, mindmap branches) use the chart series palette, and text keeps 4.5:1, on light and dark slides alike. Do not write Mermaid themes or `themeVariables`; they are ignored. Leave out `style`, `classDef` and C4 `UpdateElementStyle` colors too: the engine applies and keeps them, so those shapes no longer follow the deck's colors or variant. The repository's `docs/diagrams.md` is the full guide.
- Size follows the block: the diagram is drawn at the largest label size that fits (up to 32 reference pixels) and never below the readability floor. When it does not fit, a flowchart or state diagram is first drawn in the other main direction (an `arrangement-adapted` info finding says so); when neither direction fits, it is drawn smaller and the slide gets a `text-overflow` finding with advice. Give a big diagram a slide or region of its own, cut nodes into two diagrams, or shorten labels. Do not shrink it by lowering `minFontSize`. Measured with the renderer: a flowchart of 3 to 5 nodes with one- or two-word labels draws at 32 pixels, 6 nodes at 27, 8 at 20 and 10 at the 16-pixel floor; labels of three or four words reach the floor at 5 nodes. So write 3 to 6 nodes and short labels, split a longer flow over slides (one stage per slide, each titled for what happens), use `TB` for a fan-out or hierarchy and `LR` for a sequence, and make the diagram the slide's main content (docs/diagrams.md, "Write for readable labels").
- A source that cannot be parsed reports a located finding (`The diagram cannot be drawn (line 2, column 9): ...`) and draws a "Diagram unavailable" placeholder: fix the source at that line and column. The limits are 20,000 characters of source and 500 edges.
- In Markdown a diagram is a fenced block with the info word `mermaid`, `dot` or `plantuml`, and its `alt` follows the word: ```` ```mermaid alt="What it shows" ````.
- A Graphviz DOT graph is a diagram too: `{"syntax":"dot","source":"digraph { rankdir=LR; a -> b }"}`, or a ```` ```dot ```` fence in Markdown. It is laid out in layers (as Graphviz's `dot` engine does) and drawn in the deck's colors and fonts; DOT colors, fonts and sizes are ignored. Do not write `layout=neato` (or `fdp`, `circo`, `twopi`, ...): OPF refuses those layouts with a finding instead of approximating them. The repository's `docs/diagrams.md#graphviz-dot` lists the shapes and attributes it draws.
- A PlantUML diagram is one too: `{"syntax":"plantuml","source":"@startuml\nAlice -> Bob : hello\n@enduml"}`, or a ```` ```plantuml ```` fence. OPF draws sequence, class, state, activity (`start`, `:action;`, `stop`), use case, component and deployment diagrams, mind maps (`@startmindmap`) and gantt charts (`@startgantt`) as the Mermaid family of the same kind; skinparam and colors are ignored. Other PlantUML kinds, the legacy activity syntax and the preprocessor (`!include`, `!define`) are refused with a finding: write those in Mermaid, or write the diagram out in full.
- PPTX export writes the diagram as native PowerPoint shapes, connectors and text in one group (`alt` as its description), and `fromPptx` reads an unchanged group back as its Mermaid, DOT or PlantUML source; `diagrams: "picture"` writes one SVG picture instead. An edited group imports as shapes, not as the source: to keep the source as the truth, edit it in OPF and export again.

A timeline's object form takes `style` (`line`, `stems`, `gantt`), `marker` (`dot`, `ring`, `badge`) and `bleed: true` (the line runs to the slide's edges); an event takes `phase`, `color` and `icon` (OPF 0.40). Timeline `status` is progress only: `done` (filled marker), `current` ("we are here": ringed marker, bold label) and `planned` (hollow marker, muted text). Mark at most one event `current`, and write risk or blockers in the event text, not in a status. [A complete roadmap](../assets/roadmap-status.opf.json) shows all three.

These numeric examples are illustrative; replace them only with supported data. `chart.type` is an engine vocabulary: use one of the supported chart types (`CHART_TYPES`); the schema rejects any other. A richer chart record does not guarantee the current renderer implements every visual detail. A chart takes optional `axes` (`{"category":{"title":"Quarter"},"value":{"title":"Revenue ($M)","min":0,"max":30}}`; `min` and `max` only where the axis needs a fixed scale), `legend` (`none`, `top`, `bottom`, `left`, `right`) `dataLabels` (`"all"`, or `{"content":["value"],"position":"outside-end"}`) and `highlight` (`{"series":["Revenue"],"categories":["Q3"]}`: name the series or category that carries the message by its data column name or row label, and the engines draw those marks in the deck's primary color and mute the rest from the theme, or in `color` and `mutedColor` when you name them (`{"categories":["Q3"],"color":"accent2","mutedColor":"#C4C0BC"}`); a mark is highlighted when its series or its category is named; a name the data does not have is an error; on a pie or doughnut every slice that is not named takes the same muted neutral, so name the slices (`dataLabels` with `category`) or leave `highlight` out, and `{"categories": []}` keeps the full palette); omit them to keep the engine defaults. `colors` (by position) are drawn as written, pastels included; `colorContrast: "adjust"` shades a color under 3:1 against the slide instead. The risk of colors as written is a pale thin line or small marker without labels, which can vanish on a light slide: keep pale colors for filled bars with labels, and give lines and markers 3:1. `series` can add a trendline (`[{"name":"Orders","trendline":"linear"}]`) when the message is where the values are heading, and `axes.value.scale: "log"` counts in powers of ten when the values are thousands of times apart; say so in the title or text. `colorBy: "category"` gives each bar of a one-series column or bar chart its own color (entry i for category i). A color with alpha (`#FFFFFF00`) draws an invisible series whose values and legend entry still show; for a floating bar name the column in `mapping.offset`, which draws neither. Those defaults already design the chart (LH-03, LH-81): a column, bar, line, area or combo chart draws its legend (two to four series) in a row above the plot, with a caption when it adds to the legend (one series, "Revenue by quarter", or a value axis title); a clustered column, bar or line chart of one or two series with eight or fewer points labels its values, drops the value axis, gridlines and gray panel, and with one column or bar series draws its last point in a stronger shade of the series color and the rest in the series color; sibling charts of one unit share one value axis and one plot height, and a pie or doughnut of several series draws nested rings, each named on its largest slice. So do not add `dataLabels`, a `legend` or a heading that repeats the caption for such a chart; name the column and series well instead, set `dataLabels: "none"` to keep the value axis, or give the block a `caption` to replace the header caption. The defaults also follow Stephen Few (LH-105, `docs/chart-options.md#defaults-follow-few`): no chart has a gray panel; ordinary series take the scheme accents softened toward the background; a line chart of two to four series names each series at its line end with its last value ("61 Enterprise NPS") instead of a legend (a small line chart gives up its value labels for them); a pie or one-series doughnut names its slices instead of a side legend; the value axis has at most six intervals. LH-107 to LH-110 (`docs/chart-options.md#chart-marks-waterfall-roles-value-lists-stacked-labels-reference-marks`): a waterfall draws its totals (the last value when it is the sum before it, and the first bar) in the strong color, gains in the accent and losses in gray, each bar with its signed value and no value axis; a pie or one-series doughnut of up to eight categories in a wide box lists its categories and values beside it; a stacked column or area chart prints the values that fit inside their segments and names its series beside the last column; reference lines are explicit: add `referenceLines: [{value: 0.92, label: "Target 92%", stroke: {dash: "dash"}}]` on a column, bar, line, area or combo chart, stacked ones too (the value is a total of the stack; on a 100% chart a share, `0.5` for 50%); on another type (pie, scatter) it is the error `opf/chart-reference-unsupported-type`, never a silent drop. `stroke` is a line (`{color, width, dash}`, every part optional) or `"none"` for the label alone; `span: "plot"` draws the line across the whole plot instead of between the middles of the first and last category. Titles and subtitles never create threshold lines or period bands, and a reference never changes which marks the chart emphasizes. Values use axis data units, labels are optional verbatim text, and independent ColorRef/width/solid-dash-dot styling is documented in `docs/chart-options.md#explicit-reference-lines`. A chart with references keeps the focus its title names (its series names stay at regular weight, so the plot does not move); `highlight` overrides it, and an empty list (`{"series": []}`) switches it off. Write the slide title as the chart's message and name the series, category or value it is about ("North America still leads", "Support tickets peaked in November", "Only 31 of 186 deals close"): the engines draw what the title names in full color and the rest in grays (one per context series, light when the marks are labeled); without such a match a small one-series column or bar chart over time (quarters, months, years) emphasizes its last point, and one over nominal categories (stages, regions) emphasizes nothing. `highlight` and `colors` override this. Avoid a combo with a series on `"axis":"secondary"` (two charts read more truly than one with two scales, `opf/chart-dual-axis`) and pies of more than five slices (`opf/chart-pie-many-slices`: use bars). Series colors follow the deck's color scheme in order (`accent1` first, the series that carries the message; keep a chart to six series so no tint is needed); `colors` (`["accent3","#7B241C"]`, a ColorRef list by position: series 1, 2, ..., or slice/category 1, 2, ... on a pie) overrides the first positions, and `highlight` wins over it. A column, bar, line or area chart gets a computed value axis (`min`, `max`, `majorUnit` in steps of 1, 2 or 5 times a power of ten) that the preview and the PPTX share, and chart text is 20 px (15 pt), so do not size chart text or tick marks yourself. See `docs/chart-options.md` for what each chart type supports (an option a type cannot show is dropped with a `chart-option-adapted` diagnostic). For an amount beside a rate (revenue and margin %) use `"type":"combo"`: every series is drawn as clustered columns except those in `"series": [{ "name": "Margin", "draw": "line", "axis": "secondary" }]` (default: the last series), and `` plots those lines on a right-hand value axis labeled in that column's format (`{"name":"Margin","format":"0%"}`), titled with `axisTitles.secondary`.

Chart values are numbers. A string counts only in strict decimal syntax (`"12"`, `"-3.5"`, `"1e6"`); `"12%"`, `"$5"`, `"(5)"` and `"1,234"` are gaps and a `chart-value-not-numeric` warning. Put units, currency and percent in a column format instead: a chart, dataset or table column may be `{"name":"Revenue","format":"$#,##0.0"}` (the `NumberVariable.format` syntax: `#,##0`, `0.0%`, `#,##0 units`; a `%` multiplies by 100, so store 0.31 for 31%; `positive;negative;zero` sections work as in Excel and the negative one carries its own sign: `+0%;-0%` shows `+12%` and `-5%`, `0;(0)` shows `(5)`; no text, color or condition sections), and a styled table cell takes its own `format`. Data used by several charts or tables goes once in the top-level `datasets` map (`{"revenue":{"columns":[...],"rows":[...],"datasource":{"src":"./revenue.csv"}}}`) and is referenced with `"chart":{"type":"line","data":{"dataset":"revenue","fields":["Quarter","Revenue"]}}` or `"table":{"data":{"dataset":"revenue"}}`; an unreferenced dataset is the warning `opf/unused-dataset`. `chart.mapping` (`{"category":"Quarter","x":"Spend","series":["Revenue","Costs"]}`) picks columns by name; omit it for the positional rule (first column the category, every other column a series; scatter takes the second as X). `"type":"bubble"` plots circles sized by one column: name it in `mapping.size`, because the positional rule of a bubble chart reads the columns as name, X, Y and size, so with two Y columns (name, X, Y1, Y2) the second would become the size. `errorBars` (`[{"series":"Score","plus":2,"minus":1}]`) draws a bar on every point of a column, bar, line or XY chart: `plus` and `minus` are a number, `{"percent":10}` or `{"column":"Margin"}`, a side left out repeats the other (write `"minus":0` for a one-sided bar), `axis: "x"` runs it along an XY chart's X axis, and `stroke` and `endCap: false` style it. To label only the mark that carries the message, write `"dataLabels":"highlighted"` beside `highlight`, or name the marks (`{"marks":{"categories":["Q3"]}}`). Record where a dataset or inline data came from in its own keys: `datasource` (a string is only ever the id of an entry of the root `datasources` map; a file or URL is the inline object `{"src":"./revenue.csv"}`), `query` (`"FY26!A1:C13"`, the sheet quoted when it has a space), `retrieved` (a date or date-time), `version`, `sha256` (the hash of the source file's bytes) and `generator` (`{"type":"human"|"model","name"}`). Engines never read, fetch or refresh a data source, and a data source never holds credentials (`docs/data-sources.md`). OPF 0.36's nested `source` object is gone: <!-- plugin:omit -->`opf fix` rewrites it<!-- /plugin:omit --><!-- plugin:text the safe fix of its finding rewrites it -->. `"data":{"src":...}` (a data source by file or asset) is not part of the format and is a schema error: import the data inline or into a dataset. See `docs/chart-table-data.md`.

A dataset or inline chart data column may also say what its cells hold and what it is for: `{"name":"Month","type":"date","role":"dimension"}` and `{"name":"Revenue","format":"$#,##0","type":"number","role":"measure","unit":"USD"}` (`type`: `text`, `number`, `date` or `boolean`; `role`: `dimension` or `measure`; `unit` is a label engines never print). A column that declares nothing stays a plain string. Nothing is drawn differently, except that a `date` category column is read as time and a `text` or `boolean` one never is; a cell of another kind than the type (`"12"` in a `number` column) is a `data-cell-type` warning, and <!-- plugin:omit -->`opf fix --audits`<!-- /plugin:omit --><!-- plugin:text its safe fix --> stores it in the declared type. A table's own column headers do not take these keys.

The slide `tag` (the small line above the title) follows `design.title.align`, like the title, so a layout that centers its content does not center the tag over a start-aligned title; only a slide's own `design.align` keeps it on the content, as on a cover.

Keep numbers numeric where the schema permits them. Tables use `columns` and `rows`, not `headers` and `cells`. OPF slide content is not an `elements` array or arbitrary HTML. A block that names a cell of the slide grid is a content payload with `region`, for example `{"region":"start","text":"Context"}` in `blocks`.

The presentation root accepts identity, organizations, speakers, author, audience, purpose, language, tone, takeaway, duration, keywords, design, variables, template, narrative, slides, references, datasets, datasources, assets, catalogs, and extensions. Query the schema for object alternatives and required fields. An `organization` and a `speaker` each need an `id` as well as a `name` (`"organization": { "id": "acme", "name": "Acme Corp" }`). Do not put old `version`/`meta` wrappers into the current canonical document.

Assets may be source strings or asset metadata objects. Reusable references use `asset:<id>`. Prefer a link or a relative path; when the file must stand alone, write each base64 data URI once in `assets`, never inside a slide, and make `assets` the last key of the document so the slides stay readable. Embedded catalog records live in `catalogs.<group>.<kind>.<id>` (groups `default`, `custom` and named catalogs with a `source`) without `$schema` or `id`. Asset and catalog sources are declarations, not evidence that a renderer fetched them; engines never fetch a catalog.

Validation in a project with the package installed:

```js
import { validate } from '@openpresentation/opf';
const report = validate(document);
if (!report.valid) throw new Error(JSON.stringify(report.findings.filter((finding) => finding.severity === 'error')));
console.log(report.findings); // warnings and info: unresolved references, alt text, contrast, overflow
```

## 3D models

```json
{ "model": { "src": "./media/speaker.glb", "alt": "A portable speaker", "view": { "turn": 36, "tilt": 14 }, "labels": { "Battery": "20-hour battery" } } }
```

The file is a `.glb`. `labels` use the names of its parts. Show the same file on the next slide with another `view` (`zoom`, `at` a part) and the camera moves there by itself. `"apart": "click"` takes it apart when the file has an animation named `apart`; `"auto"` does so when the slide opens. Pages and PowerPoint turn the model live; PDF and pictures show it as the slide first shows it.

## Tables you can read from the back of the room

A table's text draws at the body size (about 19 pt, next to 24 pt bullets) and the whole table shrinks together toward `composition.minFontSize` when its rows do not fit, so you do not size cells yourself: leave `fontSize` out unless one cell must differ (a run's own `fontSize` is drawn as written). Wrap a cell in `{"value", "style"}` when it needs bold, alignment, padding or a border; `style.bold` makes the whole cell bold, including a number cell that keeps its `format`; a header cell is bold unless its `style.bold` is `false`. `padding` is one number (the same room on every side) or an object of `top`, `bottom`, `start`, `end` in reference pixels (0-200); `left` and `right` were the 0.37 names (`start` is the right edge in a right-to-left deck). Header cells go in `columns` in the same styled form.

```json
{
  "slides": [
    {
      "title": "North America leads growth",
      "table": {
        "columns": [
          {"value": "Region", "style": {"bold": true, "padding": {"top": 12, "bottom": 12, "start": 16, "end": 16}}},
          {"value": "Q4 revenue", "style": {"bold": true, "align": "end", "padding": {"top": 12, "bottom": 12, "start": 16, "end": 16}}},
          {"value": "Growth", "style": {"bold": true, "align": "end", "padding": {"top": 12, "bottom": 12, "start": 16, "end": 16}}}
        ],
        "rows": [
          [
            {"value": "North America", "style": {"padding": {"top": 12, "bottom": 12, "start": 16, "end": 16}}},
            {"value": "$18.1M", "style": {"align": "end", "padding": {"top": 12, "bottom": 12, "start": 16, "end": 16}}},
            {"value": [{"text": "+46%", "bold": true, "color": "accent2"}], "style": {"align": "end", "padding": {"top": 12, "bottom": 12, "start": 16, "end": 16}}}
          ],
          [
            {"value": "EMEA", "style": {"padding": {"top": 12, "bottom": 12, "start": 16, "end": 16}}},
            {"value": "$11.5M", "style": {"align": "end", "padding": {"top": 12, "bottom": 12, "start": 16, "end": 16}}},
            {"value": "+40%", "style": {"align": "end", "padding": {"top": 12, "bottom": 12, "start": 16, "end": 16}}}
          ]
        ],
        "alt": "North America grew 46% to $18.1M in Q4, ahead of EMEA at 40%."
      }
    }
  ]
}
```

A text cell keeps the string you type, so write the number as you want it shown (`"$18.1M"`) and align it at the end edge with `style.align` (`"end"`). Keep a number a number when the same data feeds a chart or other tables, or the table is dense and reference-only: give the column a `format` and write plain numbers; a number column is aligned at the end edge for you, and a cell written as runs (to color one number, say) keeps that column's alignment. A bold number that keeps its format is `{"value": 18.1, "style": {"bold": true}}`.

```json
{
  "slides": [
    {
      "title": "A numeric column keeps its number",
      "table": {
        "columns": ["Region", { "name": "Q4 revenue ($M)", "format": "$#,##0.0" }, { "name": "Growth", "format": "0%" }],
        "rows": [["North America", 18.1, 0.46], ["EMEA", {"value": 11.5, "style": {"bold": true}}, 0.4]]
      }
    }
  ]
}
```

A `%` format multiplies by 100, so store `0.46` for 46%. The run `color` above is `accent2` from the deck's color scheme; prefer scheme names to hex so the table survives a theme change.

## Citations, footnotes and captions

Color the one word that carries a headline, or cite a headline claim, a quote, a metric or an event: `title`, `subtitle`, `tag`, a quote's `text`, `attribution`, `role` and `source`, a metric's `label` and `description`, and a timeline's `description` and its events' `what` and `description` accept `TextRun[]` like body text (`"title": ["Revenue grew ", {"text": "28%", "color": "accent1"}]`; `"quote": {"text": ["Cut review time by ", {"text": "40%", "bold": true, "cite": "case-study"}]}`). A string stays the plain form; the heading keeps its size and shrink rules, and a run's `cite`/`footnote` follows the rules below. Headings read first, so their markers take the lowest numbers of the slide.

Cite a source from a heading, text, bullet, list item or quote run with `cite` (one id, or an array of ids, from the deck's top-level `references` list; unknown ids fail validation); add an inline note with `footnote`. Engines draw a superscript marker after the run and list `<n> <text>` in the slide's footnote area; markers are numbered per deck in order of first use, a reference keeps its number, every footnote takes a new one. Table cells, captions and reference texts cannot carry markers. A reference no run cites is a warning. `referencesSlide(presentation, {title})` from `@openpresentation/opf/composition` builds an ordinary list slide of the cited references for the end of the deck.

`image` is a picture's source, or an object that holds its `src` and every setting of the picture (`{"image": {"src": "asset:hero", "alt": "Harbor", "fit": "cover"}}`): `fit` (`cover`, the default via `design.image.fit`; `contain`; `stretch`; `auto`, which covers when the crop keeps at least 85% of the picture and shows it whole otherwise, and always shows an SVG whole), `focus` (`{x, y}` kept in view by a cover crop), the treatments `shape` (any of the 187 presets: `rectangle`, `roundedRectangle`, `ellipse`, `hexagon`, ..., or with its handles `{"name": "roundedRectangle", "adjust": {"adj": 0.1}}`), `stroke` (the picture's line; it was `border` before 0.33), `opacity`, `recolor` (`grayscale` or `{dark, light}`), `overlay` and `aspectRatio`. Beside `image` the block takes `size` (how large the picture is drawn in its cell, placed by its own `anchor`, else its container's `composition.anchor` or its region's, else up and down where a block without a size would sit and side to side at the start edge of start-aligned text stacked with it, otherwise centered, each direction by itself; in a row or grid a `widthPx` picture's column is only as wide as the picture is drawn, or as its caption needs: `{"widthPx": 150}` or `{"width": 0.6}`, a fraction of the cell or reference pixels per side; shape blocks take it too). Inside `image`, a top-level block also takes `placement: {edge, size, inset}` (`inset` in reference pixels, 57.6 is the slide padding), which bleeds it to one slide edge while the title and the other blocks compose beside it (one per edge). A team is a body of people, each a group of a picture followed by a one-entry list (`{"text":"Name","description":"Role\nOne line"}`): 2 to 4 people draw the picture across the top of each card, 5 or 6 beside the text, more keep a small avatar; `portrait` (`top`, `side`, `avatar`) on the first person's picture chooses for the whole team. A full-slide photo behind the content is `design.background`, not an image block.

## Shapes

A shape block draws a PowerPoint preset with optional text inside: `{"shape": "chevron", "text": "Plan"}`. Use one for a process step, a callout, a badge or a labeled figure; use a list or a table when the words carry the slide. `shape` takes a preset's name (`rectangle`, `roundedRectangle`, `ellipse`, `rightArrow`, `chevron`, `rectangleCallout`, `flowChartDecision`, all 187 in docs/shapes.md). Every setting of the shape goes inside it: `{"shape": {"name": "chevron", "fill": "accent2"}, "text": "Plan"}`; `path` in place of `name` gives an outline of your own (SVG path data in a 0 to 1 box). `adjust` moves the preset's handles in fractions and degrees (`{"adj": 0.3}` on a `roundedRectangle`). `fill` is `"none"`, a color, `{"gradient": {...}}` or `{"pattern": {...}}`; `stroke` is the line (`{"color", "width", "dash", "end": {"type": "triangle"}}`); `style` (`none`, `subtle`, `moderate` by default, `intense`) is the theme's shape style for whatever you leave unset, so a bare shape already follows the deck. Text is fitted inside the preset's text rectangle at the readable size, never shrunk below `minFontSize`: keep it to a few words. A `fontSize` written on its runs is kept (a 12 pt label in a thin pill is drawn at 12 pt, as PowerPoint draws it) and shrinks only when the lines do not fit, which `opf/text-overflow` reports; leave sizes unwritten unless the design needs one. `verticalAlign`, `padding` and `textDirection` place it; `rotate` and `flip` turn the shape; `alt`, `decorative` and `link` set its accessibility and click (`hidden` stays on the block). Any color can be lighter or darker: `{"color": "accent1", "lighten": 0.4}` is PowerPoint's "Lighter 40%".

An `image`, `chart`, `table`, `video`, `embed` or `model` payload takes a `caption` (a string, `TextRun[]`, or `{text, position: "below" | "above", align: "start" | "center" | "end"}`), composed inside the block's region; only one captionable payload per block or slide root.

```json
{
  "references": [{ "id": "gartner-2026", "text": "Gartner, Market Guide for Presentation Tooling, 2026", "link": "https://www.gartner.com" }],
  "slides": [
    {
      "title": "Adoption doubled",
      "blocks": [
        { "text": [{ "text": "Enterprise adoption doubled in 2025", "cite": "gartner-2026" }, { "text": " and keeps growing.", "footnote": "Internal forecast, not audited." }] },
        { "image": "https://cdn.acme.com/images/adoption.png", "caption": { "text": "Figure 1. Adoption by year", "align": "center" } }
      ]
    }
  ]
}
```

## Text alignment

Do not size a centered box to fake a start-aligned label. `align` (`start`, `center`, `end`) puts text on that edge (in a right-to-left deck `start` is the right edge), and the nearest one wins: a run's, then the block's, then its group's, then `design.align`. Put it on a text, quote, metric or shape block, on an overlay shape, or once on a group for all its blocks (a start-aligned card in a centered deck). A shape's text is centered unless the shape sets `align`; `padding` keeps the text off the shape's edge. A run's `align` aligns its own paragraph, so set it on the first run of the paragraph (a quote centered over an attribution at the end edge is two runs). A list keeps its bullets at the start edge: never put `align` on a list or bullets (an error); to center a few short lines, write them as a text block.

```json
{ "slides": [
  {
    "title": "The rollout runs in three steps",
    "shapes": [
      { "shape": { "name": "rightArrow", "padding": { "start": 32 } }, "x": 0.06, "y": 0.42, "width": 0.88, "height": 0.2, "align": "start", "text": "Pilot, then regions, then everyone" }
    ]
  }
] }
```
