# Report 1 data: sub-grades and gap catalog (hand-entered from the comparison pictures,
# grades.json, notes.md and out/classify). Keys are "Dxx-NN".
SUB = {}   # key -> (subgrade, note)
def S(deck, spec, note=None):
    for item in spec.split():
        n, g = item.split(':')
        SUB['%s-%02d' % (deck, int(n))] = [{'m':'close-minor','v':'close-visible','d':'close-drawn','e':'exact','n':'not possible'}[g], None]
# recreated (seen in compare/s-NN.png)
S('D01','1:m 2:v 6:d 7:v 8:d 11:v 12:d')
S('D02','1:v 3:v 4:d 5:v 6:v 7:v 8:v')
S('D03','1:m 2:m 3:v 4:d 6:v 7:v 11:v')
S('D04','1:m 2:v 5:m 6:m 9:v 10:d 11:v')
S('D05','1:v 4:v 5:m 7:m 8:v 10:v')
S('D06','1:m 3:v 4:d 7:m 9:v 11:v 14:v')
S('D07','1:m 2:v 5:v 6:v 7:d 8:d 9:m 10:m')
S('D08','1:m 2:m 4:v 5:v 7:v 8:v 9:v 10:n')
S('D09','1:v 2:v 3:v 4:d 7:v 10:v 11:v')
S('D10','1:v 2:m 3:v 4:m 5:v 6:d 8:v 9:d 12:d')
S('D11','1:m 3:v 4:v 5:v 8:v 9:v 11:v')
S('D12','1:v 4:v 6:v 7:v 9:v 10:v 11:v')
S('D13','1:v 2:m 3:d 5:d 6:v 9:v 10:m 11:d')
S('D14','1:v 2:v 3:v 5:v 6:v 8:m 9:v 11:m')
S('D15','1:v 2:v 3:d 5:d 6:v 7:m 9:m 10:m')
S('D16','1:v 2:v 5:v 6:v 8:v 9:v 10:v')
S('D17','1:m 3:d 4:n 6:d 8:m 10:m 11:m')
RECREATED = set(SUB)
# predicted (from classification row + team's reason; inferred)
S('D01','3:d 4:v 5:d 9:v 10:v')
S('D02','2:v 9:v 10:m 11:v')
S('D03','5:d 8:v 9:d 10:v')
S('D04','3:m 4:m 7:m 8:v 12:d')
S('D05','2:m 3:e 6:m 9:m')
S('D06','2:v 5:m 6:v 8:m 10:v 12:m 13:v 15:m')
S('D07','3:v 4:v 11:v 12:d')
S('D08','3:m 6:m')
S('D09','5:v 6:v 8:m 9:d')
S('D10','7:v 10:m 11:v')
S('D11','2:v 6:v 7:m 10:v 12:m')
S('D12','2:v 3:v 5:v 8:v 12:v 13:v 14:m')
S('D13','4:v 7:m 8:m')
S('D14','4:v 7:v 10:v 12:m')
S('D15','4:v 8:v')
S('D16','3:v 4:v 7:m 11:m')
S('D17','2:v 5:v 7:m 9:n 12:d')

NOTES = {
 'D01-01':'Team severity "visible" (frame inset, title weight); seen: reads as the same slide, differences only side by side.',
 'D01-06':'Pyramid drawn as four overlay custom paths (team: authored drawn).',
 'D01-08':'Pricing cards are overlay rectangles at slide fractions (team: drawn).',
 'D01-12':'Gantt drawn as overlay rectangles; looks near identical but is not a timeline object.',
 'D03-02':'Team marks three visible differences; seen: the canvas grid, tile proportions and color read the same; tile headings lack the display face.',
 'D04-01':'Team: visible (title ~25% smaller); seen: same cover, difference only side by side.',
 'D04-05':'Per-bar colors via a stacked two-series workaround; the chart stays a native chart but its data is reshaped for the look.',
 'D04-06':'Team: visible (tinted vs outlined cards); seen: minor.',
 'D06-09':'Card fills are back-layer overlays anchored with at (they follow the blocks, so not "drawn"); ring chart forced gray and caption falls outside.',
 'D06-14':'Quote icon chip missing; pyramid as four shape blocks in a column (still composed).',
 'D07-08':'Bubble chart drawn as ellipses over a pattern rectangle: no data, no axis.',
 'D07-09':'Team: visible (names bold, start-aligned); seen: minor.',
 'D07-10':'Team: visible (no chart heading, axis shown); seen: the waterfall reads the same.',
 'D08-01':'Characters are pictures in the original; recreated as colored preset shapes (placeholder). Title smaller with an unwanted rule.',
 'D08-07':'Team severity essential (colors darkened to olive/rust); seen: same chart, clear palette loss, so close-visible rather than not possible.',
 'D08-10':'Agree with team: not possible (cards per group missing, icons outside cards).',
 'D10-04':'Last bar\'s darker color missing; minor on its own. Separately the exported PPTX writes #8F9D00 for #D9EF00 (measured, X).',
 'D12-06':'Hub and spokes are shape blocks in a 3x3 grid plus glued connectors, so it reflows; hub is too small.',
 'D13-10':'Team: visible (number 120 px vs 260 px); seen: the numeral is still the dominant element; minor.',
 'D13-11':'Team: mixed; the pill list is overlay shapes at slide fractions with padded text, so the core element is drawn.',
 'D15-07':'Native scatter with overlay bubbles anchored at points (at.point); bubble size is not data. Reads the same.',
 'D15-10':'Card fills as back-layer overlays at fixed positions; text hugs the card edge (no padding). Reads the same.',
 'D16-06':'Team severity essential (bubble sizes); seen: quadrant map survives, bubbles all one small size, so close-visible.',
 'D16-08':'Panels are back-layer overlays at fixed slide fractions; ring tiny and unreadable; yellow bar darkened.',
 'D17-01':'Corner illustrations recreated as preset shapes because a picture cannot be placed freely; reads the same.',
 'D17-04':'Agree with team: not possible (icons dropped, no per-card fills).',
 'D17-06':'Stepped bars and labels as overlays at slide fractions; text centered instead of start-aligned.',
 'D05-03':'Team predicts exact (titlePosition start + items with descriptions on a gradient).',
 'D17-09':'Team predicts not possible (icons on overlay shapes, free illustration, start-aligned labels).',
 'D10-10':'Per-category bar colors need the stacked workaround; on a dark slide the contrast rule keeps the colors.',
 'D14-12':'Only one dark card: emphasis covers it; icon chip style differs.',
 'D04-03':'Outlined cards and straddling badges reachable with at overlays (as D05 s-07).',
}

# Gap catalog. need = slides that would need it (recreated + not recreated), showed = recreated slides whose differences named it.
G = []
def gap(gid, cause, key, stmt, showed, extra='', open_='none', program=''):
    sh = showed.split()
    ex = extra.split()
    G.append({'id':gid,'cause':cause,'key':key,'statement':stmt,
              'showed':sh,'need':sorted(set(sh)|set(ex)),'open':open_,'program':program})
gap('G01','F','ContentPayload.fill (shape blocks only), design.contentBox (all-or-nothing), emphasis (one per slide, scheme color)',
 'No surface on a block or group: card fill, outline, radius and padding cannot be set per card, contentBox boxes every leaf (one card per group impossible), and the one emphasis card takes a scheme color the author cannot choose.',
 'D01-02 D01-07 D01-08 D01-11 D02-08 D03-02 D03-07 D04-02 D04-06 D05-05 D05-07 D06-09 D06-11 D07-05 D07-06 D08-05 D08-10 D09-03 D10-03 D11-05 D12-04 D13-06 D15-10 D16-02 D16-08 D16-10 D17-04',
 'D02-02 D02-09 D02-11 D04-03 D05-09 D06-02 D06-08 D06-12 D06-13 D07-03 D07-04 D10-07 D11-07 D12-08 D12-13 D13-08 D14-02 D14-04 D14-05 D14-07 D14-10 D14-12 D16-04 D17-02 D17-08 D17-12 D05-04 D12-10 D15-08',
 'none (opf#1281 six-column grid is nearest; emphasis surface LH-131 exists)','FR (format key) + LH (records)')
gap('G02','F','layout Region (no fill/variant), titlePosition column (no surface)',
 'No surface on a layout region or the heading column: split two-tone slides, a title panel, a header or footer band need a back-layer overlay at hand-set fractions.',
 'D02-01 D03-04 D05-05 D07-02 D09-07 D10-02 D10-05 D10-12',
 'D06-02 D05-09 D09-04 D09-10 D11-12 D12-14 D06-06 D16-11 D03-05',
 'none','FR + LH')
gap('G03','F','design.variant exists per slide only; no tone on a group or region',
 'Text colors cannot follow an author-colored surface: there is no way to say "this group sits on a dark (or accent) surface", so text on overlay-filled cards keeps the slide\'s text colors and must be colored run by run.',
 'D01-06 D06-09 D06-11 D07-02 D12-09 D15-10',
 'D12-13 D05-09 D12-08 D10-07 D14-04 D16-08',
 'none','FR')
gap('G04','R','validator opf/text-contrast, metric value color on an accent variant',
 'Contrast logic ignores author surfaces: back-layer panels produce false contrast warnings (11 on D06 s-09) or miss real problems (dark text on a teal card, no warning), and a metric value is drawn in the primary even when the primary is the slide background.',
 'D06-03 D06-09 D07-02 D12-09 D15-10',
 '', 'none','engine')
gap('G05','F','Metric (no value color, label position, alignment, divider, raised unit, delta pill)',
 'Metric styling is fixed: the value is always the primary color, the label sits under the value, the value is centered; no label-above or label-at-foot tile, no rule between value and label, no superscript unit, no delta pill.',
 'D01-11 D03-07 D05-04 D06-11 D07-06 D08-05 D09-03 D10-03 D12-04 D13-10 D14-03 D14-05 D15-02 D15-09 D16-05',
 'D10-07 D12-08 D14-04 D14-07 D04-02 D04-06 D06-09 D16-08',
 'none','FR')
gap('G06','F','Slide.title / subtitle (no heading size or display scale; "the heading keeps its size and fitting rules")',
 'Display titles cannot be set: a title run fontSize is honored only while the title fits the heading box, whose height is capped (measured: one line reaches 110 pt; two lines stop at 76 px, three at 50 px, four at 37 px), and on a cover beside a picture the box is half the width. Multi-line display titles of 90-130 px are not reachable.',
 'D02-01 D02-08 D03-01 D04-01 D05-01 D06-01 D07-01 D08-01 D09-01 D09-10 D09-11 D10-01 D12-01 D13-01 D14-01 D15-01 D16-01 D16-10 D01-01',
 'D08-03 D12-03 D14-08 D04-02 D11-01 D17-01',
 'partial: LH-188 (one-message slides grow), opf#1301 (display-size caps)','FR + LH')
gap('G07','R','metric value / text run fontSize in a lead or statement region',
 'Big numerals stop well short of display size: a lone metric on a statement slide is drawn at about 120-130 px where the design has 260-330 px; a 108 pt run in a lead region drew a ~75 px cap (D07 s-02), although the same run alone measured 144 px (probe).',
 'D05-04 D07-02 D13-10 D14-03 D14-05 D16-08 D06-03',
 'D10-07 D14-07',
 'partial: LH-101, LH-188 (in progress)','LH')
gap('G08','F','TextRun (no weight other than bold, no tracking, no case, no line spacing); tag style fixed; furniture text color fixed',
 'Typography keys are missing: light/medium/black weights, letter spacing, all caps, line spacing; the eyebrow (tag) is always bold, tracked, 22 px, primary; subtitle and footer colors are fixed; a text run cannot take the heading font role.',
 'D01-01 D01-02 D02-03 D03-01 D03-02 D03-03 D04-02 D04-10 D05-08 D07-01 D08-01 D10-02 D10-03 D11-01 D11-05 D16-01 D17-01',
 'D05-02 D02-02 D02-10 D10-04 D05-06',
 'partial: LH-189 (automatic tracking only), opf#1422, opf#1283','FR (keys) + theme records')
gap('G09','R','group composition: first short text as eyebrow',
 'The same group structure draws differently: the first short text of a group becomes a caps eyebrow in some groups and plain text in a sibling, so card headings are inconsistent.',
 'D01-07 D03-03', '', 'none','engine')
gap('G10','F','OverlayShape.text / shape-block text (always centered); no per-block or per-paragraph alignment',
 'Text in shapes and overlays is always centered (measured: text-anchor middle in SVG, algn="ctr" in PPTX); there is no per-block or per-paragraph horizontal alignment, so labels beside bars, card text, bubble labels and quadrant labels cannot start-align.',
 'D01-08 D01-11 D01-12 D03-04 D04-02 D04-10 D07-08 D08-04 D08-09 D09-04 D09-10 D10-06 D11-08 D11-11 D12-09 D13-11 D15-03 D16-06 D17-04 D17-06 D17-08 D17-10',
 'D01-03 D03-05 D04-08 D04-12 D07-12 D09-09 D17-09 D17-12',
 'none','FR')
gap('G11','F','layout HeadingRegion.rule (above the title only, layout records only); no rule between blocks or under a metric value',
 'Rules and dividers: a short accent rule under the title, a rule between value and label, a hairline under a column heading or between stacked notes cannot be said; the catalog cover adds a rule some designs do not want.',
 'D01-08 D03-06 D04-05 D07-01 D07-02 D07-08 D08-01 D08-02 D09-01 D09-02 D09-10 D13-01 D13-10 D14-03 D14-08 D15-09',
 'D07-03 D07-04 D07-11 D07-12 D09-05 D11-07 D11-12 D05-09 D13-02',
 'none','FR (rule key) + LH (cover variants)')
gap('G12','F','NumberingSpec / agenda arrangement badges (shape, fill, per-item color, separator)',
 'Number and letter markers have one look: no filled square or rounded-square badge, no per-item badge color, no bar separator, no colored bullet.',
 'D02-03 D07-02 D08-02 D11-04 D11-09 D13-02 D14-08',
 'D09-08 D11-06 D12-02 D12-12 D16-03 D16-07 D17-05 D17-02',
 'partial: opf#1286 (contents record)','FR')
gap('G13','F','icon chips (items[].icon, metric.icon, group icon): no size, shape, color',
 'Icon chips are one small tinted circle in the primary: no large chip, no rounded-square tile, no per-item chip color, no plain (chipless) glyph.',
 'D01-08 D03-03 D08-10 D09-11 D10-05 D12-09 D14-11 D16-05 D17-04',
 'D01-10 D02-09 D03-08 D03-10 D06-02 D06-05 D06-12 D07-03 D10-11 D11-02 D11-10 D12-05 D12-13 D12-14 D14-12 D15-04',
 'none (opf#1307 is plumbing)','FR')
gap('G14','F','OverlayAnchor.edge (no corners), overlay text padding against an at-anchored card',
 'Decoration cannot attach to a block corner or straddle an edge by a chosen amount (edge has top/bottom/start/end/center only), and an overlay card placed at a text block has no inner padding.',
 'D01-07 D05-05 D05-07 D11-05 D15-10 D16-02 D17-04',
 'D04-03 D07-04 D16-04 D17-02 D11-08 D05-10',
 'none','FR')
gap('G15','F','icon key only on lists, metrics and groups',
 'Icons cannot sit on shapes or overlays: diagram nodes need the glyph pasted as path data with a viewBox.',
 'D01-01 D03-04 D13-05 D15-05',
 'D01-05 D06-06 D07-12 D09-09 D17-09',
 'none','FR')
gap('G16','R','group icon (ContentPayload.icon), opf/icon-dropped',
 'Icon cards lose their icons: groups with icon, label and description drop every icon when room is short (all five on D17 s-04), so an icon card grid draws as plain text.',
 'D08-10 D16-02 D17-04', '', 'partial: opf#1307','LH (composition)')
gap('G17','F','pictures: no overlay picture, no free position/size/layer, no picture fill',
 'Pictures cannot be placed freely: an illustration overlapping a card or a table edge, a cutout breaking out of a panel, or a sticker in a corner needs an overlay picture or a picture fill, and neither exists.',
 'D02-01 D08-05 D08-10 D17-01 D17-11',
 'D06-02 D07-04 D07-11 D10-07 D11-01 D11-06 D11-07 D17-02 D17-05 D17-09 D17-12 D08-03 D06-15',
 'none','FR')
gap('G18','F','ImagePlacement {edge, size, inset}: inset on all sides, whole edge only',
 'An edge-bled picture cannot keep a margin on some sides, cannot bleed on one corner only, and cannot stack two pictures in one bled band.',
 'D01-01 D03-01 D10-03 D13-11 D14-06 D14-11',
 'D13-07 D16-03 D05-02',
 'none','FR')
gap('G19','F','image shape: preset masks only (path refused on images)',
 'Custom-path picture masks (superellipse, notch, ribbon-cut, blob) are refused by design.',
 '', 'D02-05 D03-01 D06-05 D06-15 D07-01 D12-14 D17-01 D17-12',
 'none: documented exclusion (docs/image-treatments.md)','decision')
gap('G20','F','picture effects excluded (shadow, soft edge, blur); no backdrop blur',
 'Frosted (blurred) panels over a photo, soft-faded picture edges and picture reflections are not expressible.',
 'D12-01', 'D04-08 D12-03 D14-04 D13-11 D01-04',
 'none: documented exclusion (docs/image-treatments.md)','decision')
gap('G21','F','no device frame',
 'Screenshots in a laptop, phone or monitor frame have no construct.',
 '', 'D01-04 D12-02 D15-04', 'none','LH (records/assets)')
gap('G22','F','GradientBackground.gradient (linear only)',
 'A slide background cannot be a radial or path gradient (glow in a corner); a back-layer overlay works and exports natively.',
 'D01-01 D01-07 D14-03', 'D14-01 D14-09',
 'partial: opf#1275 (one fill vocabulary, parked)','FR / FA')
gap('G23','F','Chart.colors indexes series; ChartHighlight has no color',
 'One series cannot color its points individually (each bar its own color, one bar in another color than the primary, colored line markers), and highlight always draws primary vs gray.',
 'D02-05 D02-07 D03-07 D04-05 D04-09 D05-04 D05-08 D07-06 D10-04 D14-06 D16-08 D16-10',
 'D10-10 D14-10 D12-08', 'none','FR')
gap('G24','R','opf/chart-colors-adjusted (3:1 rule, no opt-out, checked against the slide not the panel)',
 'Author chart colors are changed: light colors are darkened (or lightened) to 3:1 against the slide background with no opt-out, even when the chart sits on a card of another color (measured: #D9EF00 drawn #8F9D00 on white).',
 'D02-05 D02-06 D04-05 D04-09 D06-09 D07-05 D07-06 D08-07 D13-06 D16-08 D16-10',
 '', 'none','engine policy')
gap('G25','X','chart part srgbClr on a gradient slide background',
 'The PPTX export writes different chart colors from the preview on a gradient background (measured: preview #D9EF00, chart1.xml #8F9D00 on a dark gradient; on a dark solid or variant slide both keep #D9EF00).',
 'D10-04 D10-05', 'D10-08 D10-10', 'none','engine (export)')
gap('G26','F','ChartDataLabels {content, position, separator}',
 'Data labels: no outside labels on a doughnut, no two-level label (small name over a large value), no per-point size or position, no labels inside stacked or waterfall bars, no running total on a waterfall.',
 'D02-06 D03-11 D04-05 D07-06 D07-10 D08-07 D09-02 D10-05 D12-07',
 'D09-06', 'none','FR')
gap('G27','F','no chart title key (engine caption under the plot)',
 'A chart heading above the plot is not expressible; the engine draws a small caption under the chart or adds a series heading of its own.',
 'D03-07 D07-05 D07-06 D07-10 D09-02', 'D04-05 D12-04 D12-08', 'none','FR')
gap('G28','F','no axis or series options (min/max, visibility, minor grid, arrows, label size, smooth, marker size, first slice angle, explosion, gap, rounded ends)',
 'Axis and series options: value axis range, hidden axis or tick labels, minor gridlines, arrowed axes, axis label size, smoothed lines, marker size, first slice angle, exploded slice, rounded bar ends.',
 'D01-11 D02-06 D02-07 D03-11 D04-05 D07-10 D10-05 D10-08 D13-06 D14-06 D15-07 D15-09 D16-06 D17-10',
 'D10-10 D03-07 D07-08 D04-07', 'partial: opf#1277 (export axis scaling)','FR')
gap('G29','F','Chart.type has no bubble (size mapping)',
 'No bubble chart: bubble sizes as data cannot be said; drawn as ellipses or as overlays on scatter points.',
 'D07-08 D15-07 D16-06', '', 'none','FR')
gap('G30','F','scatter: no point-name labels, no reference lines (opf/chart-reference-unsupported-type)',
 'Scatter quadrant maps: point names cannot be data labels and quadrant lines cannot be reference lines on a scatter chart.',
 'D16-06 D17-10', 'D15-07', 'partial: opf#1276 (reference lines on stacked types)','FR')
gap('G31','F','metric.gauge is a half arc; doughnut hole and center label not settable',
 'No progress ring: a full-circle ring with the value in the center, thickness and track color has no key (gauge is a half arc with min/max ticks); a doughnut takes no center label or hole size.',
 'D01-11 D06-09 D09-03 D10-08 D10-09 D12-04 D14-02 D14-05 D15-02 D16-08',
 'D12-08 D14-07 D17-08', 'none','FR')
gap('G32','F','no radial / hub-and-spoke arrangement',
 'Hub and spoke: a center node with 4-6 satellites, connectors and side-aligned labels has no arrangement; drawn as overlays and connectors.',
 'D03-04 D12-06 D13-05 D15-05', '', 'none','LH (arrangement) / SH')
gap('G33','F','no linked-rings arrangement (cycle draws one ring)',
 'Interlocking open rings (partial arcs with round caps and dashed completions) have no arrangement.',
 'D07-07 D17-03', 'D01-05 D03-09', 'none','LH / SH')
gap('G34','F','no converging / fan-out bands arrangement',
 'Bands converging into (or fanning out of) a circle, one- or two-sided, have no arrangement.',
 'D04-10 D09-04 D10-06', '', 'none','LH / SH')
gap('G35','F','no hexagon cluster arrangement',
 'Touching or staggered hexagons with captions above and below have no arrangement; grid cells keep gaps and DrawingML hexagon is flat-top.',
 'D02-04 D10-12', '', 'none','LH / SH')
gap('G36','F','timeline duration draws markers on one band',
 'Gantt bars on rows (one bar per task, label and duration inside) have no construct; Mermaid gantt exists but its look is fixed.',
 'D01-12', '', 'partial: LH-16, LH-41, opf#1304','LH')
gap('G37','F','no staircase / stepped-bar / arrow-banner figure',
 'Stepped figures: bars or arrow banners of growing length with a number inside and text at each end, area stages under a curve.',
 'D06-04 D15-03 D17-06', 'D01-03 D03-05 D04-12', 'none','LH / SH')
gap('G38','F','timeline is a straight axis',
 'A curved path (road) with stops and labels placed along it has no construct.',
 '', 'D07-12 D09-09 D17-09', 'none','LH / SH')
gap('G39','F','layout arrangements take one flat list (pyramid, cycle, chevrons)',
 'Arrangements are too narrow: pyramid, cycle and chevrons take one flat list (no descriptions, icons, per-step color, last-step fill, labels inside bars, two-row wrap); with more they fall back to a list.',
 'D01-06 D03-06 D05-10 D06-07 D06-14 D11-08 D13-03',
 'D06-06', 'partial: opf#1128 (inverted pyramid), opf#1310','LH')
gap('G40','F','Timeline (no stems, alternation control, edge bleed, per-event color or badge, label emphasis)',
 'Timeline style: stems from axis to label, labels alternating above/below, an axis running edge to edge, numbered or colored event badges, emphasis on the date.',
 'D04-11 D11-04 D13-09 D15-06', 'D01-09 D06-10', 'partial: LH-16, LH-41, LH-121, opf#1304','LH + FR')
gap('G41','F','Table (no row height, column widths, cell spacing, table/row/column style, cell picture, per-paragraph cell alignment, table font size)',
 'Tables: rows cannot be given a height or stretch to the region, columns cannot be sized, no cell spacing, every cell restates its style (204 lines for 20 cells), no picture in a cell, one alignment per cell.',
 'D04-09 D08-08 D09-07 D11-03 D12-11 D14-09 D17-11', 'D04-04', 'partial: opf#1294 (export table style)','FR')
gap('G42','F','titlePosition start gives the column to the heading alone at a fixed 2/5 share; no heading over one region',
 'Heading placement: the title cannot sit over one column only, body content cannot sit under the title in the start column, and the start column is fixed at 2/5.',
 'D01-01 D01-08 D02-07 D03-06 D03-07 D05-07 D09-02 D10-08 D10-12 D11-09',
 'D13-04', 'partial: opf#1282 (side-title records)','LH + FR')
gap('G43','F','composition: no content-height cards in a row, no vertical anchor of a free block, no stagger/offset, no row/column span',
 'Vertical placement and spans: cards stretch to the full body height, a block\'s content cannot be anchored, cards cannot be staggered or offset, bento tiles cannot span rows or columns.',
 'D02-08 D03-02 D05-04 D05-10 D06-07 D06-11 D09-10 D11-05 D12-04 D12-10 D14-02',
 'D01-08 D10-07 D14-05 D14-07 D06-09 D16-08 D17-04',
 'partial: opf#1281 (grid), opf#1402, opf#1412','FR + LH')
gap('G44','F','shape block size follows its cell; no explicit size in a flow',
 'A shape block cannot be given a size in a composed slide: hub circle size, circles proportional to values, a timer ring of a set size.',
 'D12-06 D16-05 D17-08', '', 'none','FR')
gap('G45','R','shape/overlay text fit (SH-10 growth, 12 pt floor)',
 'Shape and overlay text sizing: sibling shapes size text differently, text under the 12 pt floor is drawn at the floor and reported as overflow (measured: 11 pt drawn 16 px in the preview but written sz=1100 in the PPTX), digits in small circles sit low.',
 'D05-10 D06-04 D06-07 D08-04 D08-08 D10-08 D11-08 D15-05 D17-03 D17-06',
 '', 'partial: LH-190, LH-191','engine')
gap('G46','R','picture and team rendering',
 'Picture defects: image shape ellipse ignored with portrait top (team), placement + roundRect frame not rounded when bled, an automatic scrim darkens a picture background unless overlay opacity 0 is written, contentAlignment center not applied to team names.',
 'D02-01 D07-09 D08-01 D12-07 D16-09', 'D08-06 D15-08 D06-13 D13-04', 'none','engine')
gap('G47','R','chart rendering defects',
 'Chart defects: a small sibling chart takes another chart\'s value axis, an overlay at.point fails validation with two sibling charts, category labels rotate 45 degrees at moderate width, a quoted literal in a number format prints its quotes, an engine-added series heading.',
 'D05-08 D07-06 D10-08 D13-06', '', 'none','engine')
gap('G48','R','small option defects',
 'Option defects: table header bold:false ignored, HeadingRegion.rule:true not drawn, maxFontSizePx also caps metric values and timeline labels, trapezoid adj capped at 0.5, arrowheads into an ellipse hidden or tiny, empty table cells pick up a gray fill, an invalid custom layout makes opf validate exit with internal-error.',
 'D01-06 D03-04 D04-09 D05-04 D07-02 D09-07 D12-06 D12-11 D13-05 D13-09 D14-02', '', 'none','engine')
gap('G49','F','opf/missing-slide-title, opf/empty-slide on title-less designs',
 'A slide whose design has no title (the hub or a canvas is the title) warns and the author adds a title or hides it.',
 'D03-02 D09-04 D10-06 D12-06', '', 'none','FA')
gap('G50','F','layout records: Split nesting at most 3 levels; catalog cover has no middle-anchored, rule-less variant',
 'Custom layout records were needed for common cover variants (title middle-anchored, no rule, 45/55 split) and bento boards hit the three-level nesting limit.',
 'D04-01 D05-04 D10-01 D11-01 D13-01 D14-02 D17-01', 'D09-01 D08-01', 'none','LH')
gap('G51','F','Quote (no frame shape, quote-mark style, alignment)',
 'Quotes in speech bubbles with large hanging quote marks: the quote payload cannot take a callout frame, quote marks or centered alignment, so the slide is a shape with runs.',
 'D06-14 D08-09 D11-11', 'D17-07 D09-05', 'none','FR + LH')
gap('G52','F','pattern preset scale',
 'Pattern fills have a fixed scale (graph-paper grid finer than the original).',
 'D02-04', '', 'none','FR (minor)')
gap('G53','X','arrangement numbered (agenda badges) export',
 'Numbers drawn by the agenda/numbered arrangement export as text runs in separate shapes, not native auto-numbering (a plain list with numbering does export as native numbered paragraphs: D11 s-09, D13 s-02).',
 'D07-02 D08-02', 'D10-02', 'partial: opf#1292 (native body text)','engine (export)')
gap('G54','X','point-anchored overlays export as plain positioned shapes',
 'Callouts and labels anchored to chart points export as free shapes, not chart labels or a group with the chart; they will not follow a chart edit in PowerPoint.',
 'D10-08 D16-06', 'D15-07 D17-10 D04-05 D13-06', 'partial: opf#1295, opf#1113','engine (export)')
gap('G55','X','measured body text (one text box per wrapped line)',
 'Default export writes each wrapped line as its own text box (35 p:sp on D17 s-04); looks match, editing does not (--body-text native exists as opt-in).',
 'D17-04', '', 'partial: opf#1292 (owner decision pending)','engine (export)')
