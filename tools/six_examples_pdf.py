import sys, fitz
base, out = sys.argv[1], sys.argv[2]
W, H = 960, 620
CSS = """
* { font-family: sans-serif; color: #1c2430; }
h1 { font-size: 20px; margin: 0; }
p.sub { font-size: 10.5px; color: #5b6676; margin: 2px 0 0 0; }
h2 { font-size: 11px; letter-spacing: .5px; color: #0b5cab; margin: 0 0 4px 0; }
li, p { font-size: 10.5px; line-height: 1.35; margin: 0 0 4px 0; }
ul { margin: 0; padding-left: 14px; }
pre { font-family: monospace; font-size: 9px; background: #f1f4f8; padding: 6px; margin: 4px 0 0 0; line-height: 1.3; }
span.g { font-weight: bold; }
p.small { font-size: 9px; color: #5b6676; }
"""
items = [
 ("D01", 8, "1. Pricing columns", "Grade: close (looks nearly identical, but had to be drawn)",
  ["The three cards are free rectangles with centered text at hand-set positions. As a group of blocks, OPF gives every child its own card, and body text cannot be centered.",
   "The title cannot share its side column with the checklist under it.",
   "Minor: no short rule under the title; check marks sit on round chips."],
  "One card per group, with a text alignment the author can set.",
  '{ "group": { "card": true, "align": "center",\n    "blocks": [ {"text": "Scale"},\n                {"metric": {"value": "$1,200"}},\n                {"text": "per seat / mo"} ] } }',
  "PowerPoint export: all native shapes and text."),
 ("D13", 1, "2. Cover with display type", "Grade: close (visible difference)",
  ["The original title is about 125 px tall on a 720 px slide. OPF's title stops near 75 px, and a larger size set on the title is ignored by the heading fit.",
   "The built-in cover always draws an accent rule above the title; removing it needed a copy of the layout record.",
   "The photo is a neutral placeholder on purpose (pictures are not copied)."],
  "Let a title take a display size, per slide or from the theme's type scale.",
  '{ "layout": "cover",\n  "title": "Studio Roadmap",\n  "design": { "titleSize": "display" } }\n# theme: "type": { "display": 92, "title": 40, "body": 15 }',
  "PowerPoint export: native picture, title and subtitle."),
 ("D17", 4, "3. Icon cards and a prompt card", "Grade: not possible",
  ["Each card has its own pastel fill in the original. OPF has one card surface for the whole slide plus one emphasis card in a fixed color.",
   "The five icons were dropped by the renderer (finding: icon-dropped), so the cards came out as plain text.",
   "An icon badge cannot straddle a card's top edge, and a picture cannot be placed freely inside a card.",
   "The emphasis card's color cannot be chosen (orange in the original, dark here)."],
  "A surface style on any block or group: fill, outline, radius, icon position.",
  '{ "group": { "icon": "lucide:target",\n    "surface": { "fill": "accent3-tint",\n                 "radius": "md",\n                 "icon": "top-edge" },\n    "blocks": [ {"text": "Product"}, {"text": "..."} ] } }',
  "PowerPoint export: native text boxes (35 of them: every wrapped line is its own box by default)."),
 ("D16", 8, "4. KPI tiles, bar chart and a ring", "Grade: close (visible difference)",
  ["Tile and panel fills only work as rectangles behind the content at fixed slide fractions; they do not follow the layout.",
   "One color per bar in a one-series chart is not possible (colors go per series); it was faked with three stacked series.",
   "The yellow bar turned olive: chart colors are forced to 3:1 contrast against the slide background, not the panel the chart sits on.",
   "No ring with a centered value: the gauge is a half arc, so a small doughnut stands in. KPI numerals are about 80 px against 110 px."],
  "Colors by category, a full-ring gauge, and the contrast rule measured against the real surface.",
  '{ "chart": { "type": "bar", "colorBy": "category",\n    "colors": ["accent4", "accent2", "accent5"] } }\n{ "metric": { "value": 0.65, "format": "0%",\n    "gauge": { "style": "ring" } } }',
  "PowerPoint export: native bar and doughnut charts, native rectangles."),
 ("D10", 9, "5. Four progress rings", "Grade: close, but only by drawing",
  ["The intended way (four metric gauges) draws half arcs with tick labels, which reads as a different design.",
   "The rings here are 16 hand-placed shapes (donut and arc presets plus text boxes). They look right but are not data: change a value and nothing moves.",
   "The numerals are lighter than the original because metric styling cannot be reached from free text."],
  "The same ring gauge as in example 4, with a per-metric color.",
  '{ "metric": { "value": 0.98, "format": "0%",\n    "label": "Operations",\n    "gauge": { "style": "ring", "max": 1,\n               "color": "accent2" } } }',
  "PowerPoint export: editable shapes, not a chart."),
 ("D15", 5, "6. Hub and spoke", "Grade: close, but only by drawing",
  ["There is no radial arrangement, so the hub, six nodes and connectors sit at hand-set coordinates.",
   "Free shapes take no icon; the icons were pasted in as raw path data.",
   "Text in a free shape is always centered, so the labels cannot hug their nodes (left of the node on the left side, right on the right).",
   "Two-line labels draw smaller than one-line labels."],
  "A radial layout record (catalog), plus text alignment and icons on shapes (format).",
  '{ "layout": "hub",\n  "center": "26-27 Plan",\n  "items": [ {"icon": "lucide:dollar-sign",\n              "text": "Cost Plan"}, ... ] }\n# and: { "shape": "ellipse", "icon": "...", "align": "start" }',
  "PowerPoint export: six native connectors with oval ends; icons as custom shapes."),
]
doc = fitz.open()
p = doc.new_page(width=W, height=H)
intro = """<h1>OPF 0.37.0 against the deck dataset: six examples</h1>
<p class="sub">Draft, 2026-11-27. Each page: the original slide on the left, the hand-made OPF 0.37.0 recreation on the right, rendered with the published 0.37.0 packages.</p>
<p>&nbsp;</p>
<h2>HOW TO READ THE PAGES</h2>
<ul>
<li>The recreations reproduce structure and look, not content: the words and numbers are mine, of about the same length, and photos are replaced by neutral placeholders. Font families are the closest bundled faces.</li>
<li>The originals are PDF pages drawn by Poppler, so they are exact (no font substitution).</li>
<li><span class="g">Grades.</span> Exact: the same slide design. Close: reads the same, something visible differs. Close by drawing: reached only with free shapes at hand-set positions, so it is no longer a chart, gauge or layout the format understands. Not possible: an essential part cannot be said or is not drawn.</li>
<li>The snippets are proposals in draft, to show the direction. The final key names come with the recommendation list in Report 1.</li>
</ul>
<p>&nbsp;</p>
<h2>WHERE THE STUDY STANDS</h2>
<ul>
<li>The dataset is 17 PDF files, 198 slides, all 16:9. There is no PowerPoint file in it, so OPF's importer could not be measured.</li>
<li>125 of the 198 slides were recreated by hand. None is exact, two are not possible, the rest are close; about one in six of those only by drawing.</li>
<li>Every recreated deck exports to PowerPoint with native charts, tables, shapes, connectors and masked pictures; nothing became a picture (read from the file's XML, not opened in PowerPoint).</li>
<li>The causes repeat: no fill, outline or radius per card; text in shapes always centered; pictures cannot be placed freely or overlap; no color per bar and no full ring gauge; display titles stop at about 60% of the originals' size; hub-and-spoke, interlocking rings and Gantt-style roadmaps have no arrangement.</li>
</ul>"""
p.insert_htmlbox(fitz.Rect(40, 40, W-40, H-40), intro, css=CSS)
for d, s, title, grade, diffs, prop, snippet, pptx in items:
    p = doc.new_page(width=W, height=H)
    p.insert_htmlbox(fitz.Rect(30, 22, W-30, 66), f"<h1>{title}</h1><p class='sub'>{d} slide {s} &nbsp;·&nbsp; {grade} &nbsp;·&nbsp; original left, OPF 0.37.0 right</p>", css=CSS)
    img = f"{base}/{d}/compare/s-{s:02d}.png"
    pm = fitz.Pixmap(img)
    iw = W-60; ih = iw*pm.height/pm.width
    p.insert_image(fitz.Rect(30, 74, 30+iw, 74+ih), filename=img)
    y = 74+ih+16
    left = "<h2>WHAT DIFFERS</h2><ul>" + "".join(f"<li>{x}</li>" for x in diffs) + "</ul>"
    right = f"<h2>WHAT I WOULD PROPOSE (DRAFT)</h2><p>{prop}</p><pre>{snippet}</pre><p>&nbsp;</p><p class='small'>{pptx}</p>"
    p.insert_htmlbox(fitz.Rect(30, y, 500, H-24), left, css=CSS)
    p.insert_htmlbox(fitz.Rect(530, y, W-30, H-24), right.replace("\n", "<br/>").replace("  ", "&nbsp;&nbsp;"), css=CSS)
doc.save(out, deflate=True, garbage=3)
print(out, doc.page_count)
