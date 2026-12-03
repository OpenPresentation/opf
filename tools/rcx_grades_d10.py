import json, sys
P = {"nativeObjects": "all"}
G = [
 {"deck":"D10","slide":1,"kind":"title / split cover","whyChosen":"Title slide: photo bleeding to the left half, accent color panel with very large display title.","grade":"close","authored":"intended","opfLines":27,
  "differences":[
   {"what":"Display title drawn smaller than authored: the run fontSize 72 is capped by the heading fit; the original title is about 75 pt and fills the panel width.","cause":"R","key":"title[].fontSize","severity":"visible"},
   {"what":"Built-in cover layout anchors the title to the bottom with an accent rule and splits 50/50; a custom layout record (catalogs.custom) was needed to get a middle-anchored title and a 45/55 split.","cause":"F","key":"layouts.cover (no per-slide title anchor or media share)","severity":"minor"}],
  "pptx":{"findings":["no findings for this slide"],"nativeObjects":"all","notes":"picture + text boxes; slide background written as a solid fill"},
  "wouldFix":"Let a heading run's fontSize win over the fitted heading size when it fits: {\"title\":[{\"text\":\"Quarterly Results\",\"fontSize\":72}], \"design\":{\"titleFit\":\"authored\"}}"},
 {"deck":"D10","slide":2,"kind":"agenda","whyChosen":"Numbered agenda with the title in a darker side panel.","grade":"close","authored":"mixed","opfLines":79,
  "differences":[
   {"what":"Numbered badges are larger and joined by a vertical rule; entries sit higher and spread over more height.","cause":"R","key":"layout agenda","severity":"visible"},
   {"what":"The darker left panel needs a back-layer overlay rectangle; the format has no per-region background fill.","cause":"F","key":"region background / design.titlePanel","severity":"minor"},
   {"what":"Agenda entries in the heading font needed a fontFamily run override on every entry (no list-level font role).","cause":"F","key":"items font role","severity":"minor"}],
  "pptx":{"findings":["none specific"],"nativeObjects":"all","notes":"native numbered text and ellipse badges"},
  "wouldFix":"A list font role: {\"items\":[...], \"design\":{\"listFont\":\"heading\"}} and an agenda badge size option {\"design\":{\"badgeSize\":\"small\"}}"},
 {"deck":"D10","slide":3,"kind":"metrics bento","whyChosen":"Bento grid of KPI tiles of different sizes, one tile on the accent color, one photo tile.","grade":"close","authored":"intended","opfLines":68,
  "differences":[
   {"what":"Metric values are drawn in the accent color; the original big value is white (only one value is accent). No key sets a metric value color.","cause":"F","key":"metric.color / metric value run","severity":"visible"},
   {"what":"Metric labels drawn in the body font; original labels are in the serif heading face.","cause":"F","key":"metric label font role","severity":"minor"},
   {"what":"With contentBox the picture tile is drawn inset inside a card instead of filling the tile edge to edge; cards have rounded corners and a hairline border the original lacks.","cause":"F","key":"design.contentBox card radius/border, image bleed in card","severity":"visible"},
   {"what":"Heading line of the text tile drawn in the body font bold, not the serif heading face.","cause":"F","key":"paragraph lead-line font role","severity":"minor"}],
  "pptx":{"findings":["none specific"],"nativeObjects":"all","notes":"roundRect cards, text boxes, picture"},
  "wouldFix":"Per-metric value color and card style: {\"metric\":{\"value\":\"$4.2M\",\"label\":\"Revenue\",\"valueColor\":\"text\"}} and {\"design\":{\"card\":{\"radius\":0,\"stroke\":\"none\"}}}"},
 {"deck":"D10","slide":4,"kind":"column chart + photo","whyChosen":"Chart with one annotated point (value bubble on Q3) and one bar in a different shade, photo bleeding at the start edge.","grade":"close","authored":"intended","opfLines":89,
  "differences":[
   {"what":"The last bar is drawn in a darker olive in the original; a single-series chart cannot color one category (highlight mutes all others to gray instead).","cause":"F","key":"chart point color (per-category colors on a one-series column chart)","severity":"visible"},
   {"what":"Subtitle wraps onto two lines in the narrower heading column.","cause":"R","key":"subtitle with placement edge start","severity":"minor"},
   {"what":"Axis titles in the body font, not the serif face.","cause":"F","key":"chart font role","severity":"minor"}],
  "pptx":{"findings":["chart written as native c:barChart","measured: PPTX bar color is #8F9D00 while the preview draws #D9EF00 (the scheme color softened/darkened in the export only)"],"nativeObjects":"all","notes":"value bubble is a native ellipse anchored at the point"},
  "wouldFix":"chart.pointColors: {\"chart\":{\"type\":\"column\",\"pointColors\":{\"Q4\":\"accent5\"}}}"},
 {"deck":"D10","slide":5,"kind":"pie + side panel","whyChosen":"Pie chart with large in-slice labels for big slices and small outside labels for small slices, beside a colored side panel with icon chip, heading, rule and body.","grade":"close","authored":"mixed","opfLines":75,
  "differences":[
   {"what":"Slice labels are all one small size on one line; the original sets the two big slices' labels large (name over a very large percent) inside and the small ones outside.","cause":"F","key":"chart.dataLabels per point (size, position)","severity":"visible"},
   {"what":"Slice start angle differs (OPF starts at 12 o'clock); no key for the first slice angle.","cause":"F","key":"chart.firstSliceAngle","severity":"minor"},
   {"what":"Side panel needs a back-layer overlay rectangle; the short rule between heading and body has no key.","cause":"F","key":"region background, divider","severity":"minor"},
   {"what":"Icon chip drawn small (about 48 px vs 100 px).","cause":"F","key":"group icon size","severity":"minor"}],
  "pptx":{"findings":["native c:pieChart","measured: slice fills written darker than the preview (#D7E662 -> #919B42, #96B9BE -> #5C7E83)"],"nativeObjects":"all","notes":"the color shift is an export-only difference"},
  "wouldFix":"Per-point label overrides: {\"dataLabels\":{\"content\":[\"category\",\"value\"],\"points\":{\"Enterprise\":{\"position\":\"inside\",\"size\":\"large\"}}}}"},
 {"deck":"D10","slide":6,"kind":"diagram: converging bands","whyChosen":"Hardest slide: four colored bands that bend and converge into a circle (a stylized flow/funnel).","grade":"close","authored":"drawn","opfLines":143,
  "differences":[
   {"what":"Whole figure is free overlay shapes (four custom paths, four label boxes, one ellipse); no content kind says 'parts flowing into a total'. A drawn picture, not a diagram.","cause":"F","key":"diagram/arrangement for converging flow","severity":"visible"},
   {"what":"Band labels are centered in their boxes; the original starts them at one left edge. Shape text has no horizontal alignment key.","cause":"F","key":"shape text align","severity":"visible"},
   {"what":"Run fontSize in overlay text is not honored: sibling overlay shapes are set at one common size, so the circle label (authored 20 pt) and the band labels (15 pt) come out the same size.","cause":"R","key":"shapes[].text[].fontSize","severity":"visible"},
   {"what":"Missing slide title warning (the original has none).","cause":"F","key":"opf/missing-slide-title (warning only)","severity":"minor"}],
  "pptx":{"findings":["custGeom for the four bands (native)"],"nativeObjects":"all","notes":"all native shapes"},
  "wouldFix":"shape text alignment: {\"shape\":\"rect\",\"text\":\"Payroll\",\"align\":\"start\",\"padding\":{\"left\":160}} and honor run fontSize in overlays"},
 {"deck":"D10","slide":8,"kind":"dashboard: donut KPIs + annotated line chart","whyChosen":"Title-beside layout with two small donut KPI tiles and a line chart with two callouts (ringed value, pointer label).","grade":"close","authored":"mixed","opfLines":220,
  "differences":[
   {"what":"Small donut rings with the value inside are drawn as half-circle gauges with min/max tick labels (metric.gauge is the only KPI dial).","cause":"F","key":"metric.gauge shape: ring","severity":"visible"},
   {"what":"Category labels rotate 45 degrees at this chart width; original keeps them horizontal at a smaller size.","cause":"R","key":"chart category axis label fit","severity":"visible"},
   {"what":"Line is straight-segmented; original is smoothed.","cause":"F","key":"chart.smooth","severity":"minor"},
   {"what":"Overlay text in the value ring ignores the 11 pt run size and overflows the ring.","cause":"R","key":"shapes[].text[].fontSize","severity":"visible"},
   {"what":"Heading column is 2/5 of the slide (fixed); original about 1/3.","cause":"F","key":"titlePosition start column share","severity":"minor"},
   {"what":"Number format \"$0\\\"m\\\"\" (quoted literal) prints the quotes; plain \"$0m\" works.","cause":"R","key":"NumberFormat quoted literal","severity":"minor"}],
  "pptx":{"findings":["native c:lineChart","connector written as native p:cxnSp","gauges as native blockArc shapes"],"nativeObjects":"all","notes":"point-anchored overlays written as plain positioned shapes"},
  "wouldFix":"metric.gauge.style: {\"metric\":{\"value\":0.85,\"format\":\"0%\",\"gauge\":{\"max\":1,\"style\":\"ring\",\"ticks\":false}}}"},
 {"deck":"D10","slide":9,"kind":"KPI rings","whyChosen":"Four full progress rings with the percent inside and a label below.","grade":"close","authored":"drawn","opfLines":247,
  "differences":[
   {"what":"Intended attempt (four metric gauges) draws half arcs with 0%/110% tick labels and the value in accent color, which reads as a different design; the slide was redrawn as donut + blockArc overlay shapes plus text boxes (16 overlay shapes).","cause":"F","key":"metric.gauge style ring","severity":"essential"},
   {"what":"Values set smaller than authored (30 pt run size reduced to the sibling size).","cause":"R","key":"shapes[].text[].fontSize","severity":"visible"}],
  "pptx":{"findings":["donut and blockArc written as native presets with adjust values"],"nativeObjects":"all","notes":"rings are editable shapes but not data-driven"},
  "wouldFix":"{\"metric\":{\"value\":0.98,\"format\":\"0%\",\"label\":\"Operations\",\"gauge\":{\"style\":\"ring\",\"max\":1}}}"},
 {"deck":"D10","slide":12,"kind":"diagram: honeycomb","whyChosen":"Split slide (accent panel with title and text) plus three staggered hexagons with labels outside them.","grade":"close","authored":"drawn","opfLines":136,
  "differences":[
   {"what":"Hexagons and their outside labels are overlay shapes placed by coordinates; no arrangement says 'staggered honeycomb with labels outside'.","cause":"F","key":"arrangement honeycomb","severity":"visible"},
   {"what":"The heading column is fixed at 2/5 of the slide, so the accent panel had to widen from 1/3 to 2/5 to hold the title and text.","cause":"F","key":"titlePosition start column share","severity":"visible"},
   {"what":"Hexagon numbers drawn at the labels' size (sibling size rule overrides run fontSize).","cause":"R","key":"shapes[].text[].fontSize","severity":"minor"}],
  "pptx":{"findings":["native hexagon presets"],"nativeObjects":"all","notes":""},
  "wouldFix":"{\"design\":{\"titlePosition\":\"start\",\"titleColumn\":0.33,\"titlePanel\":\"accent1\"}}"}
]
json.dump(G, open(sys.argv[1], 'w'), indent=2)
print(len(G))
