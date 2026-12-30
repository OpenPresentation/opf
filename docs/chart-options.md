# Chart options: axis titles, legend, data labels, highlight, series colors and the value axis

Status: RR-35 (release readiness) for axis titles, legend and data labels, FA-14 (format audit) for `highlight`, and RR-89 and RR-92 (core 0.21.0) for series colors (`chart.colors`) and the computed value axis. The first four fields change geometry only for charts that use the first three fields, and colors only for charts that use `highlight`. Use the coordinated package set in the [compatibility matrix](compatibility-matrix.md); schema support alone does not establish native visual fidelity.

## Native export data domains and limitations

PowerPoint's native categorical Pareto aggregation can omit negative categories even when its workbook and caches retain them. A single-series Pareto with signed category values therefore exports, in default/auto/native modes, as an editable classic combo: descending signed columns plus an explicit positive-only cumulative-share line on a secondary 0–1 axis. Negative values remain visible bars and do not subtract from the cumulative share. The cumulative cells are static values: native bar edits do not recalculate them. Import returns the actual combo with its sorted/derived series, not the original Pareto source form. Positive categorical Pareto and raw-sample binning retain their native constructs. Explicit `chartex: "fallback"` retains the documented column-only representation and its adaptation diagnostic.

A categorical histogram exported as classic columns keeps the preview's broad bars (6% gap) and composed histogram value-axis bounds and unit. It is still a column representation, with an adaptation diagnostic where native aggregation cannot display signed category data; it does not establish native histogram editability or complete visual parity.

Native funnel labels take their lightness from the bar in PowerPoint, whatever color the file writes: white on a bar whose relative luminance is below 0.45, dark on any other (measured in PowerPoint 16). PowerPoint keeps a written white or near-black label and recolors any other color, so the label is never the deck's text color: the preview draws white on those bars and #111111 on the others (#000000 on a slide ground too close to #111111), and the export writes the one of those that makes PowerPoint draw exactly that. White reads at 4.5:1 only on a bar under about 0.183, so a stage color the scheme supplies (no `chart.colors` entry) whose relative luminance lies between that and 0.462 is moved out of the band: lighter, to 0.462, on a dark ground (the dark label at about 9:1), darker, to 0.183, on a light one (white at 4.5:1), which also raises its contrast with the ground. The band ends at 0.462, not 0.45, because PowerPoint is measured white at 0.440 and dark at 0.462 and on every colored bar lightened to 0.462 to 0.467, and nothing between is measured. The moved stage keeps its hue (CIELAB); its chroma is kept as far as sRGB holds it at the new lightness, so a vivid color lightened on a dark ground turns paler (boost's orange #FF632A becomes #FF9C76, vibes' violet #9E87EC becomes #BFA9FF). That is the cost of the rule: on a dark ground a vivid default step turns lighter (orange toward peach) so its label is readable; write the color in `chart.colors` to keep it as written. A color the deck writes (`chart.colors`) is drawn as written, and a stage on which its label reads under 4.5:1 is reported by both engines as `funnel-label-contrast` (info); choose a darker or lighter color for that stage. A stage color from the scheme is never reported.

## The fields

Four optional fields on the `Chart` object (the fourth, `highlight`, has [its own section](#chart-emphasis-highlight) below):

```json
{
  "chart": {
    "type": "column",
    "data": { "columns": ["Quarter", "Revenue"], "rows": [["Q1", 12], ["Q2", 18]] },
    "axes": { "category": { "title": "Quarter" }, "value": { "title": "Revenue ($M)", "min": 0, "max": 30 } },
    "legend": "bottom",
    "dataLabels": { "content": ["value"], "position": "outside-end" }
  }
}
```

| Field | Values | Absent means |
| --- | --- | --- |
| `axes` | `{ category?, value?, secondary? }`, each `{ title?, min?, max? }` (`secondary`: combo charts) | no axis titles, and ends [chosen from the data](#value-axis) |
| `legend` | `none`, `top`, `bottom`, `left`, `right` | a line chart of two to four series names its series at the [line ends](#defaults-follow-few) and a pie or one-series doughnut names its slices, with no legend (each falls back to its legend when the names do not fit); a column, bar, area or combo chart of two to four series shows its legend in the [header row](#chart-layer-small-charts-and-the-header-row) above the plot; other multi-series charts and pie and doughnut charts a legend at the right; none for a single-series chart |
| `dataLabels` | `"none"`, `"all"`, `"highlighted"`, `"related"` or `{ content?, position?, separator?, marks? }` | no data labels, except on a [small chart](#chart-layer-small-charts-and-the-header-row), which labels its values, and the [direct labels](#defaults-follow-few) of line, pie and doughnut charts; the funnel and treemap constructs keep the labels they draw by default (values, category names) |

`axes.category.title` titles the axis that carries the row labels: the horizontal axis of a column, line, area, histogram, pareto, waterfall and box-and-whisker chart, the **vertical** axis of a bar chart and the X axis of a scatter chart. `axes.value.title` titles the other one. `min` and `max` fix where an axis of numbers starts and ends ([below](#where-an-axis-starts-and-ends-min-max)). A named `legend` position shows the legend there even for a single-series chart; `none` hides it.

`dataLabels: "all"` is `{ "content": ["value"], "position": "auto" }` (0.37 wrote `true`), `dataLabels: "highlighted"` is `{ "marks": "highlighted" }` and `dataLabels: "related"` is `{ "marks": "related" }`. One content part can be a bare string: `"content": "category"` is `["category"]`. `dataLabels: "none"` (0.37: `false`) draws no labels: on a small chart it switches the default value labels off and brings the value axis back, and on the funnel and treemap constructs, which label their marks by default, it removes those labels (`resolveChartOptions` reports `dataLabelsOff`). In the object form:

- `content`: any of `category`, `value`, `percent` (default `["value"]`). A label shows the selected parts in the fixed order category, value, percent, joined by `separator` (default `", "`). Values print in the General number format (twelve significant digits), `percent` as the integer share of the total (`0%`), `category` as the category name (the X value on a scatter chart).
- `position`: `auto` (default), `center`, `inside-end`, `inside-base`, `outside-end`, `above`, `below`, `left`, `right`. `auto` is the type's default in the table below (a clustered column or bar chart with `errorBars` takes `inside-base`, the foot of the column, so the error bars do not cross the labels; write `outside-end` to keep them above); the engines write that concrete position, so the preview and PowerPoint do not each pick their own.
- `separator`: text between the parts.
- `fontSize`, `color`, `chip` (0.40): the labels' size in points, their text color and the color of a rounded box behind each. See [the form of bars, slices and labels](#the-form-of-bars-slices-and-labels).
- `marks` (0.38): which marks carry a label. A label never changes a mark's color: `highlight` says what the story is about, `marks` says which numbers the reader needs.
  - `"all"` (default) labels every mark; `"highlighted"` only the marks the chart's `highlight` names; `"related"` those and the marks `highlight.related` names (the tiers are nested; without related names it is the same as `"highlighted"`).
  - `{ "tier"?, "series"?, "categories"? }` labels the marks of the tier (`"highlighted"` or `"related"`) and the named marks together; with no `tier`, exactly the named marks. Names match as in `highlight`, and a name the chart does not have is a `chart-highlight-unknown-name` error. `{ "tier": "highlighted", "categories": ["Chairs"] }` labels the story mark and one context bar the reader needs for scale; `{ "categories": ["2024"] }` on a line chart labels the end of each line.
  - Supported on column, bar, line, area, pie, doughnut, radar and the XY types (`scatter`, `scatter-straight-lines`, `scatter-straight-lines-with-markers`, `bubble`). On any other type every mark is labeled and the engines report `chart-option-adapted` at `dataLabels.marks`; so they do for a tier on a chart whose `highlight` names nothing (named marks are still labeled).
  - A chart that labels only some marks keeps its value axis (a [small chart](#chart-layer-small-charts-and-the-header-row) drops it only when every mark shows its value). In PowerPoint the labels are the chart's own: the marks that are not chosen carry a deleted label (`c:dLbl` with `c:delete`), so a reader can bring one back in the Format Data Labels pane.

## The form of bars, slices and labels

OPF 0.40. `bars` and `slices` say how the marks look, and three keys of `dataLabels` how the labels look. Each part stands on its own, and a chart without them draws as before.

```json
{
  "chart": {
    "type": "column",
    "data": { "columns": ["Quarter", "Revenue"], "rows": [["Q1", 41], ["Q2", 47], ["Q3", 44], ["Q4", 55]] },
    "bars": { "width": 0.4, "radius": 10 },
    "dataLabels": { "fontSize": 16, "chip": "accent3" }
  }
}
```

| Key | Values | Where |
| --- | --- | --- |
| `bars.width` | the share of a category's space its bars fill together, above 0 to 1 (no gap). Absent: two thirds for stacked bars, five ninths for one bar, five sevenths for two side by side | column, bar, their stacked and 100% stacked forms, combo |
| `bars.radius` | radius of the corners at the value end, in reference pixels; at most half the bar's thickness is drawn | bars that stand side by side: column, bar, a combo's unstacked columns |
| `bars.arrange` | `side-by-side` (default) or `stacked` | a combo's columns; every other type says it by its name |
| `slices.hole` | the hole as a share of the doughnut's width, 0.1 to 0.9 (default 0.5) | doughnut |
| `slices.startAngle` | where the first slice starts, degrees clockwise from the top, 0 to 360 (default 0) | pie, doughnut |
| `slices.pulled` | category names of the slices drawn apart from the others; an unknown name is a `chart-highlight-unknown-name` error | pie, doughnut of one ring |
| `dataLabels.fontSize` | points | column, bar, line, area, pie, doughnut, radar, combo and the XY types |
| `dataLabels.color` | any `ColorRef`, drawn as written | the same types |
| `dataLabels.chip` | any `ColorRef`: a rounded box behind each label. Without a `color` the text takes the color that reads on it | the same types |

A part the type cannot draw is ignored with a `chart-option-adapted` warning, for example rounded corners on stacked bars, or `pulled` on a doughnut of several rings.

- **Labels around a doughnut.** `dataLabels.position: "outside-end"` on a doughnut of one ring sets the labels around it, and the ring shrinks to make room. `auto` and `center` keep them inside the ring.
- **PowerPoint.** The chart stays a native, editable chart: `width` is the gap width (a whole percent, at most 500, so one lone bar fills at least a sixth of its space), `hole`, `startAngle` and `pulled` are its own hole size, slice angle and exploded slice, and the label box is the label's own shape. PowerPoint has no rounded bars, so each bar is filled with a picture of a rounded one, stretched over it: a value edited in PowerPoint stretches the corners of its bar (one that changes sign keeps them at its old end), and a bar recolored there becomes square.
- **Import** reads the gap width, the hole, the angle, exploded slices and stacked combo columns of any PowerPoint chart, and the rounded corners of an OPF export.
- **Other apps.** LibreOffice draws every doughnut with a hole of one half and squares the label boxes.

## The look of axes and single series

OPF 0.40. Beside its title and ends, an entry of `axes` styles its axis, and an entry of `series` styles one series, named by its data column. A chart without them draws as before, and so does every series it does not name.

```json
{
  "chart": {
    "type": "line",
    "data": { "columns": ["Quarter", "Plan", "Actual"], "rows": [["Q1", 40, 44], ["Q2", 52, 49], ["Q3", 60, 66], ["Q4", 72, 70]] },
    "axes": { "value": { "gridlines": "dot", "step": 25 } },
    "series": [
      { "name": "Actual", "stroke": { "width": 5 }, "forecastFrom": "Q3" },
      { "name": "Plan", "stroke": { "color": "#8A8F98", "dash": "dash" }, "marker": "none" }
    ]
  }
}
```

| Key of an axis | Values | Absent means |
| --- | --- | --- |
| `gridlines` | `"none"`, a dash name (`"dot"` is `{ "dash": "dot" }`) or `{ color?, width?, dash? }` | thin solid lines on the value axis, none on the others |
| `labels` | `"none"`, or `{ fontSize?, color? }` with the size in points | the chart's text size and its quiet text color |
| `step` | the distance between two numbers, in the data's unit (percent on a 100% stacked chart); the axis starts and ends on such a number, unless `min` or `max` fixes that end. Axes of numbers only | chosen from the data and the room |
| `scale` | `"linear"`, or `"log"` to count in powers of ten ([below](#an-axis-in-powers-of-ten-scale)) | `linear` |
| `line` | `"none"` or `{ color?, width?, dash? }` | a thin line |

| Key of a series | Values | Where |
| --- | --- | --- |
| `name` | the data column, matched exactly; an unknown name is a `chart-mapping-unknown-column` error | required |
| `stroke` | `"none"` or `{ color?, width?, dash? }` | the line of a line series, the outline of bars, an area or bubbles |
| `forecastFrom` | a category: from there on the values are a forecast | lines (dashed from the point before it) and bars (drawn as outlines) |
| `curve` | `straight` (default) or `smooth` | lines, and the lines of a scatter chart |
| `trendline` | a kind of line, or `{ type, ... }` ([below](#trendlines-trendline)) | bars, lines, areas, bubbles and scatter points that do not stand on one another |
| `marker` | `none`, `circle`, `square`, `diamond`, or `{ shape?, size?, fill? }` with the size in points | lines and scatter points |
| `fill` | any `ColorRef`, or `"none"` for an outline | bars, areas, bubbles, scatter points |
| `opacity` | 0 to 1 | every series |
| `dataLabels` | `{ fontSize?, color?, chip? }`, over the chart's own; in a chart with no labels it labels this series alone | every series |

Line widths are reference pixels (4/3 of a point), as in every other `stroke`. Both keys work on the column, bar, line and area families, combo, scatter and bubble charts; elsewhere, and where a part does not fit its series, the engines ignore it with a `chart-option-adapted` warning.

- **Colors.** A series' own color takes its place in `chart.colors`, so its legend entry, its line-end name and its labels follow it. `highlight` still decides which series stand out. The contrast rules check it like a chart color.
- **Small charts.** A [small chart](#chart-layer-small-charts-and-the-header-row) keeps its value axis when `axes.value` asks for something to be drawn there.
- **Category gridlines** stand between the categories, and at the points of an area chart, which runs from edge to edge.
- **PowerPoint.** The chart stays a native, editable chart: every key is the chart's own setting, and a forecast is the format of the points after it, so the dashes stay on their quarters when a value is edited.
- **Import** gives `axes` and `series` of an OPF export back while the chart still shows them. From any other PowerPoint chart it reads what changes the form: missing gridlines or numbers, category gridlines, dashes, smooth lines, square and diamond markers, outlines without a fill and a forecast part. The sizes and colors of such a chart are its theme's and stay out.
- **Other apps.** LibreOffice draws a partly dashed line solid, smooths every line of a chart when one is smooth, and ignores a marker's own fill.

### An axis in powers of ten: `scale`

OPF 0.41. `"scale": "log"` gives each step of an axis ten times the value of the one before, so 7 and 48,000 fit in one chart and steady growth is a straight line.

```json
{ "chart": { "type": "line", "axes": { "value": { "scale": "log" } } } }
```

- It works on the value axis of the `column`, `bar`, `line` and `line-with-markers` types, and on both axes of the scatter and bubble types. Elsewhere it is ignored with `chart-option-adapted`.
- Every value must be above zero. With a zero or a negative value the axis counts in equal steps, and validation says so.
- The axis starts and ends on a power of ten, unless `min` or `max` fixes that end. `step` is ignored.
- PowerPoint gets its own logarithmic axis, base 10. Import reads one back; an axis with another base imports as an ordinary one and is reported.

### Trendlines: `trendline`

OPF 0.41. A trendline runs through a series and shows where its values are heading. It is worked out from the data, and PowerPoint works it out again when a value is edited.

```json
{ "chart": { "type": "column", "series": [{ "name": "Orders", "trendline": "linear" }] } }
```

| `type` | The line |
| --- | --- |
| `linear` | straight |
| `exponential` | grows by the same percentage each step; every value above zero |
| `logarithmic` | rises fast, then levels off |
| `polynomial` | a curve that can turn; `order` 2 to 6 says how often (2) |
| `power` | growth that speeds up; every value above zero |
| `moving-average` | the average of the last `period` values (2) |

- As an object it also takes `stroke` and, on scatter and bubble charts, `forward` and `backward`: how far the line runs on past the data, in units of the X axis.
- The line is dashed: in the text color over bars and areas, in the series' color elsewhere.
- The axes make room for it. A line the values cannot give is left out, with a `chart-option-adapted` warning.
- Import reads PowerPoint's trendlines back. The equation, a fixed starting point and a second line on the same series are reported and left out.

## Four fields and changes: `quadrants`, `comparisons`

OPF 0.40. Two marks that explain a chart and move with its numbers.

`quadrants` divides a scatter or bubble chart with an upright and a level line, and names the four fields:

```json
{ "chart": { "type": "bubble", "quadrants": { "x": 50, "y": 50, "names": ["Quick wins", "Big bets", "Fill-ins", "Time sinks"] } } }
```

- `x` and `y` are values of the two axes, which grow to hold them. Absent: the middle of the axis. `"quadrants": {}` draws the two lines alone.
- `names` are read like a page: top left, top right, bottom left, bottom right. Each stands in the outer corner of its field, behind the points. An empty string leaves a field without a name.

`comparisons` states how much a value changed from one category to another, as a bracket above the marks that ends in an arrow:

```json
{ "chart": { "type": "column", "comparisons": [{ "from": "2022", "to": "2025" }] } }
```

- `from` and `to` are categories, matched exactly; an unknown name is an error, as for `highlight`. `to` may stand before `from`.
- `series` picks the series of a chart with several. Absent: the first one, or the whole stack of a stacked chart.
- `as` is `percentage` (default, `+63%`) or `difference` (`+20`, in the column's number format). A change from zero or less has no percentage and is stated as a difference.
- `label` replaces the computed text. It does not follow the data.
- Column, stacked column, line (with or without markers), area and stacked area charts draw them. The plot gives up a line of text and a half per bracket; brackets that would cross stand one over the other. A chart too low for them draws none, with a `chart-option-adapted` warning.

On any other type both are ignored with a `chart-option-adapted` warning.

- **PowerPoint.** The lines, names, brackets and labels are native shapes in one group with the native, editable chart, so they move and resize with it. They do not follow a number edited there: the label keeps its text until the deck is imported and drawn again.
- **Import** reads them from the shapes: where a line stands on its axis, what a name says, which categories a bracket joins. A line moved or a name typed over in PowerPoint comes back changed. A label that still shows what the export wrote is computed again.

## Chart emphasis: `highlight`

Highlighting the one series or category that carries the message, and muting the rest, is the main data-storytelling technique. The content stays semantic: `highlight` names series and categories, and the engines pick the colors from the theme. There is no color field.

```json
{
  "chart": {
    "type": "column",
    "data": { "columns": ["Quarter", "Revenue", "Costs"], "rows": [["Q1", 12, 8], ["Q2", 18, 11], ["Q3", 24, 15]] },
    "highlight": { "series": ["Revenue"], "categories": ["Q3"] }
  }
}
```

| Field | Meaning |
| --- | --- |
| `highlight.series` | Value columns (series) whose marks are highlighted: every mark of each named series. Names match the data column names after any `fields` selection; a series is a plotted value column. |
| `highlight.categories` | Row labels (the category column, or `mapping.category`) whose marks are highlighted: a column or bar of every series, a line's points, a pie or doughnut slice. Labels match as text (the number `2024` as `"2024"`) and a label shared by several rows highlights each of them. |

**The rule.** When `highlight` is present, a mark is highlighted if its series OR its category is listed. Highlighted marks take the color scheme's `highlight` named color (the primary color unless the scheme names another), or `highlight.color`; every other mark takes the scheme's own `muted` named color when it sets one, else a muted neutral derived from the theme, or `highlight.mutedColor`. With both lists given, a bar of series `Revenue` in any category is highlighted, and so is a bar of category `Q3` in any series. A chart without `highlight` keeps its colors, byte for byte. A highlight that names nothing the chart plots (for example a column that is the category column) leaves the chart as if it had none.

**The colors** come from core's `chartHighlightColors(surface, accent, text)`, which the preview and the PPTX export both call with the chart's backdrop (the card or the slide background: no chart has a panel, LH-105), the scheme's `highlight` named color (core `chartHighlightScheme`) and the chart text color:

- the accent is the scheme's `highlight` color, kept at 3:1 contrast against the panel by `chartColorForFill` (a color that already has that contrast is used unchanged);
- the muted color is the scheme's own `muted` named color when it sets one (drawn as written, as `highlight.mutedColor` is), else the panel mixed 30% of the way toward the text color: a light gray on a light panel and a dim gray on a dark one, in the panel's own hue. If that is under 1.6:1 against the panel, the mix moves toward the text color until it holds, so a muted mark is always visible and always quieter than the text.

FR-20: `highlight.color` and `highlight.mutedColor` (any `ColorRef`) name the two colors instead. Both are drawn as written; with the chart's `colorContrast: "adjust"` the highlight color is kept at 3:1 like the scheme's. A scheme name is written to PowerPoint as a theme color.

```json
{ "highlight": { "categories": ["2026"], "color": "accent2", "mutedColor": "#C4C0BC" } }
```

### The related tier: `highlight.related`

A story often has three tiers: the one mark it is about, the marks that belong with it, and context. `highlight.related` names the second tier, by series name or category label alike:

```json
{ "highlight": { "categories": ["Tables"], "related": ["Bookcases", "Supplies"], "color": "negative" } }
```

| Tier | Named by | Color | Override |
| --- | --- | --- | --- |
| Story | `highlight.series`, `highlight.categories` | the primary color | `highlight.color` |
| Related | `highlight.related` | the highlight color mixed halfway towards the background | `highlight.relatedColor`, or the scheme's `related` named color |
| Context | every other mark | the muted neutral | `highlight.mutedColor` |

The default related color is a step of the chart's own highlight color, so a chart whose story color is `negative` gets a lighter (on a dark slide, dimmer) step of that color, in any color scheme. A highlight color too pale to step down (the mix falls under 1.6:1 against the background) takes a neutral stronger than the muted color instead. A deck that wants one fixed related color sets it once in the scheme (`"colorScheme": { "related": "dark2" }`); one chart overrides it with `"relatedColor"`. A scheme or authored related color that names a slot is written to PowerPoint as a theme color; the derived default is a literal color.

A name that is also highlighted stays highlighted. A related name that is neither a plotted series nor a row label is a `chart-highlight-unknown-name` error. `related` needs a highlighted series or category to be second to; without one it is dropped with a `chart-option-adapted` warning. It is drawn wherever the chart type takes a highlight, except the stock chart and the sunburst, which draw two colors only (same warning). On a line chart a related category draws a marker in the related color at that category, as a highlighted category does in the highlight color. The diagram highlight has no related tier yet.

Data labels stay readable: a label inside a mark takes the text color that contrasts with that mark's own color (core `textColorForFill`), so a label on a muted bar contrasts with the muted fill, as one on an accent bar does with the accent. Labels outside marks keep the chart text color. The legend shows each series in the color its marks have: accent for a highlighted series, muted otherwise. (A multi-series chart that highlights only categories mutes every series alike, so its legend keys look the same; name the series too when the legend matters.)

**Validation.** A name that matches no data column (`series`) or no row label (`categories`) is a `chart-highlight-unknown-name` **error**, found by `resolveChartData` like `chart-mapping-unknown-column`. A series name that is a column but not plotted as a series (the category or X column, or a column `mapping.series` leaves out) is a `chart-highlight-adapted` warning and highlights nothing. A part the chart type cannot highlight is dropped with a `chart-option-adapted` diagnostic (option `highlight.series` or `highlight.categories`). `highlight` must name at least one series or category, and each list has no duplicates.

### What each chart type highlights

`chartOptionSupport(target).highlight` returns `{ series, categories }`; the validator, the preview, the exporter and the editor all follow it.

| Type (catalog ids) | Series | Categories | What is drawn |
| --- | --- | --- | --- |
| clustered column, bar | yes | yes | the series' columns or bars; a category's column or bar in every series |
| stacked and 100% stacked column, bar | yes | yes | the same, per segment |
| line, stacked line, with markers | yes | yes | a series' line and markers; a category highlight draws a marker on each series at that category (on a line without markers, only there) |
| area, stacked area, 100% stacked area | yes | no | the series' area |
| scatter, bubble, scatter-straight-lines, scatter-straight-lines-with-markers | yes | yes | the series' markers, bubbles or line; a category highlight (0.38) colors the named points, whose names are the category column, in every series: an accent marker or bubble, with the rest muted. A highlighted point's label is drawn in the highlight color; `dataLabels.marks: "highlighted"` labels only the highlighted points (in PowerPoint, per-point labels that stay editable) |
| radar, with markers, filled | yes | no | the series' line (or fill) and markers |
| pie, doughnut | no | yes | the slice of each named category (a pie plots one series, so a series name is meaningless); **every other slice takes the one muted neutral**, so the unhighlighted slices look alike and a legend cannot tell them apart (name the slices with `dataLabels` `category`, or leave `highlight` out, or write `"highlight": { "categories": [] }`, which also turns off a highlight the title would derive, to keep every slice its own palette color) |
| stock | no | no | none (0.38): PowerPoint's up and down bars have one color each, so neither engine mutes a period; the highlight is dropped with `chart-option-adapted` |
| sunburst | no | yes | the named segments, at any level, and every segment inside them take the accent; every other segment is muted (0.38). A name that appears under several branches (a product sold in every region) marks each of its segments |
| world | no | yes | on a [drawn map](#shaded-maps-world) (0.38) the named states or countries take the accent, `highlight.related` ones the related color and every other region with a value the muted neutral; the value scale is not drawn. A `world` chart drawn as columns or tiles highlights nothing (`chart-highlight-adapted`) |
| histogram, pareto, waterfall, funnel, treemap, box and whisker, combo | no | no | not supported: dropped with `chart-option-adapted` |

The Office 2016 (chartex) constructs are left out on purpose. Their marks take their colors from the construct's chart style, and a per-point color (`cx:dataPt`) would need native verification this change does not have; the waterfall also already colors its marks by increase, decrease and total. They draw and export as before.

## Series colors

Series colors follow the deck's color scheme by default: the same chart takes the colors of whichever scheme the deck uses (`design.colorScheme`, the theme's scheme, a catalog record, a built-in such as `vibes`, or an inline scheme with slot overrides). To set the color of one series, slice or category, list colors in [`chart.colors`](#setting-colors-chartcolors); a position it does not list keeps the deck palette.

Core's `chartSeriesPalette(colorScheme)` (on `@openpresentation/opf/composition`) returns the twelve colors the preview, the PPTX export and the `chart-color-only` accessibility rule all use, in this order:

| Series | Color |
| --- | --- |
| 1 to 6 | `accent1` to `accent6` of the resolved color scheme (a slot the scheme leaves out takes the engine default scheme's slot) |
| 7 to 12 | the same six accents mixed 40% toward white, in the same order (series 7 is a tint of `accent1`) |

Series `i` takes color `i`; a pie, doughnut, treemap or funnel colors category `i` with color `i`. A chart with more than twelve series repeats the list (and `chart-color-only` says so). Series 1 to 3 are `accent1` to `accent3`, the slots the PPTX export writes as theme colors, so a scheme that sets `accent1` colors the first series with it.

Both engines then pass the list through `chartPaletteForFill(backdrop, palette, { legible: chartSchemeSeries(chart.colors, colorScheme), soften: true })`, which keeps every series at 3:1 contrast against the backdrop the chart stands on (the card, or the slide background; LH-105: no chart has a panel) and apart from its neighbors, so on a dark panel the colors are lightened, never merged. On a dark panel every series that comes from the scheme (not from an authored `colors` entry) reaches 4.5:1, and series 2 keeps a lightness step of at least 20 (CIE L*) from series 1, so the first two series never read as one blue (LH-55). The palette is read in tiers of six (series 1 to 6, then 7 to 12): a color is kept apart from the colors of its own and earlier tiers only, so the tints never pull the six accents towards each other. Plan a chart's series order for the scheme: put the series that carries the message first (accent1 is the deck's primary), and keep a chart to six series or fewer so no tint is needed. The `highlight` colors above are separate: they come from the primary and the panel, not from this list.

A host that validates with its own palette passes `ValidateOptions.chartPalette`; without it the rule judges each slide's own scheme.

### Setting colors: `chart.colors`

`colors` lists colors by position and replaces the palette color of that position; the rest of the palette is unchanged.

```json
{
  "chart": {
    "type": "column",
    "data": { "columns": ["Quarter", "Revenue", "Costs"], "rows": [["Q1", 12, 8], ["Q2", 18, 11]] },
    "colors": ["accent3", "#7B241C"]
  }
}
```

- **Position.** Entry `i` is the color of series `i` (the `i`-th plotted value column), of slice or category `i` on a pie, doughnut, treemap or funnel chart, and of the `i`-th color a histogram, pareto, waterfall or box-and-whisker chart draws with (the first color for its bars, the second for its line or negative bars, the third for a waterfall total; a waterfall with `colors` keeps these positions instead of the role colors of [Chart marks](#chart-marks-waterfall-roles-value-lists-stacked-labels-reference-marks)). Up to 24 entries; positions past the last entry keep the deck palette.
- **Values.** Any `ColorRef`: a hex color, a color-scheme slot or role (`accent3`, `secondary`), or a `var:<id>` color variable. A scheme name follows the deck if its scheme changes and is written to PowerPoint as a theme color; a hex color stays as written. Alpha is kept (FR-20): `#FFFFFF00` draws an invisible series (the offset series of a floating bar or a gantt), which the preview draws with its alpha and the PPTX export writes as `<a:alpha>` on the series fill and line. An entry that cannot be resolved is ignored (the palette color of its position is used) and `opf/chart-color-contrast` says so.
- **Contrast (FR-20).** An authored color is drawn as written (`colorContrast: "as-written"`, the default): a pastel stays a pastel on a light slide, and the PPTX export writes the same color the preview draws, on a solid or a gradient background. `opf/chart-color-contrast` reports (as info, owner 2026-12-19) an authored color with under 3:1 contrast against what the chart stands on: the card it sits in, else its block, group or region surface, else the slide background under the chart. On a gradient the validator measures the part of the gradient under the chart and reports its least contrasting point, so the lightest end of a dark gradient (and the darkest end of a light one) is the point that has to keep 3:1. A `highlight.mutedColor` is held to 1.6:1, the contrast the default muted color keeps. A color that cannot be resolved (a `var:` that names no color, for example) is `opf/chart-color-unresolved`, and the engines draw the color they would have picked. `colorContrast: "adjust"` draws a color lighter or darker until it reaches 3:1 against every color the chart stands on (a color with alpha and `highlight.mutedColor` are never adjusted): one color on a card or a solid background (there also apart from the other series, as OPF 0.37 did); on a gradient, pattern or translucent surface, or a slide gradient or pattern, every color of it (each gradient stop, and on the slide the blends between stops, both pattern colors, a translucent fill over what is behind it, a whole-frame overlay over white and over black, the limits of any picture under it), in the direction that reaches 3:1 on all of them; where none does (a backdrop that runs from light to dark), or where the shades would draw two series closer together than they were written, it draws the chart's colors as written, so the series stay apart. On a picture without a whole-frame overlay, whose colors are not known, it draws the color as written. Under `adjust` the validator measures the color the engines draw and reports it only where it is still under 3:1 somewhere; in both modes a chart on a picture without a whole-frame overlay gets one finding that its colors cannot be checked. The colors the engines pick (the deck palette, the default highlight) keep 3:1 against the color the chart is drawn on, and `opf/chart-color-only` judges the authored colors for color-blind and grayscale collisions.
- **Chart text (FR-20).** The engines choose the color of the chart's own text (axis labels and titles, the legend, data labels outside the marks, a small chart's value labels) to read at 4.5:1 on every color the chart stands on, the same backdrop `adjust` uses. They try, in order, the chart-text neutral (for data labels, the text color first), the scheme's text color, black and white, and take the first that reaches 4.5:1 on all of those colors; where none does (a backdrop that runs from light to dark), they draw the one whose weakest contrast is highest and `opf/text-contrast` reports it (on a picture, `opf/text-on-image`): put the chart on a card or a solid surface to fix it. On one color this is the readable chart-text neutral, as before. On a picture without a whole-frame overlay the text keeps the color chosen for the background color, and `opf/text-on-image` notes once that it cannot be checked. Labels inside a mark are colored against the mark.
- **Funnel (FR-20).** A funnel draws in one color. With two or more entries bar `i` takes entry `i` and the bars past the last entry the first; with one entry every bar takes it. The PPTX export writes a `cx:dataPt` per colored bar.
- **Highlight wins.** With `chart.highlight`, highlighted marks take `highlight.color` (else the scheme's `highlight`) and every other mark `highlight.mutedColor` (else the scheme's `muted`, else the muted neutral), whatever `colors` says.
- **Engines.** Core resolves the list with `chartSeriesPalette(colorScheme, chart.colors, { roles, variables })` (and `resolveChartColors` for the entries alone); the preview and the PPTX export pass the result to `chartPaletteForFill` with `asWritten: chartColorsAsWritten(chart)`.

### One color per category: `chart.colorBy`

FR-20: `colorBy: "category"` gives each bar of a one-series column or bar chart its own color, as a pie colors its slices: entry `i` of `colors` (then the deck palette) for category `i`, and the legend names the categories. `"series"` is the default.

```json
{ "chart": { "type": "column", "colorBy": "category", "colors": ["#F4C2C2", "#C9E4CA", "#C6D8F0", "#F6E3B4"],
  "data": { "columns": ["Shelf", "Loans"], "rows": [["Atlases", 14], ["Poetry", 22], ["Cookbooks", 37], ["Mysteries", 45]] } } }
```

- **Where.** Column and bar charts (not stacked) of one plotted series. On any other type it is ignored with a `chart-option-adapted` warning, and a chart of more series keeps one color per series with the same warning.
- **Emphasis.** A chart colored by category derives no emphasis (no last-point shade, no focus from the title).
- **PPTX.** `c:varyColors val="1"` with a `c:dPt` per bar (a scheme color as a theme color). Import reads a one-series column or bar group with `c:varyColors` and point fills back as `colorBy: "category"` and the point fills as `colors` (an sRGB fill with `<a:alpha>` as `#RRGGBBAA`); a softened theme color (LH-105) is no entry, so such a chart imports `colorBy` alone.

## Value axis

A column, bar, line or area chart (standard, stacked and 100% stacked) has one value axis, and composition computes it: `composeSlide` puts `{ min, max, majorUnit }` on the composed chart item as `chart.valueAxis`. The preview draws that axis and the PPTX export writes it as `c:min`, `c:max` and `c:majorUnit`, so PowerPoint and Keynote show the same gridlines as the preview instead of choosing their own major unit. A 100% stacked chart's axis is a fraction (`max: 1` is 100%) and carries `percent: true`. Scatter, pie and the Office 2016 constructs have no computed axis (`chart` is absent); each engine keeps drawing them as before. A combo chart has its primary and secondary axes computed (`chart.valueAxis`, `chart.secondaryValueAxis`, core `chartComboAxes`), which the preview draws and the PPTX export writes on each `c:valAx` (FR-20, P7: before, a combo without reference lines left PowerPoint to choose its own scale, 0 to 180,000 by 20,000 where the preview drew 0 to 200,000 by 50,000).

**Radar layout (RR-105).** Core lays a radar out once (`chartRadarLayout`, `chart.layer.radar`): its value axis (`axis: { min, max, majorUnit }`, `niceScale` with `endOnTick` and as many intervals as the web's radius holds lines of text), which the preview draws and the PPTX export writes as the radar's `c:valAx` scaling, and where its default legend (two or more series, no `legend` option) stands. The legend moves under the web (`legend: "bottom"`, `legendBox`) when that gives the web a radius at least `RADAR_BOTTOM_LEGEND_GAIN` (1.1) times larger than a side legend does, as in a box taller than it is wide; the export writes it as `c:legendPos b` at core's box (a manual layout) with the plot area above it, and the import reads that legend back as the default, not as `legend: "bottom"`. In automatic composition a radar's box is at most square (other charts at most 4:3 landscape in a cell), so three radars in a row are as tall as they are wide.

**Sibling charts (LH-33, LH-93).** Column, bar, line and area charts on one slide that run the same way, are both 100% stacked or both not, break down the same dimension (their category columns have one name, compared without case; FR-20: rent by grade beside rent by unit keep their own axes), and plot one unit (the same first-series number format, or the same series names when unformatted) share one value axis (`shareSiblingChartAxes`). Column, line and area charts of such a set also share one plot height, so equal values stand equally tall: core lays each member's plot out as the preview does (`chartPlotInset`: under the header row or a top legend, above a bottom legend, the category axis title and the category labels, beside the value axis title, the tick labels and a side legend), and `shareSiblingPlots` gives the set the shortest plot's height. Charts side by side (boxes that overlap by half the shorter one's height) share one plot top and baseline; a chart in another row keeps its own baseline. The plot is stored as an inset from the chart box, `chart.layer.plot` (`{ left, top, right, bottom }`, slide pixels); the preview draws its plot there and the PPTX export writes it as the plot area's manual layout (`c:plotArea` `c:manualLayout`, `layoutTarget inner`), so PowerPoint draws the same plot. Horizontal bar charts of such a set (LH-93 remainder), whose value axis runs across, share one plot too (`horizontalBarPlot`, laid out as the preview lays a horizontal bar chart out): charts side by side share one plot top and height (their category bands line up), charts one above another start their plots at the same x, and every member takes the set's narrowest plot width, so one value is one bar length on every chart. A horizontal chart with chart options or drawn on a table's rows (LH-115) keeps its own plot, and so does the rest of its set. Stacked and percentage-stacked siblings share their final plot too; afterward their original-size direct names/values are fitted again, restoring the existing legend or numeric axis when the common plot needs it.

The scale is core's `niceScale(dataMin, dataMax, maxIntervals, { percent })`: zero is on the axis (always for bars and areas; for a line only when the data does not sit in the top sixth of its range), the data gets 5% headroom, and the major unit is the smallest 1, 2 or 5 times a power of ten that fits `maxIntervals` intervals. `maxIntervals` is `maxIntervalsFor(length, labelExtent)`, at most `CHART_MAX_INTERVALS` (6, LH-105), where `length` is the plot's extent along the value axis estimated from the chart box (without measuring text) and `labelExtent` is the space one tick label needs: a column, line or area chart has `box height - 2 x pad - 1.5 x line height` (less a line for a category axis title, and a line plus a pad for a top or bottom legend) over 1.2 line heights, a bar chart `70% of the box width - 2 x pad - text size` over 4 text sizes. Here pad is `10 x scale`, text size is `chartTextSize(...) x scale` px and line height is 1.5 text sizes. `chartTextSize({ width, height, scale, minFontSizePx })` is the chart text size the preview draws: `CHART_TEXT_PX` (20 px at the 1280 x 720 reference, 15 pt), shrunk only when the box is small (at most 1/18 of the box height and 1/30 of its width, whole pixels) and never below `minFontSizePx` (default 16), with `scale = min(slide width, slide height) / 720`. A chart in a short box therefore has fewer, larger intervals (0 to 800 in steps of 100 in a tall box, steps of 200 in a short one); a tall box always gets six at most (0 to 800 in steps of 200). An axis with room for three intervals or more is never tightened to one (LH-105): when no equal division of the tightened end fits, a finer end is tried (data peaking at 116: 0 to 125 with ticks every 50, not 0 and 140).

The axis maximum stays near the data (LH-59): it is at most `CHART_AXIS_MAX_OVERSHOOT` (a quarter) of the plotted range above the data maximum, 1.25 x the maximum on a zero-based axis. When the first major tick above the headroom lies further out (a short axis of one or two intervals: data peaking at 124 on an axis of 0 to 200), the axis ends at the first multiple of the largest finer 1, 2 or 5 unit within that bound (150). The ticks keep the major unit when the last one is at most half a unit below that end (0 to 40 in tens, ending at 45; the end is then not a labeled tick, as PowerPoint draws a `c:max` off the major unit); otherwise the end is divided into as many equal intervals as fit, each a multiple of that unit (0, 400, 800 for data peaking at 760; 0 and 150 in one interval), with zero kept on a tick. Every chart the preview scales this way follows the rule: the column, bar, line and area axis core composes (and the PPTX export writes), the histogram, pareto, waterfall and box-and-whisker constructs and the scatter axes. The radar and the combo chart keep the end on a tick (`niceScale(..., { endOnTick: true })`): the radar's outer ring and the combo chart's shared gridlines are the axis end. Only the maximum is tightened; a negative minimum keeps its major-unit tick, so zero stays on a gridline in PowerPoint too.

**Native horizontal category names (LH-93).** Category names sit in the physical left gutter in both LTR and RTL; horizontal bars retain a top-to-bottom category axis and left-to-right numeric axis in RTL. When the computed numeric minimum is negative, PPTX writes `c:catAx/c:tickLblPos low`, so Office does not attach the names to the zero crossing. It keeps the axis crossing, bounds, fonts and authored axis titles/legend/data-label options. Ordinary nonnegative exports retain their previous bytes. A horizontal chart with explicit options still uses Office's automatic inner-plot dimensions: its native width/height can differ from the preview, an inherited limitation untouched by this label correction. No invented plot inset or exact options-plot parity is claimed.

**Bar width and gap (LH-176).** Clustered columns and bars leave a gap of 1.5 bar widths between categories and stand side by side; stacked and 100% stacked ones leave half a bar width and stand on one another (`CHART_BAR_GAP_WIDTH`: DrawingML `c:gapWidth` 150 and 50, `c:overlap` 0 and 100). The gap is a share of one bar, as PowerPoint reads it, so a category of `n` clustered series holds bars of `band / (n + 1.5)` (`chartBarGeometry`): the preview draws that geometry, the PPTX export writes the same gap width and overlap, and a small chart's labels fit against the same bar slot. Before LH-176 the preview read the gap as a share of the whole cluster and drew two series' bars about a third thinner than PowerPoint.

### Where an axis starts and ends: `min`, `max`

`axes.value.min` and `axes.value.max` fix the ends of the value axis, in the data's own unit (`0.2` for 20%). Use them to give two charts the same scale, or to stop at a round goal:

```json
{ "axes": { "value": { "title": "Revenue ($M)", "min": 0, "max": 30 } } }
```

- **An axis never cuts off its data.** An end that would leave a plotted value outside the axis is not used: that end follows the data, and the validator says so (`chart-option-adapted` at the key). Columns, bars and areas are measured from zero, so their axis keeps zero whatever `min` says; a line, a stock or an XY chart can start anywhere below its lowest value. Error bars, bands and reference lines count as plotted values.
- **One end alone** leaves the other to the data. The steps between the ends are the largest round ones that fit both; an end that is not a round step stays where it was written.
- **Which axes.** The value axis of column, bar, line, area and stacked charts, stock, bullet and combo charts, `axes.secondary` of a combo chart, and both axes of the XY types (`axes.category` is the X axis). A 100% stacked chart always runs to 100%. On any other axis `min` and `max` are ignored with a `chart-option-adapted` warning, and so are both when `min` is not the smaller.
- **Sibling charts.** A chart that fixes an end does not share its value axis with its siblings.
- **PPTX.** Every exported value axis has fixed ends (`c:min`, `c:max`), chosen or not. The chart's data record keeps the ones the deck states, and `fromPptx` returns them; an end changed in PowerPoint returns as the number it now has.

## Category order and waterfall totals

A bar chart (`bar`, `stacked-bar`, `100pct-stacked-bar`) lists its categories top to bottom in data order, the first series at the top of each cluster. The PPTX export writes PowerPoint's reversed category axis (`c:catAx` `c:orientation val="maxMin"`) with the value axis crossing at the last category (`c:valAx` `c:crosses val="max"`), so the value labels stay at the bottom and PowerPoint draws what the preview draws. Column, line and area charts keep their order (reversed only for right-to-left slides).

A waterfall's bars float from the running total. OPF has no total marker, so core's `waterfallSteps(values)` infers one: the **last** value is a total when at least two values precede it and it equals their sum (to twelve significant digits), as in Start 100, +24, -8, End 116. A total bar stands on zero and does not add to the running total; its color and label follow the waterfall roles (LH-107, [Chart marks](#chart-marks-waterfall-roles-value-lists-stacked-labels-reference-marks)), or with `colors` the third palette color (increases the first, decreases the second); the native PPTX waterfall (`chartex: 'native'`) writes it as `cx:subtotals`, which PowerPoint draws the same way. Any other last value is one more step; intermediate subtotals are not inferred.

## Chart layer: small charts and the header row

Status: LH-03 and LH-81 (layout harvest). Two defaults make a plain chart read like a designed one. Composition decides them once per chart item, from the chart, its resolved data and its box, and puts them on the composed item as `chart.layer` (core `chartLayer`, on `@openpresentation/opf/composition`); the preview and the PPTX export both draw that decision.

**Small charts (LH-03).** A clustered column, bar or line chart (`column`, `bar`, `line`, `line-with-markers`) of one or two series, each of at most sixteen points (`SMALL_CHART_MAX_SERIES`, `SMALL_CHART_MAX_POINTS`), whose value labels fit beside each other at the chart text size (a column or line label no wider than the room between neighboring marks, a bar label no taller than its bar's slot). The fit decides, not a count (LH-111; the limit was eight points): twelve monthly columns are labeled when their labels fit, and a focus's context marks then take the light labeled gray (below). Such a chart:

- labels every mark with its value, at the type's default position (outside the end of a column or bar, above a line point), in the column's number format;
- draws no value axis: no tick labels, no gridlines and no value axis line (the category axis line stays at zero). The PPTX value axis is deleted (`c:delete val="1"`) and has no `c:majorGridlines`; the composed axis still sets the scale. Nothing reads a length from zero, so a line's scale drops zero once its minimum is at least 0.75 of its maximum (LH-119, `CHART_LABELED_ZERO_SHARE`; every other chart keeps PowerPoint's rule, zero dropped only when every value is in the top sixth of the range); a column chart whose values are all zero or more ends its axis at its tallest column (0.35.2), so that column reaches the top of the plot under its label row rather than leaving LH-59's round end as an empty band under the chart's heading;
- draws no chart panel: the chart stands on the card or the slide background, and its colors and labels are judged against that backdrop (LH-105 made this every chart's default);
- on a one-series column or bar chart whose categories run in time (LH-105, see [Defaults follow Few](#defaults-follow-few)) and whose slide title names none of them, draws the last point that has a value in a stronger shade of the series color and every other point in the series color (LH-95, core `chartEmphasisColors`). The shade is the series color mixed away from the backdrop, towards black on a light backdrop and towards white on a dark one, just far enough to stand 15 L* (CIE) from it (`CHART_EMPHASIS_MIN_LIGHTNESS_STEP`), so the emphasis shows; moving away from the backdrop only raises the contrast, so every bar keeps 3:1 against the backdrop (`CHART_EMPHASIS_MIN_CONTRAST`; a bar is a graphical object under WCAG 1.4.11). A series color too close to black or white for that step is shaded the other way, still at 3:1. This emphasizes the last bar in all 84 gallery theme x color scheme x light and dark combinations (a faded tint of the other bars, LH-03's first rule, found room in 36). The PPTX export writes the series in its color and the emphasized point as one `c:dPt`.

**Header row (LH-81).** A column, bar, line, area or combo chart of any grouping draws a row above the plot. Its caption, bold at the chart text size in the text color, sits at the start of the row (the right edge right to left). A caption is generated only when it adds to the legend: one series gives `<series> by <category>` ("Count by stage"), the series part being the value axis title or the series name; two or more series give a caption only from a value axis title ("Revenue ($M) by quarter"), since the legend already names them. The category part is the category axis title or the category column's name in sentence case: a plain capitalized word is lower-cased, and an acronym or proper-looking token (all capitals, an internal capital or a digit: "Q1", "ARR", "FY27") stays as written. Outside English decks the caption is the series part alone. Two to four series show their legend in the same row (at its end) or, when caption and legend do not fit together, at the start of a second row. LH-143: a legend wider than the row wraps its entries onto a second row (`CHART_HEADER_LEGEND_ROWS`) instead of moving to the side, so the decision does not depend on the font an engine measures it in (the preview's font measured a legend too wide for the row while the PPTX export's narrower font fitted it, so the same chart had two plot widths); only an entry wider than the row, or a legend of more than two rows, keeps the side legend. The plot then takes the chart's whole width, and PowerPoint lays the entries out in the legend's box (one row when its font fits them). In PowerPoint the caption is the chart title, and title, legend (`legendPos t`) and plot area (`layoutTarget outer`) carry the positions core computed as `c:manualLayout`.

**Ring names (LH-92).** A doughnut of two or more rings (LH-60's nested rings: a pie or doughnut of several series) colors its slices by category, and its legend names the categories, so each ring names its series inside the ring, on its largest slice (`chart.layer.rings`, core `chartRingLabels`). The name is that slice's label: alone, or before the slice's own label with the labels' separator ("FY24, 40%"), in the color that contrasts with the slice. The PPTX export writes it as the slice's `c:dLbl` with `c:showSerName val="1"`, which PowerPoint draws in the ring, first among the label's parts; import reads the other slices for the chart's own labels. A pie drawn as rings labels inside its rings as a doughnut does (no `c:dLblPos`).

**An explicit option wins.** `dataLabels: "none"` keeps a small chart's value axis and draws no labels; an explicit `dataLabels` is drawn as written (a label without the value, or a value axis title, keeps the value axis); `highlight` and `colors` keep their colors (no emphasis); a `legend` option keeps that legend and draws no header row; a payload `caption` replaces the header caption (the legend still moves into the header).

**Defaults the author did not write, and how to turn each off (FR-20).** A one-series column or bar chart without options gets two things from these defaults: an emphasis on the marks the slide title or subtitle names (the rest in context grays) and a header caption such as "Cost by item". `"highlight": { "categories": [] }`, `colors` or `colorBy` turns the emphasis off; a `legend` option or a block `caption` turns the generated caption off. A point anchor (`at.point`) works with any of them (FR-20 fixed it on horizontal bar charts with options).

**Line breaks in category names (FR-20).** A line break in a category name (`"North\nhills"`) starts a new line under a column or beside a bar, in both engines; core lays the plot out for those lines, and the PPTX export writes the break into the category text, which PowerPoint shows. A name without a break wraps as before.

**Import.** `fromPptx` does not write these defaults back: value labels on a chart the small-chart rule covers (by type and counts) and a header legend (`legendPos t` with a manual layout) import as no option, so an exported deck imports with the options it was authored with. LH-105: every chart area is unfilled now, so a small chart is recognized by its deleted value axis; a small chart whose value axis has a title (its axis is kept) imports its default labels as `dataLabels: "all"`, which draws the same chart.

Native chart-series name edits import from the current native cached reference or direct text value. Numeric point selectors keep their series index; a name selector that no longer exists reports a finding and keeps the actual overlay position. The native header legend uses a manual box sized for the exported names. A longer rename in PowerPoint can omit another legend entry while its data and bars remain intact. Import the edited file, review its findings and export the current OPF again to recompose the header at the retained text size. Longer names can require this reflow; native editing keeps the authored box size.

## Defaults follow Few

Status: LH-105 (layout harvest). The defaults follow Stephen Few (*Show Me the Numbers*; *Information Dashboard Design*): every pixel of ink shows data, color is for what matters, labels sit at the data. Composition decides them with the rest of the [chart layer](#chart-layer-small-charts-and-the-header-row) (`chart.layer`), and the preview and the PPTX export draw the same. Every explicit option still wins, and `fromPptx` does not write a default back as an option.

| Default | Rule | Why (Few) |
| --- | --- | --- |
| No panel | No chart draws a panel (the gray card surface it had): it stands on its card or the slide background, and its series, labels and text are judged against that backdrop (`chartPaletteForFill`, `textColorForFill`). The PPTX chart and plot areas are `a:noFill`, and so is a chartex chart area. | Non-data ink: a panel frames nothing the reader needs. |
| Soft series colors | A series from the scheme takes its accent softened: core `softenChartPalette` (on `chartPaletteForFill(..., { soften: true })`) moves its HSL lightness `CHART_SERIES_SOFT_MIX` (25%) of the way towards the backdrop's and lowers its saturation by the same share (`satMod` 75%, `lumMod` 75%, `lumOff` 25% on white), or by less, in 1% steps, where the full move would take it under 3:1 against the backdrop (4.5:1 for a scheme series on a dark backdrop, LH-55) or closer to a neighboring series than the palette had them, capped at 11 L* (20 between series 1 and 2 on a dark backdrop). An authored `colors` entry is drawn as written. The PPTX export writes a softened accent as the theme color with those transforms (`<a:schemeClr val="accent1"><a:satMod/><a:lumMod/><a:lumOff/></a:schemeClr>`, `chartSoftColors`), so re-theming in PowerPoint keeps it soft. | Soft colors for ordinary data; strong color is kept for emphasis. |
| Emphasis from the title | The slide title and subtitle are matched against the chart's series names, category names and (one series) values (core `chartTitleFocus`, `chart.layer.focus`): words of any script compared with `Intl.Collator` at base sensitivity in the deck language, a possessive dropped and a plural matching its singular; a name of several words also matches by the words it does not share with every other name ("Enterprise NPS" beside "Mid-market NPS" by "Enterprise"); a unit in parentheses is not part of a name; a month name matches the category of that month (November and Nov, in English and the deck language); a number in the title matches the categories with that value at the precision written (1,790; 31; 20% for a percent column). The focus is a proper subset: on a chart of several series the series named, else the categories named, else (every series named) the one named first; on one series or a pie, the categories named or whose values are printed. The focused marks keep their full-strength color and the other marks take the context neutrals (core `chartContextColors`): grays in the backdrop's hue, the backdrop mixed towards the text color, one per context series (or slice, or stacked segment) in the order they come, the first the strongest and each next one 11 L* lighter, so neighboring context series stay apart; each keeps a color difference of 20 (CIE76) from the focused colors, which a gray beside a colored focus has by its chroma. The context reaches 3:1 against the backdrop where it is read against an axis, and only 1.6:1 (`CHART_CONTEXT_LABELED_MIN_CONTRAST`, a light gray) where every context mark carries its text: a small chart's value labels, the names at the line ends, the names on the slices (WCAG 1.4.11 does not ask 3:1 of a graphic whose information the text gives; `chart.layer.focus.labeled`). That light floor is for filled marks (columns, bars, areas, slices): a context mark drawn as a stroke (every line series, a combo's line) keeps 3:1 even when labeled, because the line is the data and a thin line at 1.6:1 all but disappears (core `chartSeriesStrokes` and `chartFocusContextColors`, which the preview and the PPTX export both read). The PPTX export writes a gray that equals a neutral as that scheme color (`tx1` with `lumMod`/`lumOff`). Column, bar, line, area, pie and one-series doughnut charts; not combo charts or the chartex constructs. | Color only for what the message is about; the rest is context, light where it is labeled. |
| Emphasis from the slide (LH-113) | When the title names nothing, the focus comes from the slide's other texts: every text block, list entry, quote and chart `alt` (core `slideFocusSources`, `chartSlideFocus`). Each is matched as the title is, with conservative rules: stop words never name a key; a proper name of several capitalized words matches by its first word ("Corvid" for "Corvid Plastics"); a printed quantity (3.1%, $71M) is a value, not a name; a range ("from March to August", "range from 71 in APAC to 78 in the Americas") names nothing; coordinated keys ("Engineering and support") are named together, and otherwise the key a sentence names first is its subject; a paragraph over 140 characters that names more than one key and a list that names keys in two or more entries name nothing; and the focus is what every naming source agrees on. The same focus highlights a table's rows (`table.highlight`, [content payloads](content-payloads.md#highlighted-rows)) on the same slide. | The message is often in the sentence beside the chart, or in the chart's own alt, not the title. |
| Emphasis only over time | Without a title focus, a small one-series column or bar chart emphasizes its last point (LH-03, LH-95) only when its categories run forward in time (core `chartCategoriesInTime`, below). Its emphasized point takes the series color at full strength (or a stronger shade of it, 15 L* from the soft color); the others keep the soft color. | The last point is the latest one only in time; on nominal categories it is just the last one written. |
| Line ends instead of a legend | A line chart (`line`, `line-with-markers`, stacked lines) of two to four series without `legend` or `dataLabels`, every series having a value in the last row, names each series at its last point: its last value as its data labels print it, then its name ("61 Enterprise NPS"), in the series color made legible as text (`chartSeriesLabelColor`, 4.5:1 against the background color of the slide or card), bold for a series the title names (`chart.layer.endLabels`). On a gradient, a pattern or a picture the names keep that color, so that each name matches its line, and can read weaker than 4.5:1. The plot leaves a gutter for the names at its end (`chart.layer.plot`; the left right to left). Names closer than a text line move apart, never more than a line from their point; when they cannot (or when the gutter would turn the category labels the legend layout keeps level), the chart keeps its header legend. A small two-series line chart gives its value labels and hidden value axis up for the end labels. The header row keeps only its caption. PPTX: the last point's `c:dLbl` with the text as written (`c:tx c:rich`, value first, which PowerPoint's own field order would reverse), `c:showSerName`, `c:dLblPos r` (`l` right to left) and a manual layout offset where the name moved; no `c:legend`; the plot area's inner manual layout. Area charts keep their legend: PowerPoint has no label position for an area point. | Direct labels: the eye does not travel between a key and the data. |
| Names on the slices | A pie or one-series doughnut without `legend` or `dataLabels` names each slice with a value (`chart.layer.slices`): inside the slice when the name's text fits there at the slice's inside end (a doughnut: in its ring), in the color that contrasts with the slice; else, on a pie, outside its end. The outside names shrink the pie as outside labels do. A doughnut name that does not fit its ring, outside names that would touch each other or leave the chart box, or a pie shrunk under 30% of its room (`CHART_SLICE_LABEL_MIN_RADIUS`) keep the side legend. PPTX: one `c:dLbl` per slice with `c:showCatName`, `c:dLblPos inEnd` or `outEnd` (none on a doughnut), `c:showLeaderLines`; no `c:legend`. A doughnut of several series (nested rings) keeps its legend. | Labels at the data, not in a key. |
| Fewer intervals | The value axis has at most `CHART_MAX_INTERVALS` (6) intervals of 1, 2 or 5 times a power of ten (it was 8, and `maxIntervalsFor` capped at 10); an axis with room for three intervals is not tightened to one. Gridlines stay light (`gridline`, tx1 at 15%), horizontal on column, line and area charts and vertical on bar charts; no tick marks on either axis (`c:majorTickMark none`). | A few well-rounded ticks; gridlines only as faint as they must be. |

**Time order** (`chartCategoriesInTime(labels, { title, language })`). Categories run in time when every label is one family of time point running forward: years (2024, FY24, FY 2025, '24; a span FY24/25), periods (Q1 to Q4, H1 and H2, M1 to M12, and outside English T1 to T4 and S1 and S2, with an optional year: Q1 2024, 2024 Q1, Q1'24, FY24 Q3, 1Q24), weeks and steps (W12, Week 3, Day 4, Sprint 5, and the deck language's words for year, quarter, month, week and day from `Intl.DisplayNames`), months (January, Jan, Sept, with an optional year, in English and the deck language's `Intl.DateTimeFormat` names), dates (2024-03, 2024-03-15, 15.03.2024) and numbers (a strictly increasing sequence). Years and numbers must increase; months, periods and weeks without a year may wrap once (Nov, Dec, Jan); digits of any script count. A reversed run (2026, 2025, 2024) is not in time. Only when the labels are not one family, a category title (the category axis title, else the category column's name) that names a time field (Year, Quarter, Month, Week, Day, Date, Period, Time, Fiscal year, or the deck language's word) makes distinct labels time ordered. P1, P2 (priorities) and an English T1 (a tier) are not periods.

**Validator.** Two info findings (content) say where Few's advice is not followed; they never change the drawing: `opf/chart-dual-axis` for a combo chart with a series on the secondary axis (two charts read more truly than one with two scales) and `opf/chart-pie-many-slices` for a pie or doughnut of more than five categories (compare them with bars). See [validate.md](validate.md).

**Not in this change.** Bars are not sorted by value (the author's order is kept), chart types are not changed, and rotated category labels keep LH-93's rule. The waterfall roles, the value list beside a pie, the values inside stacked segments and the reference marks followed in LH-107 to LH-110 ([Chart marks](#chart-marks-waterfall-roles-value-lists-stacked-labels-reference-marks)).

## Chart marks: waterfall roles, value lists, stacked labels, reference marks

Status: LH-107 to LH-110 (layout harvest, from the Claude Design chart comparison: chart corpus s09, s13, s14, s16, s17, s18, s19, s24). Composition decides them with the rest of the chart layer (core `chart-marks.ts`, on `chart.layer`); the preview draws them and the PPTX export writes them. As with [Defaults follow Few](#defaults-follow-few), an explicit option wins (`dataLabels` and `legend` keep the chart as authored, `colors` keeps a waterfall's palette positions) and `fromPptx` does not write a default back as an option.

| Mark | Rule | PowerPoint |
| --- | --- | --- |
| Waterfall roles (LH-107, `layer.waterfall`) | Each bar has a role (core `waterfallRoles`): the inferred total (above) and, when there is one, the first bar it runs from ("2024 profit") are **totals**; the rest are **increases** or **decreases** by sign. Totals take the strong color, the scheme's `dark2` when it keeps 3:1 against the backdrop and a color difference of 20 (CIE76) from the accent, else the text color (a dark slide); increases take the series color at full strength; decreases the first context neutral (core `chartWaterfallColors`), the light gray when the bars are labeled. Without `dataLabels`, every bar carries its value: a step signed (`+9.3`, `−7.4` with U+2212), a total unsigned and bold (`waterfallLabelText`), over the bar (a decrease: under it); when the widest label does not fit its category band, there are no labels and the value axis stays. With the labels, the value axis and its gridlines go (unless it has a title), and the column's name (or the value axis title) becomes the caption above the plot ("Operating profit ($M)"). Connectors between steps are dashed (LH-125: 1 pt, 4 on and 3 off, in the axis line color). | The native waterfall (`cx:`, the default `chartex: 'auto'`) carries it all: each bar's `cx:dataPt` in its role color, `cx:dataLabels pos="outEnd"` with the signed number format `"+"F;"−"F;F` (F: the column's format, else General; `waterfallSignedFormat`) and a `cx:dataLabel` per total in F, bold; the value axis `hidden="1"` without gridlines; the caption as `cx:title` (`align="min"`, bold). PowerPoint draws its connector lines (`cx:visibility connectorLines="1"`) with the series' line (native check 2026-11-03: its width, dash and color; the chart style part's line entries change nothing), so the series' `cx:spPr` carries `a:ln w="12700"` with `a:prstDash val="dash"` in the axis line color and each bar's `cx:dataPt` an `a:ln` with `a:noFill` (the bars have no outline). The clustered-column fallback (`mc:Fallback`) is unchanged. |
| Value list (LH-108, `layer.valueList`) | A pie or one-series doughnut without `legend` or `dataLabels`, of two to eight categories with a value (`CHART_VALUE_LIST_MAX_ROWS`), lists them beside it instead of naming its slices (core `chartValueList`): the values' unit (the value column's name or the value axis title) over the value column, then one row per category, a swatch in the slice's color, the category and its value right-aligned in the column's format, a hairline between rows; the rows the title names (the LH-105 focus) bold in the text color, the others in the chart text color. The list takes 45% of the chart box or what its text needs, two text sizes after the pie (before it right to left); when the box is wider than the pie and its list need (the pie bound by the box's height), the pie and the list stand together as one group centered in the box (0.35.2); rows are up to 2.4 lines apart and at least 1.25, centered on the box. **When:** the list is drawn only when the pie keeps the radius it has alone (90% of half the box's shorter side) beside it, or 80% of it when a slice is under 10% of the total (`CHART_VALUE_LIST_SMALL_SLICE`) or the slice names would not all sit inside their slices: then names leave the pie anyway. So a pie in a wide box (the whole body) lists, and a pie in a half-width column keeps its slice names (or its legend). | The pie is drawn in core's square (the plot area's inner manual layout), with no legend and no labels. The list is native shapes over the chart frame, each tagged `OPF_CHART_MARK_V1` (src/chart-marks.js): text boxes for the unit, names and values, rectangles for the swatches and lines for the rules. They are drawn for the plot core pinned and do not follow the chart if it is moved by hand. |
| Stacked values and names (LH-109, `layer.stack`) | A stacked column or area chart (and its 100% form) of two to six series without `dataLabels` or `legend` draws each segment's value inside it (in the color that contrasts with the segment) when its text and a quarter text size fit the column's width (90% of the category band on an area) and a text line fits the segment's height (core `chartStack`, `stack.values`). An area's first and last points carry no value (a centered label would hang outside the band), and a 100% chart none (the axis reads shares; the raw values would contradict it). The series are named beside the last column (the end of the last band, a text size and a half clear of an edge-to-edge area's end value): a swatch and the name, centered on the segment's middle, moved apart only to keep a text line between names and never more than a line from their segment (`placeStackNames`); the bold name is the series the title names. The header row keeps its caption only, and the plot leaves a gutter for the names. When the names cannot be placed so, the chart keeps its header legend. The plot is pinned either way (`layer.plot`). | The values are the chart's own data labels (`c:dLbls` with `c:showVal`, `c:dLblPos ctr` on columns; an area point has no label position, so PowerPoint places it itself: not yet checked natively), each series' text in the color that contrasts with it, and one `c:dLbl` with `c:delete` per segment whose value does not fit. The names are tagged native shapes over the frame (a swatch and a text box each); the plot area keeps core's inner layout and there is no `c:legend`. Import reads values-only center labels on a stacked chart as the default (no `dataLabels`). |
| Explicit reference lines (LH-110, `chart.referenceLines` → `layer.references`) | Optional ordered value-axis annotations on column, bar, line, line-with-markers, area and combo charts. Author a finite numeric value, optional verbatim label, axis and independent color/width/dash stroke. Absence or an empty array draws none. Titles and subtitles never create a threshold or a period band. Every target expands automatic bounds only on its associated axis. | Vertical charts with at least two categories use native constant helper line series and optional native endpoint labels, spanning first-to-last category centers. Horizontal bars and singleton-category charts use fixed ordinary line/text overlays. See the explicit contract and editing limits below. |

### Explicit reference lines

The authoritative schema supports `chart.referenceLines`; the composition, SVG renderer and PPTX exporter/importer implement the contract below. This replaces the earlier title-derived thresholds and period bands. No bands API is introduced. The [complete example](../examples/technical/explicit-chart-reference-lines.opf.json) covers the native/fallback split; [localized labels](../examples/technical/localized-chart-references.opf.json) are authored text, independent of title parsing.

```json
{
  "type": "line",
  "data": {"columns": ["Month", "Availability"], "rows": [["Jan", 92], ["Feb", 96], ["Mar", 97]]},
  "referenceLines": [
    {"value": 95, "label": "Target 95", "stroke": {"color": "accent2", "width": 2, "dash": "dash"}}
  ]
}
```

The main data line retains its existing solid default. A reference stroke is independent of every data series.

A [singleton combo example](../examples/technical/singleton-combo-reference-lines.opf.json) places Revenue180 on the primary value axis and Margin0.25 (25% under `0%`) on the actual secondary value axis. Both references expand their own bounds. With one category, both are full-plot line/text overlays; they remain fixed after independent PowerPoint chart/data/axis edits. The exporter records each overlay's explicit current category/value axis IDs, and import requires the same unique reciprocal native pair and unchanged geometry/style/text binding. Reordering axis declarations alone is harmless; swapped, duplicate or missing associations preserve ordinary shapes with a diagnostic. Older multi-axis overlay receipts without explicit pairs also remain ordinary shapes; re-export their OPF source to create current receipts.

| Property | Meaning and default |
| --- | --- |
| `referenceLines` | Optional array. Absent/`[]` means none. Authored order, duplicates and values equal to data are retained; no two-line cap or inferred-range cutoff. Nonempty arrays are supported only by `column`, `bar`, `line`, `line-with-markers`, `area` and `combo`, the types with one value axis for every series. On any other type, the stacked and 100% stacked types among them, a nonempty array is the located error `opf/chart-reference-unsupported-type` at `referenceLines`: a reference is never dropped silently. In the editor, a chart-type switch to such a type refuses (`chart-reference-lines-unsupported`) unless the caller passes `removeReferenceLines: true`, which removes them in the same step and reports them. |
| `value` | Required finite number in the associated value axis's data units. With a `0%` column format, `0.25` means 25%, and `25` means 2500%. Strings are invalid; neither labels nor titles select units, and there is no 0–1 clamp. |
| `axis` | `"value"` by default. `"secondary"` requires an actual combo secondary value axis. Category/X references are outside this scope. Invalid associations produce located validation errors. |
| `label` | Optional nonblank plain text, shown verbatim at the line's end, or `{ text, position }`. No label or numeric text is synthesized. |
| `label.position` | `"end"` by default, or `"start"`. Horizontal endpoints mirror in RTL; vertical bar-reference endpoints mean top/bottom. (OPF 0.37 wrote `labelPosition` beside `label`; `opf fix` moves it.) |
| `span` | How far the line reaches on a vertical chart with two or more categories: `"categories"` (the default), from the middle of the first category to the middle of the last, or `"plot"`, across the whole plot (0.39). The label keeps its place. A bar chart and a chart with one category always draw the line across the whole plot. |
| `stroke` | A [ChartLineStroke](schema-reference.md#chartlinestroke): `{ color, width, dash }` with every part optional, or `"none"` to draw only the label. |
| `stroke.color` | Existing ColorRef: hex, theme role/slot, variable or color transform. Default is the effective chart-text neutral. |
| `stroke.width` | 0–64 reference pixels at a 720px short edge; default 4/3 (one point before slide scaling). Zero (the same as `"none"`) hides only the stroke; its value still expands bounds and its label remains. PowerPoint draws a line of width 0 as a hairline, so the export writes it fully transparent. |
| `stroke.dash` | Any preset dash a shape outline takes (`solid`, `dot`, `dash`, `longDash`, `dashDot`, `longDashDot`, `longDashDotDot`, `sysDot`, `sysDash`, `sysDashDot`, `sysDashDotDot`; OPF 0.37 added the last eight to `solid`, `dash` and `dot`); default `"dash"`. The PowerPoint export writes the matching `a:prstDash`. The narrow stroke deliberately excludes custom dash arrays, gradients, arrows, compound and sketch effects. |

In PowerPoint a `span: "plot"` line is a linear trendline over its helper series, half a category longer at each end; the helper itself is not painted. PowerPoint draws a trendline over the background of a value label, so where the value label of a bar stands on the line, the line runs behind its digits instead of stopping beside them.

Every reference participates in its own axis's automatic nice bounds, zero anchoring and sibling-axis sharing. Combo primary and secondary bounds come from shared composition. Labels use chart typography and their logical endpoint, with clearance for half the reference stroke width. In authored order, placement checks ordinary data-line/marker ink, the bars of a column, bar or combo chart, the filled area of an area chart and preceding reference labels, trying the preferred adjacent side, then the opposite side, then the same two places at the other end of the line (RR-105: a label is never drawn on a mark while a free place exists at either end; the import still returns the authored `labelPosition`). Among the free places the first that is also clear of the chart's value labels wins (not in combo charts). If none fits, the preferred position and all text remain with an overflow/collision diagnostic, and a label that sits on a bar or an area stands on a plate of the chart's surface color (a filled data label in PowerPoint) so it reads against the mark. Labels never shrink, disappear or move their numeric reference line to make room. A reference never changes which marks a chart emphasizes: the focus the slide's texts name is drawn exactly as on the same chart without references, and `highlight` (an empty one included, which switches derived emphasis off) still decides it. So that a title still cannot move the plot, a chart with references keeps its series names at regular weight: a bold focused name is wider and would change the direct-label gutter. Fixed chart/data/frame title or subtitle edits leave references, bounds, plot, spans and label coordinates unchanged. General slide reflow can change the chart frame.

**PowerPoint editing limits.** The five vertical types with two or more categories export each reference as an owned constant native line series, markerless and excluded from ordinary legends/default data labels, with independent color/width/dash and an optional native endpoint custom-text label. Each helper series is named after its reference's label ("Reference" when it has none, " 2", " 3" added to keep names unique against the data series, the category heading and other helpers), in its name cache and as the workbook column heading Edit Data shows; a reader that lists helpers in the legend, such as Keynote, which also draws no reference labels, shows that name. SVG and PPTX both span the first-to-last category centers. Native references follow chart transforms and value axes. Existing exports pin bounds, so changing data does not promise automatic rescaling. Helpers contain repeated values over the exported workbook range: adding categories requires extending the range, and editing just one target cell can make a helper nonconstant. Horizontal bars and single-category charts instead use full-plot editable ordinary line/text overlays. These overlays stay fixed after chart movement, resizing, axis, legend or data edits in PowerPoint; re-export OPF to recompute them.

**Import ownership.** An unchanged export imports each reference's stroke as the document wrote it: an absent stroke stays absent, a partial one stays partial, `"none"` stays `"none"` and a scheme color keeps its name; `axis` comes back written out (`"value"` when the document left it out), and a label comes back as its text, or as `{ text, position: "start" }` when it is at the start. A line restyled in PowerPoint imports its current paint. Verified versioned helper ownership is classified before native chart groups. Constant helpers restore their current values, supported styles and labels once, excluded from ordinary data. Names never establish ownership. Nonconstant, ambiguous or stripped helper ownership retains all ordinary series and cached values with diagnostics. Same-axis ordinary line groups coalesce into one line chart; mixed marker choices produce a diagnostic. Separate-axis all-line groups require an OPF combo: the first current series becomes primary-axis columns, with a named representation/axis diagnostic and every numeric series/order retained. If an uncertain mixed area/line chart cannot be expressed by the current OPF combo model, import retains all data/order as a combo and explicitly diagnoses the area-to-column representation change; axis or duplicate-name ambiguity is also diagnosed. If per-series category caches disagree, the single OPF category axis uses the first series labels with a diagnostic; all numeric series remain. This is data preservation, not visual parity. For fallback overlays, the exact authored value is restored only after versioned, hash-bound current line/label geometry and style plus chart plot/axis/frame binding prove the overlay unchanged; metadata removal or any relevant edit keeps visible shapes with a diagnostic and no stale reference. Verified unchanged overlays restore/consume once; edited or uncertain overlays remain visible ordinary shapes without a stale duplicate reference. Legacy V1 inferred line, label and band shapes remain visible ordinary shapes with diagnostics.


**Stacked bars, edge-to-edge areas and the doughnut hole (LH-125).** The marks above gain three follow-ups from the same comparison (chart corpus s10, s16, s19):

- **Horizontal stacked bars** (`stacked-bar`, `100pct-stacked-bar`; two to six series without `dataLabels` or `legend`) draw each segment's value inside it when its text and a quarter text size fit the segment's length and a text line fits the bar's thickness (a band over 1.5; not on a 100% chart) and name their series in a row above the plot: each name (a swatch and the name) starts where its series' segment starts in the first bar, left to right (`placeBarNames`; `stack.names.above`). When two names would meet (a hairline segment) or the last would leave the chart, the header legend stays. Core lays the plot out as the preview lays out a horizontal bar chart (`horizontalStackPlot`: the category gutter, the value labels below, the names row between the header and the plot) and pins it (`layer.plot`); the preview draws it there and the PPTX export writes it as the plot area's inner layout, so the names stand over the segments in PowerPoint too. The value labels sit at the bottom in PowerPoint (`c:valAx` `c:tickLblPos nextTo`; PptxGenJS's default `low` put them at the top of a bar chart whose categories run down).A stacked bar chart whose bars align to a table's rows (LH-115, `chart.layer.rows`) uses the table's plot instead: the pinned plot and the names row go, the header keeps its legend and the values that fit the aligned segments are printed (`restackForRows`). A side legend (a legend of more than two rows, or an entry wider than the chart) takes its width off the pinned plot, as the preview lays it out. **LH-142: labels or an axis, not both.** When every segment with a value carries its value (and the chart is not 100% and has no value axis title), the value axis, its tick labels and its gridlines are dropped (`stack.valueAxis === false`, core `chartValueAxisHidden`, which a small chart's `small.valueAxis` answers too): the plot is laid out without the tick row, the preview draws no ticks, gridlines or axis line, and PPTX writes `c:valAx` with `c:delete val="1"` and no gridlines. One segment too narrow for its value keeps the axis; a chart aligned to a table's rows keeps it too.
- **A stacked area runs edge to edge** (`stack.edge`, any `stacked-area` or `100pct-stacked-area` of two or more categories): the category axis crosses on the tick marks (`c:crossBetween val="midCat"`), the first category on the plot's start and the last on its end, with the plot keeping half of the end category labels' width beyond its edges (`chartPlotInset`) and a fifth of a text size more under the labels, clear of the value axis's zero. The first and last points of each band hold their values inside the band, left-aligned at the start edge and right-aligned at the end edge (`stack.ends`, `areaEnd`; the first category is at the right edge right to left): a value fits when its text lies within half a category band and the band is a text line tall at both ends of the text. PPTX: the chart's own labels at those points are deleted and the values are tagged text boxes (`stack-end`) in the color that contrasts with the band.
- **A doughnut prints its focus value in its hole** (`valueList.hole`, `doughnutHole`): when a doughnut with a value list has one slice the title names (the LH-105 focus), that slice's value stands in the hole in twice the chart text size, bold, in the slice's color made legible as text, with the slice's category under it at the chart text size when it fits (84% of the hole's width, both lines within 70% of its height); a value that does not fit at 1.25 text sizes leaves the hole empty. The hole is half the doughnut's radius in both engines. PPTX: tagged text boxes (`hole-value`, `hole-name`) centered in core's square.

**The doughnut hole (LH-182).** A doughnut's hole takes the surface the chart stands on, so a deck watermark or a background motif behind the chart does not show through it (only through the hole: around the doughnut it still shows). Core composes the doughnut's square and hole (`layer.doughnut`, `chartDoughnut`): the value list's square when the doughnut has one (LH-108), else the preview's square (the box less its padding and the category legend at the end, 90% of half the shorter side); a doughnut with chart options (`legend`, `axes`, `dataLabels`) has none and keeps an open hole in both engines. The preview draws the doughnut in that square with a surface-colored disk in the hole; the PPTX export pins the plot area to the square (`c:manualLayout`, layoutTarget inner) and lays an ellipse in the surface color under the chart frame at the hole (`c:holeSize` 50 is half the radius), tagged `OPF_CHART_MARK_V1` (role `hole`), which import consumes.

**Thousands grouped by the deck language (LH-141).** Where the author wrote no number format, a whole number of four integer digits or more prints with its thousands grouped by the deck (or slide) language's locale (`groupNumber`, OPF's locale table: "6,240" in English and for a deck without a language, "6.240" in German, "٦,٢٤٠" in Saudi Arabic; Spanish groups only from five digits). LH-106: every label, tick and percentage, grouped or not, is in the language's own digits and decimal separator, so 999 and 1,000 agree (see [numbers in the language's own digits](design-resolution.md#numbers-in-the-languages-own-digits-lh-106-opf-034)). This covers the default value labels (a small chart's, a stacked chart's segments, a pie's or a line's), the pie value list, the doughnut hole value, a line's end labels and a metric's numeric `value` (a string value is the author's text and is never rewritten; a metric has no format field). The rule is per series: a series groups when every value in it is a whole number and one has four digits (`groupsThousands`), so a series with a fraction keeps the General form ("6240.5"). In PowerPoint the series' own data labels take the number format `#,##0` (`GROUPED_LABEL_CODE`; the cache and the value axis keep General, and PowerPoint draws the separators of the viewer's region), so its labels agree with the preview. A format the author wrote (a `DataColumn` `format`) is never regrouped. The value axis follows the same rule (`groupsAxisTicks`): an axis of a column, bar, line or area chart with no number format of its own (its first series' format) whose ticks are whole numbers reaching four digits groups its tick labels by the deck language, and PowerPoint's value axis takes `#,##0` (`sourceLinked="0"`); an axis format the author wrote and a 100% (share) axis stay as they are. Not covered: the labels and axes of a waterfall, funnel, treemap, histogram, pareto, combo or scatter chart.

**Thousands grouping across chart constructs (LH-153).** The same rule reaches labels and axes beyond the ordinary category charts. A waterfall's labels (the sign stays outside the grouped number: "+3,200", "−1,450"), a funnel's, a treemap's value labels and a histogram's or Pareto chart's bars group by the deck language when their column has no format and holds whole numbers reaching four digits; a histogram of a lone value column plots bin counts, which always group. Their value axes, a combo chart's two value axes and a scatter chart's Y axis (and a box and whisker chart's) group by a rule decided from the plotted values alone (`groupsDataRange`: whole numbers, one of four digits, spanning at least 100 from zero for a column or a waterfall and from the lowest value otherwise), so the preview and PowerPoint agree. Combo primary and secondary scales now come from shared composition; PowerPoint retains its own scale selection only for constructs without composed bounds. A scatter chart's X axis groups only over a span of 1000 or more, so a column of years ("1990" to "2020") never reads "1,990". In PowerPoint a classic part's value axis, and a chartex part's labels and axes (the signed waterfall format `"+"#,##0;"−"#,##0;#,##0`, a binned axis), take `#,##0`; a format the author wrote is never regrouped and a scatter chart's X cache keeps General.

**Axis titles of a horizontal stacked bar (LH-154).** The pinned plot of a horizontal stacked bar chart (`horizontalStackPlot`) leaves the bands the preview carves for its axis titles: a value axis title takes one text line under the tick labels and a category axis title one text line before the row names, so neither overlaps them in either engine.

**Neighboring series (LH-94).** Every series the scheme supplies stands at least 11 CIE L* from the series before it (`CHART_SERIES_MIN_LIGHTNESS_STEP`) in every default color scheme, on light and dark surfaces, strong and softened: a series closer than that is moved along the lightness axis (its hue and as much chroma as sRGB allows kept) to the nearest lightness that keeps its contrast floor (`separateNeighbors`), so `opf/chart-color-only` reports no lightness pair for a chart on a gallery scheme. An authored `chart.colors` entry is never moved. The last slice of a pie beside its first is LH-161's.

**A pie's last slice beside its first (LH-161).** A pie or doughnut is a circle: its last slice touches its first, so the same step holds there. `chartSlicePlan(fill, palette, count, { legible })` takes the colors a chart draws and, when the last of `count` slices (a scheme color, never an authored one) is closer than 11 CIE L* to the first, moves that one slice along the lightness axis (hue and as much chroma as sRGB allows kept) by at most `CHART_SLICE_MAX_SHIFT` (20 L*, so it still belongs to the palette) to the nearest lightness that keeps its contrast floor and the step from both its neighbors (a color difference under `CHART_SERIES_MIN_DIFFERENCE` from any other slice costs more the further it falls). Where no lightness within 20 L* clears both steps, the palette color stays and the chart is *bordered* (`bordered: true`): every slice of that chart gets a `CHART_SLICE_SEPARATOR_PX` (2 px at the 720-px reference) border in the surface color, which separates the wrap pair by shape. The preview reads the plan per chart (`sliceColors`, `sliceBordered`: the slice outline is the surface color at 2 px), the PPTX export writes the moved slice as an sRGB literal (never the scheme accent it came from) or each data point's line (`c:dPt` `a:ln`, 1.5 pt, in the surface color, the slide's `bg1` where it is the background), and `opf/chart-color-only` judges the plan's colors and accepts a bordered wrap pair. Every other slice keeps the palette color, so a pie of any size differs from the series palette in at most its last slice. Over the 14 gallery schemes, 4 surfaces and 3 to 12 slices (560 pies) 268 have a wrap pair: 116 are recolored (largest move 16.4 L*, median 9.1) and 152 are bordered; the other 292 are unchanged. Fewer than three slices and more than the palette holds (the colors repeat) change nothing; a treemap or funnel has no circle and no wrap pair.

**Waterfall numeric axes (RR-105).** Core shares the running-total minimum, maximum and major interval with native PPTX, including a hidden value axis. The plan respects null gaps, negative steps, terminal totals, label space and axis titles. PowerPoint still chooses the inner plot margins of its Office 2016 ChartEx constructs automatically; exact inner-plot placement is not pinned as it is for classic charts. A shared numeric scale does not establish identical plot bounds.

**Histogram bins and labels (LH-160).** Core decides a histogram's or Pareto chart's bins from the chart box (`layer.histogram`, `chartHistogram`), and both engines read it. PowerPoint's chartex category axis has no label interval and wraps a long bin label onto two overlapping lines, so "label every nth bin" is not available to the native chart; what both engines can do alike is draw bins that can be labeled. **Bins:** Scott's count (Office's automatic bins) is capped at the number of bins the plot can label one beside another, each taking `HISTOGRAM_LABEL_SLOT` (1.8) chart text sizes of plot width and never fewer than `HISTOGRAM_MIN_BINS` (5); a chart with room keeps Scott's count, and the count is written as `cx:binCount`. **Edge labels:** the edges are rounded to the decimals the bin width needs (`histogramEdgeDecimals`: the fewest decimals that keep every rounded edge within a tenth of a bin of the true one, so edges that already are whole numbers stay whole: "(8333, 11250]" for a bin 2900 wide, "(7.4, 11.1]" for one 3.7 wide), written as the category axis number format (`cx:numFmt`, `0` or `0.0`...; PowerPoint applies it to its bin labels, native check 2026-11-05), which keeps each label on one line. An edge is rounded as PowerPoint rounds it under that format (`histogramEdgeText`, RR-105): its decimal value to 15 significant digits, half away from zero, so 1.2 + 1.85 reads 3.1 in both engines (`toFixed` would read the binary 3.0499999999999998 as 3.0). **Value axis (RR-105):** the value axis of a histogram and a Pareto chart is core's too (`layer.histogram.valueAxis`, `niceScale` over the bars, zero-based, with as many intervals as the estimated plot height holds), and so is a Pareto chart's percentage step (`layer.histogram.percentUnit`); the preview draws them and the native chartex part writes them as `cx:valScaling` `min`, `max` and `majorUnit` (the percentage axis 0 to 1 with that step), because PowerPoint's automatic chartex axis follows its own rule. **Value labels:** per-bar data labels the author asked for are dropped (`layer.histogram.valueLabels === false`, neither engine draws them, the classic fallback included) when the widest label with half a text size of air is wider than its bar's slot, the rule of the small chart's labels (LH-111): about a dozen bars of a half-width chart, more on a wide one. A chart over a category column keeps its rows (only the value labels follow the fit rule) and its category labels stay PowerPoint's and the preview's own.

**Negative categorical histograms (RR-105).** A histogram with category/value columns can contain signed values in OPF. PowerPoint's native histogram category aggregation omits negative categories even when its cache contains them. PPTX export therefore uses an editable native clustered column chart for this data in every `chartex` mode, including `native`, and reports `chartex-fallback`. Every category, value and series is retained; automatic axis bounds can include the negatives. This fallback imports as a `column` chart with its data, so it does not restore the authored histogram type. Nonnegative category data still uses native aggregation in `auto`/`native`; a single numeric column containing negative raw observations still uses native histogram binning. The fallback does not imply that every Office version or other ChartEx construct has been qualified.

**Import.** `fromPptx` consumes the tagged `OPF_CHART_MARK_V1` shapes (they are the chart's defaults, not content) and reads the chart they belong to as having no legend option; a waterfall's signed labels (a `"+"` number format) and a stacked chart's center value labels import as no `dataLabels`; a native waterfall without labels imports as `dataLabels: "none"` (labels too wide to fit draw the same).

## Error bars and stack offsets: `errorBars`, `mapping.offset`

0.38 adds the two chart designer constructs that stand on a native PowerPoint chart: error bars (a lollipop, dots with error bars) and an invisible first layer of a stack (a stream, floating bars).

```json
{ "chart": { "type": "line-with-markers",
  "data": { "columns": ["Store", "Wait", "Longer", "Shorter"], "rows": [["North", 6.5, 2, 1.5], ["South", 9, 3.5, 2]] },
  "errorBars": [{ "plus": { "column": "Longer" }, "minus": { "column": "Shorter" }, "stroke": { "width": 3 } }] } }
```

**`errorBars`** is a list of one to eight sets. Each set:

| Field | Values | Absent means |
| --- | --- | --- |
| `series` | a plotted series' column name | the first plotted series |
| `axis` | `value` (along the value axis: Y on an XY chart), `x` (along an XY chart's X axis) | `value` |
| `plus`, `minus` | a number (a fixed amount), `{ "percent": n }` (n% of the point's magnitude, on the 0 to 100 scale: `10` is ten percent, `100` reaches zero) or `{ "column": "Name" }` (each row's amount from that column) | the side that is absent takes the other side's amount (a symmetric bar); a one-sided bar sets the other side to `0` explicitly. At least one of the two is required |
| `endCap` | `true`, `false` | `true` (a tick across each end) |
| `stroke` | a [ChartLineStroke](schema-reference.md#chartlinestroke), as on a reference line: `{ color, width, dash }`, every part optional, or `"none"` (no line). `color` is a color reference; `width` is in reference pixels (720 on the slide's short edge), at most 64; `dash` a preset dash | `color`: the chart designer's gray (the text color with `lumMod` 33508, `lumOff` 66492) on a light chart, the highlight's muted neutral on a dark one; with an authored `highlight`, the accent for a highlighted series and the muted color for the rest. `width`: 2 (1.5 pt on a 7.5 in short edge). `dash`: `solid` |

- **Where.** `column`, `bar`, `line`, `line-with-markers` and the XY types (`scatter`, `scatter-straight-lines`, `scatter-straight-lines-with-markers`, `bubble`). On any other type the sets are ignored (`chart-option-adapted` at `errorBars`); `axis: "x"` on a type without an X value axis is drawn along the value axis (`chart-option-adapted` at `errorBars.<n>.axis`). A series that does not exist is `chart-mapping-unknown-column`, one that is not plotted `chart-mapping-adapted`; a second set for the same series and axis is ignored (`chart-option-adapted`).
- **Amount columns** are not plotted: a column an amount names is left out of the default series, as the size column of a bubble chart is. A row whose series value or amount is empty draws no bar on that side.
- **Axes.** Core's composed axes (the value axis of a column, bar or line chart, both axes of an XY chart) hold every bar's ends, so no bar is cut at the plot's edge.
- **Lollipop.** A scatter of values against positions with `{ "axis": "x", "plus": 0, "minus": { "percent": 100 }, "endCap": false }`: each point's stick runs back to x = 0.
- **Dumbbell.** Two values per item joined by a stick: a `scatter` whose X column is the item's position (1, 2, 3, ...) and whose two series are the two values, with one set on the second series that reaches back to the first: `"mapping": { "x": "Position", "series": ["Before", "After"] }, "errorBars": [{ "series": "After", "plus": { "column": "Saved" }, "minus": 0, "endCap": false }]`, where `Saved` holds Before minus After (use `minus` with a column for the rows that rose). A `highlight` on one series colors its dots and the sticks. The limit: a scatter's X axis shows the positions, not the items' names, so name the items in the title, a caption or the legend order; a dumbbell on a category axis needs markers without a connecting line, which no 0.38 chart type has.
- **Preview.** Each side is a line with round ends from the point's value, in the entry's stroke (width in reference pixels, preset dash; `"none"` draws nothing), with a tick across its end as wide as the point's marker (6 pt on a column or bar). On a line or XY chart the bars sit under the markers; on a column or bar chart over the bars (PowerPoint draws error bars over the series fill).
- **PPTX.** A `c:errBars` in the series' `c:ser`, before its data. A column, bar or line series writes no `c:errDir` (one set, along the value axis); a scatter or bubble series writes `c:errDir` (`y` for `axis: "value"`, `x` for `axis: "x"`) and takes one set per axis. A fixed amount on both sides or one is `c:errValType fixedVal` with `c:errBarType both`, `plus` or `minus`; a percentage `percentage`; anything else (a column, two sides that differ) `cust` with each side's lengths in a `c:numLit`, the designer's form. The line is the stroke as a reference line writes it: `a:ln w` = width (reference pixels) x the slide's scale (short edge in pixels / 720) x 9525 EMU, `cap="rnd"`, its `a:prstDash`, round-joined (`"none"` is `a:ln` with `a:noFill`), in a theme color where the color is one (the designer gray as `tx1` with `lumMod`/`lumOff`). `c:noEndCap` is the inverse of `endCap`.
- **Import.** In `full` provenance mode the data record restores the sets as authored (while the part still has error bars). Without a record each `c:errBars` is read back: a fixed or percentage amount as written, custom lengths as a data column named after the series (`"<series> error"`, or `"<series> error plus"` and `"<series> error minus"` when the sides differ), `c:noEndCap`, and the line as `stroke` (its width back in reference pixels, its dash, an sRGB or accent color). Both sides are read: a one-sided bar comes back with its other side an explicit `0`. A standard error or deviation amount (`stdErr`, `stdDev`), which PowerPoint computes from the data, has no OPF form: it is reported and not imported. Another theme color is reported and dropped.

**`mapping.offset`** names a column that lifts a stacked chart's layers: `stacked-column`, `stacked-bar` and `stacked-area` stand every visible layer on it. It is not plotted as a series, has no fill, line, legend entry or data labels, is not highlighted and takes no palette color. A 100% stacked chart has no offset, and other types ignore it (`chart-mapping-adapted`); an unknown column is `chart-mapping-unknown-column`. A Gantt-like floating bar is `{ "type": "stacked-bar", "mapping": { "offset": "Start", "series": ["Weeks"] } }`; a stream is a stacked area whose offset centers it.

- **Preview.** The offset is not drawn; the stack starts at its value.
- **PPTX.** The offset is a real series of the stack, first in the part (`c:idx` and `c:order` 0, every other series one up), with `<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>`, no data labels (a deleted `c:dLbls` when the chart has labels) and its legend entry deleted (`c:legendEntry` with `c:delete`). Edit Data shows it as a column of the workbook. A single visible series has no legend by default, even with an offset.
- **Import.** The record restores the mapping; without one, the first series of a stacked group with no fill, no line and a deleted legend entry (or no legend) is read back as `mapping.offset`.
- **Not in this change.** The designer's thin white outline between stacked area layers: OPF has no option for a stacked area's layer outline, and the default is unchanged.

## Stock and sunburst charts: `stock`, `sunburst`, `mapping.levels`

0.38 adds the two remaining chart types PowerPoint draws natively from a table: candlesticks and rings.

```json
{ "chart": { "type": "stock",
  "data": { "columns": ["Week", "Open", "High", "Low", "Close"], "rows": [["W1", 41.2, 43.8, 40.6, 43.1], ["W2", 43.1, 44.0, 41.9, 42.4]] } } }
```

**`stock`** (open-high-low-close). The category column is the period; the next four columns, or the four `mapping.series` names, are open, high, low and close, in that order: `mapping.series` is positional, so its names are listed in open, high, low, close order whatever the columns are called. With three they are high, low and close (OPF 0.41): there is no body, and a short tick marks the close. Fewer than three is an error (`opf/chart-stock-series`); more are not plotted (`chart-series-dropped`).

- **Preview.** Each period is a wick from low to high (1 pt, the muted neutral) and a body from open to close, `positive` when close is at or above open and `negative` when it is below (the color scheme's named colors), on a category axis with the value axis of a line chart, whose automatic bounds hold every low and high. Bodies fill 1/1.7 of their slot (gap width 70). No legend by default; data labels and error bars are not drawn (`chart-option-adapted`); `bands` are ignored with a warning (`chart-bands-unsupported`) and `referenceLines` are an error (`chart-reference-unsupported-type`).
- **PPTX.** A `c:stockChart`: four `c:ser` with no line (`a:ln` `a:noFill`) and no markers, then the group's `c:dLbls`, `c:hiLowLines` (1 pt in the muted color) and `c:upDownBars` (`c:gapWidth` 70, `c:upBars` and `c:downBars` filled with no outline), then the two `c:axId`, in CT_StockChart order. A named color that points at a color-scheme slot is written as that slot (`a:schemeClr val="accent2"` for Studio's `positive`), so re-theming in PowerPoint recolors the candles; a hex color, and the default `positive` and `negative` (the engine's green and red), is an `a:srgbClr`.
- **Without an opening price** the `c:stockChart` has three `c:ser` and no `c:upDownBars`; the close is a dash marker in the color of the wicks.
- **Highlight.** None: PowerPoint has one color for every up bar and one for every down bar, so neither engine mutes a period, and core drops `highlight` with `chart-option-adapted` at `highlight`.
- **Import.** `c:stockChart` reads as `stock` with its period and four value columns, or three without an opening price, with or without the data record.

```json
{ "chart": { "type": "sunburst",
  "data": { "columns": ["Region", "Product", "Sales"], "rows": [["North", "Bikes", 40], ["North", "Helmets", 20], ["South", "Bikes", 30], ["West", null, 25]] } } }
```

**`sunburst`**. The category column is the innermost ring; each level column is the next ring out; the value column (the first plotted series) sizes the outermost segment of each row, and a segment's angle is the sum of the values inside it.

- **`mapping.levels`** names the level columns, inner to outer. By default they are the text columns that directly follow the category, never the last column. An unknown name is `chart-mapping-unknown-column` (an error); on any other chart type `mapping.levels` is ignored (`chart-mapping-adapted`). A level column is not a series, and a text column `mapping.levels` leaves out is not the value column either.
- **Rows.** An empty cell ends that row's path (the row's value goes to the last segment it names); a row with an empty category is not drawn; a value at or below zero takes no angle. The segments inside one parent run from the largest to the smallest, clockwise from twelve o'clock, as PowerPoint draws them; equal ones keep the data order.
- **Colors.** Top-level branch `i` takes palette color `i` (`chart.colors` too); each deeper ring mixes its branch's color toward the slide's surface (28% per ring, at most 70%). With a highlight, the named segments and their children take the accent and the rest the muted color.
- **Preview.** The hole is as deep as one ring (a third of the radius with two rings), segments are separated by 1 pt lines in the surface color, and each segment's name runs along the radius, broken between words, white or black by the segment's fill as PowerPoint picks it. A name longer than its ring or wider than its segment is left out; the text shrinks (never under the text floor) where that labels more segments. `dataLabels: "none"` removes the names; `dataLabels` `content` adds the value.
- **PPTX.** A chartex `cx:series layoutId="sunburst"`: the category range spans the ring columns, with one `cx:lvl` per ring, leaf first, and no point for an empty cell; the value column follows. Each segment is a `cx:dataPt` with its fill and the 1 pt separator in source row order. PowerPoint counts a parent before its children, shares a parent across consecutive siblings and counts repeated names in the outermost column separately. A subtotal reuses its parent. Cells below a gap in the hierarchy and values without a root are blank in the plotted workbook. The OPF data record retains the source cells. The labels the preview leaves out are hidden (`cx:dataLabelHidden`), because PowerPoint would break them inside a word. The fallback for apps without chartex is a picture of the preview.
- **Import.** `layoutId="sunburst"` reads as `sunburst`; each `cx:lvl` comes back as a column, named from the workbook heading over it.

## What each chart type supports (axis titles, legend, data labels)

`chartOptionSupport(target)` in `@openpresentation/opf/composition` returns this table; the validator, the preview, the exporter and the importer all follow it. An option a type cannot show is **adapted** (dropped, or reset to the default) and reported as a `chart-option-adapted` diagnostic by the validator (a warning), the renderer and the exporter (`onDiagnostic`). It is never silently lost and never fails the render.

| Type (catalog ids) | Axis titles | Legend | Data label content | Data label positions (default) |
| --- | --- | --- | --- | --- |
| clustered column, bar (`column`, `bar`) | category, value | yes | category, value | center, inside-end, inside-base, outside-end (outside-end) |
| stacked and 100% stacked column, bar | category, value | yes | category, value | center, inside-end, inside-base (center) |
| line, stacked line, with markers | category, value | yes | category, value | above, below, left, right, center (above) |
| area, stacked area, 100% stacked area | category, value | yes | category, value | none: the label sits in the area at each category |
| scatter | category (X), value (Y) | yes | category (X value), value (Y) | above, below, left, right, center (above) |
| bubble, scatter-straight-lines, scatter-straight-lines-with-markers | category (X), value (Y) | yes | category (the point's name, from the category column), value (Y) | above, below, left, right, center (above) |
| pie | none | yes | category, value, percent | center, inside-end, outside-end (outside-end) |
| doughnut | none | yes | category, value, percent | none: labels sit in the ring |
| radar, with markers, filled | none | yes | category, value | none |
| histogram, pareto | category, value | none | category, value | center, inside-end, inside-base, outside-end (outside-end) |
| waterfall | category, value | none | category, value | center, inside-end, inside-base, outside-end (outside-end) |
| funnel | category | none | category, value | none (center) |
| treemap | none | none | category, value | none (center) |
| sunburst | none | none | category, value | none (center; a segment's name is drawn when it fits the segment) |
| stock | category, value | yes (default none) | none: dropped with `chart-option-adapted` | none |
| box and whisker | category, value | yes | value (one series; the median, the whisker ends, the outliers and the quartiles, as far as they stand clear of each other) | left, right (right) |
| combo (`combo`) | category, value, secondary | yes | category, value | columns: center, inside-end, inside-base, outside-end (outside-end); lines: above, below, left, right, center (above) |
| world (region map) | none | none | category, value (on a [drawn map](#shaded-maps-world), at the region's label point where the text fits; `dataLabels.marks` chooses the regions) | none |

A chart type outside the catalog is never adapted.

## Combo charts

Status: FA-15 (format audit). A `combo` chart draws clustered columns and line series in one plot, for an amount beside a rate such as revenue and margin %:

```json
{
  "chart": {
    "type": "combo",
    "data": {
      "columns": ["Quarter", { "name": "Revenue", "format": "$#,##0.0" }, { "name": "Margin", "format": "0%" }],
      "rows": [["Q1", 12.4, 0.31], ["Q2", 18.1, 0.34], ["Q3", 21.7, 0.29], ["Q4", 26.3, 0.37]]
    },
    "axes": { "category": { "title": "Quarter" }, "value": { "title": "Revenue ($M)" }, "secondary": { "title": "Margin" } },
    "series": [{ "name": "Margin", "draw": "line", "axis": "secondary" }]
  }
}
```

| Field | Values | Absent means |
| --- | --- | --- |
| `series[].draw` | `column`, `line` | when no entry says `line`, the last plotted series that is not `column` is the line; when one does, the others are columns |
| `series[].axis` | `value`, `secondary` | the value axis (left) |
| `axes.secondary` | `{ title?, min?, max? }` | no title, and ends chosen from the data |

`series` holds one entry for each series that needs one, by the name of its data column; the order of the entries means nothing. Every chart type takes the list, but only a combo chart uses `draw` and `axis`.

- **The plan.** Every plotted series (the `mapping.series` or the positional rule) is drawn as clustered columns, except the ones `draw: "line"` marks, which are lines with markers. At least one series stays columns, so a `series` that draws every series as a line draws the first as columns. A one-series combo chart is drawn as columns. Core's `resolveChartData` returns the plan as `combo` (`{ role: "bar" | "line", axis: "primary" | "secondary" }` per series) and orders the series columns first, then the primary-axis lines, then the secondary-axis lines, so the preview, the PPTX series order and the legend agree.
- **The secondary axis.** `axis: "secondary"` puts a line series on a value axis at the right (at the left right to left). It has its own automatic scale and its tick labels use the number format of its first series' column (`DataColumn.format`, for example `0%`); the primary axis uses the first column series' format. Gridlines follow the primary axis. `axes.secondary.title` titles it, rotated like the primary value title.
- **Labels.** One `dataLabels` applies to both parts: column labels sit outside the end and line labels above the points by default; `center` applies to both; a position only one part takes (`inside-end`, `inside-base`, `outside-end` for columns; `above`, `below`, `left`, `right` for lines) applies to that part and the other keeps its default, with a `chart-option-adapted` note. `resolveChartOptions` returns the column position as `dataLabels.position` and the line position as `dataLabels.linePosition`.
- **Legend.** As for other multi-series charts (right by default, or `legend`); a column series has a square key and a line series a line with a marker.
- **Validation.** A `series` name that is not a column of the data is a `chart-mapping-unknown-column` error, on every chart type. An entry whose column is not plotted, a second entry for one column, a column series on the secondary axis, a list that draws every series as a line and a one-series combo chart are `chart-mapping-adapted` warnings. `draw`, `axis` and `axes.secondary` on any other chart type, and `axes.secondary` on a combo chart with nothing on that axis, are `chart-option-adapted` warnings.
- **PPTX.** One `c:plotArea` holds a clustered column `c:barChart` (primary axes) and a `c:lineChart` with markers. Secondary-axis lines form a second `c:lineChart` on a second `c:valAx` (`axPos r`, `crosses max`) and a deleted second `c:catAx`; the embedded workbook holds every series. Import reads such a plot area (one clustered column group, one or two line groups) back as `combo` with `series` (when the lines are not the default, or one is on the secondary axis), the secondary title and the label position.
- **Editor.** The chart type picker offers `combo` for data with two or more series, the chart options panel sets which series are lines and which lines use the secondary axis, and switching to another type removes these settings.

## How the engines draw and write them

The preview (opf-render) and the PPTX export (opf-pptx) both read `resolveChartOptions(chart, chartOptionTarget(chart.type))`, so they agree on which options apply and with which content and position. The highlight adds `resolveChartOptions(...).highlight` (the names that survive the type's support table), `chartHighlightMarks(highlight, resolvedData)` (which series and which rows are named) and `chartHighlightColors` (the two colors).

- **Preview.** A legend, and the axis titles, are carved from the chart box before the plot is laid out: the legend at its edge, then the titles next to the axes. Only a chart that uses a field changes; a chart without them draws the same SVG as before. A vertical axis title is rotated 270 degrees, as PowerPoint draws it.
- **PPTX, classic charts** (column, bar, line, area, pie, doughnut, scatter, radar): `c:catAx/c:title` and `c:valAx/c:title` (rich text, `c:overlay val="0"`), `c:legend/c:legendPos` (`t`, `b`, `l`, `r`; no `c:legend` for `none`) and a `c:dLbls` per series with `c:dLblPos`, `c:showVal`, `c:showCatName`, `c:showPercent` and an explicit `c:separator`, number format `General` (RR-54: the series column format, as `toExcelNumberFormat` writes it, when its `DataColumn` has one; see [chart-table-data.md](chart-table-data.md)).
- **PPTX, chartex** (histogram, pareto, waterfall, funnel, treemap, sunburst, box and whisker): `cx:axis/cx:title`, `cx:legend pos`, and `cx:dataLabels pos` with `cx:visibility` and `cx:separator`. Their fallback for apps without chartex support is a picture of the preview, which draws the options as the preview does; when that picture cannot be drawn, the classic fallback chart carries the same classic options.
- **Box-and-whisker labels (OPF 0.39).** `chartBoxLabels` (layer `boxLabels`) chooses the labels for both engines: the median, then the whisker ends, the outliers and the quartiles, each only where it stands clear of those chosen before it. The mean keeps its cross without a number. PowerPoint labels every value, so the export hides the others with `cx:dataLabelHidden`. A chart with several series has no room beside its boxes: it draws no labels, with a `chart-option-adapted` warning.
- **Plot area.** Every classic chart with axes, and a radar chart, is exported with the preview's plot as an inner manual layout (scatter, bubble, stock and radar since OPF 0.39). A chartex chart cannot carry one, so PowerPoint places the plot of a Pareto chart itself, a few pixels off the preview's.
- **Highlight (FA-14), preview.** A highlighted mark is filled with the accent color, every other mark with the muted color; series keep their order (the highlighted one is not moved on top), as PowerPoint draws them. A chart without a highlight never calls the highlight code.
- **Highlight (FA-14), PPTX.** Series colors go into `c:ser/c:spPr` (and `c:marker/c:spPr` on line, scatter and radar series); a per-point color is a `c:dPt` with `c:idx`: `c:dPt/c:spPr` on a column or bar, a circular `c:dPt/c:marker` on a line, the slice fill on a pie or doughnut. The accent is `a:schemeClr val="accent1"` when the deck theme holds the primary exactly (so re-theming in PowerPoint recolors it) and an `a:srgbClr` literal when the contrast adjustment moved it; the muted color is always an `a:srgbClr` literal, because a mix of two theme colors is not one scheme color with `lumMod`/`lumOff`. Data labels inside a mark are written per point where the mark colors differ. Chartex constructs are unchanged.
- **Import.** `fromPptx` reads the same parts back into `axes`, `legend` and `dataLabels`. A legend equal to the default for that chart (right for multi-series, pie and doughnut; none otherwise) is not recorded, so decks that never set the field import unchanged. Anything the three fields cannot express (per-series label overrides, number formats, rich-text titles, manual layouts) is reported with a diagnostic and not invented. The highlight is not inferred from the colors (a native chart's fills do not say which names were highlighted, and a hand-colored chart must not turn into a highlight): in `full` provenance mode the exporter records the authored `highlight` in the chart's `OPF_DATA_V1` data record, and `fromPptx` restores it while the chart's cached data is unchanged, or while only numbers changed (see [chart and table data](chart-table-data.md)). With `provenance: false` or `'references-only'`, or after another edit of the data in PowerPoint (`chart-data-provenance-changed`), the chart imports without a highlight and keeps the colors it shows.

## Text alternative

`Chart.alt` (FA-09) is a string: what the chart shows, in a sentence or two (the point and the key numbers), not "a chart". Unlike the three options above it changes no geometry.

- **Preview.** The chart's SVG group carries `role="img"` and `aria-label`; the role makes the drawn marks inside presentational, so the label is the chart's one announcement. The text beside the chart stays reachable: the slide is a labeled group, not an image (see [Accessibility of the preview](content-payloads.md#accessibility-of-the-preview)).
- **PPTX.** The value is the chart frame's `p:nvGraphicFramePr/p:cNvPr/@descr`, the same attribute pictures use, on classic charts and on chartex (Office 2016) frames. `fromPptx` reads it back into `alt`. Without `alt` (RR-105) the frame carries a generated description, the chart type with its series and categories in plain English ("Column chart: Sales and Cost by Quarter, 3 categories"), so PowerPoint does not report missing alternative text; import leaves a description in the generated form out of the document (also a stale one: PowerPoint keeps the description when a series or a column is renamed), and reads any other text as `alt`. A table without `alt` is described by its column names and row count the same way.
- **Empty string.** `""` marks the chart decorative, like an empty `Asset.alt`: the preview writes no label and hides the group (`aria-hidden`), and the PPTX frame carries PowerPoint's own "Mark as decorative" marker (the `adec:decorative` extension of `p:cNvPr`), not `descr=""`, which PowerPoint writes for any shape without alt text. Import reads the marker back as `alt: ""`. A chart nearly always carries a message, so `opf/chart-text-alternative` reports it as info.
- **Validate.** `opf/chart-text-alternative` passes a chart with a non-blank `alt`. Without `alt` it still passes when text, a table or a subtitle sits beside the chart; otherwise it reports the chart and offers a quick fix that focuses the `alt` field. `opf/poor-alt-text` flags a bare "chart", a URL, a leading "chart of" and alt text over 250 characters.

## Defaults and geometry

A chart that sets none of the four fields draws its type's defaults, including the [chart layer](#chart-layer-small-charts-and-the-header-row) of column, bar, line, area and combo charts. A chart with options reserves space for its legend and titles, so its geometry differs from a chart without them. The implementations require coordinated Core, renderer, PPTX and editor versions; use the [compatibility matrix](compatibility-matrix.md).

## Not in this change

Per-series label content or positions (their look is [`series[].dataLabels`](#the-look-of-axes-and-single-series); column number formats are RR-54, [chart-table-data.md](chart-table-data.md)), a rotated or rich-text axis title, a chart title, a legend that overlays the plot, manual plot-area layout, secondary axes outside combo charts, and trendlines. Charts from external spreadsheets stay descoped (the `ChartDataSource` form was removed from the schema).

A doughnut hole takes the surface color in both engines even when the chart has an explicit legend position or data labels (LH-182). Core retains the current circular plot after legend space is reserved; the preview fills the hole, and PPTX pins that plot with a surface-colored ellipse under the chart. This surface-only mark is consumed on import without discarding authored legend or label options.

## Data-dependent chart drawings

The preview and PPTX share the draw plan below. These are representation adaptations, with native editing and layout fidelity qualified separately. The source chart stays unchanged. A public type-adaptation warning is not emitted for every family; the diagnostic column states the actual validation behavior.

| Source and data | Shared drawing | Data treatment | Validation diagnostic |
| --- | --- | --- | --- |
| World map whose labels are mostly non-places, such as Q1–Q4 | Clustered columns (`map-as-columns`) | Every numeric series and data order retained | No dedicated adaptation warning |
| World map whose labels are mostly US states, or mostly countries | The map itself, shaded by value ([shaded maps](#shaded-maps-world)) | First numeric series; a row that is not on the map is not drawn | `opf/chart-map-unknown-place` per row that is not on the map |
| World map whose labels are places of no bundled map, such as Canadian provinces | One tile per row, in data order | First numeric series | `opf/chart-highlight-adapted` when it has a `highlight` |
| Pareto with at least two numeric series | Clustered columns (`pareto-as-columns`), without a cumulative curve | Every series and category retained in data order | `opf/chart-mapping-adapted` |
| Box-and-whisker with one value per unique category | One distribution per series (`box-per-series`) | All numeric observations retained; categories become a shared group named after the category column | No dedicated adaptation warning |
| Pie or doughnut with at least two numeric series | One concentric doughnut ring per series (`nested-rings`), first series innermost | Every series/category/value retained | No dedicated adaptation warning |
| Scatter with a nonnumeric X column | Numeric series against category positions 1, 2, … (`scatter-by-position`) | Numeric series retained; the unusable X column is omitted from the drawing | `opf/chart-series-dropped` names the omitted X column |

Other one-series constructs can leave additional series out and report `opf/chart-series-dropped`; this differs from an all-series-preserving adaptation. A multi-series pie becoming nested rings is not a claim that its second series was lost.

## Shaded maps (`world`)

Since 0.38 a `world` chart draws a real map when its row labels name the regions of one of the two bundled maps:

```json
{ "type": "chart", "chart": { "type": "world", "highlight": { "categories": ["Texas"] },
  "data": { "columns": ["State", "Sales"], "rows": [["Texas", 310], ["California", 280], ["NY", 190]] } } }
```

| Map | A row label matches | Projection |
| --- | --- | --- |
| US states (50 states, the District of Columbia) | the state's English name in any case, or its upper-case postal code (`TX`) | Albers USA, with Alaska and Hawaii as insets |
| Countries (176 of them, without Antarctica) | the country's name in the deck language or one of 21 common languages (CLDR), its upper-case ISO 3166 two-letter code (`DE`), or a common short name (`USA`, `UK`, `Russia`) | Equal Earth |

Core's `chartMapMatch(labels, language)` (on `@openpresentation/opf` and `/composition`) makes the choice and both engines follow it: a map is drawn when at least half of the labels with text are regions of that map, the US map when more labels are states than countries (so `Georgia` beside `Texas` is the state), and the countries win a tie. `chartMapPlan(labels, language)` and `chartMapRegionPath(region, scale, dx, dy)` on `/composition` add the outlines for a host that draws the map itself.

**What is drawn.** Every region of the map. A region with a value is shaded from a 15% tint to the full color of the first series by its value, between the lowest and the highest value in the data, and a five-step scale with those two numbers sits under the map. A region without a row takes a quiet neutral. With an authored `highlight`, the named regions take the highlight color, `highlight.related` regions the related color, and every other region with a value the muted neutral; the scale is left out, because the color no longer encodes the value. `dataLabels` write the category, the value or both at each region's label point where the text fits inside the plot, and `dataLabels.marks` chooses the regions. A map plots one series: the first.

**A row that is not on the map** (a misspelled name, a city, a territory the outline data leaves out) is not drawn and is the warning `opf/chart-map-unknown-place` at its label. A `world` chart with places of no bundled map (Canadian provinces, Australian states) keeps the tiles of earlier releases, in data order; those tiles take no `highlight` or `dataLabels`.

**PowerPoint.** By default the map is one group of native freeform shapes named `OPF map chart N`: each region and each label can be selected, recolored and moved, and it opens the same offline and in every app. It is not a chart object, so PowerPoint's chart tools and data sheet do not apply; the data lives in the OPF source, and the group's tag carries the authored chart, so an unchanged file imports as the same `world` chart. An edited or untagged group imports as its shapes. Colors are written as literal RGB values of the deck's scheme at export. `toPptx(deck, { chartex: "native" })` writes PowerPoint's own map chart instead (it needs PowerPoint's online map service, see the opf-pptx README), and `"fallback"` the clustered column chart.

**Outline data.** The outlines are built from [us-atlas](https://github.com/topojson/us-atlas) 3.0.1 (US Census Bureau cartographic boundaries, 1:10,000,000) and [world-atlas](https://github.com/topojson/world-atlas) 2.0.2 (Natural Earth, 1:110,000,000), both public-domain data in ISC-licensed packages, by `scripts/build-map-geometry.mjs`; they add about 27 KB (gzip) to `/composition` and the renderers. Borders follow Natural Earth's de facto boundaries and are no statement by OPF.

## Multi-series Pareto adaptation

A Pareto chart sorts one numeric series and draws its cumulative share. When the source has two or more numeric series, OPF preserves every series and category in data order as clustered columns in both the preview and PPTX. Validation reports `opf/chart-mapping-adapted` at the chart's `type`. It does not claim that these clustered columns are a Pareto chart, and does not discard a baseline series to produce a cumulative curve. Use one numeric series for the Pareto representation.

### Validation and conversion reports

`opf validate` and `validate` perform semantic chart checks. Drawing conversions through `opf convert` or the Node `convert` API also retain the selected `opf/chart-mapping-adapted` and `opf/chart-series-dropped` warnings for SVG, PNG, PDF and full-slide image-mode PPTX. Warnings follow the actual drawn slide selection, appear once per affected chart, and leave output bytes unchanged. Native PPTX retains its existing `pptx/chart-data-adapted` exporter notices for representation changes or omitted series, without a duplicate core advisory. Converting between deck text formats keeps its format/reference-only reporting contract. Direct renderer/exporter callbacks are separate from the Node conversion report; use semantic validation when reviewing the source data.

The PPTX exporter also owns its adaptation notices with `charts: "picture"`; core forwarding applies to full-slide image-mode PPTX (`as: "images"`), avoiding duplicate warnings in both routes.
