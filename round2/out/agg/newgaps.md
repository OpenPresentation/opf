# Round 2: new gaps outside the catalog (N01 to N36)

Source: the free-text `newGaps` of the round 2 rows in `slides.json` (2557 slides, 183 decks): 274 distinct phrases, 552 mentions on 503 slides (**measured**).
216 phrases became 36 new gaps, 55 belong to 17 catalog gaps after all, 3 were dropped. The map is `phrase-map.json`; every slide list is in `newgaps.json`.

Counts are **measured** from the rows and are lower bounds: reviewers did not tag every case (in the sample of 70 slides, two slides showed a new gap that their row did not name: nested circles on E167 s-08, a dashed series on E106 s-05). Statements marked **seen** were checked against example pictures; the others (fewer than 3 slides) rest on the reviewers' rows.

Cause: F the format has no key, R drawn wrong, X lost in the PowerPoint export. All new gaps are F: none of them can be said, so nothing is drawn wrong or exported wrong yet.

| id | cause | gap | slides | share | decks | statement | basis | examples |
|---|---|---|---|---|---|---|---|---|
| N01 | F | Decoration at master level | 97 | 3.8% | 13 | A shape, bar, rule or line-art set that repeats on every slide (an accent bar at the slide edge beside the title, a hairline above the footer, corner shapes) cannot be said once on the theme or deck; it is copied into every slide's overlay shapes. The picture is the same, so this is a deck-level gap: count it per deck, not per slide. Related: capability page section 5, last table row; watermark, logo, header and footer are the only deck-level furniture. | **seen** | E001 s-02, E001 s-03, E001 s-05, E001 s-06 |
| N02 | F | Pictogram (unit) chart | 40 | 1.6% | 36 | A value shown as a row or grid of repeated glyphs or dots with a share of them filled, including one partly filled glyph (icon array, waffle grid). There is no chart type or arrangement for it; it is drawn as overlay glyph paths at hand-set coordinates. Related: G15 (icons on overlays) makes the hand-drawn route harder. | **seen** | E015 s-10, E020 s-07, E023 s-11, E029 s-08 |
| N03 | F | A picture as the surface of a group, card or region | 40 | 1.6% | 29 | Composed content (heading, text, list, metric, icons, a card) cannot sit on top of a picture that is not the slide background: a picture tile with a heading and text on it, the slide title over a picture band, a card laid over a picture. Image callouts carry plain text boxes only, and text colors do not follow the picture. Related: the picture case of G01 and G02 (surfaces) and of G03 (text follows the surface); G17 names the missing picture fill. | **seen** | E002 s-06, E005 s-13, E005 s-14, E009 s-13 |
| N04 | F | Dashed or lighter style for a series or part of one | 27 | 1.1% | 21 | A line or area series cannot be dashed, and a series cannot change style from a point on (solid actuals, then a dashed line or paler fill for the forecast). Dash exists on shape strokes and reference lines, not on chart series. Related: G28 (series options) does not list it. | **seen** | E012 s-04, E015 s-11, E023 s-14, E037 s-12 |
| N05 | F | Icon, logo or picture in the heading group | 22 | 0.9% | 14 | An icon chip, a plain glyph, a logo mark or a small picture cannot sit above the title inside the heading group of a title, section or statement slide; the heading group takes tag, title and subtitle only, and the deck logo has a fixed place. Related: G49 is tagged when the slide is rebuilt from blocks without a heading. | **seen** | E010 s-01, E019 s-01, E037 s-03, E037 s-08 |
| N06 | F | Diagram node styling | 20 | 0.8% | 17 | Nodes of an arrangement or a diagram block take the deck's one look: no pale tint with an outline, no color per node or per level, no shape per node, no label outside the node, no direction for an org chart. Colors written in the diagram source are ignored. Related: G39 covers per-step color for pyramid, cycle and chevrons only. | **seen** | E035 s-07, E035 s-08, E043 s-05, E048 s-06 |
| N07 | F | Radial bar chart | 19 | 0.7% | 19 | Concentric arc bars, one per category, each on a full-circle track, with labels at the arc ends. No chart type; the gauge is one half arc. Related: G31 (progress ring) is the one-ring case. | **seen** | E004 s-09, E007 s-02, E037 s-10, E039 s-12 |
| N08 | F | Bracket between two chart points | 19 | 0.7% | 18 | A bracket or connector that spans two data points with a change label (growth multiple, difference) cannot be said; an overlay anchors to one point only, so the bracket is hand-set lines that do not follow the data. Related: G54 covers the export of one-point callouts. | **seen** | E007 s-02, E011 s-04, E032 s-06, E061 s-12 |
| N09 | F | Nested circles (target or onion) arrangement | 16 | 0.6% | 16 | Circles nested inside each other, concentric or sharing a bottom edge, with a label per ring or leader-line labels (market sizing), also split into sectors. No arrangement; drawn as overlay ellipses at hand-set sizes. Related: G44 (sized shapes), G32 to G35 are the neighboring missing arrangements. | **seen** | E002 s-08, E012 s-03, E014 s-09, E021 s-05 |
| N10 | F | Timeline start and end caps | 15 | 0.6% | 13 | A labeled box or large circle that closes the timeline axis at the start, the end or both (a start year, a goal). The timeline draws events only. Related: G40 (timeline style) does not list it. | **seen** | E022 s-10, E031 s-06, E035 s-04, E044 s-13 |
| N11 | F | Featured table column | 15 | 0.6% | 12 | One column of a table or pricing grid cannot be marked as featured with one key and drawn as a raised panel (tinted or outlined, taller than the table at top and bottom, sometimes with a shadow). Per-cell fills give the tint only. Related: capability page: no column key; a raised pricing column is not expressible. | **seen** | E016 s-08, E016 s-19, E018 s-06, E022 s-07 |
| N12 | F | Composed blocks that bleed to the slide edge | 12 | 0.5% | 7 | Only pictures bleed. Tiles, cards, tables or text blocks cannot run to or past the slide edge, and the slide margin cannot be set to zero (tiles that fill the slide with thin gaps only). Related: G18 is the picture case. | **seen** | E009 s-06, E057 s-09, E072 s-13, E080 s-09 |
| N13 | F | Word cloud | 11 | 0.4% | 11 | Words sized by weight, packed, some rotated. No kind and no construct; drawable only as one overlay text shape per word at hand-set position, size and rotation. Related: grading rule 3. | **seen** | E007 s-08, E034 s-04, E039 s-10, E040 s-14 |
| N14 | F | Series fill style: outline only or translucent | 11 | 0.4% | 7 | Bars cannot be drawn as outlines without fill, and overlapping area series cannot take a translucent fill. Related: G23 and G28 do not list it. | **seen** | E089 s-06, E089 s-08, E119 s-07, E119 s-13 |
| N15 | F | Board of columns with stacked cards (kanban) | 11 | 0.4% | 6 | Columns with a heading and a stack of small cards or chips, with a fill per card, a highlight per item and a status glyph in a card corner. The Mermaid kanban family draws a board, but its look is fixed by the deck. Related: same situation as G36 (gantt look fixed). | **seen** | E052 s-11, E052 s-12, E052 s-13, E052 s-14 |
| N16 | F | Picture in a diagram or org-chart node | 10 | 0.4% | 10 | A portrait, logo or other picture cannot be a node (or part of a node) of an org chart, tree or hub diagram; nodes are text shapes and overlays hold no picture. Related: G17 (no overlay picture), G15 (no icon on shapes). | **seen** | E027 s-10, E044 s-12, E053 s-11, E096 s-09 |
| N17 | F | Doughnut slice with a larger radius | 9 | 0.4% | 9 | One slice of a doughnut or pie cannot be drawn with a larger outer radius (a thicker band) for emphasis. Related: G28 names the exploded slice, a different device. | **seen** | E020 s-13, E065 s-11, E075 s-09, E099 s-07 |
| N18 | F | Calendar month grid | 8 | 0.3% | 8 | A month grid whose cells hold a small day number in the corner and an event label or fill. A table cell has one alignment and one text size, so the corner numeral is not sayable. Related: G41 (one alignment per cell). | **seen** | E014 s-12, E023 s-04, E044 s-09, E054 s-03 |
| N19 | F | Logo in a quote attribution | 8 | 0.3% | 5 | A quote's attribution cannot carry a logo picture beside the name (with a divider, or pinned to a slide corner); the quote takes a portrait photo only. | **seen** | E005 s-08, E024 s-02, E024 s-11, E056 s-10 |
| N20 | F | Data label in a badge | 7 | 0.3% | 7 | A data label drawn inside a filled or outlined circle or pill at the bar end or on a line point. Related: G26 (data labels) does not list it. | **seen** | E013 s-08, E041 s-07, E099 s-03, E101 s-06 |
| N21 | F | Text on a curved path | 6 | 0.2% | 6 | Labels that follow an arc (ring labels in nested circles and segmented rings). Text is straight everywhere. | **seen** | E031 s-07, E043 s-08, E048 s-10, E074 s-17 |
| N22 | F | Thermometer (vertical bar gauge) | 6 | 0.2% | 6 | A vertical bar gauge with a scale, a value marker and a target marker. The gauge is a half arc and the bullet chart is the nearest type. | **seen** | E031 s-11, E064 s-12, E139 s-09, E163 s-12 |
| N23 | F | Shadow on a picture or on text | 5 | 0.2% | 4 | Effects are for shape blocks only: a picture cannot take a drop shadow and text cannot take a shadow (a title over a picture). Related: capability page: deliberate for pictures; G20 covers blur, soft edges and reflection. | **seen** | E055 s-07, E055 s-12, E082 s-14, E114 s-19 |
| N24 | F | Funnel arrangement with notes | 4 | 0.2% | 4 | A funnel drawn as stacked narrowing bands with the label inside each band and a description beside it on ruled rows. There is a funnel chart but no funnel arrangement. Related: G39 is the same limit for pyramid, cycle and chevrons. | **seen** | E014 s-10, E064 s-05, E113 s-06, E138 s-05 |
| N25 | F | Timeline axis as phase segments | 4 | 0.2% | 4 | The axis itself drawn as a thick band divided into labeled phases (or chevrons labeled by period), with events hung from it. Related: G40. | **seen** | E009 s-09, E061 s-13, E135 s-03, E160 s-14 |
| N26 | F | Combo chart with stacked columns or areas | 3 | 0.1% | 3 | A combo chart takes plain columns with line series; stacked columns under a line, or area series with a line, cannot be said. | **seen** | E011 s-17, E016 s-17, E136 s-09 |
| N27 | F | Phase labels along a flow diagram | 3 | 0.1% | 3 | A row of phase markers under the columns or levels of a flow or tree diagram. | **seen** | E067 s-04, E100 s-05, E155 s-12 |
| N28 | F | Icon or picture per timeline event | 3 | 0.1% | 3 | A timeline event cannot carry an icon or a picture. Related: G40 names badges, not icons. | **seen** | E037 s-06, E066 s-07, E193 s-04 |
| N29 | F | Axis-end labels on a spectrum or matrix | 2 | 0.1% | 2 | A spectrum axis with a label at each end and items placed between, or matrix axes with a label at each of the four ends. Related: G30. | rows | E117 s-09, E181 s-05 |
| N30 | F | Eyebrow as a filled chip | 2 | 0.1% | 2 | The eyebrow drawn as a small filled pill or tag chip. Related: G08 fixes the eyebrow style. | rows | E043 s-01, E072 s-08 |
| N31 | F | Picture per list entry as its marker | 2 | 0.1% | 2 | Each list entry with its own small picture as the marker (the deck-level picture bullet is one picture for all). | rows | E044 s-03, E194 s-06 |
| N32 | F | Decoration clipped to a card | 2 | 0.1% | 1 | Decoration shapes cut off at a card's bounds. Related: G14. | rows | E184 s-03, E184 s-12 |
| N33 | F | Countdown timer | 1 | 0.0% | 1 | Days, hours and minutes as a live countdown. As a still picture it is a row of metrics. Related: grading rule 3. | rows | E133 s-14 |
| N34 | F | Group headings inside one numbered list | 1 | 0.0% | 1 | Headings between entries of one list whose numbering continues across the groups. | rows | E177 s-02 |
| N35 | F | Star rating row | 1 | 0.0% | 1 | A row of stars filled to a rating. Related: a small case of the pictogram chart. | rows | E117 s-14 |
| N36 | F | Video playback, full bleed | 1 | 0.0% | 1 | A video block is a placeholder; playback and a video that fills the slide are not expressible. Related: grading rule 3. | rows | E188 s-07 |

N01 is a deck-level gap (grading rule 2): read its deck count, 13 of 183 decks, not its slide count; one reviewer tagged it on every slide of a deck and others once or not at all.

## Phrases that belong to a catalog gap (not numbered)

| catalog gap | slides | of these already tagged with it | decks | what the phrases add | examples |
|---|---|---|---|---|---|
| G41 | 19 | 16 | 18 | Widen G41: an icon, check mark, shape marker or picture in a table cell (also a header cell), and a rounded outer outline on the table. | E018 s-06, E028 s-13, E039 s-09, E060 s-14 |
| G17 | 9 | 9 | 9 | G17 as written (no overlay picture): pictures at chart points or in chart callouts, rotated pictures, free clusters of pictures. | E031 s-01, E093 s-08, E096 s-04, E122 s-12 |
| G51 | 8 | 7 | 7 | Widen G51: quote mark color, size and hanging open and closing marks, also without a speech bubble. | E071 s-10, E090 s-05, E096 s-14, E108 s-35 |
| G02 | 7 | 6 | 4 | G02 as written: a panel behind an inset picture, a content frame inset from the slide edges, a band at the foot, a title inside a shape. | E030 s-05, E052 s-03, E052 s-09, E052 s-15 |
| G39 | 7 | 7 | 6 | G39 as written: side notes per pyramid level, several chevron rows, a cycle with a legend. | E036 s-10, E098 s-11, E106 s-08, E147 s-09 |
| G42 | 6 | 3 | 5 | G42 as written (heading placement): title below the body or in a band at the foot, subtitle apart from the title. | E010 s-11, E082 s-05, E097 s-02, E097 s-16 |
| G26 | 5 | 5 | 5 | Widen G26: label font size, labels on one series only, category names inside or beside bars, captions under segments. | E012 s-15, E099 s-08, E115 s-06, E146 s-07 |
| G44 | 5 | 4 | 5 | Widen G44 from shapes to pictures and arrangement circles: circles of chosen sizes at free positions, a picture at a small fixed size. | E040 s-12, E048 s-03, E108 s-39, E111 s-03 |
| G43 | 4 | 4 | 4 | G43 as written: ragged rows that keep the cell size, mosaics with spans. | E006 s-04, E077 s-01, E112 s-08, E186 s-14 |
| G28 | 2 | 2 | 2 | Widen G28: logarithmic value axis, bar gap width. | E172 s-08, E180 s-07 |
| G15 | 1 | 1 | 1 | G15 as written (icons on diagram nodes). | E021 s-03 |
| G01 | 1 | 1 | 1 | G01 as written (more than one emphasis card). | E042 s-06 |
| G11 | 1 | 1 | 1 | G11 as written (a labeled divider). | E079 s-12 |
| G19 | 1 | 1 | 1 | G19 as written: one picture through several masks is a compound custom mask. | E082 s-01 |
| G37 | 1 | 0 | 1 | G37 as written (stepped figure). | E093 s-14 |
| G10 | 1 | 0 | 1 | G10 as written. | E130 s-08 |
| G08 | 1 | 1 | 1 | G08 as written (eyebrow style). | E160 s-08 |

The catalog gap should be added to the rows that are not tagged with it yet when the gap reach is recounted.

## Dropped

| phrase | slides | reason |
|---|---|---|
| a pin marker on a picture or map | E035 s-12, E130 s-16 | sayable: an overlay shape anchored to the picture block with an offset |
| mesh gradient background (several color glows blended) | E065 s-01 | a mesh is placed as a picture background (grading rule 4); a plain corner glow is G22 |
| interlocking puzzle pieces as a process figure | E184 s-17 | one-off figure; drawable with custom-path shapes, no general capability |

## Grades of the slides that need each new gap (as classified, before the regrades)

| id | exact | close-minor | close-visible | close-drawn | not-possible |
|---|---|---|---|---|---|
| N01 | 5 | 54 | 24 | 14 | 0 |
| N02 | 0 | 0 | 2 | 37 | 1 |
| N03 | 0 | 5 | 30 | 4 | 1 |
| N04 | 0 | 5 | 22 | 0 | 0 |
| N05 | 0 | 22 | 0 | 0 | 0 |
| N06 | 0 | 1 | 18 | 1 | 0 |
| N07 | 0 | 0 | 1 | 18 | 0 |
| N08 | 0 | 3 | 15 | 1 | 0 |
| N09 | 0 | 0 | 0 | 15 | 1 |
| N10 | 0 | 0 | 15 | 0 | 0 |
| N11 | 0 | 0 | 15 | 0 | 0 |
| N12 | 0 | 3 | 7 | 2 | 0 |
| N13 | 0 | 1 | 0 | 4 | 6 |
| N14 | 0 | 0 | 11 | 0 | 0 |
| N15 | 0 | 0 | 7 | 4 | 0 |
| N16 | 0 | 0 | 4 | 3 | 3 |
| N17 | 0 | 0 | 9 | 0 | 0 |
| N18 | 0 | 0 | 8 | 0 | 0 |
| N19 | 0 | 5 | 3 | 0 | 0 |
| N20 | 0 | 0 | 7 | 0 | 0 |
| N21 | 0 | 0 | 0 | 5 | 1 |
| N22 | 0 | 0 | 2 | 4 | 0 |
| N23 | 0 | 4 | 0 | 1 | 0 |
| N24 | 0 | 0 | 4 | 0 | 0 |
| N25 | 0 | 0 | 0 | 4 | 0 |
| N26 | 0 | 3 | 0 | 0 | 0 |
| N27 | 0 | 0 | 3 | 0 | 0 |
| N28 | 0 | 0 | 3 | 0 | 0 |
| N29 | 0 | 0 | 1 | 1 | 0 |
| N30 | 0 | 1 | 1 | 0 | 0 |
| N31 | 0 | 1 | 1 | 0 | 0 |
| N32 | 0 | 0 | 2 | 0 | 0 |
| N33 | 0 | 0 | 1 | 0 | 0 |
| N34 | 0 | 0 | 1 | 0 | 0 |
| N35 | 0 | 0 | 0 | 1 | 0 |
| N36 | 0 | 1 | 0 | 0 | 0 |
