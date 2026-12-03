# The look-and-feel standard of 200 decks, second edition

Basis. 200 dataset decks (`E001`..`E200`, 2,833 slides, all 960 x 540 pt) against OPF 0.37.1 defaults.

- **measured**: `out2/metrics/comparison.md`, `spread.md`, `dataset-metrics.json` (round 1's `metrics.py`, unchanged), `out2/features.md`, `out2/inventory/part-*.json`, and counts I ran over `out2/agg/slides.json` (2,557 round 2 slide rows) and over the per-family deck lists in `families.json`. Lengths are points on a slide 540 pt high. Dataset cells are the median over decks with p10-p90 in brackets unless a family table says p25-p75.
- **seen**: the reviewers' per-deck notes (`out2/classify/E*.md`, 183 decks), round 1's summaries for the other 17, the `pattern` field of 1,392 slide rows, five contact sheets (E053, E073, E118, E123, E172) and 36 half-size slides that I looked at myself (listed in `picks.json` with `basis: "seen"`). A count marked "seen, text search" is the number of the 183 notes that mention a device; it is a lower bound, not a measurement.
- **inferred**: my reading.

Decks and slides are named by id only (`E042 s-07`). Nothing here takes a deck's palette, wording, pictures or decoration; the last section repeats what must not be taken.

One caveat about the dataset itself (**inferred** from **measured** values): title size is 37.5 pt in the median deck with p10-p90 of 30 to 40.2, top margin 35.6 pt in most decks, and 80 decks share a left margin of 37.5 pt. The decks were built with one tool, so these few numbers are that tool's defaults rather than 200 independent design decisions. Everything that varies between decks (grounds, accents, faces, pictures, surfaces, devices) is design; that is where this edition looks.

## What changed from the first edition

Round 1 read 17 decks; they were the busier, more decorated end (**measured**, `comparison.md`).

| Round 1 said | With 200 decks | Mark |
| --- | --- | --- |
| About half of every slide is empty; 35 words a slide | 61% empty (42-77), 24.5 words (15-36.5) | measured |
| Left margin about 37.5 pt, anchor top-left | Left 59 pt (37.5-124); 37.5 is the floor. Title x median 155 pt: half the decks start titles well inside the page or center them | measured |
| Title about 2.5 times the body, body 15 pt | Ratio 2.08 (1.67-2.78), body 17 pt (14-19) | measured |
| Pictures on 60% of slides, median 22% of the area | 53% of slides (33-78), median area 6%, mean 20%, 2 full-bleed per deck | measured |
| 12 fill colors, 6 raster colors | 9 and 4 | measured |
| Pictures are rounded and softened | Of 1,331 slides with a picture, plain rectangles are on 383, rounded rectangles on 171, circles on 143; corner radius 4.7 pt | measured (`slides.json`) |
| Unchanged | title size 37.5; background luminance SD 0.35; dark share 0.26; 4 dark/light switches; 3 background colors; body contrast 9.3:1; page number on 7% of slides; fixed eyebrow on 8% | measured |

So the standard is lighter than round 1 described: fewer words, more air, wider margins, fewer colors, plainer picture cuts. The rhythm, the restraint and the absence of furniture hold exactly.

## 1. Families of looks

Ten families. Each deck is in exactly one (`families.json`), assigned from the notes (**seen**); where a deck sat between "light, one accent" and "two-ground rhythm" the **measured** dark-slide share decided (0.2 or more: two-ground). Measures are the family median with p25-p75 (**measured**).

| Family | Decks | Dark share | Bg colors | Dark/light switches | Shape colors | Slides with picture | Mean picture area | Body pt | Body contrast | Words/slide | Empty area | Left margin |
| --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A. Light business, one accent | 39 | 0.08 (0-0.17) | 2 (2-3) | 2 (0-4.5) | 8 (7-9) | 0.50 (0.40-0.59) | 0.16 | 17.5 | 6.4 (5.1-12.6) | 22 (17-26) | 0.70 | 75 (37.5-100) |
| B. Two-ground rhythm | 35 | 0.38 (0.25-0.41) | 3 (2-4) | 7 (5-8) | 8 (7-9.5) | 0.44 (0.38-0.61) | 0.17 | 17 | 7.8 (5.7-11.9) | 24 (20.5-30) | 0.65 | 57 (37.5-95) |
| C. Dark, flat and quiet | 19 | 0.89 (0.81-0.97) | 3 (2-3) | 3 (0.5-5) | 8 (6-9.5) | 0.50 (0.38-0.56) | 0.21 | 18 | 13.5 (11.9-15.3) | 21 (17-27.5) | 0.67 | 86 (37.5-97) |
| D. Dark with glow and tiles | 17 | 0.83 (0.70-0.92) | 3 (2-4) | 4 (2-6) | 10 (8-14) | 0.60 (0.55-0.70) | 0.33 | 15.5 | 11.6 (10.8-12.6) | 27.5 (23.5-34) | 0.50 | 60 (49-66) |
| E. Editorial serif | 22 | 0.19 (0.02-0.32) | 3 (2-4) | 4 (0-6) | 8.5 (7-10) | 0.50 (0.45-0.66) | 0.20 | 16 | 8.2 (5.8-10.6) | 24 (21-32) | 0.55 | 37.5 (37.5-41) |
| F. Color blocks, many accents | 30 | 0.17 (0.10-0.31) | 4 (4-5) | 3.5 (2-6) | 10 (9-11) | 0.52 (0.43-0.69) | 0.20 | 16.75 | 9.9 (5.7-12.6) | 23.5 (18-29) | 0.57 | 68 (37.5-103) |
| G. One hue, tonal | 12 | 0.29 (0.27-0.39) | 4 (3-4) | 4.5 (3-7) | 8.5 (7-11) | 0.50 (0.47-0.56) | 0.20 | 15.25 | 6.7 (5.4-9.1) | 28.5 (23-35) | 0.56 | 58 (37.5-86) |
| H. Tile boards | 9 | 0.33 (0.25-0.50) | 3 (2-4) | 5 (3-6) | 10 (10-11) | 0.69 (0.54-0.78) | 0.29 | 18 | 10.8 (5.5-11.3) | 33 (27-40) | 0.38 | 60 (37.5-63) |
| I. Neutral, picture-carried | 8 | 0.20 (0.07-0.31) | 3.5 (2-4) | 4 (1.5-5) | 7 (6-8) | 0.70 (0.55-0.73) | 0.28 | 18 | 6.5 (6.3-8.6) | 26 (23-28) | 0.64 | 71 (44-88) |
| J. Soft pastel | 9 | 0 (0-0.15) | 3 (2-4) | 0 (0-4) | 10 (8-12) | 0.64 (0.45-0.82) | 0.23 | 16 | 8.0 (5.5-9.7) | 30 (24-40) | 0.49 | 37.5 (37.5-60) |
| All 200 | 200 | 0.26 | 3 | 4 | 9 | 0.53 | 0.20 | 17 | 9.3 | 24.5 | 0.61 | 59 |

Three threads cross the families and are therefore options inside a theme, not families: a **serif or slab display face** (30 of 183 notes; all of E, and decks such as E040, E042, E047, E064, E076, E090, E147), a **monospace voice** for titles or for all small text (13 notes: E002, E013, E015, E058, E063, E081, E132, E133, E139, E178, E179, E191, E192), and **tile boards** as the way to build data slides (32 notes; all of H and many of D, F, J). (**seen**, text search.)

### A. Light business, one accent (39 decks)

Examples: E006, E010, E022, E024, E034, E054, E111, E117, E136, E151, E161, E162, E183.

- **Defining measures**: dark share 0.08, 2 background colors, 2 switches, 8 shape colors, empty area 0.70 (the emptiest family), 22 words a slide, left margin 75 pt, body contrast 6.4:1 (gray body text on white) (**measured**).
- **Type**: one sans in two or three weights (geometric, humanist or rounded). Titles bold or, as often, light or regular weight; about 37.5 pt; centered in about half the decks, top-start in the other half; a gray subtitle line under the title is common (**seen**).
- **Color**: white or off-white ground, near-black or dark gray text, mid gray for secondary text, **one** accent with one pale tint of itself. A second accent, when present, has a separate job (data against markers; one per chapter: E011, E024, E097, E156). One or two full-accent slides for a statement or section (E010, E023, E048, E075) (**seen**).
- **Surfaces**: often none at all (E024, E111: no cards, panels or shadows). Otherwise pale gray or accent-tint tiles, a full-height pale side panel, outline-only cards (E162) (**seen**).
- **Pictures**: half-slide or third-slide bands bled to the edge, or a rectangle inside a thin margin; circular portraits with a thin accent ring; device frames; flat illustrations in illustration-led decks (E024, E048, E054, E161) (**seen**).
- **Icons**: large chipless line glyphs in the accent (E010, E028, E034, E108, E111), or solid accent circles or rounded squares with a white glyph (E022, E072, E151, E200) (**seen**).
- **Signature devices**: (1) a short accent rule under every title, or a short bar on the slide edge at title height (E066, E071, E079, E108, E130, E156, E183); (2) one accent word in an otherwise dark title or statement (E034, E111, E117, E144, E183); (3) numeral plus hairline bar as list and agenda marker (E028, E108, E112, E117); (4) a chart or figure in neutral tints with exactly one item in the accent; (5) a gray one-line tip centered at the foot (E022, E062, E144).
- **OPF today**: closest family to the `classic` theme (white ground, `cool-horizon`, a plain sans). OPF covers the structure; it breaks the finish: pure black text on pure white (16.3:1 against 6.4:1), six saturated accents taken in order, a footer, page number and section label on every slide (**measured**).

### B. Two-ground rhythm (35 decks)

Examples: E009, E021, E026, E055, E070, E074, E118, E126, E139, E171, E186, E200.

- **Defining measures**: dark share 0.38, 7 dark/light switches per deck (the most), background luminance SD 0.42, 3 background colors, 21 rounded shapes (**measured**).
- **Type**: as A; bold or heavy titles are more common on the dark slides; statement slides at 60 to 80 pt (**seen**).
- **Color**: two grounds that alternate by slide role (white or off-white against navy, near-black, dark green or the accent itself), often a third pale tint ground; one accent, sometimes with one companion. Fills invert with the ground: the dark color is the card fill on light slides and the accent or a light tint is the card fill on dark slides (E009, E084, E114) (**seen**).
- **Surfaces**: half-and-half splits; full-height side panels; tiles in the opposite tone to the slide; a foot band carrying one line (**seen**).
- **Pictures**: half-slide bands, often inside a thin margin of the slide color, alternating sides from slide to slide (E016, E126, E169 in C); bled thirds (**seen**).
- **Icons**: rounded-square or circle chips in the accent; chipless line icons on the light slides (**seen**).
- **Signature devices**: (1) tone follows role: cover, sections and statements dark or accent, data slides light (E126, E130, E177); (2) mirrored and inverted pairs of the same layout (E009 s-10 and s-11, E074 s-03 and s-04); (3) chevrons, bars or bubbles all muted with the last or own item in the accent or white (E074, E118, E177); (4) section dividers of one design that alternate the picture side.
- **OPF today**: no theme. The pieces exist (four `variants` per theme, `design.variant` per slide and layout) but no default theme or example uses them as a rhythm: OPF gallery decks measure 1 background color and 0 switches (**measured**).

### C. Dark, flat and quiet (19 decks)

Examples: E041, E042, E047, E056, E081, E158, E160, E166, E192, E195.

- **Defining measures**: dark share 0.89, body contrast 13.5:1 (white on near-black; still below OPF's 16-18), empty area 0.67, left margin 86 pt, big numerals 45 pt (**measured**).
- **Type**: one sans, or a serif (E040, E042), a slab (E047, E090) or a mono for body (E081, E192); bold white titles; secondary text in gray, not in a color (**seen**).
- **Color**: near-black, charcoal or very dark navy; one step lighter for panels and cards; white text; **one** accent used as line, dot, glyph and rule and rarely as a fill (E056, E081, E192), or two or three accents used one at a time (E041, E104, E166). One or two slides flip to a light or accent ground as a break (E041, E104) (**seen**).
- **Surfaces**: cards one step lighter or darker than the ground; thin accent outlines; hairlines; a slightly lighter side panel (**seen**).
- **Pictures**: grayscale or dim, warm photos as half bands inside a thin dark margin, full-bleed covers, circular portraits with a thin accent ring (E081, E158, E160) (**seen**).
- **Icons**: plain accent glyphs with no chip, or thin accent rings around glyphs and numerals (E056, E081, E158, E192); solid accent discs in the bolder decks (E150) (**seen**).
- **Signature devices**: (1) the accent as a line only; (2) a short accent rule under every title (E040, E056, E166); (3) thin progress rings with the track in a dark shade of the ring's hue (E101, E160); (4) white tiles for logos; (5) text set directly on a calm dark part of a photo, no scrim.
- **OPF today**: the engine default `minimal` is a one-tone navy theme and is the only dark default. It has no near-black or charcoal ground, no second surface step chosen by the theme and no accent-as-line option; technical examples are 100% dark with 0 switches (**measured**).

### D. Dark with glow and tiles (17 decks)

Examples: E002, E053, E063, E080, E133, E134, E135, E149, E152, E199.

- **Defining measures**: dark share 0.83, mean picture area 0.33 (the largest), 5 full-bleed pictures a deck, 6 raster colors, empty area 0.50, 27.5 words, corner radius 7.5 pt, bottom margin 76 pt (**measured**).
- **Type**: a wide or tight geometric or grotesque sans, bold; values very large (70 to 150 pt on the 540 scale by the notes) and sometimes in a thin weight (E053); a mono for descriptions in three decks (E063, E133, E002) (**seen**).
- **Color**: black or very dark purple, green or navy; a neon or warm sequence of three to five accents stepped across siblings (E135), or one hue in tints (E134); one to four slides on a bright gradient (E133, E135, E149, E199) (**seen**).
- **Surfaces**: tiles a step lighter than the ground in boards with narrow gutters; one bright emphasis tile; saturated tiles with dark text (E133 s-06) (**seen**).
- **Pictures**: moody photos or abstract renders as rounded tiles or bled bands; a photo fading into the dark ground; frosted or blurred bands behind a title (**seen**).
- **Icons**: solid circles or rounded squares in per-item accent colors; discs straddling a card edge (E149) (**seen**).
- **Signature devices**: (1) a soft glow in one or two corners (17 notes mention glow); (2) boards of dark tiles with giant values and a change pill; (3) ring callouts on chart points; (4) a gradient used only as a frame around a dark block (E133 s-03); (5) thick or thin progress rings.
- **OPF today**: no counterpart. A theme record cannot carry a gradient, glow or picture background (it holds a slot only; `opf-capabilities.md`, "Per-slide vs theme"), so the look is per-slide overlays today (**measured** in round 1).

### E. Editorial serif (22 decks)

Examples: E019, E035, E049, E083, E091, E109, E115, E123, E153, E164, E188, E193.

- **Defining measures**: left margin 37.5 pt (titles top-start), title/body 2.29, same title box on half the content slides (0.50, the most repeated), caps share 0.028 (twice the dataset), corner radius 7.5 pt, body contrast 8.2:1 (**measured**).
- **Type**: a high-contrast display serif, a heavy soft serif or a light slab for titles, numerals and quotes, over a plain sans for body and labels; regular weights, almost no bold; labels in small bold or tracked sans capitals (E047 in C, E049, E115, E193); values in the serif (**seen**).
- **Color**: cream, beige, pale sage or white grounds with charcoal, deep green, navy or brown darks; muted accents (tan, ochre, sage, terracotta, slate) or none (E019, E109); text is a warm dark tone, not black (**seen**).
- **Surfaces**: square-cornered cream cards with thin gaps; hairline-ruled rows instead of cards; a dark heading panel beside a light body (E091) (**seen**; E123 s-05, E091 s-04 looked at).
- **Pictures**: warm documentary or product photos as half, third and narrow bands; circular portraits with a thin outline; one-corner or arch masks in two decks (E109, E153) (**seen**).
- **Icons**: pale circle chips with accent glyphs, large chipless glyphs, outlined number rings (**seen**).
- **Signature devices**: (1) serif numerals as the data (in bars, on tiles, alone); (2) a short rule under every title (E071, E097, E123, E147 in F); (3) hairlines between entries; (4) a small caps or serif eyebrow above a centered title (E164); (5) sentence titles that state the finding (E115).
- **OPF today**: no counterpart. No Latin font scheme pairs a serif heading with a sans body (the serif schemes are serif/serif), and no color scheme has cream or earth neutrals: all 14 have `#000000` and `#FFFFFF` (**measured**, inventory 1.4, 1.5).

### F. Color blocks, many accents (30 decks)

Examples: E018, E043, E060, E068, E141, E155, E170, E182, E185, E189.

- **Defining measures**: 4 background colors (4-5, the most), 10 shape colors, 6 raster colors, big numerals 55 pt (37.5-75), bold share 0.21, title x SD 140 pt (**measured**).
- **Type**: one bold or heavy grotesque, geometric or rounded sans, or a condensed caps display (E018, E105 in H, E163 in A); titles 37.5 pt on content slides and 65 to 100 pt on covers and posters (**seen**).
- **Color**: the ground changes slide by slide through flat fields (cream or white plus three to six saturated or earthy colors); four to six accents used as equals, **one color per item** (badge, chip, bar, tile). Each slide still holds to one ground and one or two accents (E128) (**seen**).
- **Surfaces**: flat full-height panels and bands; white or cream tiles on colored grounds; square or generously rounded, no shadows (**seen**).
- **Pictures**: color-blocked studio photos, flat illustrations inside a white circle (E060), cutouts with flat shapes (E027, E170), pill and arch masks (E073 in J, E077) (**seen**).
- **Icons**: large solid circles, one palette color per item (E043 s-03, E141, E057 in A); octagon or rounded-square badges (**seen**).
- **Signature devices**: (1) one accent per section, carried by panel, chip and title together (E052 in D, E065, E089 in C); (2) multi-color chevrons and arrow banners; (3) white badges that read as holes in an accent ground (E039, E043); (4) flat geometric shapes or blobs in corners; (5) two-tone titles.
- **OPF today**: the `bold` theme has the voice (a condensed heavy heading) and schemes such as `vibes`, `boost`, `bold-red` and `golden-yellow` have several accents, but every default slide stays on one white ground; accent grounds are available only as a per-slide choice (**measured** for the one ground; **inferred** for coverage).

### G. One hue, tonal (12 decks)

Examples: E015, E076, E095, E102, E106, E137, E146, E167, E176.

- **Defining measures**: background luminance SD 0.40, 4 background colors, title/body 2.35, body 15.25 pt, body contrast 6.7:1 (text in the dark shade of the hue, not black), 28.5 words (**measured**).
- **Type**: one sans, bold titles; display serif in one deck (E076) (**seen**).
- **Color**: one hue from a pale tint through the full color to a near-black shade; white or cream as the only other neutral; **no second accent** (a green change pill is the single exception in E015). Slides alternate pale, white, deep and gradient grounds of the same hue (**seen**).
- **Surfaces**: tiles and cards in three or four tints of the hue; square-cornered tiles with thin gaps (E095, E102, E137) (**seen**).
- **Pictures**: photos chosen or tinted to the hue (E095, E076, E138 in H) (**seen**).
- **Icons**: solid circles or rounded squares in three shades of the hue (E167) (**seen**).
- **Signature devices**: (1) a tint ramp across sibling cards, bars, chevrons or rings, the last or key one saturated (21 notes mention ramps; E015 s-02, E113 s-07); (2) charts in tints of the hue; (3) a full-height accent side panel for the takeaway; (4) solid accent metric tiles (E137 s-05).
- **OPF today**: half covered at scheme level only: `deep-purple` is six purples and `forest-green` and `steel-blue` are near-tonal, but no theme uses them, charts take the accents as unrelated series, and there is no ramp across siblings (**measured** for the records; **inferred** for the rest).

### H. Tile boards (9 decks)

Examples: E017, E020, E036, E087, E105, E138, E172, E178.

- **Defining measures**: empty area 0.38 (the fullest family), gutter 11 pt (9-15), bottom margin 69 pt, 33 words, pictures on 69% of slides, corner radius 2.2 pt, bold share near 0 by font name with very large values (45 pt median, to 94) (**measured**).
- **Type**: one heavy sans for titles and values; the label is small and sits **above** the value (**seen**; E036 s-08, E053 s-03 looked at).
- **Color**: either one fill per tile from an ordered palette (E036, E105) or neutral gray tiles with one gradient or accent tile (E017, E172); the slide color is only the gutter (E106 in G) (**seen**).
- **Surfaces**: the tile is the only surface; square corners or one small radius; thin even gaps; tiles of unequal span; the board often runs to the slide edges; the title sits inside a tile (E178 s-02, E087 s-09) (**seen**).
- **Pictures**: a photo as one tile among the number tiles (**seen**).
- **Icons**: solid rounded-square tiles; often none (**seen**).
- **Signature devices**: (1) label above a start-aligned display value; (2) one dominant tile (dark, double height or full width); (3) rows that split at different widths so the board is not a table (E020 s-06, E166 s-14 in C); (4) a change pill beside the value; (5) a ring or a small chart as one tile.
- **OPF today**: the `dashboard`, `metrics` and `scorecard` layouts hold the content, but there is no tile style: one gray card look, equal cells, the value above the label, margins around the board (**seen** in round 1 samples; per-tile fill and spans are format gaps in Report 1).

### I. Neutral, picture-carried (8 decks)

Examples: E013, E032, E103, E107, E110, E174, E190.

- **Defining measures**: pictures on 70% of slides, mean picture area 0.28, 7 shape colors (the fewest), 9 rounded shapes, big numerals 30 pt (**measured**).
- **Type**: one sans in regular or medium weight, or a mono (E013); titles never heavy; large light body in the sparsest decks (E190) (**seen**).
- **Color**: black, white, grays and one muted tint (sage, greige); no accent or one earthy accent used for section fields (E107). The photos bring all the color (**seen**).
- **Surfaces**: hairline rules; outline-only shapes with one filled; bare numbers without tiles (E103 s-04, looked at) (**seen**).
- **Pictures**: plain rectangles: mosaics with thin gaps reaching the slide edges, half bands, rows of three to five, one photo and one sentence (E190 s-07, E110 s-06 looked at) (**seen**).
- **Icons**: gray chipless glyphs or none (**seen**).
- **Signature devices**: (1) mosaics that split each row differently, the heading as one cell (E107 s-08, E110 s-06); (2) an empty color field with one word at the bottom-start as the section slide (E107 s-05); (3) hairline above a slide number as the only furniture (E103); (4) fill against outline as the only emphasis (E174).
- **OPF today**: the `black-and-white` and `slate-gray` schemes are the palette; nothing else exists: no example carries a photograph (**measured** in round 1, unchanged in 0.37.1).

### J. Soft pastel (9 decks)

Examples: E005, E061, E073, E099, E116, E140, E184, E197.

- **Defining measures**: dark share 0, 0 switches, background luminance SD 0.20 (grounds differ in hue, not in lightness), 10 shape colors, corner radius 7.5 pt (7.5-15.7), empty area 0.49, bold share 0.32, pictures on 64% of slides (**measured**).
- **Type**: a rounded or geometric sans, bold; a classical serif in one deck (E116); text in a warm dark gray, plum or navy, never black (**seen**).
- **Color**: tinted grounds (blush, peach, cream, pale lime, lilac) that change per slide; three to six soft accents; white or cream tiles on the tints (**seen**; E073 sheet looked at).
- **Surfaces**: rounded tiles and cards; pastel icon circles; translucent or frosted panels (E116) (**seen**).
- **Pictures**: bright, low-contrast photos with rounded corners, pill and arch masks, duotone portraits (**seen**).
- **Icons**: chips that take a different pastel per item (**seen**).
- **Signature devices**: (1) organic blobs or flat shapes in slide corners; (2) per-item chip colors; (3) a raised, second-color featured column or card (E073 s-09); (4) colored hanging quote marks; (5) dot-matrix or pictogram shares (E116 s-08).
- **OPF today**: `pastel-red` has muted accents; there is no tinted ground, so no counterpart (**measured** for the scheme; **inferred**).

### Coverage in one table

| Family | Decks | OPF 0.37.1 counterpart |
| --- | ---: | --- |
| A. Light business, one accent | 39 | `classic` in structure; finish differs |
| B. Two-ground rhythm | 35 | none (variants exist, unused) |
| C. Dark, flat and quiet | 19 | `minimal` (navy only), partly |
| D. Dark with glow and tiles | 17 | none |
| E. Editorial serif | 22 | none |
| F. Color blocks, many accents | 30 | `bold` and four schemes, partly |
| G. One hue, tonal | 12 | three schemes, no theme |
| H. Tile boards | 9 | layouts only, no tile style |
| I. Neutral, picture-carried | 8 | two schemes, no theme, no photographs |
| J. Soft pastel | 9 | none |

Three themes against ten families: 58 decks (A, C) have a nearby OPF theme, 51 (F, G, I) have only a scheme, 91 (B, D, E, H, J) have nothing (**inferred** from the counts above).

## 2. Cross-family principles

Ten. Each: the rule, what shows it, and the OPF 0.37.1 default.

| # | Principle | Evidence | OPF 0.37.1 default |
| --- | --- | --- | --- |
| 1 | **One idea and one structure per slide, in few words.** | 24.5 words a slide (15-36.5), 7.75 text blocks, 14 objects; "three items per slide is the rule" recurs in the notes; 61% of the slide empty (**measured**, **seen**). E103 s-04, E190 s-07, E010 s-06. | Gallery examples carry more text than the dataset (36 words, 11.5 blocks) at the same empty share (0.645): **close, slightly dense**. Layout samples: 30 words in 5.5 large blocks. |
| 2 | **Wide, fixed margins and clean edges: nothing at the top or bottom edge but the title.** | Left 59 pt (37.5-124), right 106, top 35.6, bottom 94; title y 31 pt; page number recurs on 7% of slides, a fixed eyebrow on 8% (**measured**). The only recurring furniture is one small mark: a short rule under the title (12 notes), a short bar on the slide edge at title height (12), a small logo in a bottom corner (23) (**seen**, text search). E071 s-04, E139 s-05, E028 s-02. | **Breaks.** Bottom 22.5 pt, top 24.4, title y 60; page number on 100% of gallery slides, fixed section label on 83%, a logo tile, a watermark. Left 43.7 pt is now under the dataset's median. |
| 3 | **A small type system: one title size, a quiet body, many close steps and one big jump; weight and face do the contrast, not capitals or tracking.** | Title 37.5 pt (6.9% of height) in nearly every deck; body 17 (14-19); title/body 2.08; 11 size steps (8-13); big numerals 37.5 with p90 84; bold share 0.17 in decks with readable font names; caps 1.4% of characters at 0 em tracking; 59 notes describe light or thin titles, so "bold title" is not the rule (**measured**, **seen**). | Gallery: **follows** (40.5 / 16, ratio 2.53, 10 steps). Layout samples and technical examples: **break** (body 28-30, ratio 1.35-1.45, 3 steps). Caps tracked +0.08 em: **breaks**. |
| 4 | **Tone follows the role of the slide.** | 3 background colors a deck (2-5), 4 dark/light switches, luminance SD 0.35 (129 decks at 0.3 or more; only 22 one-tone decks). By kind (**measured**, `slides.json`): covers are dark or accent on 67% of decks, sections 74%, statements 61%; charts, tables, diagrams and agendas are light on 69-72%. | **Breaks.** 1 background color, 0 switches, SD 0.001 in gallery decks; technical examples all dark. |
| 5 | **Restraint in color: neutrals plus one accent at a time; emphasis is "everything quiet, one thing in the accent"; order is a ramp of one hue.** | 4 text colors, 9 shape colors, 4 raster colors a deck, 2 per slide; body contrast 9.3:1 (4-14.9) (**measured**). "One accent" structure in families A, B, C, E, G, I (135 decks); ramps in 21 notes; fill-against-outline emphasis in 14 (**seen**). E074 s-19, E115 s-06, E186 s-03. Also in the multi-accent families each slide holds one ground and at most two accents (E128). | **Breaks.** All 14 schemes: `#000000`, `#FFFFFF`, six saturated accents used in order; body contrast 16.3-18.4; `highlight` paints the rest a fixed gray, not a tint of the hue. Keeping 0% of text under the WCAG floor is right and should stay (the dataset has 4.8% under it). |
| 6 | **The composition changes from slide to slide; sizes, margins, gutter, radius and accent do not.** | Title x SD 134 pt, y SD 73 pt within a deck; the same title box on 26% of content slides (**measured**). Recurring alternatives to "title on top" (**seen**): heading and paragraph middle-anchored in a narrow start column beside the figure (E019 s-04, E099 s-04, E065 s-07); title inside a side panel or a tile (E178 s-02, E130 s-08); title in a foot band (E037 s-06); no title on a board of numbers (E023 s-07); mirrored repeats (E100 s-08). | **Breaks.** Title x SD 23, y SD 0, same title box on 50-100% of slides. Side-title records exist (`cycle`, `matrix`, `vertical-process`, `hero`) but examples do not use them. |
| 7 | **Pictures are architecture: a band, a half or a full ground that touches the slide edge, or one mask used for every picture in the deck; the title goes on the calm part or on an opaque plate, not on a scrim.** | 53% of slides have a picture; 35% of those bleed (470 of 1,331); 2 full-bleed a deck; masks: rectangle 383 slides, rounded rectangle 171, circle 143, anything else under 20 (**measured**). Covers: split 33%, full picture 31%, solid 28% (**measured**). Title on the picture's quiet area, on a white card, on a solid band across the photo or on a frosted panel only as wide as the title: E042 s-01, E079 s-01, E085 s-01, E163 s-01 (**seen**). Portraits made one set by grayscale, duotone or a thin accent ring (17 notes). | **Breaks on amount** (17% of gallery slides, 0.3% of the area, 0 bleeds, no photograph). `image-beside`, `hero`, `cover` and picture backgrounds can say the structures. Square corners are **not** a defect: they are the most common cut. |
| 8 | **One surface style and one icon style per deck, and both are bolder than a faint gray card with a small tinted chip.** | Cards: flat fills, no shadows, one radius (4.7 pt median; many decks are square-cornered), thin even gaps, often in the tone opposite to the slide (**measured** radius; **seen**). Icons: large solid circles or rounded squares with a white or dark glyph (39 notes), or chipless line glyphs at picture size (22), one palette color per item in families D, F, J; badges that straddle a card edge (E013 s-06, E084 s-04, E149 s-06). E071 s-04, E043 s-03, E200 s-03. | **Breaks.** One card look (gray tint, hairline, 6 pt radius) and one fixed small tinted chip, neither set by the theme. Icon chip style is the format gap with the widest reach in round 2: 427 slides in 167 decks (`agg/summary.md`, G13 of Report 1). |
| 9 | **Data says one thing: direct labels, one highlight, the takeaway written beside the chart; a number is shown as a tile, a ring or a row of units before it is shown as a chart.** | Charts (**seen**): legends replaced by end labels or name-over-value labels; one ringed or badged value (23 notes); forecast dashed and paler (13); a full-height tinted side panel or a card with the one number (30); bars thick enough to hold the value, no axis, for four values or fewer (E094 s-06, E115 s-06, E136 s-08). Numbers: label above the value on a tile (33 notes), thin progress rings with a track in a tint of the ring's hue (43), pictogram rows and dot grids (29). E151 s-08, E022 s-03, E116 s-08. | **Partly.** `chart-beside` and `highlight` exist. The `chart` sample still draws a chart title, two axis titles, gridlines and labels on every bar; metrics have one fixed style (value over label, centered); no ring, no pictogram. |
| 10 | **Openers, section breaks, statements and closings are different slides, not content slides with less text.** | Display sizes by the notes: cover titles 60 to 110 pt on the 540 scale (two to three times the content title), statements 45 to 60 pt, lone numerals to a third of the slide height (E102 s-08, E124 s-04). Sections are solid fields on 85% (dark 47%, accent 28%), usually one design repeated with the picture side or the color changing (E169 s-04, E137 s-03, E107 s-05); statements solid on 71%, on a photo 18%; closings mirror the cover (E002, E039, E113) (**measured** shares; **seen**). | **Partly.** `cover`, `section`, `statement`, `closing` exist with a `variant` key and 56 pt titles; `section` has a title region only (no picture, emblem or numeral); cover titles stop at 56 pt against 60-110; examples keep them on the content ground. |

## 3. Slide-kind playbook

The 12 most frequent kinds in `slides.json` (**measured**, both rounds): chart 326, list 236, metrics 236, picture-text 209, cards 203, title 200, diagram 199, timeline 135, closing 128, statement 117, process 102, agenda 92. Treatments are structures (**seen**); the last column names the OPF 0.37.1 layout record.

| Kind | Treatment | Structure | Examples | OPF record |
| --- | --- | --- | --- | --- |
| **chart** | Chart plus takeaway | Chart on about two thirds; at the end edge a full-height tinted panel or a tall card with a small label, one large number and one line. Mirror the side on alternate slides. | E151 s-08, E022 s-03, E164 s-10, E100 s-07 | `chart-beside` (has the aside; no full-height surface, metric style fixed) |
| | Chart as metrics | Two to four thick bars or columns, each value set at display size inside the bar, no axis, no gridlines; one bar in the accent or one tint per bar. | E094 s-06, E115 s-06, E136 s-08, E185 s-07 | `chart` holds it; the axis-free look and inside value size are not a default |
| | One annotated chart | A plain line, area or column chart with no legend, end labels, one ringed value, a dashed paler forecast, optionally a bracket with the change. | E011 s-16, E032 s-06, E126 s-13, E074 s-19 | `chart` with `highlight`; ring, bracket and dashed segment: no |
| **list** | Heading column beside list | Title and one line middle-anchored in a narrow start column (under two fifths), a short list or ruled rows on the rest; the column may be a dark or tinted panel. | E001 s-02, E019 s-04, E185 s-02, E130 s-08 | no record with a side title for lists (`titlePosition` exists on `cycle`, `matrix`, `vertical-process` only) |
| | Ruled rows | Three to five entries of a bold heading and one small line, divided by hairlines, no bullets, icons or cards. | E091 s-04, E050 s-06, E153 s-09 | `list` (bullets by default; hairline rows not a style) |
| | Icon list | Two columns of large solid chips or chipless glyphs with label and one line; chip as tall as label plus description. | E021 s-06, E073 s-03, E171 s-16, E144 s-04 | `list` with icons; chip size and style fixed |
| **metrics** | Tile board | Three to six tiles, small label above a start-aligned display value, optional change pill; unequal spans, one dominant or accent tile; often no slide title. | E099 s-04, E053 s-03, E036 s-08, E065 s-07, E023 s-07 | `metrics`, `scorecard`, `dashboard` (equal cells, one card look, value over label) |
| | Bare numbers | Three or four numerals in a row under a title and one rule, small labels under them, no tiles. | E103 s-04, E112 s-10, E123 s-05 | `metrics`: yes, the nearest match today |
| | Share as a picture | Thin progress rings with the value in the center and a tinted track; or one percent beside ten glyphs filled to the share; or a dot grid. | E050 s-03, E086 s-08, E037 s-04, E116 s-08, E053 s-12 | no (the gauge is a half arc; no ring, pictogram or dot grid) |
| | One number | A numeral as wide as the slide, a hairline and a small label, nothing else. | E102 s-08, E124 s-04, E032 s-10 | `statement` with a metric (lone figure grows; LH-101) |
| **picture-text** | Half split | A picture on one half bled to three edges or held in a thin margin; on the other half a short heading, one paragraph or three bullets, middle-anchored; alternate the side through a series. | E126 s-02, E111 s-04, E186 s-08, E124 s-02 | `image-beside`, `hero`: yes |
| | Three columns | Title column, tall picture, text column; or text between two tall pictures. | E142 s-06, E110 s-04, E188 s-09 | `three-column`: yes |
| | Icon as the picture | One oversized line glyph or solid medallion at picture size beside a short list. | E108 s-06, E078 s-05, E010 s-17 | `image-beside` with an icon as media: partly (icon size is not picture size) |
| **cards** | Icon row without cards | Three or four large solid chips or bare glyphs, a one-line label and one small line under each, wide gaps, no card surface. | E071 s-04, E043 s-03, E200 s-03, E027 s-03 | `pillars` (draws card boxes and a small chip) |
| | Tinted cards in a ramp | Three to five cards in tints of one hue, light to dark, or the opposite tone to the slide; one emphasized card as the conclusion; five items as three over two. | E148 s-02, E015 s-02, E084 s-04, E149 s-02 | `pillars`, `three-column` with `contentBox`; one fill for all cards, one emphasis card |
| | Bento with pictures | A board of text tiles and picture tiles in mixed spans, the title in one tile. | E009 s-04, E002 s-05, E178 s-02 | no (equal grids only) |
| **title** | Half split | Picture half and solid color half; the title large and middle-anchored on the color; no decoration. | E042 s-01, E137 s-01, E014 s-01, E064 s-01 | `cover` with media: yes (title capped at 56 pt) |
| | Title on a plate over a full photo | A solid band across the photo, a white card, or a frosted panel only as wide as the title. | E079 s-01, E085 s-01, E163 s-01, E116 s-01 | `cover` with a picture background: band and plate are not record options |
| | No picture | A color field or soft glow with a heavy two- or three-line title, or flat shapes in the corners only. | E121 s-01, E181 s-01, E199 s-01, E078 s-01 | `cover` without media: yes in structure; glow and corner shapes are overlays |
| **diagram** | Quiet figure, one accent | Outlines or very pale fills for every node, bubble or level; only the subject filled in the accent; labels outside the shapes. | E044 s-06, E162 s-06, E035 s-07, E074 s-12 | `venn`, `matrix`, `pyramid`, `cycle`, `hierarchy` (nodes filled with the primary; no per-node emphasis) |
| | Thin-ring cycle or hub | Small icon nodes on a thin ring, labels outside and aligned toward the ring; or the slide title as the hub. | E133 s-13, E048 s-07, E079 s-13, E005 s-07 | `cycle` (block arrows); hub and spoke: no record |
| | Funnel or pyramid with side notes | The shape in a tint ramp, icons inside, heading and note on ruled rows beside each level. | E181 s-09, E058 s-07, E016 s-18, E138 s-05 | `pyramid`, `inverted-pyramid` (labels inside, no side notes) |
| | Quadrants with a center mark | Four tiles or outlined boxes whose initials meet at the center cross. | E070 s-10, E180 s-04, E197 s-05 | `matrix` (no center letters, one fill) |
| **timeline** | Stems, alternating | A thin axis from slide edge to slide edge, events on stems alternately above and below, labels start-aligned at the stem, three text levels; ends in a filled node or labeled end circles. | E017 s-07, E047 s-06, E097 s-05, E158 s-05 | `timeline` (one side, no stems, no end caps) |
| | Gantt with labels inside | Bars colored by phase or in a tonal ramp, the name inside the bar and the duration at its end, one milestone line across. | E139 s-05, E094 s-05, E103 s-08, E055 s-09 | `timeline` with a gantt diagram (fixed look; row labels outside) |
| **closing** | Mirror of the cover | The cover's split, glow or motif again, with a short line and contact rows. | E002 s-10, E039 s-14, E113 s-12 | `closing`: yes |
| | Half picture, half field | A calm picture on one half; a short title and icon-led contact rows on a solid half. | E018 s-08, E047 s-15, E010 s-27 | `closing` with an image: yes |
| **statement** | Sentence with one accent phrase | One sentence at 45 to 60 pt, start-aligned in a narrow column or centered, one word or phrase in the accent, on a solid dark or accent field. | E150 s-13, E111 s-07, E047 s-02, E005 s-03 | `statement`: yes (the accent run is a text choice) |
| | Statement beside a picture | A half picture in a thin margin and the statement on the other half; alternate the side along the story. | E126 s-02, E074 s-03, E161 s-02 | `hero` or `image-beside`: yes |
| | Lead-in and punch line | A small line, then the punch line three to four times larger in the accent. | E187 s-04, E190 s-05, E122 s-17 | `statement` with a lead: partly (sizes fixed) |
| **process** | Chevrons, last one lit | A row of joined chevrons, all muted or outlined, the current or last step in the accent or white; a note start-aligned under each step; long chains wrap into two rows. | E118 s-05, E029 s-03, E175 s-04, E085 s-05 | `chevrons` (one fill; no emphasis; no notes under steps) |
| | Growing arrows | Three or four arrow banners from the slide edge, each longer than the last, a label inside. | E200 s-08, E042 s-04, E161 s-09 | no |
| **agenda** | Numeral and bar | One or two columns of entries, a small muted or accent numeral, a hairline bar, then a bold label; vertically centered; often no title. | E028 s-02, E118 s-02, E166 s-02, E004 s-02 | `agenda` (numbered list; the marker style is not an option) |
| | Agenda beside a picture | The list on a plain half, a picture or a color panel holding only the title on the other. | E136 s-02, E006 s-02, E052 s-02 | `agenda` has no media region; `image-beside` with a list: yes |
| | Badges | Solid or outlined circle or rounded-square numbers in the accent, two columns of four or five. | E022 s-02, E158 s-02, E191 s-02 | `agenda`: yes (badge shape and outline not options) |

Reading the last column (**inferred**): OPF has a record for every one of the 12 kinds. What it lacks is the second and third treatment of each kind: a side-title variant for lists and figures, a tile style for metrics, stems for timelines, emphasis and side notes for arrangements, and marker and chip styles everywhere.

Kinds 13 to 18 in brief (**seen**): **team** as circles or squares with one treatment for all portraits (ring, grayscale or duotone); **section** as above; **quote** as a display sentence with hanging accent marks and one colored phrase, or as two or three solid speech-bubble cards (17 notes); **table** with tall rows, hairlines only, a soft tinted header and one raised, tinted column for the subject (14 notes: E016 s-08, E155 s-11, E061 s-05); **gallery** as a mosaic whose rows split at different points with the heading as one cell; **logos** always on equal white tiles (20 pattern rows say so).

## 4. Fonts

### What the dataset uses

Font names embedded in the 200 PDFs, counted per family and deck (**measured**, `inventory/part-*.json` `fonts_pages`; unnamed Type 3 programs ignored; icon fonts left out). 100 decks embed two families, 81 one, 19 three or four.

| Family | Decks | Kind | In OPF's packs | Closest bundled face |
| --- | ---: | --- | --- | --- |
| Roboto | 50 | neutral sans | yes (base pack) | itself |
| Source Sans Pro | 42 | humanist sans | yes, as Source Sans 3 (its successor) | itself |
| Lato | 21 | humanist sans | no | Carlito (drawn from Lato's design), Open Sans |
| Montserrat | 16 | geometric sans | yes | itself |
| DM Sans | 16 | geometric sans | no | Figtree, Red Hat Text |
| Inter | 14 | neutral sans | no | Roboto, Figtree |
| Playfair Display | 10 | high-contrast display serif | yes | itself |
| Raleway | 9 | geometric sans, light cuts | yes | itself |
| Satoshi | 7 | geometric grotesque | no (not under one of OPF's four accepted licenses, to my knowledge) | Red Hat Display, Figtree |
| Epilogue | 6 | grotesque, heavy cuts | no | Work Sans, Red Hat Display |
| Space Mono | 6 | monospace display | no | Roboto Mono |
| Poppins | 6 | geometric sans | yes | itself |
| Bebas Neue | 5 | condensed caps | yes | itself |
| Geist | 5 | neutral sans | no | Figtree |
| Roboto Slab | 5 | slab serif | no | Bitter |
| Space Grotesk | 5 | technical grotesque | no | Red Hat Display |
| Host Grotesk, Manrope, Sora | 4 each | grotesque and geometric sans | no | Figtree, Red Hat Display |
| Jost, Schibsted Grotesk, Funnel Display | 3 each | sans | no | Figtree, Work Sans |
| EB Garamond, Lora, Open Sans, Work Sans, Anton | 1-2 each | | yes | themselves |

The three most frequent (Roboto, Source Sans Pro, Lato) are the body faces under many different display faces; the pairs that recur are (**measured**): Lato + Roboto 9 decks, Montserrat + Source Sans Pro 5, Bebas Neue + Source Sans Pro 4, Playfair Display + Roboto 4, Playfair Display + Source Sans Pro 3, Roboto + Roboto Slab 4, Roboto + Source Sans Pro 4, Source Sans Pro + Space Mono 2.

By voice (**seen**, the Type line of 183 notes): one sans family for everything in about 100 decks; two sans families (a heavy or condensed display over a plain body) in about 40; a serif or slab display over a sans in 29 or 30; a monospace for titles or for all small text in 13. Light or thin titles are described in 59 notes and capitals for titles in roughly a quarter, so weight and case are part of the pairing.

### What OPF has

- 22 families vendored in `packages/render/fonts` (**measured**, `ls`): Anton, Archivo Narrow, Barlow, Bebas Neue, Bitter, Carlito, EB Garamond, Figtree, Intos, Libre Caslon Text, Lora, Merriweather Sans, Montserrat, Open Sans, Playfair Display, Poppins, PT Serif, Raleway, Red Hat Display, Red Hat Text, Source Sans 3, Work Sans; plus Roboto, Roboto Mono, Arimo, Tinos, Cousine, Gelasio, Caladea as peer packages. All OFL-1.1 (inventory section 7).
- 29 Latin font schemes (**measured**, inventory 1.5): every one names the same family for heading and body or a display cut of it, except `arial` (Arial Black / Arial) and `impact` (Impact / Grandview). The serif schemes are serif over serif (`garamond`, `georgia`, `bookman`, `constantia`, `rockwell`, `times-new-roman`, `century-schoolbook`). **None pairs a serif or slab heading with a sans body, none uses a monospace as a voice next to a sans, and none says a heading weight.** (The `pt-serif` record is tagged `sans-serif`; that tag looks wrong, **seen** in the inventory table.)

### Pairings the font schemes should offer

All from faces OPF already bundles, so no license work is needed (**inferred**; heading / body):

| # | Pairing | Family it serves | Dataset evidence |
| --- | --- | --- | --- |
| 1 | Playfair Display / Source Sans 3 | E, I | Playfair with Source Sans Pro or Roboto in 7 decks |
| 2 | Lora or EB Garamond / Figtree | E (text-serif titles, regular weight) | E091, E115, E123 voices |
| 3 | Bitter (light and bold) / Roboto | E, C (slab titles) | Roboto + Roboto Slab in 4 decks; E047, E071, E085, E097 |
| 4 | Libre Caslon Text / Work Sans | E, J (classical caps titles) | E109, E116, E164 voices |
| 5 | Montserrat (bold) / Source Sans 3 | A, B, G | 5 decks |
| 6 | Bebas Neue / Source Sans 3 | F, B (condensed caps titles) | 4 decks; E004, E037, E079, E114, E163, E194 voices |
| 7 | Anton or Archivo Narrow / Work Sans | F (heavy condensed posters) | E018, E105, E148 voices |
| 8 | Red Hat Display (black) / Red Hat Text | D, F, H (heavy grotesque with large values) | Satoshi, Epilogue, Sora, Space Grotesk decks (22 together) |
| 9 | Raleway (light, capitals) / Source Sans 3 or Open Sans | A, C (thin titles) | E100, E055, E169, E173 voices; 59 notes with light titles |
| 10 | Poppins (semibold) / Open Sans | A, J (rounded geometric) | E006, E010, E029, E054, E162 voices |
| 11 | Roboto Mono / Roboto, and Roboto (bold) / Roboto Mono | C, D, I (technical voice) | 13 decks with a mono voice |
| 12 | Figtree / Figtree and Roboto / Roboto in light, regular, medium, bold | A, B (one family, weight contrast) | about 100 one-family decks; medium and semibold cuts are drawn in the dataset and absent from OPF's drawn text (round 1) |

Faces worth adding to the open pack, in order of dataset use, each under an open license to my knowledge but **not verified here** (no network; OPF's rule is a verified OFL, Apache, MIT or UFL license per face): Inter (14 decks), DM Sans (16), Lato (21), Space Grotesk (5), Space Mono (6), Roboto Slab (5), Manrope (4), Sora (4), Epilogue (6). With Inter, DM Sans and Lato bundled, 141 of the 200 decks' body faces would be drawn as themselves instead of a look-alike (**measured** sum of deck counts, with overlap not removed, so an upper bound).

## 5. The gap list for defaults, second edition

### Round 1's 18 gaps, judged again

Verdicts: **stronger**, **same**, **weaker**, **wrong**. Metric verdicts follow `comparison.md` (**measured**); the others rest on the notes (**seen**).

| Gap | Verdict | Why |
| --- | --- | --- |
| G01 Almost no pictures, none a photograph | **weaker in size, still large** | 53% of slides and 20% mean area, not 60% and 32%; OPF is at 17% and 0.3% with 0 bleeds and no photograph. Two families (I, D) live on pictures. |
| G02 One background tone from cover to close | **stronger** | Luminance SD 0.35 against 0.001; 129 of 200 decks vary tone strongly; family B (35 decks) is defined by it; tone by slide role is measurable (principle 4). |
| G03 Default theme and starter: one title on navy | **same** | Unchanged in 0.37.1. Navy one-tone is the look of none of the ten families. |
| G04 Same composition on every slide | **stronger** | Title x SD 134 against 23, y SD 73 against 0; half the dataset centers or insets titles (title x 155 pt). |
| G05 Report furniture on every slide | **same** | 7% and 8% recurrence against 100% and 83%. New detail: a single small mark (rule, edge bar or corner logo) is the accepted furniture. |
| G06 100 of 101 gallery examples are one skeleton | **stronger** | Ten families and 12 slide kinds with two or three treatments each against one generated skeleton and three themes. |
| G07 Text contrast is maximal | **same** | 9.3:1 against 16.3-18.4. By family 6.4 (A) to 13.5 (C): the target depends on the ground. |
| G08 Schemes: black and white, six saturated accents, no tints | **weaker on counts, stronger on structure** | Shape colors 9, not 12, so "more colors" is not the point. The structure is: tinted neutrals, one accent with tints, ramps. 135 decks are one-accent decks. |
| G09 Flat hierarchy on layout samples | **weaker** | Dataset ratio 2.08, not 2.5. Holds only for layout samples and technical examples (1.35-1.45, 3 steps). |
| G10 Under-filled slides | **wrong for gallery examples, weaker for the rest** | The dataset is emptier (0.61) than round 1 said; gallery examples (0.645) match it and carry more words. Only layout samples (0.68, 3 blocks sized 28 pt) and the starter (0.93) still look bare, and for a different reason: few large blocks instead of one structure. |
| G11 One card style | **stronger** | Surfaces differ by family: none (A), opposite-tone tiles (B), a step off the ground (C, D), cream square tiles (E), per-item fills (F), tints of one hue (G), tile boards (H). |
| G12 One face everywhere; no serif/sans pairing | **stronger (seen); not measurable** | Font-name metrics are unreliable, but the notes show 30 serif or slab display decks, 13 mono voices, about 40 two-sans pairings, and light titles in 59. |
| G13 Crowded edges, late start | **stronger** | Bottom 94 against 22.5, top 35.6 against 24.4, title y 31 against 60. The left margin flips: OPF's 43.7 is now smaller than the dataset's 59. |
| G14 Charts with full furniture, no single answer | **stronger** | Chart is the most frequent kind (326 slides); the three treatments in section 3 recur across all families. |
| G15 Pictures square-cut and untreated | **half wrong** | Square cuts are the norm (383 slides against 171 rounded and 143 circles). What remains: one treatment for all pictures of a deck, bleed, thin margins, rings on portraits. |
| G16 Display type capped | **weaker for titles, same for covers and lone numbers** | OPF's 40.5 pt title is above the dataset's p90. Covers at 60-110 pt and numerals to p90 84 pt (and a third of the slide in several decks) are still beyond OPF's 56 pt. |
| G17 Tables heavy, do not fill their space | **same** | Hairline tables with tall rows recur; new: the raised, tinted subject column (14 decks), marks in cells, a detached total row. |
| G18 Letterspaced all-caps labels | **same, low weight** | Median caps tracking 0 against +0.08. But a dozen decks do track small caps labels (E047, E049, E115, E129, E193), so it is a theme choice, not an error. |

### New gaps from 200 decks

| New | Gap | Evidence |
| --- | --- | --- |
| N1 | **Three themes for ten families.** 91 decks belong to families with no OPF counterpart (B, D, E, H, J); a theme record can set only a ground slot, a scheme and a font pair. | section 1 |
| N2 | **Icon style is fixed.** No large solid chip, no chipless picture-size glyph, no per-item chip color, no outline ring. | 39 + 22 notes; widest-reach format gap (167 decks) |
| N3 | **One metric style.** No label-above tile, no start alignment, no per-tile fill or span, no change pill by default; no ring, pictogram row or dot grid. | 33, 43 and 29 notes; metrics is the third most frequent kind |
| N4 | **Tone is not tied to slide role.** No default says "cover and sections dark or accent, data light"; covers G02 in a way a theme can hold. | principle 4, measured by kind |
| N5 | **No side-title or panel-title layouts for content.** The heading column beside a figure, the title in a side panel, a tile or a foot band. | principle 6; list, cards, metrics, diagram treatments |
| N6 | **Arrangements have no quiet state.** Chevrons, funnels, bubbles, cycles and matrices fill every node with the primary; the dataset mutes all but one and puts notes outside the shape. | diagram and process treatments; 64 chevron, 63 stairs, 52 matrix slides |
| N7 | **Timeline and gantt looks.** Stems, alternating sides, end caps, edge-to-edge axis; gantt labels inside bars. | 40 and 27 notes; 135 timeline slides |
| N8 | **The takeaway has no surface.** Full-height side panel, foot band, tall accent card beside a chart. | 30 notes |
| N9 | **No title mark as a theme choice.** A short rule under the title or a short bar at the slide edge; the engine has one fixed 80 x 5 px rule on some layouts. | 24 notes |
| N10 | **Section openers are title-only.** No picture half, emblem, numeral, or color that changes per section. | 86 section slides; E169, E137, E011, E183 |
| N11 | **No ramp across siblings.** Cards, bars, rings and steps in stepped tints of one hue. | 21 notes; family G |
| N12 | **Quote styling.** Hanging accent marks, one emphasized phrase, speech-bubble cards. | 17 notes; 83 quote slides |
| N13 | **Logos have no stage.** Equal white tiles on any ground. | 20 pattern rows; 41 logo slides |
| N14 | **Body faces of the dataset are missing from the packs** (Inter, DM Sans, Lato). | section 4 |

### Ranked: what would lift OPF's defaults most

The ranking weighs how many decks and slides a gap touches and how much of each slide it changes (**inferred**, from the measures and counts above). Kinds: D defaults or records, E engine, F format, C content.

| Rank | Gap | Kind | Why here |
| ---: | --- | --- | --- |
| 1 | G02 + N4 Tone rhythm tied to slide role | D (E to automate) | Largest measured effect that needs no new asset: every deck, every thumbnail strip. |
| 2 | N1 + G03 + G06 A theme set that covers the families, a new default theme and a showcase per family | D | 91 decks have no counterpart; what a newcomer sees first is none of the ten looks. |
| 3 | G01 Pictures: photographs, bleeds, bands | C + D | Still the largest single numeric difference; two families cannot exist without it. |
| 4 | G04 + N5 Composition variety and side-title layouts | D + E | Title position SD 134/73 against 23/0. |
| 5 | G05 + G13 No furniture, clean edges, wider margins | D + E | 100% against 7%; frees the bottom 70 pt of every slide. |
| 6 | G08 + G07 Schemes rebuilt as tinted neutrals, one accent with tints, soft text | D | Applies to every slide of every theme; cheap. |
| 7 | N2 Icon chip styles | F + D | 167 decks; changes every list, card and feature slide. |
| 8 | N3 Metric styles: tiles, rings, pictograms | F + D | Third most frequent kind; the mark of families D and H. |
| 9 | G14 + N8 Charts that say one thing, with a takeaway surface | D + E + F | Most frequent kind. |
| 10 | G12 + N14 Font pairings and weights | D | 12 pairings from bundled faces; visible on every slide. |
| 11 | G11 + N11 Card surfaces by theme, ramps | F + D | Separates the families from each other. |
| 12 | N6 Quiet arrangements with one accent | E + D | 199 diagram and 102 process slides. |
| 13 | N7 Timeline and gantt looks | E + F | 135 slides; 40 decks use the stem form. |
| 14 | N10 + G16 Openers: section designs, display sizes for covers and lone numbers | E + D | Few slides per deck, but they set the first impression. |
| 15 | G17 Tables: hairlines, tall rows, raised column | E + F + D | 80 slides. |
| 16 | N9 Title mark as a theme choice | E + D | Small ink, on every slide of 24 decks. |
| 17 | N12, N13 Quote and logo styling | D + F | 83 and 41 slides. |
| 18 | G09 Type scale on layout samples | E + D | Only the samples and technical decks. |
| 19 | G15 Picture treatment per deck | D | Now about consistency, not rounding. |
| 20 | G18 Caps tracking as a choice | E | Low weight. |
| 21 | G10 Under-filled slides | D | Mostly dissolved; folded into ranks 2 and 4. |

## Things that must not be taken

Unchanged from the first edition, and wider now that there are 200 decks:

- No deck's palette as a set, and no pairing of ground and accent that identifies one deck. OPF's schemes get their own hues, chosen to meet the measured structure (tinted neutrals, one accent with tints, a ramp).
- No signature decoration: fans of lines, corner sets of circles and dots, ribbons, orbit lines, stickers, blobs, mascots, doodles, stepped panels over photos, scalloped picture edges, nested outline figures.
- No picture, portrait, illustration, screenshot, icon, logo, brand mark or wording from any deck; no invented company names from the decks; nothing extracted for reuse.
- No slide copied as a layout record. A record may generalize a structure seen in many decks (a half split, a heading column beside a figure, a tile board, stems on a timeline, a raised table column); it must not reproduce one deck's composition with its proportions and decoration.
- The dataset's own failures are not part of the standard: 4.8% of characters under the WCAG contrast floor, text over busy photos without a plate, body text under 12 pt on a few dense slides.
