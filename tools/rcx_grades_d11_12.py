import json, sys
base = sys.argv[1]
D11 = [
 {"deck":"D11","slide":1,"kind":"title + illustration","whyChosen":"Title slide: solid accent background, serif title centered vertically at the start, line-art illustration at the end.","grade":"close","authored":"intended","opfLines":23,
  "differences":[
   {"what":"A custom layout record was needed for a middle-anchored title (built-in cover anchors bottom with a rule).","cause":"F","key":"layouts.cover title anchor","severity":"minor"},
   {"what":"Title weight: heading is drawn bold by default; bold:false on the run gives regular, while the original is a medium weight (no medium face bundled for Lora).","cause":"F","key":"fontScheme heading weight","severity":"minor"},
   {"what":"Subtitle drawn larger than the original's small caption-size line.","cause":"R","key":"subtitle size","severity":"minor"}],
  "pptx":{"findings":["pptx/native-body-fallback: the wrapped title is exported as separate text boxes, not the Title placeholder"],"nativeObjects":"all","notes":"title not a placeholder in PowerPoint"},
  "wouldFix":"{\"fontScheme\":{\"major\":\"Lora\",\"headingWeight\":500}} plus a cover layout option {\"design\":{\"titleAnchor\":\"middle\"}}"},
 {"deck":"D11","slide":3,"kind":"table-like label/description rows with picture","whyChosen":"Three rows of a filled label cell and an outlined description cell, with a picture taking the third column of the first row only.","grade":"close","authored":"mixed","opfLines":203,
  "differences":[
   {"what":"Three one-row tables were needed (one table cannot hold a picture in one cell); rows do not stretch to equal heights, so the rows are shorter and unevenly spaced.","cause":"F","key":"table cell image / row height","severity":"visible"},
   {"what":"No gap between the label and description cells (the original has 10 px gutters); table has no cell spacing key.","cause":"F","key":"table.cellSpacing","severity":"visible"},
   {"what":"Column widths follow the content (label column narrower in some rows); no key fixes table column widths.","cause":"F","key":"table column widths","severity":"visible"}],
  "pptx":{"findings":["three native a:tbl tables, picture native"],"nativeObjects":"all","notes":""},
  "wouldFix":"{\"table\":{\"widths\":[0.41,0.59],\"cellSpacing\":10,\"rowHeight\":\"fill\",\"rows\":[[...,{\"image\":\"asset:lamp\"}]]}}"},
 {"deck":"D11","slide":4,"kind":"timeline (alternating)","whyChosen":"Agenda drawn as a horizontal timeline with events alternating above and below, each with a colored numbered badge, title and duration.","grade":"close","authored":"intended","opfLines":31,
  "differences":[
   {"what":"No numbered colored badges per event; markers are small dots in one color. No key gives a timeline event its own color or a numbered marker.","cause":"F","key":"timeline event color / numbering","severity":"visible"},
   {"what":"Labels centered over the marker instead of starting beside a badge at the top of a stem; durations above the titles instead of below.","cause":"R","key":"timeline label arrangement","severity":"visible"},
   {"what":"The axis does not run edge to edge and the events are compressed into the middle third of the slide height.","cause":"R","key":"layout timeline","severity":"minor"}],
  "pptx":{"findings":["native shapes and text, no SmartArt"],"nativeObjects":"all","notes":""},
  "wouldFix":"{\"timeline\":[{\"when\":\"10 min\",\"what\":\"Opener\",\"color\":\"accent1\"}],\"design\":{\"timelineMarkers\":\"numbered\"}}"},
 {"deck":"D11","slide":5,"kind":"numbered card row","whyChosen":"Four white cards on a terracotta slide, each with a numbered circle badge straddling its top edge.","grade":"close","authored":"mixed","opfLines":121,
  "differences":[
   {"what":"Cards stretch to the full body height; the original cards are short and vertically centered. No key sizes a card to its content in a row.","cause":"R","key":"composition row stretch / card height","severity":"visible"},
   {"what":"Badges are overlay shapes anchored at each card (works well) but they overlap the card heading: the card has no top inset for a badge.","cause":"F","key":"badge on card","severity":"visible"},
   {"what":"Card heading is bold body face at near body size; original heading is larger and regular weight.","cause":"F","key":"lead-line style","severity":"minor"},
   {"what":"design.variant accent5 made the cards transparent outlines; the hex background plus contentBox was needed for white cards.","cause":"R","key":"design.variant accentN with contentBox","severity":"minor"}],
  "pptx":{"findings":["roundRect cards and native ellipse badges"],"nativeObjects":"all","notes":"card corners rounded; original square"},
  "wouldFix":"{\"blocks\":[{\"text\":\"...\",\"badge\":\"1\"}],\"design\":{\"card\":{\"radius\":0,\"height\":\"content\"}}}"},
 {"deck":"D11","slide":8,"kind":"chevron process with badges and notes","whyChosen":"Five colored chevrons with numbered badges above and a description under each.","grade":"close","authored":"mixed","opfLines":263,
  "differences":[
   {"what":"Step label inside each chevron is centered; original starts it at the left. No horizontal alignment for shape text.","cause":"F","key":"shape text align","severity":"visible"},
   {"what":"Shape text grows (one size for all siblings) to about twice the original's label size.","cause":"R","key":"shape text growth","severity":"visible"},
   {"what":"Large gap between chevrons and the descriptions (column weights cannot express 'chevron height then text').","cause":"R","key":"composition column with shape","severity":"minor"},
   {"what":"Layout 'chevrons' could not be used: it takes one items list without descriptions and without per-step colors.","cause":"F","key":"layout chevrons items description/color","severity":"visible"}],
  "pptx":{"findings":["native chevron presets and ellipses"],"nativeObjects":"all","notes":"not SmartArt (drawn as shapes)"},
  "wouldFix":"{\"layout\":\"chevrons\",\"items\":[{\"text\":\"Read\",\"description\":\"Read the passage.\",\"color\":\"accent1\"}],\"numbering\":\"arabic\"}"},
 {"deck":"D11","slide":9,"kind":"ruled numbered list beside title","whyChosen":"Title beside a list of four entries with colored square number badges, separated by hairline rules.","grade":"close","authored":"intended","opfLines":27,
  "differences":[
   {"what":"Numbers are plain '1.' text; original uses small filled squares, each in a different accent color, with the digit in white.","cause":"F","key":"numbering marker style (badge, per-item color)","severity":"visible"},
   {"what":"Heading column about 2/5 wide (original about 1/3); title smaller than original.","cause":"F","key":"titlePosition start column share","severity":"minor"}],
  "pptx":{"findings":["native numbered paragraphs (buAutoNum arabicPeriod)"],"nativeObjects":"all","notes":""},
  "wouldFix":"{\"numbering\":{\"style\":\"arabic\",\"marker\":\"square\",\"colors\":[\"accent1\",\"accent2\",\"accent3\",\"accent6\"]}}"},
 {"deck":"D11","slide":11,"kind":"quote in speech bubble","whyChosen":"Large serif question in a white speech-bubble card on a blue slide, with oversized colored quote marks.","grade":"close","authored":"mixed","opfLines":32,
  "differences":[
   {"what":"The bubble is a back-layer wedgeRectCallout overlay; the quote block itself cannot take a callout-shaped card.","cause":"F","key":"quote card shape","severity":"minor"},
   {"what":"Quote is start-aligned and smaller; original is centered with large accent-colored hanging quote marks.","cause":"F","key":"quote.alignment / quote mark style","severity":"visible"},
   {"what":"Layout 'quote' moved the slide onto a surface variant and put the title inside the bubble; dropped the layout and placed the quote automatically.","cause":"R","key":"layout quote with background","severity":"minor"}],
  "pptx":{"findings":["native wedgeRectCallout"],"nativeObjects":"all","notes":""},
  "wouldFix":"{\"quote\":{\"text\":\"...\",\"align\":\"center\",\"marks\":\"hanging\",\"card\":\"wedgeRectCallout\"}}"}
]
D12 = [
 {"deck":"D12","slide":1,"kind":"title over photo with diagonal panels","whyChosen":"Full-bleed photo with two translucent diagonal tinted panels; large white title at the start.","grade":"close","authored":"mixed","opfLines":52,
  "differences":[
   {"what":"Title set smaller and on one line where the original breaks it over three lines at about 80 pt; no key forces the display size.","cause":"R","key":"title size on cover","severity":"visible"},
   {"what":"Diagonal panels are back-layer custom paths with opacity: they work, but the left panel in the original is a blurred, frosted tint of the photo (no backdrop blur key).","cause":"F","key":"shape backdrop blur","severity":"minor"}],
  "pptx":{"findings":["background picture native, panels native custGeom with alpha"],"nativeObjects":"all","notes":""},
  "wouldFix":"{\"shapes\":[{\"path\":\"...\",\"fill\":\"#2E5A50\",\"opacity\":0.6,\"backdropBlur\":12}]}"},
 {"deck":"D12","slide":4,"kind":"bento: statement + donut + bar + metric","whyChosen":"Mixed dashboard: dark statement card, donut KPI, bar chart, big metric with caption.","grade":"close","authored":"intended","opfLines":148,
  "differences":[
   {"what":"Statement card is teal: the emphasis card uses dark2, which this deck had to set to teal for the dark slides' cards; no per-block card fill.","cause":"F","key":"block card fill","severity":"visible"},
   {"what":"Donut has no value in its hole; an overlay text was added and the hole is smaller than the original ring.","cause":"F","key":"chart doughnut center label / hole size","severity":"visible"},
   {"what":"Statement text starts at the card top; original centers it vertically and sets it larger.","cause":"F","key":"text anchor in card","severity":"minor"},
   {"what":"Metric value in accent color, original in near-black; label order differs.","cause":"F","key":"metric value color","severity":"minor"}],
  "pptx":{"findings":["doughnut and bar written as native charts"],"nativeObjects":"all","notes":""},
  "wouldFix":"{\"chart\":{\"type\":\"doughnut\",\"hole\":0.75,\"centerLabel\":\"value\"}} and {\"text\":\"...\",\"card\":{\"fill\":\"dark1\"}}"},
 {"deck":"D12","slide":6,"kind":"hub and spoke","whyChosen":"Center circle with four text groups in the corners joined by dashed connectors with dot ends.","grade":"close","authored":"mixed","opfLines":139,
  "differences":[
   {"what":"Hub circle small: a shape block takes the size of its grid cell (1/3 x 1/3); original hub about 35% of slide height.","cause":"F","key":"shape block size in cell grid","severity":"visible"},
   {"what":"Original has no slide title (the hub is the title); OPF warns without one, so a title was added.","cause":"F","key":"title optional on diagram slide","severity":"visible"},
   {"what":"Dot ends of the connectors (oval arrowheads, small) are hard to see; connectors run to the block edges, not to a point beside the text.","cause":"R","key":"stroke.start oval","severity":"minor"},
   {"what":"Corner text drawn larger and bold-heading/regular-body; close in structure.","cause":"R","key":"text size","severity":"minor"}],
  "pptx":{"findings":["four native p:cxnSp straightConnector1, glued to shapes"],"nativeObjects":"all","notes":""},
  "wouldFix":"{\"layout\":\"hub\",\"items\":[\"center\",\"a\",\"b\",\"c\",\"d\"]} or a shape block 'size' fraction of the slide"},
 {"deck":"D12","slide":7,"kind":"floating step chart + photo","whyChosen":"Chart of floating bars rising step by step with cumulative labels, photo with rounded corners at the end edge.","grade":"close","authored":"intended","opfLines":64,
  "differences":[
   {"what":"Waterfall labels show signed changes (+4, +14) instead of the running level (28, 42); first bar starts at zero instead of floating.","cause":"F","key":"waterfall label content cumulative","severity":"visible"},
   {"what":"Photo bleeds to the edge with no rounded corners or inset; original is inset with rounded corners (placement + shape roundRect did not round the bled frame).","cause":"R","key":"image placement with shape roundRect","severity":"visible"}],
  "pptx":{"findings":["waterfall written as native chartex (cx:chart) with an SVG fallback picture"],"nativeObjects":"all","notes":"chartex requires PowerPoint 2016+"},
  "wouldFix":"{\"chart\":{\"type\":\"waterfall\",\"dataLabels\":{\"content\":[\"total\"]}}}"},
 {"deck":"D12","slide":9,"kind":"icon tiles","whyChosen":"Four large icon tiles (white icon on teal square) with heading and centered description.","grade":"close","authored":"intended","opfLines":67,
  "differences":[
   {"what":"Icons sit on a small round chip; original uses a large rounded square tile (about 160 px) with a big white icon. No icon size/shape key.","cause":"F","key":"group icon chip size/shape","severity":"visible"},
   {"what":"Text start-aligned; original centered under the tile.","cause":"F","key":"group content alignment","severity":"visible"},
   {"what":"First attempt (items with icon + description) drew 2x2 cards whose descriptions were nearly invisible (dark text on teal card, no contrast warning).","cause":"R","key":"items with icon, dark variant","severity":"visible"}],
  "pptx":{"findings":["icons as native custGeom shapes"],"nativeObjects":"all","notes":""},
  "wouldFix":"{\"icon\":\"tabler:mood-smile\",\"iconStyle\":{\"size\":\"large\",\"shape\":\"roundRect\"},\"design\":{\"contentAlignment\":\"center\"}}"},
 {"deck":"D12","slide":10,"kind":"staggered tall cards with pattern","whyChosen":"Three tall cards, the middle one offset down, each with a radiating-line decoration and text at different positions.","grade":"close","authored":"intended","opfLines":24,
  "differences":[
   {"what":"Cards cannot be offset (staggered) vertically; all three align top and bottom.","cause":"F","key":"block offset in row","severity":"visible"},
   {"what":"Radiating-line decoration missing (would need a picture or many path overlays).","cause":"F","key":"card decoration","severity":"visible"},
   {"what":"Middle card text at top, original at bottom of the card.","cause":"F","key":"text anchor in card","severity":"minor"}],
  "pptx":{"findings":["roundRect cards and text"],"nativeObjects":"all","notes":""},
  "wouldFix":"{\"composition\":{\"mode\":\"row\",\"stagger\":0.2}} and {\"text\":\"...\",\"anchor\":\"bottom\"}"},
 {"deck":"D12","slide":11,"kind":"comparison table","whyChosen":"Table filling the right of the slide: teal header row, cream body, centered cells with thin gridlines, title beside.","grade":"close","authored":"intended","opfLines":204,
  "differences":[
   {"what":"Rows are content height; the original rows are tall and the table fills the slide height. No row height key.","cause":"F","key":"table row height / fill","severity":"visible"},
   {"what":"Every cell needed its own style object (fill, color, align, anchor) since there is no table-level style; 204 lines for 20 cells.","cause":"F","key":"table.style (header/body defaults)","severity":"minor"},
   {"what":"Header text drawn bold; original regular weight.","cause":"R","key":"columns style bold default","severity":"minor"}],
  "pptx":{"findings":["native a:tbl"],"nativeObjects":"all","notes":""},
  "wouldFix":"{\"table\":{\"style\":{\"header\":{\"fill\":\"accent1\",\"bold\":false},\"body\":{\"fill\":\"light1\",\"align\":\"center\"},\"rowHeight\":\"fill\"}}}"}
]
json.dump(D11, open(base + '/D11/grades.json', 'w'), indent=2)
json.dump(D12, open(base + '/D12/grades.json', 'w'), indent=2)
print(len(D11), len(D12))
