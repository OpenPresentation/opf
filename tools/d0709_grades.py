# Writes grades.json for D07, D08, D09 recreations (content authored by hand in this script).
import json, sys, os
root = sys.argv[1]
def g(deck, slide, kind, why, grade, authored, lines, diffs, pptx_find, native, pnotes, fix):
    return {"deck": deck, "slide": slide, "kind": kind, "whyChosen": why, "grade": grade, "authored": authored, "opfLines": lines,
            "differences": [dict(what=w, cause=c, key=k, severity=s) for (w, c, k, s) in diffs],
            "pptx": {"findings": pptx_find, "nativeObjects": native, "notes": pnotes}, "wouldFix": fix}
TYPE = "pptx/typeface-not-office-safe (info, deck-wide)"
D07 = [
 g("D07",1,"cover","Title slide: full-slide picture, right-aligned display title with one colored word, short rule under the title","close","intended",15,[
   ("Original is one full-slide picture (photo plus ribbons baked in) and text; reproduced as an image background with appearance light. Title draws about 25% smaller than the original's ~100 px cap size: a run fontSize 72 on the title is not honored (title is fitted by the layout)","R","Slide.title TextRun.fontSize","visible"),
   ("Eyebrow (tag) draws bold, letter-spaced and in the primary color; the original is regular weight, muted gray, no tracking","F","tag style (weight, color, tracking)","visible"),
   ("Rule under the title: layout rule is drawn above a title only; drawn here as an overlay rect","F","layout HeadingRegion.rule position","minor"),
   ("Subtitle drawn in body text color, larger; original is muted gray","F","subtitle color role","minor")],
   [TYPE],"all","Background picture exported as native slide background (p:bg blipFill); text and rule native shapes.",
   "title: {size: display} or honor run fontSize on titles; tag: {style: plain}  e.g.\n  design: {tagStyle: muted}\n  title: [{text: 'The Future', fontSize: 72}]"),
 g("D07",2,"split panel: big number + numbered list","Two-tone split slide: light panel with a giant serif metric, dark panel with title and a ruled numbered list","close","mixed",26,[
   ("Light left panel on a dark slide needed a back-layer overlay rect; the format has no per-region background/variant, so validation thinks the left text sits on the dark background (two false text-contrast warnings)","F","Region.variant / Region.fill","visible"),
   ("Big metric written as a text block with run fontSize 108 and color; drawn at ~75 px cap instead of ~120 px","R","TextRun.fontSize in a lead region","visible"),
   ("Numbered list: arrangement numbered draws plain '01' digits, not small filled accent squares with a digit; descriptions drawn in a low-contrast gray","F","arrangement numbered badge style (square, filled)","visible"),
   ("Accent rule under the title missing (layout rule:true gave none here)","R","HeadingRegion.rule","minor"),
   ("Ribbon picture (transparent PNG in the original) drawn as stroked custom paths instead","F","none needed (a picture would do)","minor")],
   [TYPE],"all","Paths exported as a:custGeom; list numbers as text runs, not buAutoNum.",
   "regions: [{name: lead, size: 0.46, variant: light1}]  # a region drawn on its own surface\nlayout region numbered: {badge: square}"),
 g("D07",5,"line chart + KPI tiles","Chart kind on dark: line chart with markers plus three stacked metric tiles, the first accent-filled","close","intended",30,[
   ("Chart heading sits at the top-left in the original; OPF puts it as a small caption under the chart","F","Chart.title (heading above the plot)","visible"),
   ("First tile should be accent (blue) filled, others light gray with dark text; emphasis:true draws the first tile light gray, the others dark surface cards","F","per-block card fill (Block.fill / surface)","visible"),
   ("contentBox puts the chart in a card too; the original chart has no card","F","contentBox per block","visible"),
   ("Blue series lightened automatically for 3:1 contrast (opf/chart-colors-adjusted); original keeps 2.8:1","R","chart.colors (forced contrast adjustment)","minor")],
   [TYPE],"all","Native c:chart line chart; tiles native shapes.",
   "blocks: [{metric: {...}, card: {fill: accent1}}]\nchart: {title: 'Global market size', titlePosition: top-start}"),
 g("D07",6,"dashboard: KPI cards + column + doughnut","Dashboard kind: four metric cards, a column chart with one highlighted bar, a doughnut with legend","close","intended",34,[
   ("Metric values drawn in primary blue and centered vertically; original values are near-black, left aligned at the top of each card","F","metric value color role","visible"),
   ("contentBox boxes the two charts too; original charts sit on the slide","F","contentBox per block","visible"),
   ("Highlight draws other bars in neutral gray; original uses a slate accent for the other bars (highlight has no color for the rest)","F","chart.highlight.mutedColor","visible"),
   ("Doughnut labels inside the ring at small size; original puts large percentages outside the ring ('outside-end' not allowed for doughnut)","F","doughnut dataLabels.position outside","visible"),
   ("Light slice colors darkened for contrast (opf/chart-colors-adjusted)","R","chart.colors","minor"),
   ("Engine adds a series heading 'Assets by year' above the column chart","R","(implicit chart title from column name)","minor")],
   [TYPE],"all","Two native c:chart objects.",
   "chart: {type: doughnut, dataLabels: {position: outside-end}}\nchart.highlight: {categories: ['2025'], others: accent2}"),
 g("D07",7,"process diagram (interlocking rings)","Hardest diagram: four ring arcs that interlock in a wave, dashed guide circles, labels above and below","close","drawn",23,[
   ("No arrangement draws interlocking open rings; layout cycle draws a ring with arrows. Drawn as four blockArc presets plus dashed ellipses and text boxes: a reader sees the same design, but it is not a diagram object","F","arrangement: linked-rings (or a cycle variant)","visible"),
   ("Arc ends are square; the original has rounded caps on the ring ends","F","blockArc has no rounded end (needs stroked arc with cap round)","minor")],
   [TYPE],"all","blockArc presets exported natively (prstGeom blockArc), editable.",
   "layout: process\nregion arrangement: rings  # alternating up/down open rings, last one highlighted"),
 g("D07",8,"bubble chart + numbered notes","Chart kind with no OPF type: bubbles placed by risk and return on a grid with labels beside bubbles","close","drawn",31,[
   ("No bubble chart type (chart.type has scatter but no bubble size); drawn as ellipses over a grid-pattern rect and arrow lines. Not a chart: no data, no axis","F","chart.type: bubble (mapping.size)","essential"),
   ("Labels beside bubbles are centered in their boxes; overlay shape text has no paragraph alignment","F","OverlayShape.align / text alignment","minor"),
   ("Big serif numbers 01-03 with thin rules between notes: rules missing (listStyle rows did not apply to text blocks)","F","divider between stacked text blocks","minor")],
   [TYPE],"all","All native shapes; grid as a:pattFill lgGrid.",
   "chart: {type: bubble, data: {columns: [Sector, Risk, Return, Size], rows: [...]}, mapping: {x: Risk, series: [Return], size: Size}, dataLabels: {content: [category], position: right}}"),
 g("D07",9,"team (picture layout)","Picture layout: four square portraits with accent frames, centered names and roles, full-slide decorative background","close","intended",23,[
   ("Names drawn bold and left aligned under the photos; original names regular weight, centered (contentAlignment center did not center them)","R","design.contentAlignment on team layout","visible"),
   ("Portrait frames get rounded corners; original square","F","image corner radius","minor"),
   ("Original background is a full-slide picture with ribbons; reproduced as an image background","—","","minor")],
   [TYPE],"all","Four native p:pic with outlines; background picture as slide background.",
   "design: {contentAlignment: center}  # applied to team names\nimage: {..., radius: 0}"),
 g("D07",10,"waterfall chart","Office 2016 chart construct on dark: waterfall with a highlighted total bar","close","intended",20,[
   ("Chart heading above the plot in the original; OPF draws it as a caption under the chart","F","Chart.title","visible"),
   ("Value axis shown; original hides it and keeps only gridlines","F","chart.axes.value.visible","visible"),
   ("Data labels plain numbers above bars; original writes currency labels inside the bars ($400k)","F","dataLabels.position inside / number format per point","minor"),
   ("Total bar color: set by colors[2] by palette index; works but the meaning is positional","F","waterfall totals: explicit total flag","minor")],
   [TYPE],"all","Native chartex waterfall (cx:chart) in mc:AlternateContent with a picture fallback for older apps.",
   "chart: {type: waterfall, title: '...', axes: {value: false}, dataLabels: {position: inside, format: '$0.0,\"k\"'}}"),
]
D08 = [
 g("D08",1,"cover","Title slide: full-slide illustration picture, three-line white title at left, presenter name at bottom","close","intended",11,[
   ("Cover layout draws an automatic dark scrim over the picture unless an overlay is given; needed overlay opacity 0 to turn it off","R","ImageBackground.overlay (auto scrim)","visible"),
   ("Title drawn smaller and lower, with an accent rule above it; original title larger, vertically centered, no rule","F","cover title size / rule off","visible"),
   ("Footer 'speaker name' drawn faint (muted color, 1.9:1 per validator); footer text color cannot be set (footer text is a string)","F","HeaderFooterItem.text runs / color","visible")],
   [TYPE],"all","Background picture as native slide background.",
   "design: {footer: {start: {text: [{text: 'Speaker name', color: light1}]}}}"),
 g("D08",2,"agenda beside picture","Agenda kind: illustration left, title with a rule under it, six numbered entries with filled badges","close","mixed",13,[
   ("Badges are filled circles; original uses small rounded squares","F","numbered arrangement badge shape","minor"),
   ("Badge color needed a reordered accent variant (ColorVariant accents) to become orange; works","—","","minor"),
   ("Thin rule under the heading drawn as an overlay line","F","HeadingRegion.rule below title","minor"),
   ("Title and list larger than the original's small title","R","","minor")],
   [TYPE],"all","Native shapes and picture; numbers as text, not buAutoNum.",
   "layout title region: {rule: below, ruleWidth: full}\narrangement: numbered, badge: roundedSquare"),
 g("D08",4,"picture + three cards","Picture bleed at the start, three orange cards each with a number circle straddling the left edge","close","mixed",16,[
   ("Card text centered; original left aligned. Shape text has no paragraph alignment","F","ShapeBlock.align (a:pPr algn)","visible"),
   ("Number circles anchored with 'at' straddle the edge correctly, but the digit draws low and the finding text-overflow fires for one digit in a 40 px circle","R","OverlayShape.text in a small ellipse","visible"),
   ("Card heading font weight/size from runs; okay","—","","minor")],
   [TYPE, "pptx/text-overflow x3 (badge digits)"],"all","Picture native p:pic; cards roundRect.",
   "{shape: roundRect, align: start, text: [...]}"),
 g("D08",5,"metric tiles","Metrics kind: 2x2 tiles on yellow, one dark tile, eyebrow above centered title, illustration overlapping a tile","close","intended",16,[
   ("Metric values drawn in primary blue; original near-black","F","metric value color role","visible"),
   ("White tiles needed a whole slide-level color scheme copy with surface #FFFFFF; a per-slide surface override alone is not possible without restating the scheme","F","design.surface override","minor"),
   ("Illustration overlapping the corner of a tile cannot be placed: an image cannot be an overlay or be placed freely","F","OverlayShape image fill / free picture placement","visible")],
   [TYPE],"all","Native shapes.",
   "shapes: [{image: './face.png', x: 0.8, y: 0.74, width: 0.14, height: 0.2}]"),
 g("D08",7,"pie chart beside statement","Chart kind: statement title at left, large pie with in-slice category and percent labels","close","intended",15,[
   ("Pie colors (yellow, orange) are darkened automatically for 3:1 contrast against the cream background; the chart looks olive and rust instead of the bright palette (opf/chart-colors-adjusted). Author cannot opt out","R","chart.colors (forced contrast adjustment)","essential"),
   ("Labels small, one line 'category, percent'; original two lines with a large percent","F","dataLabels per-part size / line break separator","visible")],
   [TYPE],"all","Native c:chart pie.",
   "chart: {colors: [accent3, accent2, accent1], colorContrast: keep, dataLabels: {content: [category, percent], separator: '\\n', emphasize: percent}}"),
 g("D08",8,"calendar (table)","Hardest: a month calendar as a 5x5 grid, day number at top right and event label centered in colored cells","close","intended",42,[
   ("A cell has one alignment: the day number and the event label cannot be aligned differently (top-right number, centered label)","F","per-paragraph alignment in table cells","visible"),
   ("Rows drawn shorter than in the original; table row height cannot be set","F","Table row height","visible"),
   ("Header row shaded by default; needed styled header cells to remove it","—","","minor"),
   ("Day numbers at 8 pt trip opf/min-font-size (11 pt floor) 25 times; table overflow warning","R","composition.minFontSizePx vs explicit run sizes","minor")],
   [TYPE, "pptx/text-overflow /slides/5/table"],"all","Native a:tbl with cell fills.",
   "table: {rowHeight: 0.12, rows: [[{value: [{text: '1', align: end}, {text: 'Kickoff', align: center}]}]]}"),
 g("D08",9,"quotes in speech bubbles","Quote kind drawn as two colored speech-bubble callouts with large bold quote text and attribution inside","close","mixed",13,[
   ("Quote text centered and fitted smaller; original left aligned and larger","F","ShapeBlock text alignment","visible"),
   ("Attribution placed by overlay inside the bubble; quote payload has no bubble frame, so the quote is a shape with runs, not a quote","F","quote.frame: wedgeRectCallout","visible"),
   ("Colored quote marks done with runs; works","—","","minor")],
   [TYPE, "pptx/text-overflow x2 (attribution boxes)"],"all","wedgeRectCallout native shapes.",
   "quote: {text: '...', attribution: Nora, role: Studio Lead, frame: {shape: wedgeRectCallout, fill: '#56C6F2'}}"),
 g("D08",10,"link cards with icons","Card grid: three cream cards on purple, each an icon chip in its own color, small label, heading, detail, divider and link","not possible","intended",22,[
   ("contentBox on a colored slide draws each leaf block as its own translucent box, not one card per group; cards do not fill the height","F","group card (Group.card / per-group surface)","essential"),
   ("Icon chips sit outside the cards and all take the primary color; original chips are blue, green and orange inside the cards","F","icon chip color per group","visible"),
   ("Small label above the heading had to be dropped to keep the icons from being dropped (opf/icon-dropped)","R","icon-dropped","visible"),
   ("Link drawn underlined in hyperlink color; the decorative yellow face peeking behind the first card cannot be placed","F","OverlayShape image","minor")],
   [TYPE],"all","Icons exported as custGeom vector shapes; links as hlinkClick.",
   "blocks: [{card: {fill: light1, radius: 12}, icon: {name: 'lucide:play', chip: accent1}, blocks: [...]}]"),
]
D09 = [
 g("D09",1,"cover","Title slide: photo on the left half, yellow right half with a giant three-line serif title","close","intended",12,[
   ("Cover layout puts the title low and smaller with an accent rule above it; original title fills the panel height, no rule","F","cover title size / anchor","visible"),
   ("Image placement start 0.49 and variant accent1 reproduce the split exactly","—","","minor")],
   [TYPE],"all","Native picture and text.",
   "layout: cover, design: {titleSize: display-xl, titleAnchor: middle, rule: false}"),
 g("D09",2,"doughnut beside summary","Chart kind on dark: eyebrow, title, divider, paragraph at left; doughnut with outside labels and a heading","close","intended",19,[
   ("Doughnut labels cannot go outside; labels inside show percent only (pptx/chart-option-adapted drops category)","F","doughnut dataLabels.position outside-end","visible"),
   ("Chart heading above the doughnut: caption drawn tiny and nearly invisible under the chart","F","Chart.title","visible"),
   ("Paragraph under the title written as subtitle (smaller than original); divider between title and paragraph not possible","F","heading divider","minor")],
   [TYPE, "pptx/chart-option-adapted x2 (label position and content)"],"all","Native c:chart doughnut.",
   "chart: {type: doughnut, title: Donor Funding, dataLabels: {content: [category, percent], position: outside-end}}"),
 g("D09",3,"bento metrics with gauges + photo","Hardest: bento grid of five tiles of different sizes and fills, two ring gauges, photo at the right","close","intended",23,[
   ("Gauges draw as a half-circle dial with 0%/100% ticks; original is a full ring with the value in the center","F","metric.gauge.shape: ring","visible"),
   ("Tile fills differ per tile (yellow, dark, gray); only one tile can be emphasized and the rest share the surface","F","per-block card fill","visible"),
   ("Metric values drawn in primary yellow on gray (contrast warning); original values dark","F","metric value color role","visible"),
   ("Label above the value (eyebrow) in the original tiles; OPF puts the label under the value","F","metric label position","visible"),
   ("Photo is boxed by contentBox; original photo bleeds without a card","F","contentBox per block","minor")],
   [TYPE],"all","Gauges exported as native blockArc shapes; tiles native.",
   "metric: {value: 0.84, format: '0%', gauge: {max: 1, shape: ring}, labelPosition: top, card: {fill: accent1}}"),
 g("D09",4,"radial ribbon diagram","Diagram drawn from a big circle to four colored ribbons with numbered labels, text band at the foot","close","drawn",20,[
   ("No arrangement for 'one hub fanning out to N bands'; drawn as four custom paths in slide coordinates plus ellipses and text boxes","F","arrangement: fan-out / hub list","visible"),
   ("Labels centered in their boxes, not left aligned; digits fitted small","F","OverlayShape text alignment","minor"),
   ("Slide has no title (title is inside the circle); validator warns missing title and empty slide","R","opf/empty-slide on a drawn slide","minor")],
   [TYPE],"all","custGeom paths and native shapes.",
   "layout: list, region arrangement: hub  # first entry in the hub circle, the rest as bands"),
 g("D09",7,"status grid (table) + photo","Title on a full-width color band; rows of status labels with colored goal boxes; photo at the right","close","intended",23,[
   ("Title band drawn as a back-layer overlay rect; no title-area fill in the format","F","HeadingRegion fill / title band","minor"),
   ("Goal boxes are table cells: no rounded corners, row height cannot be set, gaps between cells via thick borders come out thin","F","Table row height, cell spacing, cell radius","visible"),
   ("Empty cells pick up a gray fill","R","table default banding with empty cells","minor")],
   [TYPE],"all","Native a:tbl and p:pic.",
   "table: {cellSpacing: 10, rowHeight: 0.14, cellRadius: 6}"),
 g("D09",10,"word panel + statement","Dark inset panel with four large yellow words separated by rules, title and paragraph at the right","close","mixed",20,[
   ("Words left aligned and at the top of the panel; original centered and spread over the panel height","F","per-region alignment and distribution","visible"),
   ("Title smaller and paragraph smaller than the original's display sizes; divider under title missing","F","title size / heading divider","visible")],
   [TYPE],"all","Native shapes.",
   "regions: [{name: lead, contentAlignment: center, distribute: true}]"),
 g("D09",11,"closing with three icon columns","Closing kind: eyebrow, huge centered title, three icon chips with heading and description","close","intended",15,[
   ("Icon chips small at the left of each column; original large centered chips","F","group icon size / position","visible"),
   ("Title drawn about 40% smaller than the original display title","R","closing title size","visible")],
   [TYPE],"all","Icons as custGeom vector shapes.",
   "group: {icon: 'lucide:globe', iconSize: large, iconPosition: center}"),
]
for D, rows in (("D07", D07), ("D08", D08), ("D09", D09)):
    with open(os.path.join(root, D, "grades.json"), "w") as f:
        json.dump(rows, f, indent=1, ensure_ascii=False)
    print(D, len(rows), [r["grade"] for r in rows])
