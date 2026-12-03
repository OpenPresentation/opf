# Report 1: recommendations

How the list is ordered (inferred):

- **Reach**: slides of the 198 that need the change (gap `need` lists in `gaps.json`) and decks among 17.
- **Value**: a proxy for "slides moving up a grade, weighted by how far". Grades are ranked not possible 0, close-drawn 1, close-visible 2, close-minor 3, exact 4. For each slide, value = (4 - rank) x (gaps on the slide that the change closes / all gaps on the slide). Summed over slides (`_rec_value.json`). "Full" = slides whose every listed gap the change closes (they would reach exact if the change is done well). The proxy is coarse: it treats all gaps on a slide as equal.
- **Cost** per engine: small / medium / large with the reason. Renderer = SVG/PNG/PDF; PPTX = export (is there a native DrawingML equivalent?); editor = headless editor and playground (inferred from `packages/editor/README.md`, not exercised).
- Pre-v1: breaking changes ship without migration tooling or aliases; a rename is listed when it makes the format better.
- Snippets are YAML in OPF's vocabulary; new keys are marked `# new`. They are proposals, not validated.

Three lists: **format** (F gaps), **layouts and records** (LH: things that are arrangements or catalog records, not keys), **engine fidelity** (R and X gaps). Last: what the dataset adds to **decisions that exclude** a feature today.

---

## A. Format (F gaps), most valuable first

### F1. A surface on any block, group or layout region (one mechanism for cards, panels and tones)

- **Closes** G01 (per-card fill/stroke/radius, one card per group, emphasis color), G02 (region and title-column panels), G03 (text colors follow the surface); removes the cause of G04 (contrast checks blind to back-layer panels).
- **Need**: 73 of 198 slides, 17 of 17 decks. Value 49.8 (largest). Full: 4. Recreated slides that showed it: 27 (G01) + 8 (G02) + 6 (G03).
- **What**: `surface` on `ContentPayload` (leaf or group) and on layout `Region`: the shape-block vocabulary drawn behind the block or group (`shape`, `adjust`, `fill`, `stroke`, `opacity`, `shadow`), plus `padding` and `variant` (a scheme slot, so text colors and the contrast check follow the surface as they already do for a slide variant and for the emphasis surface). A string form names a preset surface: `card` (today's contentBox card), `emphasis` (today's emphasis surface), `none`.
- **Renames (breaking, recommended)**: `emphasis: true` becomes `surface: emphasis`; `design.contentBox: true` becomes `design.surface: card` (the deck default for body blocks). One idea, one name: today the same thing (a card) is spread over `contentBox`, `emphasis`, the automatic featured card, and back-layer overlays at hand-set fractions.

```yaml
blocks:
  - surface: { fill: "#F4EDE2", stroke: { color: dark1, width: 1 }, shape: rect, padding: 24 }  # new
    blocks: [ { text: "Strengths" }, { items: ["...", "..."] } ]
  - surface: { variant: accent2, shape: roundRect, adjust: { adj: 0.06 } }   # new: text turns light on the accent
    metric: { value: "$6.8M", label: "ARR by year 3" }
  - surface: emphasis                                                          # was emphasis: true
```

- **Cost**: renderer medium (composition already reserves a card inset for contentBox and resolves text colors on the emphasis surface; generalize both to any block and region); PPTX small (a native `p:sp` behind the group, as contentBox cards and overlays are written today); editor medium (a surface control on a block, group and region; the dimension switch already exists for backgrounds).
- **Open item**: none (opf#1281 six-column grid is nearest; LH-131 automatic featured card). Program: FR (keys), FA (the renames), LH (records such as a bento layout that use it).
- **Why general**: one key replaces five workarounds the teams used (overlay `at` a group, overlay at slide fractions, slide colorScheme copies to change `surface`, the single emphasis card, `variant` per slide). It also fixes G04 by construction: the engine knows the surface, so it checks contrast against it.

### F4. Marker and icon-chip style; icons on shapes and overlays

- **Closes** G12 (number/letter badges), G13 (icon chip size, shape, color), G15 (icons on shapes/overlays).
- **Need**: 49 slides, 15 decks. Value 46.1. Full: 10 (most "full" of any change).
- **What**: one `Marker` definition, reused: `{ shape: ShapePreset | none, fill: ColorRef, color: ColorRef, size }` (size in reference px, as `widthPx`). Used as `chip` beside `icon` (list items, metric, group) and as `marker` on `numbering` (badge behind the digit). A list or arrangement takes a default; an entry may override it (`items[].chip`), which is how per-item colors are said. Add `icon` to `OverlayShape` and shape blocks (drawn centered in the text rectangle, or before the text).

```yaml
items:
  - { text: "Track usage", icon: "lucide:activity", chip: { shape: roundRect, fill: accent3, color: light1, size: 72 } }  # new chip
numbering: { style: arabic, marker: { shape: rect, fill: accent1, color: light1 } }        # new marker
shapes:
  - { shape: ellipse, x: 0.42, y: 0.4, width: 0.08, height: 0.142, icon: "lucide:clock" }   # new: icon on an overlay
```

- **Cost**: renderer medium (chip drawing exists; sizes and presets are new; icon drop rules must respect a set size); PPTX small (chips are already `ellipse` + glyph `a:custGeom`; another preset is the same code); editor small (chip picker beside the icon picker).
- **Not breaking.** Open item: none (opf#1307 is plumbing; opf#1286 contents record is nearby). Program: FR.

### F2. Horizontal text alignment on blocks, shape blocks and overlays

- **Closes** G10. Measured: overlay and shape-block text is drawn with `text-anchor="middle"` and written `algn="ctr"` (probe `probe/r1/r1.opf.json` slide `align`); no key changes it.
- **Need**: 30 slides, 13 decks. Value 24.8.
- **What**: `align: start | center | end` (the values `TableCellStyle.align` and `Caption.align` already use) on `ContentPayload` (text, list, metric, quote, shape blocks) and `OverlayShape`. Default unchanged (shapes centered, body start). Per-paragraph alignment is not needed by the dataset except one calendar cell (D08 s-08).

```yaml
shapes:
  - { shape: rect, x: 0.55, y: 0.30, width: 0.40, height: 0.08, style: none, align: start, text: "Rooftop solar" }  # new align
blocks:
  - { metric: { value: "42%", label: "Gross margin" }, align: start }                                            # new align
```

- **Cost**: renderer small (line placement already supports start for body text); PPTX small (`a:pPr algn="l|ctr|r"`, already written for titles: measured `algn="l"`); editor small (alignment buttons).
- **Not breaking.** Open item: none (per-block alignment is listed as deferred in `docs/content-item-design-overrides.md`). Program: FR.

### F9. Chart labels, chart title, axes and series options

- **Closes** G26 (data labels), G27 (chart title), G28 (axis and series options).
- **Need**: 26 slides, 14 decks. Value 18.9. Full: 4.
- **What** (each a native chart element; DrawingML names in brackets):
  - `title` (`c:title`): a chart heading above the plot instead of the engine's caption under it.
  - `axes.value` / `axes.category`: `{ min, max, labels: bool, line: bool, gridlines: major | minor | none, labelSize }` (`c:scaling/c:min|c:max`, `c:delete`, `c:majorGridlines`, `c:minorGridlines`, `c:txPr`).
  - `smooth` (`c:smooth`), `markers: { size }` (`c:marker/c:size`), `holeSize` (`c:holeSize`), `firstSliceAngle` (`c:firstSliceAng`), `explode: [category]` (`c:explosion`), `gapWidth` (`c:gapWidth`).
  - `dataLabels`: allow `outside-end` on doughnut; `content: [category, value]` with `separator: "\n"` and `sizes: [small, large]` for the two-level label.

```yaml
chart:
  type: doughnut
  title: "Donor support"                                   # new
  holeSize: 0.6                                            # new
  dataLabels: { content: [category, percent], separator: "\n", position: outside-end }  # outside-end on doughnut: new
  axes: { value: { min: 50, max: 100, labels: false, gridlines: minor } }               # new (for bar/line)
```

- **Cost**: renderer medium (several options, each local); PPTX small for all but one: PowerPoint has no outside position for doughnut labels (inferred from DrawingML `c:dLblPos` values allowed per chart type), so those labels need manual layout (`c:dLbl/c:layout/c:manualLayout`) or leader-less text: medium; editor small (`setChartOptions` already edits labels, legend, colors).
- **Not breaking.** Open item: partial (opf#1277 composed plot area and axis scaling in the export; opf#1295 overlay labels into native labels). Program: FR.

### F7. Metric value color and label position; a progress ring

- **Closes** G05 (metric styling), G31 (full-circle ring with a center value; doughnut center label).
- **Need**: 27 slides, 15 decks. Value 18.3.
- **What**: `metric.color` (ColorRef of the value; default stays the primary), `metric.labelPosition: below | above` (label as the tile's eyebrow), `metric.divider: true` (rule between value and label). `metric.gauge.shape: arc | ring` with `thickness` (fraction of the radius) and `track` (ColorRef): a ring draws a full circle with the value in its middle. Alignment comes from F2; a tile's fill from F1.

```yaml
metric:
  value: 0.84
  format: "0%"
  label: "Program funding"
  color: dark1                     # new
  labelPosition: above             # new
  gauge: { min: 0, max: 1, shape: ring, thickness: 0.18, track: light2 }   # new shape, thickness, track
```

- **Cost**: renderer small (color, label order) and medium (ring layout and center text fit); PPTX small (the half gauge is already two native `blockArc` shapes, measured; a ring is the same preset with other adjust values; the value is a text box); editor small.
- **Not breaking.** Open item: none (FR-07 shipped the half gauge). Program: FR.

### F3. Display heading size

- **Closes** G06. Measured (probe `r1b`, `r1d`): a title run `fontSize` is honored while the title fits the heading box: one line reaches 110 pt (146.67 px, `sz="11000"` in the PPTX); a two-line title at 72 or 90 pt is drawn at 76 px, three lines at 50 px, four lines at 37 px; on a cover beside a picture 72 pt becomes 76 px on one line. The schema says the heading "keeps its size and fitting rules", so this is the documented behavior, not a renderer bug. Teams who said "ignored" and "capped at the fitted size" were both partly right.
- **Need**: 25 slides, 17 decks. Value 17.4. Full: 3.
- **What**: `design.titleSize: auto | display | <points>` (slide, deck and theme `design`): `display` uses a display role size (about 2x the title role); a number sets it. The heading box grows to hold the requested size on as many lines as the words take; the body composes in the rest; the fit shrinks only when the slide cannot hold it and reports `opf/text-shrunk` (LH-190). Equivalent run-level rule: an explicit run `fontSize` on a title is honored the same way. A theme-level type scale is the long-term home (opf#1422).

```yaml
design: { titleSize: display }                 # new: deck-wide display titles on covers via the cover layout
slides:
  - layout: cover
    title: "Clinical\nResults"
    design: { titleSize: 96 }                  # new: 96 pt on two lines
```

- **Cost**: renderer medium (heading box sizing in composition, interplay with covers and `titlePosition: start`); PPTX small (sizes already written as authored); editor small.
- **Behavior change** of `Slide.title` (description and engine), not a rename. Open item: partial (LH-188 one-message slides grow, opf#1301 display-size caps, opf#1422 theme type). Program: FR + LH.

### F10. Pictures on the overlay layer; per-side inset for edge bands

- **Closes** G17 (free pictures: overlap a card, break out of a panel, corner stickers), G18 (edge band insets).
- **Need**: 27 slides, 13 decks. Value 16.6.
- **What**: `image` on `OverlayShape` (an `ImagePayload`, with the image options `fit`, `focus`, `recolor`, `opacity` and the overlay's `shape` as mask), placed like any overlay (`x/y/width/height` or `at`), front or back layer. `ImagePlacement.inset` becomes a number (px) or `{ top, bottom, start, end }` (today a boolean that insets every side).

```yaml
shapes:
  - { image: { src: "asset:mascot", alt: "Mascot" }, x: 0.78, y: 0.62, width: 0.2, height: 0.36, layer: front, fit: contain }  # new
blocks:
  - { image: { src: "asset:photo", alt: "Office" }, placement: { edge: start, size: 0.37, inset: { top: 40, bottom: 40 } }, shape: roundRect }  # inset object: new
```

- **Free placement versus arrangements**: recommend free placement for pictures only on the overlay layer, as decoration and illustration (what the dataset needs: 17 of the 18 G17 slides place an illustration, a render, a cutout or a decorative ribbon; only D02 s-01 places a content photo). Content pictures stay composed. Diagrams that look "freely placed" (hub and spoke, rings) should be arrangements (L1), not free placement: they keep text in the flow, reflow and stay editable as one object.
- **Cost**: renderer medium (overlay layer draws pictures with the image block's crop and mask code); PPTX small (a native `p:pic` with `a:prstGeom`, as image blocks are written today); editor medium (insert a picture "on the slide", drag, crop).
- **Breaking**: `inset` boolean to number/object (acceptable). Open item: none ("free position, size, rotation and layering of pictures" has no item). Program: FR.

### F8. Chart color control: per point, highlight color, contrast opt-out

- **Closes** G23 (per-point colors in one series, highlight color) and the format half of G24 (no opt-out from the 3:1 rule).
- **Need**: 20 slides, 12 decks. Value 12.3. Teams used a stacked-series workaround on 7 slides to get one color per bar; it is still a native chart, but its data is reshaped for looks.
- **What**: `colorBy: series | category` (category = one color per bar or point, as pie already does); `highlight.color` and `highlight.mutedColor`; `colorContrast: adjust | keep` (default `adjust`, `keep` draws the author's colors and keeps the warning). Measured today: `opf/chart-colors-adjusted` darkens `#D9EF00` to `#8F9D00` and `#F5C518` to `#907200` on a white slide, in the preview and the PPTX alike.

```yaml
chart:
  type: column
  colorBy: category                         # new (c:varyColors + c:dPt)
  colors: [accent1, accent1, accent1, accent2]
  highlight: { categories: ["2026"], color: accent2, mutedColor: "#B5A06A" }   # new color keys
  colorContrast: keep                       # new
```

- **Cost**: renderer small; PPTX small (`c:varyColors`, per-point `c:dPt` fills are native and already written for highlight); editor small (`setChartOptions` edits colors and highlight).
- **Not breaking.** Open item: none. Program: FR (and the engine half is E1).

### F6. Rules under the heading and between blocks

- **Closes** G11. **Need**: 25 slides, 11 decks. Value 12.3. D07 has a short rule under the title on every slide; the catalog cover draws a rule above the title that four other decks do not want.
- **What**: `HeadingRegion.rule: above | below | none` (today a boolean meaning above), the same as `design.titleRule` on a slide or deck; `rule: above | below` on a block (a hairline divider in the gap before or after it; between list rows `listStyle: rows` already does this).

```yaml
design: { titleRule: below }               # new (layout HeadingRegion.rule: below)
blocks:
  - { text: "Submarket trends ..." }
  - { text: "Demand drivers ...", rule: above }   # new
```

- **Cost**: renderer small; PPTX small (a native line shape); editor small. **Breaking**: `rule` boolean to enum (acceptable). Open item: none. Program: FR + LH (cover records without a rule).

### F5. Typography keys: weight, tracking, caps, line spacing, eyebrow style

- **Closes** G08. **Need**: 22 slides, 11 decks. Value 12.5.
- **What**: on `TextRun` and as block defaults: `weight: 300 | 400 | 500 | 600 | 700 | 800 | 900`, `tracking` (em), `caps: all | small`; on text blocks and overlays: `lineSpacing` (multiple). Eyebrow style: `design.tag: { weight, color, tracking, caps, size }` (today fixed: bold, primary, +0.08 em, 22 px). A theme-level type scale (opf#1422) is where a deck sets these once.

```yaml
tag: [{ text: "Executive summary", weight: 400, color: textSecondary, tracking: 0, caps: all }]   # new weight/tracking/caps
blocks:
  - { text: "Run-in body copy ...", lineSpacing: 1.3 }                                            # new
```

- **Cost**: renderer medium (weights need the font faces: the bundled packs often carry 400 and 700 only, e.g. EB Garamond in D07); PPTX: tracking (`a:rPr spc`), caps (`a:rPr cap`) and line spacing (`a:lnSpc`) are native and small; a weight other than bold has no DrawingML attribute and must be written as a face name ("Inter Light"), medium; editor small.
- **Not breaking.** Open item: partial (LH-189 automatic tracking only; opf#1422 theme type; opf#1283). Program: FR + theme records.

### F13. Table layout and a table-level style

- **Closes** G41. **Need**: 8 slides, 7 decks. Value 7.7. Full: 2. Line counts show the cost of today's per-cell styling: 204 lines for 20 cells (D12 s-11), 459 lines (D17 s-11).
- **What**: `Table.style: { header: TableCellStyle, body: TableCellStyle, banded: bool }`; `columns[].width` (share); `rowHeight` or `fill: true` (rows stretch to the region); `cellSpacing` (px).

```yaml
table:
  style: { header: { fill: accent1, color: light1, bold: true }, body: { fill: light1, align: center }, banded: true }  # new
  columns: [ { text: "Feature", width: 0.3 }, "Ours", "Standard", "Advantage" ]                                       # width: new
  fill: true                                                                                                           # new
```

- **Cost**: renderer medium; PPTX small (`a:gridCol w`, `a:tr h` are native; a table style could become a real `a:tblStyle`, opf#1294); editor small (`setTableStyle` exists). Not breaking. Program: FR.

### F11. Composition: cross-axis alignment, spans, stagger, shape size

- **Closes** G43, G44. **Need**: 21 slides, 12 decks. Value 9.4.
- **What**: `composition.align: stretch | start | center | end` (cards as tall as their content, centered in the row); grid `span: { columns, rows }` on a block (bento tiles); `composition.stagger` (offset alternate cells, D12 s-10, D06 s-11); a size hint for a shape block in a flow (`size` as a share of the cell, D12 s-06 hub, D16 s-05 proportional circles).

```yaml
composition: { mode: grid, columns: 3, align: center }   # align: new
blocks:
  - { span: { columns: 2 }, metric: { value: "12,500+", label: "People reached" } }   # new
```

- **Cost**: renderer large (spans and cross-axis sizing change the composition solver and its fit loop); PPTX none (geometry only); editor medium. Not breaking. Open item: partial (opf#1281 six-column grid, decision parked; opf#1402, opf#1412). Program: FR + LH.

### F14. Corner anchors and an outset for overlays

- **Closes** G14. **Need**: 13 slides, 8 decks. Value 6.7.
- **What**: `OverlayAnchor.edge` adds `top-start | top-end | bottom-start | bottom-end`; `at.outset` (px) grows the anchor box around the block so an overlay card has padding around the block's text.

```yaml
shapes:
  - { shape: ellipse, at: { block: card2, edge: top-start, offset: -20, widthPx: 40, heightPx: 40 }, text: "2" }   # new corner
  - { shape: roundRect, layer: back, at: { block: findings, edge: center, width: 1, height: 1, outset: 24 } }      # new outset
```

- **Cost**: small in all three (anchor math only; PPTX writes positioned shapes). Not breaking. Program: FR. (F1 removes most of the need for the outset.)

### F16. Quote frame and quote marks

- **Closes** G51. **Need**: 5 slides, 5 decks. Value 5.0.
- **What**: `quote.frame: ShapePreset` (`wedgeRectCallout`), `quote.marks: hanging | none`, alignment from F2.

```yaml
quote: { text: "What did you learn today?", frame: wedgeRectCallout, marks: hanging }   # new frame, marks
align: center
```

- **Cost**: small (renderer, PPTX native preset, editor). Program: FR + LH (a speech-bubble quote record).

### F15. Radial and path gradients on backgrounds

- **Closes** G22. **Need**: 5 slides, 2 decks. Value 3.2. The back-layer overlay workaround is exact and native (measured in the capability probe); the format change is about one vocabulary.
- **What**: `GradientBackground.gradient.type: linear | radial | rectangle | shape` (the shape fill's `Gradient` already has them). This is opf#1275 (one fill vocabulary), parked by the owner; the dataset gives it 5 slides.
- **Cost**: small (renderer; PPTX `a:gradFill a:path`; editor). Program: FA.

### F17. Title-less slides

- **Closes** G49 (4 slides, 4 decks). `design.titleVisible: false` keeps a title for navigation, accessibility and the PPTX title placeholder while drawing none. Small everywhere. Program: FA.

### F12. Bubble chart; scatter labels and reference lines

- **Closes** G29, G30. **Need**: 4 slides, 4 decks. Value 2.3, but 3 of the 4 are positioning maps whose meaning is the bubble size.
- **What**: `type: bubble` with `mapping.size`; on scatter, `dataLabels.content: label` with `mapping.label`, and `referenceLines` with `axis: x | y`.

```yaml
chart: { type: bubble, mapping: { x: Risk, y: Return, size: Market, label: Name }, referenceLines: [ { axis: x, value: 10 }, { axis: y, value: 5 } ] }  # new
```

- **Cost**: renderer medium; PPTX small (`c:bubbleChart` is native; reference lines as extra scatter series); editor small. Program: FR.

### F18. Pattern scale: not recommended

- G52 (1 slide). DrawingML preset patterns have no scale (inferred), so a scale key could not export natively. Leave it.

---

## B. Layouts and records (LH): arrangements and catalog records, not keys

### L1. New arrangements: radial (hub and spoke), linked rings, converging bands, hexagon cluster, stairs, path, gantt rows

- **Closes** G32 to G38. **Need**: 23 slides, 12 decks. Value 29.6 (the largest after F1 and F4, because these slides are all close-drawn today).
- Per arrangement: stairs 6 slides / 6 decks (G37), radial 4 / 4 (G32), linked rings 4 / 4 (G33), converging bands 3 / 3 (G34), path 3 / 3 (G38), hexagon cluster 2 / 2 (G35), gantt rows 1 / 1 (G36).
- **What**: new values of `Region.arrangement` (`radial`, `rings`, `converging`, `honeycomb`, `stairs`, `path`), each drawn from a list of 3 to 8 entries; gantt rows as a `timeline` style (`style: gantt`, events with `duration`).

```yaml
layout: radial              # new record using Region.arrangement: radial
title: "Value offer"
items:
  - { text: "Our service" }            # first entry is the hub
  - { text: "Save hours", icon: "lucide:clock" }
  - { text: "Clear pricing", icon: "lucide:tag" }
```

- **Recommendation between the general and the special**: do these as arrangements, not by "free placement of everything". The teams reached all of them with overlays, custom paths and connectors (mostly close-drawn, 136 to 485 lines each); the result looks right but is not a diagram: it does not reflow, its text is not in the reading order, and it cannot be edited as one object. An arrangement keeps the list as the content and the geometry as engine output.
- **Cost**: renderer medium each (geometry plus label placement); PPTX: native shapes and glued connectors as the existing hierarchy and Venn arrangements; PowerPoint has SmartArt layouts for several of them (Basic Radial, Radial Cycle, Converging Radial, Hexagon Cluster, Step Up Process: names from PowerPoint, inferred, to verify), so live SmartArt is possible where the preview matches; editor medium. Start with **stairs, radial and linked rings** (14 slides, 11 decks).
- Open item: none (opf#1310 decides the PPTX strategy for diagrams). Program: LH (records) with SH (geometry).

### L2. Richer entries in arrangements; timeline styles

- **Closes** G39, G40. **Need**: 14 slides, 8 decks. Value 17.7. Full: 5.
- **What**: arrangement entries keep `description`, `icon`, and take `color` (per node or step) instead of falling back to a list (`opf/arrangement-adapted`); pyramid labels inside bars; chevrons with descriptions under each step, last-step fill, two-row wrap. Timeline: `style: { stems: true, alternate: true, bleed: true }`, event `color` and numbered markers (F4 `marker`), emphasis on `when`.

```yaml
timeline:
  style: { stems: true, alternate: true, bleed: true }        # new
  events:
    - { when: "Q1 2026", what: "Acquisition close", description: "...", color: accent2 }   # color: new
```

- **Cost**: renderer medium; PPTX small to medium (SmartArt data model carries per-node color and text; shapes otherwise); editor small. Open item: partial (opf#1128 inverted pyramid, LH-16, LH-41, LH-121, opf#1304). Program: LH + FR (the Timeline keys).

### L3. Heading placement and cover records

- **Closes** G42, G50. **Need**: 20 slides, 12 decks. Value 10.6.
- **What**: cover records with a middle-anchored title and no rule, and a 45/55 split (five decks needed the same custom cover record: D04, D10, D11, D13, D17); side-title records whose start column holds body content under the title (opf#1282); `titlePosition` with a share (`{ position: start, size: 0.33 }`) instead of the fixed 2/5; heading over one region only (title above the chart column, picture full height).

```yaml
design: { titlePosition: { position: start, size: 0.33 } }   # object form: new (today "start" = 2/5)
```

- **Cost**: records small; the `titlePosition` share is a small renderer change; PPTX none; editor small. **Breaking**: `titlePosition` string to string-or-object (additive). Open item: partial (opf#1282 side-title records). Program: LH.

---

## C. Engine fidelity (R and X gaps), most valuable first

### E5. Picture, chart and option defects (each small)

- **Closes** G46, G47, G48, G09. **Need**: 26 slides, 15 decks. Value 18.7. Full: 3.
- G46: team layout ignores `shape: ellipse` with `portrait: top` (D16 s-09); `placement` + `shape: roundRect` is not rounded when bled (D12 s-07); automatic scrim on picture backgrounds that do not need one (D02 s-01, D08 s-01); `contentAlignment: center` not applied to team names (D07 s-09).
- G47: a small chart takes a sibling chart's value axis (D05 s-08, axis to 80 for data peaking at 17); `at.point` fails validation with two sibling charts (D13 s-06); category labels rotate 45 degrees at moderate width (D10 s-08); a quoted literal in a number format prints its quotes (D10 s-08); an engine-added series heading (D07 s-06).
- G48: `bold: false` on a table header ignored (D04 s-09, D12 s-11); `HeadingRegion.rule: true` not drawn (D07 s-02); `maxFontSizePx` also caps metric values and timeline labels (D05 s-04, D13 s-09); trapezoid `adj` capped at 0.5 (D01 s-06); arrowheads into an ellipse hidden or tiny (D03 s-04, D13 s-05, D12 s-06); empty table cells gray (D09 s-07); an invalid custom layout makes `opf validate` exit with internal-error instead of a finding (D14 s-02).
- G09: the first short text of a group is drawn as a caps eyebrow in some groups and as plain text in a sibling (D01 s-07, D03 s-03).
- **Cost**: small each (renderer or validator). Open item: none. Program: engine bugs (issues).

### E1. Chart color policy and the export color bug

- **Closes** G24 (engine half) and G25 (X). **Need**: 15 slides, 8 decks. Value 6.7, but G25 is a correctness bug (the PPTX differs from the preview).
- **Measured** (probe `probe/r1/r1c.opf.json`): with `colors: ["#D9EF00"]` on a dark gradient background the preview draws `#D9EF00` and `chart2.xml` writes `#8F9D00`; on a dark solid background and on a `variant: dark1` slide both keep `#D9EF00`; on a white slide both draw and write `#8F9D00`. So the export computes the contrast against a light background when the slide background is a gradient. This confirms the D10 team's measurement (D10 s-04 `#D9EF00` vs `#8F9D00`, s-05 `#D7E662` vs `#919B42`).
- **What**: (1) fix the export to use the same background as the preview; (2) measure contrast against the surface the chart sits on (its card or panel), not the slide; (3) honor `colorContrast: keep` (F8).
- **Cost**: small (export), small (renderer), none (editor). Open item: none. Program: engine.

### E4. Keep the icons in icon cards

- **Closes** G16. **Need**: 3 slides, 3 decks, but 2 of them are the only recreated "not possible" slides (D08 s-10, D17 s-04).
- **What**: when room is short, shrink the chip and glyph (to a floor) or move the icon beside the heading before dropping it (`opf/icon-dropped`); with F1 groups get their card.
- **Cost**: small to medium (renderer composition); PPTX none. Open item: partial (opf#1307). Program: LH (composition).

### E3. Shape and overlay text sizing

- **Closes** G45. **Need**: 10 slides, 7 decks. Value 8.6.
- **Measured**: overlay text at 11 pt is drawn at 16 px (12 pt) in the preview but written `sz="1100"` in the PPTX (probe `r1`, slide `ov-sizes`); 30 pt and 72 pt are honored (40 px, 96 px). A three-chevron row with run `fontSize: 15` drew 20 px (15 pt) in all three (probe `r1e`), so the team finding "single-word chevron text grows larger" (D05 s-10, D06 s-07) did not reproduce in a plain row; it appears with siblings in different groups.
- **What**: share one text size across sibling shapes of one arrangement or row of groups; make preview and export agree under the floor (draw the authored size and report it, or write the floor); fix the low digit in small circles (D08 s-04).
- **Cost**: medium (renderer fit); PPTX small. Open item: partial (LH-190, LH-191). Program: engine / LH.

### E2. Big numerals grow to display size

- **Closes** G07. **Need**: 9 slides, 7 decks. Value 3.8.
- Measured contrast: a 108 pt run alone on a slide draws 144 px (probe `r1`, `txt-108`), but the same in a lead region drew a ~75 px cap (D07 s-02), and lone metrics on statement slides draw about 120 to 130 px where the designs have 260 to 330 px (D13 s-10, D14 s-03).
- **What**: LH-101 and LH-188 (in progress) should let a lone metric fill the slide width; honor an explicit run `fontSize` in a lead region.
- **Cost**: small to medium (renderer). Program: LH.

### X1. Native numbering, chart-bound callouts, native body text

- **Closes** G53, G54, G55. **Need**: 10 slides, 8 decks. Value 3.2 (editability, not looks).
- Agenda arrangement numbers export as text runs (D07 s-02, D08 s-02) while a plain numbered list exports native numbering (D11 s-09, D13 s-02); point-anchored overlays export as free shapes that do not follow a chart edit (D10 s-08, D16 s-06; opf#1295, opf#1113); body text exports one text box per wrapped line by default (D17 s-04: 35 `p:sp`; opf#1292 awaits the owner).
- **Cost**: small to medium each (export). Program: engine (export).

### E6. Contrast checks see author surfaces

- G04 (5 slides, 4 decks): false warnings for text on back-layer panels (11 on D06 s-09) and no warning for dark text on a teal card (D12 s-09); a metric drawn in the primary on an accent slide whose background is the primary (D06 s-03). With F1 this becomes the normal contrast check; without F1, the validator should treat a back-layer overlay under a block as its background. Small (validator).

---

## D. What the dataset adds to decisions that exclude a feature today

- **Custom-path picture masks** (excluded in `docs/image-treatments.md`): needed by 8 slides in 6 decks (G19: superellipse, ribbon-cut photo, V notch, blobs, diagonal cuts). All 8 still reach close with a preset mask (roundRect, round2SameRect, ellipse), so the exclusion costs a visible difference, not a slide. DrawingML allows `a:custGeom` on a picture's `p:spPr` (inferred), so a native export would be possible; the dataset alone (4% of slides) does not argue for reopening the decision ahead of F1 to F10.
- **Picture effects** (shadow, soft edge, blur; excluded): needed by 6 slides in 5 decks (G20), but 4 of them want a frosted (blurred backdrop) panel over a photo, which DrawingML cannot express as a backdrop effect (inferred); the other two are a soft-faded edge and a reflection. Keep the exclusion.
- **Device frames**: 3 slides, 3 decks (G21). Better as assets or a record (a device frame picture plus a masked screenshot) than as a format key.
