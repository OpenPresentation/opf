# Check of the look families, the picks and the principles against the pictures

Everything in this file is **seen**: I opened the images and judged them. Nothing was measured and no program was run on a deck.

What I opened:

- **96 contact sheets** (`px/sheets/<id>.png`), 8 to 11 per family; every member of H, I and J.
- **56 half-size slides** (`px/half/<id>/s-NN.png`): all 8 picks whose basis is "notes", 32 of the 43 picks whose basis is "seen" (the other 11 were read on the sheet), and the other slides `standard.md` names for a device.

Companion files: `families-corrections.json` (10 decks), `picks-corrections.json` (27 picks). The author's files are untouched.

## Result in one table

| What | Checked | Agrees | Rate |
| --- | ---: | ---: | ---: |
| Family of a deck | 96 decks | 90 clearly right, 4 borderline, 6 clearly wrong | 94% (90% if the borderline four count as wrong) |
| Signature devices of the families | 47 devices | 42 seen in at least two member decks; 3 hold for only part of the family (A4, B1, D1); 2 are not a trait of the family (C1, F1) | 89% |
| Picks, basis "notes" | 8 | 0 as written, 4 partly, 4 wrong | 0% |
| Picks, basis "seen" | 43 | 24 as written, 7 with a small fix, 6 partly, 6 wrong | 72% (as written or small fix) |
| Picks, all | 51 | 31 as written or small fix | 61% |
| Cross-family principles | 10 | 4 keep, 6 sharpen, 0 drop | all hold |

Reading: the ten families are real and the assignment from notes is good. The weak part is `picks.json`: every pick taken from notes is off, and six picks marked "seen" describe something the slide does not show (E118 s-07, E137 s-03, E186 s-03, E097 s-10, E053 s-06, E053 s-12). Slide numbers in the notes cannot be trusted without the picture.

## 1. Families

"Listed" = named under "Examples" in `standard.md`. Verdict per deck: **yes**, **borderline** (kept or moved, see the JSON), **no** (move).

### A. Light business, one accent (10 of 39)

| Deck | Listed | Right family | Devices seen |
| --- | --- | --- | --- |
| E006 | yes | yes (three fill colors, one of them the accent) | solid numeral badges, half picture beside the agenda |
| E010 | yes | yes | accent words in dark sentences, large chipless glyphs, a second accent only for data, one full-accent slide |
| E024 | yes | yes (two accents with separate jobs) | no cards at all, edge bar on the cover, accent numbers in lists |
| E111 | yes | yes | accent word in a statement, chipless glyphs, no surfaces |
| E183 | yes | yes | edge bar at title height on every content slide, accent word in the cover title, circles for every picture |
| E004 | no | yes (cream and olive, close to E without a serif) | numeral plus hairline bar agenda |
| E057 | no | **borderline, B** | half or full accent grounds on 8 of 16 slides |
| E163 | no | yes | white card over a full photo, one dark bar among pale ones, gray tip at the foot |
| E194 | no | yes | accent rule across the top edge of every slide, ringed end values |
| E191 | no | yes | top edge rule, three speech-bubble cards |

Devices: (1) rule or edge bar: **confirmed** (E183, E194, E191, E071, E139 s-05). (2) one accent word: **confirmed** (E010, E111, E183). (3) numeral plus hairline bar: **confirmed** (E028 s-02, E004). (4) chart in neutral tints with one item in the accent: **weak**, seen once in A (E163) and once in B (E074 s-19); most A charts I saw use two series colors. (5) gray tip at the foot: **confirmed** (E028 s-02, E022 s-03, E163). One citation is wrong: the icon circles in E057 are all one color, not one palette color per item.

### B. Two-ground rhythm (10 of 35)

| Deck | Listed | Right family | Devices seen |
| --- | --- | --- | --- |
| E009 | yes | yes | inverted pair s-10 and s-11, bento s-04, fills invert with the ground |
| E074 | yes | yes | mirrored pair s-03 and s-04, chevrons with the last one dark, one filled bubble, one accent bar (s-19) |
| E118 | yes | yes | chevrons with the last one white (s-05, s-06) |
| E126 | yes | yes | dark statement halves with the picture side alternating, data slides light |
| E139 | yes | yes | edge bar at title height, gantt with names inside bars |
| E008 | no | yes (also corner glows and flat color fields) | inverted tiles |
| E066 | no | yes | quotes on black, content on white, pictogram rows, short rule under titles |
| E121 | no | yes | gradient cover and closing, charcoal text slides, light data slides |
| E132 | no | yes | rings, dot rows, growing arrows |
| E181 | no | yes (close to G: one teal hue) | funnel and pyramid with notes on ruled rows |

Devices: (1) tone follows role, data slides light: **confirmed in 4 of 10** (E126, E066, E121, E132). In E009, E074, E118, E139 and E181 tables, timelines, process and team slides are dark as often as light; there the two grounds alternate for rhythm. What holds in all ten: cover, statements and dividers never sit on the light content ground. (2) mirrored and inverted pairs: **confirmed** (E009, E074). (3) all muted, last one lit: **confirmed** (E074, E118). (4) dividers that alternate the picture side: **confirmed** (E126; E169 in C).

### C. Dark, flat and quiet (11 of 19)

| Deck | Listed | Right family | Devices seen |
| --- | --- | --- | --- |
| E041 | yes | yes | two light break slides, white logo tiles, rings |
| E042 | yes | yes | split cover, growing arrows; the accent is a fill here |
| E056 | yes | yes | accent only as line, outline and glyph; rule under titles; white logo tiles |
| E081 | yes | yes | accent rings around glyphs and numerals, text on the calm part of a photo |
| E166 | yes | yes | rule under every title, tile rows that split at different widths (s-14) |
| E058 | no | yes (glowing render on the cover only) | funnel in a tint ramp with side notes |
| E089 | no | **borderline, D** | dark tile boards, ring callouts, three neon accents by section |
| E148 | no | yes (one green hue on charcoal, also a dark G) | tiles in tints |
| E150 | no | yes | solid accent discs |
| E169 | no | yes | one divider design with the picture side alternating, white logo tiles |
| E101 | no | yes | thin rings with the track in a dark shade of the ring's hue (s-07) |

Devices: (1) the accent as a line only: **not confirmed as a family trait**. It is true of E056 and E081; in E041, E042, E166, E058, E148, E150 and E169 the accent is a fill (tiles, arrows, chevrons, bars, whole panels). Say "one accent, as line in the quietest decks". (2) rule under titles: **confirmed** (E056, E166). (3) rings with a dark-shade track: **confirmed** (E101 s-07, E041). (4) white tiles for logos: **confirmed** (E041, E056, E169). (5) text on a calm dark part of a photo: **confirmed** (E081).

### D. Dark with glow and tiles (10 of 17)

| Deck | Listed | Right family | Devices seen |
| --- | --- | --- | --- |
| E053 | yes | yes | corner glow, dark tiles with very large values, change pill, ring callout |
| E133 | yes | yes | gradient as a frame (s-03), saturated tiles, thin-ring cycle (s-13) |
| E135 | yes | yes (neon, no glow) | accents stepped across siblings, thin rings |
| E149 | yes | yes | corner glows, discs straddling card edges (s-06), tile board, rings |
| E007 | no | yes (neon, no glow) | white logo tiles, multi-color arrows |
| E025 | no | yes (neon green, flat) | bento board |
| E033 | no | yes (gradient grounds) | one huge value tile, ring callout |
| E050 | no | yes | tiles with huge values, rings |
| E052 | no | **no, C** | black, flat, earthy, one accent per section, cream break slides |
| E154 | no | yes | gradient slides, ring callout, rings |

Devices: (1) soft glow: **confirmed in 6 of 10** (E053, E149, E133, E154, E033, E050); E007, E135 and E025 are dark with neon accents and no glow, so the family is "dark with glow **or** neon". (2) dark tile boards with a change pill: **confirmed** (E053 s-05, E149, E050). (3) ring callouts on chart points: **confirmed** (E053 s-05, E149, E154, E033). (4) gradient as a frame: **confirmed** (E133 s-03, s-05). (5) rings: **confirmed**.

### E. Editorial serif (11 of 22)

| Deck | Listed | Right family | Devices seen |
| --- | --- | --- | --- |
| E019 | yes | yes | outlined number rings, no accent |
| E091 | yes | yes (half the slides near-black, cool palette) | ruled rows (s-04), dark heading panel (s-11) |
| E115 | yes | yes | sentence titles, serif values in thick bars (s-06), edge bar |
| E123 | yes | yes | rule under titles, serif numerals on cream tiles, three bubble cards (s-09) |
| E045 | no | yes (cool palette) | sentence titles, rule under titles, serif values |
| E046 | no | yes | serif numerals on outlined tiles, eyebrow, hairline rows |
| E059 | no | **no, F** | saturated fields, four equal accents, bold slab |
| E071 | no | **no, A** | white, one accent, slab titles, chipless glyphs |
| E085 | no | **borderline, B** | white and deep teal grounds, chevrons last one lit |
| E097 | no | **no, A** | white, two accents with separate jobs, light slab titles |
| E122 | no | yes, weakly (white, purple, black and beige grounds) | hairline stems, light slab |

This is the family with the most misassignments (3 clear, 1 borderline of 11). The author put decks here by display face, and the face is, by the standard's own section 1, a thread that crosses families. The look "cream or muted ground, regular weights, hairlines" is present in E019, E046, E115, E123 and partly E091, E045, E122. With the same error rate over 22 decks, about 6 to 8 would leave; E as a look is nearer 14 to 16 decks.

Devices: (1) serif numerals as data: **confirmed** (E123 s-05, E046, E115 s-06, E045). (2) rule under titles: **confirmed** (E123, E045, E071, E097). (3) hairlines between entries: **confirmed** (E091 s-04, E046). (4) eyebrow above a centered title: **confirmed** (E164 s-10, E046). (5) sentence titles: **confirmed** (E115, E045).

### F. Color blocks, many accents (10 of 30)

| Deck | Listed | Right family | Devices seen |
| --- | --- | --- | --- |
| E018 | yes | yes | condensed capitals, white logo tiles, raised table column |
| E043 | yes | yes | one palette color per icon circle (s-03), white number badges on the accent |
| E060 | yes | yes | illustrations inside a white circle, two-tone titles |
| E141 | yes | yes | one color per icon circle, multi-color chevrons, tile board |
| E001 | no | yes (mostly one light gray ground, near A) | full-height accent panels, multi-color chevrons |
| E064 | no | yes (heavy serif) | color fields, rings |
| E147 | no | yes | flat star shapes in corners, multi-color arrows and chevrons |
| E173 | no | yes (mostly cream, near A) | blobs, thin capitals |
| E179 | no | yes | mono voice, dot grid, pictogram row |
| E094 | no | yes | thick columns with the value inside (s-06), multi-color bubble cards |

Devices: (1) one accent per section carried by panel, chip and title: **not seen in the F decks I opened**; the standard's own examples sit in other families (E052, E089), and the pick E065 s-07 shows four unrelated tile fills. It is a device of dark multi-accent decks, not of F. (2) multi-color chevrons and arrows: **confirmed**. (3) white badges on an accent ground: **confirmed** (E043, E060). (4) flat shapes in corners: **confirmed** (E147, E173). (5) two-tone titles: **confirmed** (E060, E141).

### G. One hue, tonal (8 of 12)

| Deck | Listed | Right family | Devices seen |
| --- | --- | --- | --- |
| E015 | yes | yes | ramp across four cards ending in the darkest (s-02), full-height takeaway panel, charts in tints |
| E095 | yes | yes | tiles in tints, photos in the hue |
| E102 | yes | yes | lone numeral (s-08), raised table column, solid metric tiles |
| E137 | yes | yes | solid accent metric tiles (s-05), sections as a picture half plus one accent word |
| E176 | yes | yes (a black photo slide and navy, near B) | chart in tints, ring callout |
| E067 | no | yes (five of eight slides navy, near C) | rings in tints |
| E113 | no | yes | funnel ramp (s-07), closing mirrors the cover |
| E124 | no | yes, with a second accent (a red-pink in the chevrons, gantt and donut) | lone numerals (s-04, s-06) |

Devices: all four **confirmed**. "No second accent" does not hold for E124.

### H. Tile boards (9 of 9)

All nine are in the right family: E017, E020, E036, E087, E105, E138, E143, E172, E178. E178 is also fully dark with one accent and a mono face, but the boards dominate.

Devices: (1) label above a start-aligned value: **confirmed in 7 of 9** (E036 s-08, E020 s-06, E138, E105, E143, E087, E017); E172 sets the value above a centered label. The standard cites E053 s-03 for this; that slide has the label under the value. (2) one dominant tile: **confirmed**. (3) rows that split at different widths: **confirmed** (E020 s-06, E166 s-14, E036 s-08). (4) change pill: **confirmed** (E020 s-06, E017, E138). (5) ring or chart as a tile: **confirmed** (E087, E143, E105). Title inside a tile: **confirmed** (E178 s-02, E087 s-09).

### I. Neutral, picture-carried (8 of 8)

| Deck | Right family | Devices seen |
| --- | --- | --- |
| E013 | **no, B** | navy and cream grounds, colored fills that invert |
| E032 | yes | lone numeral, ringed value |
| E103 | yes | bare numbers under one rule (s-04), hairline above the slide number |
| E107 | yes (one earthy accent on 6 of 15 slides) | mosaic with the heading as one cell (s-08), empty field with one word at the bottom start |
| E110 | yes | mosaic to the slide edges (s-06) |
| E131 | yes | same deck as E032 in another colorway |
| E174 | yes | fill against outline as the only emphasis |
| E190 | yes | one photo and one sentence (s-07), white plate on the cover photo |

Devices: all four **confirmed**. The family is seven independent decks after E013 leaves and E032 and E131 are counted once: six.

### J. Soft pastel (9 of 9)

| Deck | Right family | Devices seen |
| --- | --- | --- |
| E005 | yes | colored quote marks, per-item chips |
| E061 | **no, B** | six near-black slides of 15 |
| E073 | yes | corner blobs, one pastel per chip (s-03), raised featured card (s-09), pill and arch masks |
| E099 | yes (two dark maroon slides) | heading column beside label-above tiles (s-04) |
| E116 | yes | dot grids (s-08), frosted cover plate |
| E140 | **borderline, F** | maroon, black and photo grounds beside blush |
| E184 | yes | corner blobs, tinted tiles |
| E196 | yes | corner shapes, per-item colors, colored quote marks |
| E197 | yes (one blush ground throughout, near A) | quadrants with a center mark |

Devices: all five **confirmed**. With E061 out, "dark share 0" becomes truer of the family.

### What the corrections change in the counts

Clear moves: A +2 (E071, E097), B +2 (E061, E013), C +1 (E052), F +1 (E059); D -1, E -3, I -1, J -1. With the borderline four: B +2 more (E057, E085), D +1 (E089), F +1 (E140). The order of the families by size does not change; E shrinks most, and I would re-run the family medians for E, I and J (small families, one or two decks move a median).

## 2. Picks

Full text in `picks-corrections.json`. Short form:

**All 8 "notes" picks are off.**

| Pick | Verdict | What the slide shows |
| --- | --- | --- |
| E011 s-16 | partly | both end values ringed, a side panel, and the legend is still there |
| E032 s-06 | partly | ringed value and a bracket with the change; no dashed forecast |
| E089 s-06 | wrong | outline columns with one filled, value inside; not an accent carried by panel, chip and title |
| E037 s-11 | wrong | a ring beside a full-height dark panel; the foot-band title is s-06 |
| E109 s-09 | wrong | a pricing row with a raised dark card; no picture at all |
| E013 s-06 | partly | icon rings on the top edge of filled cards, not numbers on outline cards |
| E009 s-08 | wrong | a metric tile board without pictures; the bento is s-04 |
| E126 s-13 | partly | an area chart with a bracket, not columns |

**"Seen" picks that do not match (12 of 43).**

| Pick | Verdict | What the slide shows |
| --- | --- | --- |
| E118 s-07 | wrong | a light table with ring marks; no statement slide exists in the deck |
| E137 s-03 | wrong | section word in the accent on the pale content ground beside a picture half; no deep-shade ground |
| E186 s-03 | wrong | a three-series stacked column chart with a legend beside a picture band |
| E097 s-10 | wrong | a one-hue donut with direct labels on white; no title, rule or second accent |
| E053 s-06 | wrong | three value-sized squares; no glow on this slide |
| E053 s-12 | wrong | two pictogram rows with a target marker; no rings |
| E148 s-02 | partly | cards step dark to light and the conclusion is the lightest tile |
| E084 s-04 | partly | three differently colored cards on cream, not opposite-tone cards |
| E091 s-04 | partly | ruled rows only; the dark heading panel is s-11 |
| E061 s-05 | partly | hairline table with a tinted header; no raised column |
| E065 s-07 | partly | side title and tiles, yes; no section accent |
| E053 s-03 | partly | label under the value, no bright tile; the glow is here |

Small fixes (7): E071 s-04 (glyphs have no chips), E115 s-06 (four bars), E116 s-08 (no frosted panel), E155 s-11 (white ground), E123 s-09 (three cards), E022 s-03 (panel, not card), E118 s-02 (picture is a third).

Confirmed as written (24): E103 s-04, E110 s-06, E139 s-05, E028 s-02, E123 s-05, E102 s-08, E169 s-04, E126 s-02, E074 s-19, E099 s-04, E017 s-07, E042 s-01, E079 s-01, E107 s-05, E036 s-08, E151 s-08, E164 s-10, E094 s-06, E133 s-13, E073 s-09, E073 s-03, E118 s-05, E053 s-05, E123 s-01.

Because six "seen" picks describe a different slide, I would not rely on the "seen" mark in `picks.json`; several of those rows read like note text with a slide number attached.

## 3. The ten principles

| # | Verdict | What the pictures say | Slides |
| --- | --- | --- | --- |
| 1 One idea and one structure per slide | **keep** | Holds in every family, including the full ones (H boards are still one structure). | E010 s-06, E103 s-04, E190 s-07, E023 s-07 |
| 2 Clean edges, nothing but the title | **sharpen** | "No footer band, no section label" holds. But one small recurring mark is the norm, not the exception: a corner logo or wordmark on every content slide (E010, E024, E111, E066, E190, E194, E060, E141), an edge bar or top rule (E183, E139, E115, E194, E191), a gray tip line at the foot (E028 s-02, E022 s-03, E163), a small page number (E103 s-04, E116 s-08, E015 s-02). Say: one small mark, the same on every slide, and no band. | E139 s-05, E071 s-04, E103 s-04 |
| 3 Small type system; weight and face, not capitals | **sharpen** | The scale reads as described. Capitals are a title voice in about one deck in ten of those I opened (E004, E018, E105, E163, E169, E173, E174, E194, E073, E116), usually condensed or thin and untracked. Say "capitals are a theme voice, never tracked wide", not "not capitals". | E079 s-01, E164 s-10, E102 s-08 |
| 4 Tone follows the role of the slide | **sharpen** | True for covers, dividers, statements and quotes: they leave the content ground in almost every deck with more than one ground (E126 s-02, E066, E183, E169 s-04, E107 s-05, E010). "Data slides are light" is true only for mostly light decks; in two-ground and dark decks tables, timelines and process slides are dark as often as light (E009, E074, E118 s-05, E139). And a divider can stay on the content ground and be marked by a picture half and one display word (E137 s-03). | E126 s-02, E107 s-05, E169 s-04 |
| 5 Restraint in color | **sharpen** | "Everything quiet, one thing in the accent" is well shown (E074 s-19, E115 s-06, E089 s-06). "One accent" for A, B, C, E, G and I is too round: about a quarter of the decks I opened in those families carry a second accent (E006, E024, E163, E126, E008, E132, E041, E150, E101, E085, E097, E124). What holds: one accent per slide, a second one only with a separate job, and tints of one hue for order (E015 s-02, E097 s-10, E113 s-07). E186 s-03 does not show it. | E074 s-19, E115 s-06, E015 s-02 |
| 6 Composition changes, the system does not | **keep** | Side-title columns, titles in panels, tiles and foot bands, untitled boards and mirrored repeats are all there. Fix one citation in the picks: the foot band is E037 s-06. | E099 s-04, E036 s-08, E166 s-14, E130 s-08, E037 s-06, E023 s-07, E100 s-08 |
| 7 Pictures are architecture | **sharpen** | Bands, halves, thin margins and one cut per deck: confirmed (E126 s-02, E110 s-06, E107 s-08, E183). "On a plate or the calm part, not on a scrim" is half the story: as many covers set the title straight on a dimmed photo or on a gradient fade (E010 s-01, E194 s-02 and s-07, E105 s-01, E091 s-01, E140 s-01, E095 s-08) as on a plate (E079 s-01, E163 s-01, E085 s-01, E190 s-01, E115 s-01). Say the plate is the safer default, not that the scrim is absent. E109 s-09 shows no picture. | E079 s-01, E042 s-01, E126 s-02, E110 s-06 |
| 8 One surface and one icon style, bolder than a faint card | **keep** | Flat fills, no shadows, one radius, opposite-tone or tinted tiles: confirmed in every family. Badges on a card edge: E149 s-06, E013 s-06, E084 s-04, E015 s-02. Small note: a deck can carry two icon styles with separate jobs (E010: chipless glyphs for features, solid bubbles for data). | E043 s-03, E149 s-06, E036 s-08, E071 s-04 |
| 9 Data says one thing | **sharpen** | The takeaway beside the chart is the best supported device in the whole study (E151 s-08, E022 s-03, E164 s-10, E011 s-16, E100 s-08, E074 s-19, E037 s-11). "Legends replaced by direct labels" is too strong: a small legend under the chart is still there on E151 s-08, E011 s-16, E100 s-08 and E186 s-03; direct labels on E022 s-03, E126 s-13 and E097 s-10. Number as tile, ring, pictogram or dot grid: confirmed (E101 s-07, E053 s-12, E116 s-08, E166, E066). | E151 s-08, E022 s-03, E115 s-06, E101 s-07 |
| 10 Openers, dividers, statements and closings are their own slides | **keep** | Confirmed: split covers, one divider design repeated, lone numerals, closings that mirror the cover (E113, E121, E148). Dividers are not always solid fields (E137 s-03, E169 s-04 use a picture half). | E042 s-01, E107 s-05, E169 s-04, E102 s-08 |

## 4. Other things worth fixing in `standard.md`

- Family H, Type line: E053 s-03 is cited for "label above the value"; it has the label below. E036 s-08, E020 s-06 and E166 s-14 show it.
- Family A, Icons: E057 does not show one color per item.
- Family C, device 1 and the Color line ("rarely as a fill"): true of two of eleven decks.
- Family B, device 1: drop "data slides light" or limit it to the light-leaning decks.
- Family D: the name fits six of ten; the others are dark with neon accents and no glow.
- Family F, device 1: belongs with the dark multi-accent decks (E052, E089), not with F.
- Family E: defined by a face; split the face (a thread) from the look (cream, hairlines, regular weights).
- Section 3, list, "Heading column beside list": in E130 s-08 the title panel is at the end edge, not the start.
- Contact sheets end with a maker's closing slide in many decks; it is not part of the design and should not count toward any family measure if it was counted.
