# Round 1 gap catalog (G01-G55)

Cause: F format has no key, R renderer draws it wrong, X PowerPoint export loses it. "r1 need" = slides of round 1's 198 that need it.

| id | cause | r1 need | what is missing |
| --- | --- | --- | --- |
| G01 | F | 56 | No surface on a block or group: card fill, outline, radius and padding cannot be set per card, contentBox boxes every leaf (one card per group impossible), and the one emphasis card takes a scheme color the author cannot choose. |
| G02 | F | 17 | No surface on a layout region or the heading column: split two-tone slides, a title panel, a header or footer band need a back-layer overlay at hand-set fractions. |
| G03 | F | 12 | Text colors cannot follow an author-colored surface: there is no way to say "this group sits on a dark (or accent) surface", so text on overlay-filled cards keeps the slide's text colors and must be colored run by run. |
| G04 | R | 5 | Contrast logic ignores author surfaces: back-layer panels produce false contrast warnings (11 on D06 s-09) or miss real problems (dark text on a teal card, no warning), and a metric value is drawn in the primary even when the primary is the slide background. |
| G05 | F | 23 | Metric styling is fixed: the value is always the primary color, the label sits under the value, the value is centered; no label-above or label-at-foot tile, no rule between value and label, no superscript unit, no delta pill. |
| G06 | F | 25 | Display titles cannot be set: a title run fontSize is honored only while the title fits the heading box, whose height is capped (measured: one line reaches 110 pt; two lines stop at 76 px, three at 50 px, four at 37 px), and on a cover beside a picture the box is half the width. Multi-line display titles of 90-130 px are not reachable. |
| G07 | R | 9 | Big numerals stop well short of display size: a lone metric on a statement slide is drawn at about 120-130 px where the design has 260-330 px; a 108 pt run in a lead region drew a ~75 px cap (D07 s-02), although the same run alone measured 144 px (probe). |
| G08 | F | 22 | Typography keys are missing: light/medium/black weights, letter spacing, all caps, line spacing; the eyebrow (tag) is always bold, tracked, 22 px, primary; subtitle and footer colors are fixed; a text run cannot take the heading font role. |
| G09 | R | 2 | The same group structure draws differently: the first short text of a group becomes a caps eyebrow in some groups and plain text in a sibling, so card headings are inconsistent. |
| G10 | F | 30 | Text in shapes and overlays is always centered (measured: text-anchor middle in SVG, algn="ctr" in PPTX); there is no per-block or per-paragraph horizontal alignment, so labels beside bars, card text, bubble labels and quadrant labels cannot start-align. |
| G11 | F | 25 | Rules and dividers: a short accent rule under the title, a rule between value and label, a hairline under a column heading or between stacked notes cannot be said; the catalog cover adds a rule some designs do not want. |
| G12 | F | 15 | Number and letter markers have one look: no filled square or rounded-square badge, no per-item badge color, no bar separator, no colored bullet. |
| G13 | F | 25 | Icon chips are one small tinted circle in the primary: no large chip, no rounded-square tile, no per-item chip color, no plain (chipless) glyph. |
| G14 | F | 13 | Decoration cannot attach to a block corner or straddle an edge by a chosen amount (edge has top/bottom/start/end/center only), and an overlay card placed at a text block has no inner padding. |
| G15 | F | 9 | Icons cannot sit on shapes or overlays: diagram nodes need the glyph pasted as path data with a viewBox. |
| G16 | R | 3 | Icon cards lose their icons: groups with icon, label and description drop every icon when room is short (all five on D17 s-04), so an icon card grid draws as plain text. |
| G17 | F | 18 | Pictures cannot be placed freely: an illustration overlapping a card or a table edge, a cutout breaking out of a panel, or a sticker in a corner needs an overlay picture or a picture fill, and neither exists. |
| G18 | F | 9 | An edge-bled picture cannot keep a margin on some sides, cannot bleed on one corner only, and cannot stack two pictures in one bled band. |
| G19 | F | 8 | Custom-path picture masks (superellipse, notch, ribbon-cut, blob) are refused by design. |
| G20 | F | 6 | Frosted (blurred) panels over a photo, soft-faded picture edges and picture reflections are not expressible. |
| G21 | F | 3 | Screenshots in a laptop, phone or monitor frame have no construct. |
| G22 | F | 5 | A slide background cannot be a radial or path gradient (glow in a corner); a back-layer overlay works and exports natively. |
| G23 | F | 15 | One series cannot color its points individually (each bar its own color, one bar in another color than the primary, colored line markers), and highlight always draws primary vs gray. |
| G24 | R | 11 | Author chart colors are changed: light colors are darkened (or lightened) to 3:1 against the slide background with no opt-out, even when the chart sits on a card of another color (measured: #D9EF00 drawn #8F9D00 on white). |
| G25 | X | 4 | The PPTX export writes different chart colors from the preview on a gradient background (measured: preview #D9EF00, chart1.xml #8F9D00 on a dark gradient; on a dark solid or variant slide both keep #D9EF00). |
| G26 | F | 10 | Data labels: no outside labels on a doughnut, no two-level label (small name over a large value), no per-point size or position, no labels inside stacked or waterfall bars, no running total on a waterfall. |
| G27 | F | 8 | A chart heading above the plot is not expressible; the engine draws a small caption under the chart or adds a series heading of its own. |
| G28 | F | 18 | Axis and series options: value axis range, hidden axis or tick labels, minor gridlines, arrowed axes, axis label size, smoothed lines, marker size, first slice angle, exploded slice, rounded bar ends. |
| G29 | F | 3 | No bubble chart: bubble sizes as data cannot be said; drawn as ellipses or as overlays on scatter points. |
| G30 | F | 3 | Scatter quadrant maps: point names cannot be data labels and quadrant lines cannot be reference lines on a scatter chart. |
| G31 | F | 13 | No progress ring: a full-circle ring with the value in the center, thickness and track color has no key (gauge is a half arc with min/max ticks); a doughnut takes no center label or hole size. |
| G32 | F | 4 | Hub and spoke: a center node with 4-6 satellites, connectors and side-aligned labels has no arrangement; drawn as overlays and connectors. |
| G33 | F | 4 | Interlocking open rings (partial arcs with round caps and dashed completions) have no arrangement. |
| G34 | F | 3 | Bands converging into (or fanning out of) a circle, one- or two-sided, have no arrangement. |
| G35 | F | 2 | Touching or staggered hexagons with captions above and below have no arrangement; grid cells keep gaps and DrawingML hexagon is flat-top. |
| G36 | F | 1 | Gantt bars on rows (one bar per task, label and duration inside) have no construct; Mermaid gantt exists but its look is fixed. |
| G37 | F | 6 | Stepped figures: bars or arrow banners of growing length with a number inside and text at each end, area stages under a curve. |
| G38 | F | 3 | A curved path (road) with stops and labels placed along it has no construct. |
| G39 | F | 8 | Arrangements are too narrow: pyramid, cycle and chevrons take one flat list (no descriptions, icons, per-step color, last-step fill, labels inside bars, two-row wrap); with more they fall back to a list. |
| G40 | F | 6 | Timeline style: stems from axis to label, labels alternating above/below, an axis running edge to edge, numbered or colored event badges, emphasis on the date. |
| G41 | F | 8 | Tables: rows cannot be given a height or stretch to the region, columns cannot be sized, no cell spacing, every cell restates its style (204 lines for 20 cells), no picture in a cell, one alignment per cell. |
| G42 | F | 11 | Heading placement: the title cannot sit over one column only, body content cannot sit under the title in the start column, and the start column is fixed at 2/5. |
| G43 | F | 18 | Vertical placement and spans: cards stretch to the full body height, a block's content cannot be anchored, cards cannot be staggered or offset, bento tiles cannot span rows or columns. |
| G44 | F | 3 | A shape block cannot be given a size in a composed slide: hub circle size, circles proportional to values, a timer ring of a set size. |
| G45 | R | 10 | Shape and overlay text sizing: sibling shapes size text differently, text under the 12 pt floor is drawn at the floor and reported as overflow (measured: 11 pt drawn 16 px in the preview but written sz=1100 in the PPTX), digits in small circles sit low. |
| G46 | R | 9 | Picture defects: image shape ellipse ignored with portrait top (team), placement + roundRect frame not rounded when bled, an automatic scrim darkens a picture background unless overlay opacity 0 is written, contentAlignment center not applied to team names. |
| G47 | R | 4 | Chart defects: a small sibling chart takes another chart's value axis, an overlay at.point fails validation with two sibling charts, category labels rotate 45 degrees at moderate width, a quoted literal in a number format prints its quotes, an engine-added series heading. |
| G48 | R | 11 | Option defects: table header bold:false ignored, HeadingRegion.rule:true not drawn, maxFontSizePx also caps metric values and timeline labels, trapezoid adj capped at 0.5, arrowheads into an ellipse hidden or tiny, empty table cells pick up a gray fill, an invalid custom layout makes opf validate exit with internal-error. |
| G49 | F | 4 | A slide whose design has no title (the hub or a canvas is the title) warns and the author adds a title or hides it. |
| G50 | F | 9 | Custom layout records were needed for common cover variants (title middle-anchored, no rule, 45/55 split) and bento boards hit the three-level nesting limit. |
| G51 | F | 5 | Quotes in speech bubbles with large hanging quote marks: the quote payload cannot take a callout frame, quote marks or centered alignment, so the slide is a shape with runs. |
| G52 | F | 1 | Pattern fills have a fixed scale (graph-paper grid finer than the original). |
| G53 | X | 3 | Numbers drawn by the agenda/numbered arrangement export as text runs in separate shapes, not native auto-numbering (a plain list with numbering does export as native numbered paragraphs: D11 s-09, D13 s-02). |
| G54 | X | 6 | Callouts and labels anchored to chart points export as free shapes, not chart labels or a group with the chart; they will not follow a chart edit in PowerPoint. |
| G55 | X | 1 | Default export writes each wrapped line as its own text box (35 p:sp on D17 s-04); looks match, editing does not (--body-text native exists as opt-in). |
