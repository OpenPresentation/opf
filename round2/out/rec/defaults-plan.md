# Defaults upgrade plan, second edition (200 decks, OPF 0.37.1)

Scope: what OPF ships and shows as defaults: themes, color schemes, font schemes, layout records and their samples, the
starter deck, the gallery examples, the docs' example decks, and how pptx.gallery presents them. This edition replaces
`round1/out/report2/plan.md`. It keeps round 1's shape (decisions, then three phases) and changes the content where 200
decks say something different from 17.

Marks: **measured** = a number from `out2/metrics/comparison.md`, `spread.md`, `out2/agg/final.md`, `out2/fonts/fonts.md`
or a count in `out2/patterns/standard.md` (all made with `round1/tools/metrics.py` or the round 2 scripts);
**seen** = judged from pictures (by the second reviewer in `out2/patterns/verify.md`, or by me where I say so);
**inferred** = my reading. Sizes are points on a slide 540 pt high. Dataset cells are the median over 200 decks with
p10-p90 in brackets. Slides are named by id only. Effort: S (days), M (one to two weeks), L (several weeks).

What I looked at myself (**seen**): contact sheets E036, E123, E126; OPF's gallery deck picture
`round1/out/report2/gaps/G02-opf-deck.png`; the round 1 proof `round1/proof/compare/overview-A.png`. Everything else
rests on the files named above.

Nothing from the dataset enters OPF: no palette, picture, wording, decoration, or composition with its proportions.
Only numeric ranges and structures seen in many decks.

---

## 1. What 200 decks changed

| Round 1 plan said | Second edition | Why (mark) |
| --- | --- | --- |
| Four themes | Nine themes for ten families, in two waves; tile boards are a style inside themes, not a theme | Ten families; 91 decks sit in families with no OPF counterpart (**measured** counts, **seen** assignment, 94% confirmed on 96 sheets) |
| Pictures on at least 40% of slides, mean area at least 20% | Pictures on at least 40% of slides, mean area at least 15%, at least 2 full-bleed per deck | Dataset is 53% of slides (33-78), mean area 0.20 (0.08-0.42), 2 full-bleed (**measured**); round 1's 17 decks were the picture-heavy end |
| About 80 photographs | About 60 photographs plus theme artwork | Median picture area fell from 22% to 6% (**measured**): many pictures are small |
| Body 16-18 pt and title/body at least 2.3; add a "talk" density | Body 16-18 pt, title/body 1.9-2.6; no second density | Dataset ratio is 2.08 (1.67-2.78), body 17 (14-19) (**measured**). OPF gallery decks already measure 16 pt and 2.53. Only layout samples (28 pt, 1.45, 3 steps), technical examples (30 pt) and the starter (56 pt) are off |
| Empty area 40-60%, 14-27 objects | Empty area 45-75%, 8-20 objects, 15-36 words | Dataset: 61% empty, 14 objects, 24.5 words (**measured**). OPF gallery decks carry too many words (36), not too few |
| Rounded pictures | One picture cut per deck; a plain rectangle is fine | Rectangles 383 slides, rounded 171, circles 143 (**measured**) |
| Furniture off | Furniture off, but one small mark is allowed and is a theme choice | Page number recurs on 7% and a fixed eyebrow on 8% (**measured**); a corner logo, edge bar, title rule or small page number is the norm (**seen**, verify principle 2) |
| 12 fill colors, 6 raster colors as targets | 6-10 shape colors; the structure matters, not the count | Shape colors 9 (6-13) (**measured**) |
| Title/display cap is a general gap | Only covers, statements and lone numbers | OPF's 40.5 pt title is above the dataset's p90 (40.2); covers 60-110 pt and numerals to p90 84 pt are beyond OPF's 56 pt (**measured**, **seen**) |
| Left margin 37.5 pt is the anchor | Left margin 48-100 pt; OPF's 43.7 is now on the small side | Dataset left 59 (37.5-124) (**measured**) |
| Phase 3 is "referenced only" | Phase 3 is theme work that waits for named format needs | Recreation says defaults cannot rely on drawing: as recreated, 3% exact, 23% close-minor, 47% close-visible, 27% close only by drawing (**inferred** estimate in `final.md` from 99 **measured** recreations). A default look must come from records, not overlays |

Family counts after the second reviewer's ten corrections (`families-corrections.json`, **seen**; only 96 of 200 decks
were checked): A 40, B 39, C 19, D 17, E 18, F 32, G 12, H 9, I 7 (six independent decks: two are one deck in two
colorways), J 7. The reviewer's sharpened principles are applied below: tone follows role for covers, dividers,
statements and quotes (not "data slides are light"); one accent per slide (a second accent only with its own job);
capitals are a theme voice and never tracked wide; a plate under a title on a photo is the safer default, not the only
way; small legends still exist.

## 2. The targets (one table that every step refers to)

All **measured**. "Gate" is the range a showcase deck or the starter must meet; it is **inferred** from the dataset's
p10-p90, narrowed where OPF should not copy a dataset weakness (contrast floor).

| Id | Measure | Dataset median (p10-p90) | OPF 0.37.1 gallery / layout samples / starter | Gate |
| --- | --- | --- | --- | --- |
| T1 | Background luminance SD | 0.35 (0.09-0.44) | 0.001 / n/a / n/a | at least 0.25; one-tone themes (dark, pastel) are exempt and use T3 |
| T2 | Dark/light switches per deck | 4 (0-8) | 0 | at least 3; two-ground theme at least 5 |
| T3 | Background colors per deck | 3 (2-5) | 1 | 3 to 5 |
| T4 | Body contrast | 9.3:1 (4-14.9) | 16.3 / 18.4 / 17.5 | 7-13 on light grounds, 11-15 on dark; 0% of text under WCAG AA (dataset has 4.8% under; not copied) |
| T5 | Slides with a picture; mean picture area; full-bleed per deck | 0.53 (0.33-0.78); 0.20 (0.08-0.42); 2 (1-6) | 0.17; 0.003; 0 | at least 0.40; at least 0.15; at least 2 |
| T6 | Page-number recurrence; fixed eyebrow recurrence | 0.07 (0-0.12); 0.08 (0-0.17) | 1.0; 0.83 | at most 0.12; at most 0.17 (a theme that chooses a small page number as its one mark is exempt on the first) |
| T7 | Margins: bottom; top; left; title y | 94 (55-132); 35.6 (33-82); 59 (37.5-124); 31 (25-110) | 22.5; 24.4; 43.7; 60 | bottom at least 55; top 33-60; left 48-100; content title y at most 50 |
| T8 | Title x SD; title y SD; same title box share | 134 (67-200); 73 (37-114); 0.26 (0.11-0.75) | 23; 0; 0.5 (technical 1.0) | at least 67; at least 37; at most 0.5 |
| T9 | Body; title; title/body; size steps; caps tracking | 17 (14-19); 37.5 (30-40.2); 2.08 (1.67-2.78); 11 (8-13); 0 em (-0.03-0.03) | 16; 40.5; 2.53; 10; +0.08 (samples: 28; 40.5; 1.45; 3) | 15-19; 34-41; 1.9-2.6; at least 8; at most 0.03 unless the theme chooses tracked labels |
| T10 | Words per slide; text blocks; empty area (boxes) | 24.5 (15-36.5); 7.75 (3.5-10.5); 0.61 (0.42-0.77) | 36; 11.5; 0.645 (starter 2; 1; 0.93) | 15-36; 4-10; 0.45-0.75 |
| T11 | Shape colors; text colors; text colors per slide | 9 (6-13); 4 (3-6); 2 (1-2) | 6; 5; 3 | 6-10; 3-5; at most 2 (median) |
| T12 | Corner radius | 4.7 pt (2.2-17.6) | 6 | one radius per deck; the value is the theme's |
| T13 | Display sizes: cover title; lone numeral | 60-110 pt (**seen**); big numeral p90 84 pt (**measured**) | 56 pt cap; 54-57 | cover title at least 60 pt when it is four words or fewer; a lone numeral at least 84 pt |

Per-family medians (for the theme that serves the family) are in `standard.md` section 1; the showcase gate of a theme
uses its family's p25-p75 for dark share, body contrast and picture share where that differs from the table above
(for example dark share 0.81-0.97 for the dark theme, 0-0.17 for the light one).

---

## Phase 0: decisions for the owner

Each decision: options with a short label, the reason on the line under it, the recommendation first. Status says what
200 decks did to round 1's decision.

### P0.1 Photographs in the default catalog and examples (round 1's 0.1 and 0.1b; **keep, smaller**)

- **A. A curated set of about 60 photographs, public domain or CC0 only, in its own package** (recommended)
  Pictures are still the largest numeric difference (T5: 0.53 against 0.17 of slides, 0.20 against 0.003 of the area); two families (I, D) cannot exist without them. Each file gets a manifest record like a bundled font (source, author, license, date checked) and a check that fails on a missing record. A separate package keeps the gallery inside its size gate.
- **B. Generated artwork only, one family of artwork per theme**
  No license work; reaches the area and rhythm targets; the neutral, picture-carried theme and the documentary look are then not reachable.
- **C. Both: artwork in the gallery package now, photographs when the set is ready**
  Lets Phase 1 start at once; costs a second pass over the showcase decks.

### P0.2 The engine default theme (round 1's 0.2; **keep, now specified**)

- **A. A light theme with one accent and a two-ground rhythm becomes the default** (recommended)
  Families A and B together are 79 of 200 decks, the largest block; tone by role (T1-T3) is the largest measured gap that needs no new asset. Navy on one tone is the look of none of the ten families.
- **B. Keep `minimal` on navy and add the new themes beside it**
  No change for existing callers; every new user and every model still starts from a look outside the standard.
- **C. An editorial serif theme as the default**
  The most distinctive look in the round 1 proof; serves 18 decks, and a serif default is a stronger taste statement than a default should make.

### P0.3 How many themes, and what happens to the three there are (round 1's 0.3; **change**)

- **A. Nine themes in two waves, and `minimal`, `classic` and `bold` are replaced by their successors** (recommended)
  Wave 1 (six themes) can be built from records today; wave 2 (three) waits for format items. Three themes against ten families leaves 91 decks' looks with no counterpart. Pre-1.0, so the old ids are removed outright when the successor lands (PPTX archive locks refreshed in the same PR).
- **B. Nine themes, and the three old ones stay**
  Twelve themes, three of them below the standard, on the same gallery page.
- **C. Four themes, as round 1 planned**
  Less work; covers families A, B, C and E only (116 decks).

### P0.4 Type scale of the designed defaults (round 1's 0.4; **change**)

- **A. Body 16-18 pt, title 36-40 pt, ratio 1.9-2.6; no second "talk" density; fix the layout samples and the starter instead** (recommended)
  The dataset body is 17 pt and OPF gallery decks already measure 16 pt and 2.53 (T9). The gap is only where few blocks grow to 28-56 pt: layout samples, technical examples, starter. `docs/slide-design-principles.md` (24-28 pt body today) is updated to match.
- **B. Round 1's version: 16-18 pt plus a larger "talk" density as a theme option**
  Serves rooms; adds a format key and a second set of gates for a need the dataset does not show.

### P0.5 Furniture (round 1's 0.5; **keep, refined**)

- **A. Off by default; each theme may name one small mark (title rule, edge bar, corner logo or small page number)** (recommended)
  100% against 7% page-number recurrence and 83% against 8% fixed eyebrow (T6); the pictures show one small recurring mark as the norm and no footer band.
- **B. Off, with no mark at all**
  Simplest; loses the device that 24 notes (title rule or edge bar) and 23 notes (corner logo) describe.
- **C. Keep today's footer, page number, section label and logo tile**
  No change; fails T6 and T7 on every slide.

### P0.6 Soft text and tinted neutrals in every default scheme (**new**)

- **A. No default scheme has `#000000` or `#FFFFFF`; body contrast 7-13:1 on light and 11-15:1 on dark; never under WCAG AA** (recommended)
  All 14 schemes have pure black and white and measure 16.3-18.4:1 against the dataset's 9.3 (T4). OPF keeps its better floor (0% under AA; the dataset has 4.8%).
- **B. Soften only the new themes' schemes; leave the 14 as they are**
  Smaller change; the old schemes stay on the gallery's color page below the standard.

### P0.7 Fonts to add to the bundled pack (**new**)

- **A. First the medium and semibold cuts of faces OPF already bundles, then Inter, DM Sans and Lato** (recommended)
  OPF's packs are mostly 400 and 700; the dataset uses 500 and 600 widely (Source Sans semibold in 18 decks, Montserrat 500/600 in 7 and 8, Inter 500/600 in 7 and 6) (**measured**, `fonts.md`). Inter, DM Sans and Lato are 51 decks' faces; Inter, DM Sans OFL-1.1 from primary sources, Lato OFL-1.1 from a secondary listing, to confirm with the license file when bundling (`licenses-web.md`).
- **B. Weights only**
  Enough for the nine themes; decks that name Inter, DM Sans or Lato keep drawing with a look-alike.
- **C. Everything open in the top 20 (adds Space Grotesk, Space Mono, Roboto Slab, Manrope, Sora, Epilogue, Geist, Schibsted Grotesk, Jost)**
  Widest coverage; pack size and tracker work for faces used by 3-6 decks each. Satoshi and Cabinet Grotesk are not under one of OPF's four licenses and are never bundled.

### P0.8 Where the showcase lives and what is first (round 1's 0.6; **keep, now one deck per theme**)

- **A. `examples/showcase/<theme>/`, one deck per theme, listed first everywhere; the 100 generated decks stay as the coverage corpus after it** (recommended)
  One generated skeleton against ten families and 12 slide kinds with two or three treatments each (**seen**).
- **B. Replace the generated corpus with the showcase**
  Cleaner; loses the coverage the corpus gives the tests.

### P0.9 Which program carries this (round 1's 0.7; **keep**)

- **A. A new program "Design defaults" (branches `codex/dd-<nn>-<slug>`, PR titles `DD-<nn>: `); engine items filed as layout-harvest items, format items in the format list the second engineer is writing** (recommended)
  Layout harvest is measured against one tool's output on generated content and has no item for themes, schemes, pairings, pictures or rhythm.
- **B. Fold it into layout harvest**
  One program fewer; mixes records and content with composition-engine work.

### P0.10 A default look must come from records (**new**)

- **A. Showcase decks, the starter and layout samples use catalog records and composition only: no overlay-drawn structure, and every slide exports as native PowerPoint objects** (recommended)
  The recreation estimate is 27% "close only by drawing" (**inferred** from 99 **measured**). A showcase that draws its look with overlays shows a standard no author or model can reach by naming a theme.
- **B. Allow overlays in the showcase where a format item is missing**
  Better pictures sooner; the gap between showcase and what `theme: x` gives returns.

---

## Phase 1: records and content, no format change

Order: DD-01, DD-02, DD-03 in parallel; then DD-04 and DD-05; then DD-06 to DD-09; DD-10 (pictures) runs from the
start; DD-11 to DD-14 follow; DD-15 to DD-17 run throughout.

### DD-01 Color schemes as tinted neutrals, one accent, tints and a ramp

- **Changes**: six new color-scheme records, one per wave 1 theme (`studio`, `duet`, `night`, `gazette`, `plain`, `tonal`; hues in the theme set below), and the 14 existing ones reworked or retired per P0.6: `light1` an off-white, `light2` a tint, `dark1` a soft near-black, `dark2` a deep ground, `accent1` the one accent, accents 2 to 6 a ramp or a quiet chart set. Retire the duplicate `black-and-white` / `slate-gray` pair into `plain`.
- **Principle and family**: 5 (restraint in color); all families; structure from A, B, C, E, G, I.
- **Target**: T4 (9.3 against 16.3-18.4), T11 (9 against 6).
- **Evidence**: E074 s-19, E115 s-06, E015 s-02 (confirmed by the second reviewer).
- **Already on main, cited**: LH-87 (accent contrast rules per scheme), LH-94 and LH-161 (11 L* between neighboring series), LH-36 (palette discipline check), LH-55 (dark chart palette).
- **Depends on**: P0.6. Engine need: the chart color adjustment darkens pale authored series colors to 3:1 (9 of 99 recreated slides, round 1's E1); tonal and pastel schemes need scheme tints to pass unchanged where the mark is labeled or outlined.
- **Effort**: M.
- **Done when**: no default scheme has `#000000` or `#FFFFFF`; body contrast on `light1` and `dark2` inside T4; `check:` palette discipline passes; no scheme's ground and accent pair is within CIE76 15 of a dataset deck's pair (list kept in the study folder, not in the repository).

### DD-02 Font pairings

- **Changes**: twelve new Latin font-scheme records, heading / body, all from bundled faces: `playfair-source` (Playfair Display / Source Sans 3), `lora-figtree`, `garamond-figtree` (EB Garamond / Figtree), `bitter-roboto`, `caslon-work` (Libre Caslon Text / Work Sans), `montserrat-source`, `bebas-source`, `anton-work`, `redhat` (Red Hat Display / Red Hat Text), `raleway-source`, `poppins-opensans`, `roboto-mono-roboto`; plus `figtree` and `source-sans` as one-family schemes. Fix the `pt-serif` record's `type` tag (it says `sans-serif`).
- **Principle and family**: 3 (weight and face do the contrast); E (serif over sans, 29-30 decks), C/D/I (mono voice, 13 decks), F (condensed display), A/B (one family, about 100 decks).
- **Target**: of 200 decks, 27 have a pair with an exact OPF Latin scheme today (**measured**); no scheme pairs a serif heading with a sans body. After: every wave 1 theme draws with no substitution in a bare install.
- **Evidence**: pair counts in `fonts.md` section 4 (Playfair Display with Roboto or Source Sans in 7 decks, Montserrat with Source Sans in 5, Bebas Neue with Source Sans in 4).
- **Depends on**: DD-03 for 500/600 cuts. Format need: a heading weight on a font scheme or theme (round 1's F5); until then a scheme can only get the weights the engine picks.
- **Effort**: S.
- **Done when**: each scheme renders with its own faces from the vendored pack; `pnpm check:font-hotlinks` passes; each face's license record exists.

### DD-03 Weights and three families for the pack

- **Changes**: add 500 and 600 cuts to Figtree, Source Sans 3, Montserrat, Work Sans and Raleway; 300 to Raleway and Source Sans 3; 900 to Playfair Display, Source Sans 3 and Red Hat Display. Then bundle Inter, DM Sans and Lato (400, 500, 600, 700). Record each license file; handle Reserved Font Names as the packs already do for Playfair Display, Raleway and Source Sans 3 (Inter and Lato have one).
- **Principle and family**: 3; all families. 59 notes describe light or thin titles (**seen**).
- **Target**: weights used in the dataset and absent from OPF's drawn text: 500 and 600 in DM Sans, Inter, Montserrat, Raleway, Source Sans, Epilogue, Manrope, Sora (**measured**).
- **Depends on**: P0.7. Format/engine need: text weight beyond regular and bold (F5). Not checked: whether the 0.37.1 engines can draw a 500 or 600 cut when the file exists.
- **Effort**: M (font tracker and gallery tracker regenerate in the same PR).
- **Done when**: the font tracker lists the cuts as drawn in preview and PowerPoint; a PowerPoint pass shows the same weight as the preview.

### DD-04 The new default theme, `studio`

- **Changes**: a new theme record `studio` (theme set, 1) with its scheme (DD-01) and font scheme; `design` defaults set in the theme record (`titleAlignment`, `titlePosition`, `contentBox`, `listStyle`, `imageFit`; the theme schema already has `design`); it replaces `classic` and becomes `spec/reference/engine-defaults.json`.
- **Principle and family**: 2, 4, 5; families A and B.
- **Target**: T1-T4, T6, T9 on its showcase deck.
- **Evidence**: E010, E111, E117 (A); E126 s-02, E074 s-03 (B).
- **Depends on**: P0.2, P0.3, DD-01, DD-02, DD-05.
- **Effort**: M.
- **Done when**: a ten-slide deck that names only `theme: studio` meets T1-T4, T6 and T9 with no per-slide `design`; reviewed on a sheet; PowerPoint pass.

### DD-05 Tone follows role, by default

- **Changes**: layout records `cover` and `closing` get a dark variant, `quote` a tint, as `section` (accent) and `statement` (surface) already have; the gallery generator and every example use these layouts for their roles instead of content layouts with less text.
- **Principle and family**: 4 and 10; every family except the one-tone ones. Covers are dark or accent on 67% of decks, sections 74%, statements 61% (**measured**).
- **Target**: T1 (0.35 against 0.001), T2 (4 against 0), T3 (3 against 1).
- **Evidence**: E126 s-02, E107 s-05, E169 s-04, E042 s-01.
- **Already on main, cited**: LH-01 (section on accent, statement and quote on `light2`, closing dark), LH-96 (PowerPoint's own layouts carry the variants), LH-97 (variant picker), LH-103. The measured gallery decks still show 1 background color: the records exist and the examples do not reach them.
- **Depends on**: none. Format need for later: a theme-level map from slide role to variant, so each theme sets its own rhythm (today the variant sits on the layout record, the same for all themes).
- **Effort**: S.
- **Done when**: the regenerated gallery corpus measures a median of at least 3 background colors and 3 switches; `opf/` info finding for four identical layouts in a row (LH-19) is silent on the showcase.

### DD-06 Furniture off; one mark per theme

- **Changes**: generator defaults, starter and examples drop footer, page number, section label, logo tile and watermark; one technical example keeps them as the furniture example. Each theme names its mark (theme set).
- **Principle and family**: 2; all.
- **Target**: T6 (1.0 and 0.83 against 0.07 and 0.08).
- **Evidence**: E139 s-05, E071 s-04, E103 s-04.
- **Already on main, cited**: LH-38 (header and footer distance).
- **Depends on**: P0.5; DD-20 for the freed bottom band. A title rule or edge bar as a theme choice needs a format item (F6; N9 in `standard.md`).
- **Effort**: S.
- **Done when**: T6 holds on the gallery corpus and the showcase.

### DD-07 Wave 1 themes: `duet`, `night`, `gazette`, `plain`, `tonal`

- **Changes**: five theme records with schemes and pairings (theme set, 2 to 6); `night` replaces `minimal`.
- **Principle and family**: 4, 5, 8; B, C, E, I, G (95 decks after corrections).
- **Target**: each theme's showcase inside its family's p25-p75 for dark share and body contrast (`standard.md` section 1) and inside T1-T12.
- **Evidence**: B: E009, E074, E126; C: E041, E081, E158; E: E091, E115, E123; I: E103 s-04, E110 s-06, E190; G: E015 s-02, E102 s-08, E137.
- **Depends on**: DD-01, DD-02, DD-04; `plain` needs DD-10.
- **Effort**: M each.
- **Done when**: showcase deck per theme passes the metric check; no two themes share a ground or accent hue within 30 degrees; review sheet; PowerPoint pass.

### DD-08 The starter deck

- **Changes**: `opf create` writes seven slides on `studio`: cover with a picture half, agenda, text beside a picture, numbers, chart with a takeaway, statement, closing; placeholder words say what goes where. The MCP `open_editor` starter and `docs/first-deck/` follow it.
- **Principle and family**: 1, 4, 10.
- **Target**: starter today: 1 slide, 2 words, 93% empty, title and body both 56 pt (**measured**). After: T1-T4, T9, T10 as far as seven slides allow; pictures on at least 3 slides.
- **Depends on**: DD-04, DD-10.
- **Effort**: S.
- **Done when**: the metric check passes on the starter; its first slide is not a lone title on a flat ground.

### DD-09 Second treatments as layout records (the ones records can say today)

- **Changes**: new records, each a structure seen in many decks and none a copy of a slide: `list-beside` (heading and one line middle-anchored in a start column under two fifths, list or ruled rows on the rest), `metrics-beside` (the same column beside a number row), `cover-split` (picture half, solid half, title middle-anchored), `section-picture` (a divider with a picture half), `agenda-beside` (list on a plain half, picture or panel on the other), `numbers` (three or four bare numerals under one rule). Samples for each.
- **Principle and family**: 6 and 10; all.
- **Target**: T8 (title x SD 134 against 23, y SD 73 against 0; same title box 0.26 against 0.5-1.0).
- **Evidence**: E099 s-04, E036 s-08, E130 s-08 (panel at the end edge), E042 s-01, E169 s-04, E028 s-02, E103 s-04, E123 s-05.
- **Already on main, cited**: `titlePosition` on `cycle`, `matrix`, `vertical-process`; LH-130 (cover and section display title, anchored low), LH-134 (numerals beside ruled rows, agenda), LH-136 (one-word pillars without a card), LH-80 and LH-116 (picture side track), LH-155 (closing).
- **Depends on**: none for the six. Format needs for the rest of the treatments: a surface on a region or heading column (F1; G02 in `final.md`, 115 decks), heading placement (L3; G42, 112 decks).
- **Effort**: M.
- **Done when**: each record has a preview, passes the composition goldens and the layout-harvest matrix (1 to 6 blocks, short and long); each is used by at least two showcase decks.

### DD-10 Picture set and its manifest

- **Changes**: per P0.1: about 60 photographs in subject groups (places, work, nature, objects, people at a distance), each with landscape, portrait and square focus points; per-theme artwork families from in-repository scripts; `photos.manifest.json` with source, author, license, date; `check:picture-licenses`.
- **Principle and family**: 7; I and D first.
- **Target**: T5.
- **Depends on**: P0.1.
- **Effort**: L.
- **Done when**: the check fails on a missing or disallowed license; package size inside the budget set with P0.1.

### DD-11 A showcase deck per theme

- **Changes**: `examples/showcase/<theme>/`, 12 to 14 slides at 16:9, each with an invented organization and subject, using at least 8 layout records and the 12 frequent kinds between them (chart, list, metrics, picture-text, cards, title, diagram, timeline, closing, statement, process, agenda). Records and composition only (P0.10).
- **Principle and family**: all ten; one deck per family's theme.
- **Target**: T1-T13 with the family's ranges.
- **Depends on**: DD-04 to DD-10.
- **Effort**: L (S to M per deck).
- **Done when**: metric check passes; `opf validate` with no warnings; PPTX export all native; a review sheet per deck with the column "resembles a dataset slide?" answered no on every row; PowerPoint pass; the owner signs off the first deck's sheet.

### DD-12 Layout samples with real content

- **Changes**: the preview builder (`packages/gallery/scripts/`) fills each of the 38 layouts (and DD-09's six) with showcase-quality content on `studio`: groups, icons, metrics, pictures in picture layouts; a second sample per layout on a dark variant.
- **Principle and family**: 1 and 3.
- **Target**: samples today: body 28 pt, title/body 1.45, 3 size steps, 0 pictures (**measured**). After: T9, T10; picture layouts show a picture.
- **Already on main, cited**: LH-48, LH-195 to LH-199 (short content grows and fills): they are why thin samples measure 28 pt; the fix here is content, not a smaller scale.
- **Depends on**: DD-04, DD-10.
- **Effort**: M.
- **Done when**: all previews inside T9 and T10; regenerated through the workflow.

### DD-13 Gallery corpus and slide-kind galleries

- **Changes**: the generator uses the new themes, role layouts (DD-05), pictures, fewer words (36 to at most 30 per slide) and varied layouts; new `examples/kinds/<kind>.opf.json`: for each of the 12 kinds, two or three treatments on one page set (the playbook in `standard.md` section 3, those that records can say).
- **Principle and family**: 1, 6, 9.
- **Target**: T1-T3, T5, T6, T8, T10 on the corpus medians.
- **Depends on**: DD-04 to DD-10.
- **Effort**: M.
- **Done when**: corpus medians inside the gates; trackers regenerated in the PR that changes the generator.

### DD-14 The design standard for authors and models

- **Changes**: `skills/opf-author/references/design-standard.md` (ten principles with their numbers, the playbook, tone by role, one accent per slide, picture use, word budget of 15 to 36 per slide); `docs/slide-design-principles.md` updated per P0.4; MCP `start_here` and the authoring prompt point to it, to the themes and to the showcase.
- **Principle and family**: all.
- **Target**: T10 (models write 36 words where the dataset has 24.5).
- **Depends on**: DD-04, DD-11.
- **Effort**: S to M.
- **Done when**: three decks written by a model from short briefs through the MCP prompt meet at least 9 of T1-T12.

### DD-15 The metric check in the repository

- **Changes**: `round1/tools/metrics.py` ported to Node as `pnpm check:defaults-metrics` over the composed slide model and the PNG raster; targets in `scripts/defaults-targets.json` (the table above, with per-theme family ranges).
- **Depends on**: DD-11.
- **Effort**: M.
- **Done when**: it reproduces the study's numbers on the same decks within 5%; it fails on a showcase deck or the starter outside a gate.

### DD-16 Review sheets and the PowerPoint pass

- **Changes**: for every DD pull request that changes a theme, scheme, sample or showcase slide: a sheet (render, principle, numbers, verdict) attached to the PR, and the exported `.pptx` opened with `pnpm native powerpoint` and compared with the preview. Evidence stays out of `main`.
- **Effort**: S per deck.

### DD-17 pptx.gallery, openpresentation.org and the README

- **Changes**: in the gallery section below.
- **Depends on**: the release that ships DD-04 to DD-13.
- **Effort**: M.

---

## Phase 2: engine defaults

Each is filed as a layout-harvest item (numbers left to that program). Round 1 ids in brackets.

### DD-20 Clean edges when there is no furniture

- **Changes**: with no header or footer, the bottom band is not reserved and the title sits at the top margin; default left and right margins widen.
- **Principle**: 2. **Target**: T7 (bottom 94 against 22.5, top 35.6 against 24.4, title y 31 against 60, left 59 against 43.7, right 106 against 44).
- **Evidence**: E103 s-04, E139 s-05. **Cited**: LH-38, LH-31. **Effort**: S.
- **Done when**: T7 on the showcase with no per-slide settings.

### DD-21 Eyebrow as a theme voice

- **Changes**: default eyebrow untracked and in sentence case or small bold; tracked capitals only when the theme says so; the eyebrow follows `titleAlignment` (E117 s-04 recreation: it follows content alignment); a short first text of a group is not turned into a tracked eyebrow against the author's run settings (E027 s-08, E078 s-09 recreations; round 1's G09).
- **Principle**: 3. **Target**: T9 caps tracking 0 (-0.03 to 0.03) against +0.08.
- **Cited**: LH-32, LH-50, LH-152 (on main), LH-189 (in progress). **Format need**: eyebrow style keys (F5). **Effort**: S.
- **Done when**: showcase caps tracking at most 0.03 on themes that do not choose tracked labels.

### DD-22 Charts that say one thing, by default

- **Changes**: no axis titles when the categories say it; fewer gridlines, in a scheme tint; `highlight` mutes the other marks to a tint of the scheme instead of a fixed gray; the contrast adjustment judges a series against the panel it sits on and leaves labeled pale tints alone; chart text takes the slide's readable text color on any ground (E179 s-09).
- **Principle**: 9; chart is the most frequent kind (326 slides). **Target**: the `chart` sample has no chart title, axis titles or per-bar labels by default; pale scheme tints are drawn as authored (9 of 99 recreated slides had colors darkened: E013 s-08, E016 s-17, E058 s-05, E106 s-04, E116 s-10, E139 s-08, E142 s-12, E164 s-17, E194 s-04).
- **Evidence**: E151 s-08, E022 s-03, E164 s-10, E094 s-06, E115 s-06.
- **Cited**: LH-105 (chart defaults), LH-95, LH-81, LH-108, LH-142 (on main). **Round 1**: E1; format needs F8, F9. **Effort**: M.

### DD-23 Tables: hairlines, tall rows, soft header

- **Changes**: default look: no vertical rules, hairline rows, a tinted header, rows that stretch when the table is the main block.
- **Principle**: 9. **Target**: the `table` sample covers at least 60% of the body height with 2 to 5 rows.
- **Evidence**: E155 s-11, E061 s-05 (hairline table with a tinted header). **Cited**: LH-44, LH-113, LH-117, LH-196. **Round 1**: F13; defect G48 (header `bold:false` ignored, E074 s-13). **Effort**: M.

### DD-24 Display sizes for covers, statements and lone numbers

- **Changes**: finish LH-188 and LH-101; cover titles of four words or fewer reach 60 pt and more; a lone numeral reaches 84 pt and more; a display word wider than its box is fitted, not broken inside the word (E027 s-01).
- **Principle**: 10. **Target**: T13.
- **Evidence**: E102 s-08, E124 s-04, E079 s-01. **Cited**: LH-130, LH-69, LH-112, LH-127 (on main); LH-188, LH-189, LH-101 (in progress). **Round 1**: E2, F3. **Effort**: M.

### DD-25 Quiet arrangements

- **Changes**: chevrons, pyramid, cycle, matrix, venn and hierarchy draw nodes in a pale tint or outline by default with the scheme's ramp for order; one emphasized node takes the accent.
- **Principle**: 5 and 9; 199 diagram and 102 process slides. **Target**: a sample of each arrangement has at most one accent-filled node.
- **Evidence**: E118 s-05, E044 s-06, E162 s-06, E074 s-12. **Cited**: LH-198. **Round 1**: L2; node styling is a format need (N06). **Effort**: M.

### DD-26 The contrast check sees panels

- **Changes**: text on a back-layer panel or card is judged against that surface.
- **Target**: no false `opf/text-contrast` on the showcase (recreations E026 s-18, E129 s-11, E184 s-17). **Round 1**: E6. **Cited**: LH-151. **Effort**: S.

### DD-27 Rhythm findings

- **Changes**: info findings for a deck with one background tone over eight or more slides, the same title box on more than half the content slides, and more than 40 words on a slide; the editor suggests the role layouts.
- **Principle**: 4, 6, 1. **Target**: fires on the 0.37.1 gallery corpus, silent on the showcase.
- **Cited**: LH-19 (four identical layouts in a row, on main). **Effort**: S.

---

## Phase 3: theme work that waits for a format item

The second engineer's format list has the final ids; here the need is named with round 1's id.

| Step | What it gives the defaults | Format or engine need (round 1 id) | Reach (`final.md`, decks of 200) | Family | Evidence | Effort | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DD-30 | **A theme style block**: card surface (fill, outline, radius, padding), icon chip style, marker style, title mark, eyebrow voice, picture cut, metric style, heading weight, set once in the theme record | F1, F4, F5, F6, F7 at theme level | surface 150, chip 167, markers 137, rules 117, metric 119 | all; separates the families from each other | E071 s-04, E043 s-03, E149 s-06, E036 s-08 | L | every wave 1 theme sets its surface, chip and mark in its record; samples of one layout differ by theme in more than color |
| DD-31 | **Icon styles**: large solid chip, chipless picture-size glyph, outline ring, one color per item | F4 | 167 | A, D, F, J | E043 s-03, E071 s-04 (bare glyphs), E073 s-03 | M | `pillars` and `list` samples show the theme's icon style; LH-165's cards follow it |
| DD-32 | **Metric treatments**: label above a start-aligned value on a tile, a change pill, a progress ring, a pictogram row | F7; ring (G31, 72 decks); pictogram chart (N02, 36) | 119 | H, D | E036 s-08, E099 s-04, E101 s-07, E116 s-08 | M | `metrics`, `scorecard`, `dashboard` offer two treatments each; LH-68, LH-137 cited |
| DD-33 | **Tile boards**: unequal spans, one dominant tile, the title inside a tile, the board to the slide edge | F11 (spans; G43, 120 decks), F1, F17 | 120 | H (9 decks), many of D, F | E036 s-08, E020 s-06, E166 s-14, E178 s-02 | M | a `board` layout record with spans; used by three showcase decks |
| DD-34 | **Takeaway surface**: a full-height tinted panel or tall card beside a chart; a foot band | F1 on a layout region (G02, 115) | 115 | all | E151 s-08, E022 s-03 (panel), E164 s-10, E037 s-06 | S | `chart-beside` and `table-beside` samples draw the aside as a panel from the theme |
| DD-35 | **Tint ramps across siblings** (cards, bars, steps in stepped tints, the key one saturated) | F1 plus an engine rule | 21 notes | G, B | E015 s-02, E113 s-07, E148 s-02 (dark to light) | M | `tonal` showcase uses ramps with no per-card color |
| DD-36 | **Timeline looks**: stems, alternating sides, edge-to-edge axis, end caps; gantt labels inside bars | L2 (G40, 84 decks; G36, 47) | 84 | all | E017 s-07, E139 s-05 | M | `timeline` offers the stem form; LH-16 and LH-41 cited |
| DD-37 | **Wave 2 themes**: `blocks` (color fields that change by section), `pastel` (tinted grounds of equal lightness, rounded surfaces), `glow` (near-black with a soft corner glow and bright tiles) | a theme-level role-to-ground map and ground rotation (opf#1287); tints as grounds; radial gradient at theme level (F15; G22, 24 decks); DD-30 | F 32, J 7, D 17 | F, J, D | F: E043, E141; J: E073 s-09, E116; D: E053 s-05, E133 s-13 | M each | showcase per theme inside its family ranges, from `theme: x` and role layouts alone |
| DD-38 | **Picture architecture**: a band or half that keeps a thin margin on chosen sides; a plate or band under a title on a photo as a `cover` option; one cut and one treatment (grayscale, duotone, ring) per theme | F10 (G18, 66 decks); theme picture treatment (opf#1288) | 66 | I, C, B | E126 s-02, E079 s-01, E110 s-06 | M | `cover`, `image-beside`, `hero` samples differ by theme cut; LH-158, LH-74, LH-84, LH-104 cited |
| DD-39 | **Quote and logo stages**: hanging accent marks and one emphasized phrase; logos on equal white tiles on any ground | F16 (G51, 60 decks) | 60; 41 logo slides | all | E126 (speech cards, **seen** on the sheet), E123 s-09 (three cards) | S | `quote` and `logos` samples; LH-78, LH-114 cited |

---

## The theme set

Nine themes for ten families; tile boards (H) are a board style that `night`, `blocks` and `tonal` use (DD-33). Hues
are OPF's own choice, given as a hue family and a lightness structure; the hex values are fixed in DD-01 and checked for
distance from every dataset deck's ground and accent pair. Font pairings use bundled faces only (all OFL-1.1 in
`packages/render/fonts`, Roboto and Roboto Mono from the peer pack).

| # | Theme | Family (decks) | Grounds and tone rhythm | Scheme structure | Fonts (heading / body) | Surface | Icons and pictures | Title mark | Buildable today |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `studio` (the default; replaces `classic`) | A + B (79) | Warm off-white content ground; cover and closing on a deep ink ground; section on the accent; statement and quote on a pale tint. 3 grounds, 3-5 switches, dark share 0.10-0.25 | Off-white and one pale accent tint; soft blue-black ink for text (9-11:1); a mid gray for secondary text; **one accent, a deep teal**, with two tints; accents 2-6 a quiet chart ramp of the accent plus one warm neutral | Figtree semibold / Figtree regular (one family, weight contrast) | None by default; pale tint tiles, square to 4 pt radius | Chipless line glyphs in the accent; half and third bands bled to the edge, plain rectangles | A short accent rule under the title | **Yes** from records (700 instead of 600 until DD-03; the rule needs F6) |
| 2 | `duet` | B (39) | Two grounds that alternate by role: off-white and a deep plum-black, plus a pale tint; fills invert with the ground. Dark share 0.25-0.41, 5-8 switches | The dark ground doubles as card fill on light slides; **one accent, a warm amber**, with one companion neutral; text off-white on dark, plum-black on light | Montserrat bold / Source Sans 3 | Tiles in the opposite tone to the slide; half-and-half splits | Rounded-square chips in the accent; half pictures in a thin margin, alternating sides | None; the tone change is the mark | **Yes** (opposite-tone tiles by default need DD-30; until then `contentBox` and variants) |
| 3 | `night` (replaces `minimal`) | C (19) | Warm charcoal on nearly every slide; one or two slides flip to a light stone ground as a break. Dark share 0.81-0.97, body contrast 11.9-15.3 | Charcoal, a panel one step lighter, off-white text, gray secondary text; **one accent, a citron yellow-green**, used as line, dot, glyph and numeral and seldom as a fill | Red Hat Display / Red Hat Text; variant with Roboto Mono for small text (the mono voice, 13 decks) | Cards one step off the ground, hairlines, thin outlines | Bare accent glyphs; grayscale or dim pictures as half bands in a thin dark margin | A short accent rule under the title | **Yes** (LH-54, LH-55, LH-57, LH-79 already give the dark surfaces; grayscale pictures need a picture treatment key) |
| 4 | `gazette` | E (18) | Paper cream content ground; a deep moss-green ground for cover, dividers and closing; a darker cream for statements. Dark share 0.02-0.32 | Cream and a second cream; warm brown-black text (8-10:1); **one muted accent, a brick red**; accents 2-6 muted earth steps for charts | Playfair Display / Source Sans 3; variant Lora / Figtree for a quieter text serif; numerals in the serif | Square-cornered cream cards with thin gaps; hairline-ruled rows instead of cards | Pale circle chips or large bare glyphs; warm documentary pictures as halves, thirds and narrow bands; circular portraits with a thin outline | A short rule under the title; small bold sans labels (tracked labels as the theme's choice) | **Yes** (the proof deck `overview-A` reached this look from records; hairline rows as a list style and serif numerals in metrics need DD-30) |
| 5 | `plain` | I (7) | White and one pale stone tint; a mid-tone stone field for dividers; black only on a full-bleed picture. The pictures bring the color | White, two grays, near-black text, one muted stone tint; **no accent** (accent1 is a dark neutral) | Work Sans regular and medium / Work Sans; titles never heavy | Hairline rules; outline shapes with one filled | Gray bare glyphs or none; plain rectangles: mosaics with thin gaps to the slide edges, half bands, rows of three to five | A hairline above a small slide number (its one mark) | **Yes**, once the picture set exists (DD-10); mosaics with uneven rows need spans (DD-33) |
| 6 | `tonal` | G (12) | One hue from a pale tint through the full color to a near-black shade; slides alternate pale, white and deep grounds of that hue. 4 grounds, dark share about 0.3 | Six accents are one ramp of the hue (as `deep-purple` is today); text in the darkest shade, not black (6.7-9:1, never under AA); **no second accent**. Shipped in three hues as scheme swaps: indigo, moss, clay | Poppins semibold / Open Sans | Tiles in three or four tints of the hue, square, thin gaps | Solid chips in shades of the hue; pictures tinted to the hue (needs a treatment key) or chosen to match | None | **Yes** for grounds, charts and tiles by variant; the ramp across sibling cards needs DD-35 |
| 7 | `blocks` (replaces `bold`) | F (32) | The ground changes with the section through flat fields: cream plus four saturated fields; each slide one ground and at most two accents. 4-5 grounds | Cream, near-black, **four accents as equals** (a red-orange, a cobalt, a leaf green, a sun yellow), one per section or item; white tiles on colored grounds | Archivo Narrow or Anton (capitals, untracked) / Work Sans | Flat full-height panels and bands; white tiles; square, no shadows | Large solid circles, one palette color per item; cutout or color-backed pictures | None | **Partly**: per-slide accent variants exist (LH-97); a ground that follows the section and per-item chip colors need DD-37 and DD-31 |
| 8 | `pastel` | J (7) | Tinted grounds of equal lightness that change by slide (a peach, a mint, a lilac, a butter); no dark slides. Background SD about 0.2, by hue | Text a warm dark plum-gray; three or four soft accents; white tiles on the tints | Poppins bold / Open Sans; variant Libre Caslon Text / Work Sans | Rounded tiles and cards (radius 8-16 pt), pastel icon circles | Chips in a different pastel per item; bright, soft pictures with rounded corners | None | **No**: tints as grounds, a theme radius and per-item chips need DD-30, DD-31, DD-37 |
| 9 | `glow` | D (17) | Near-black with a violet cast on most slides and a soft glow in one corner; one or two slides on a bright gradient | Tiles a step lighter than the ground; three bright accents stepped across siblings; one bright emphasis tile | Red Hat Display black / Red Hat Text; Roboto Mono for descriptions | Boards of dark tiles with narrow gutters and very large values | Solid chips per item; moody pictures as rounded tiles or bled bands | None | **No**: a glow needs a radial gradient at theme level (F15), boards need DD-33, Red Hat Display 900 needs DD-03 |

Coverage after wave 1: families A, B, C, E, I, G (135 decks). After wave 2: all ten. No theme carries a signature
decoration from the dataset (corner shapes, blobs, ribbons, orbit lines); a theme's only decoration is its mark, its
surface and its picture cut.

## Gallery and examples

**pptx.gallery**

- Home: a "Decks" row first, one card per theme showing four real rendered slides of its showcase (cover, a data slide, a picture slide, a statement), replacing drawn mock-ups. No support, parity or progress badges anywhere (owner rule).
- Theme page: the whole showcase deck as a strip, the theme's variants, its scheme as grounds, text, accent and tints (not six equal swatches), its pairing drawn in its own faces at title, body and numeral size, and its mark, surface and icon style.
- Layout page: each layout on the chosen theme with real content (DD-12), and its second and third treatment beside it where one exists (DD-09, Phase 3).
- A "Slide kinds" section: the 12 kinds, each with two or three treatments from `examples/kinds/` (DD-13), switchable by theme.
- Color and font pages: schemes shown on a slide (a title, body, a card, a chart), pairings with the families they suit.

**Docs and packages**

- `examples/showcase/` listed first by `opf catalog examples`, MCP `list_examples` and `docs/examples.md`; the generated corpus after it as coverage.
- openpresentation.org `/examples` leads with the showcase; the README shows a strip of six showcase slides (`docs/images/`).
- `docs/first-deck/` and the MCP starter use the DD-08 starter.

**Content and picture policy**

- Subjects: an invented organization and topic per deck, outside the dataset's topics, written for OPF. No wording, numbers or names from any dataset deck.
- Pictures: only public domain or CC0 photographs with a manifest record (source, author, license, date checked), photographs commissioned with a written assignment, or artwork generated by scripts in the repository. No stock source whose license forbids redistributing files as a collection; no picture, portrait, illustration, icon or logo from the dataset. People only at a distance or with a release.
- Logos in examples are invented marks drawn for OPF.
- Each review sheet answers "resembles a dataset slide?"; a yes blocks the merge.

## Keeping the standard

| Check | What it does | Where it runs |
| --- | --- | --- |
| `check:defaults-metrics` (DD-15) | Measures every showcase deck, the starter, the layout samples and the gallery corpus medians against `scripts/defaults-targets.json` (T1-T13, with each theme's family ranges); fails outside a gate | A leg in `scripts/ci-scope.mjs` (`JOB_SHAPE`, `LEG_PLAN`) selected when `examples/`, `packages/gallery/`, `spec/reference/` or the composition engine change; nightly on the full corpus with a trend table |
| Targets file is owner-gated | A change to `defaults-targets.json` needs the owner's approval in the PR | review rule |
| `check:scheme-structure` | No default scheme with `#000000` or `#FFFFFF`; body contrast inside T4; accent ramp steps; extends LH-36 and LH-87 | root `check:*` |
| `check:picture-licenses` | Every bundled picture has an allowed license record | root `check:*` |
| `check:showcase-native` | Showcase and starter: `opf validate` with no warnings, no overlay-drawn structure (P0.10), PPTX export with no picture fallbacks other than photographs | the same CI leg |
| No-furniture gate | T6 on the showcase and corpus | inside `check:defaults-metrics` |
| Goldens | Showcase decks join the render goldens, regenerated only through `golden.yml` | existing |
| Review sheet | Each new or changed theme, sample or showcase slide: render, principle, numbers, "resembles a dataset slide?", verdict; attached to the PR, never in `main` | every DD pull request |
| PowerPoint pass | `pnpm native powerpoint` on every showcase deck and the starter; differences recorded as known differences or fixed | before merge of a theme or showcase PR; once per release on the release commit |
| Keynote and Impress pass | The same corpus through `pnpm native` | release step |
| Model-written decks | Five fixed briefs authored through the MCP prompt and measured with the same check; the pass rate goes into the release note | release step |
| Re-measuring | The dataset stays in the study folder; only numeric ranges enter the repository | when the targets are revised |

## What I could not check

- OPF 0.37.1's own defaults as pictures: `opf-defaults-0371/` holds PDFs only and I ran no program on them; I used the measured tables and two round 1 pictures.
- Whether the 0.37.1 engines draw a 500 or 600 cut when the font file is present, and whether every `design` key in a theme record is honored by render and PPTX export (schema read only).
- Licenses: Lato, Roboto Slab, Space Grotesk, Space Mono, Epilogue, Geist, Schibsted Grotesk and Jost rest on a secondary listing; confirm with the license file in the bundling PR.
- Hue distance of the proposed theme hues from the dataset decks' palettes (no palette table was read); DD-01 carries the check.
- Family corrections cover 96 of 200 decks; the counts for the other 104 rest on notes.
- The 52 recreation reviews were read through their `grades.json` differences (400 format, 66 engine, 4 export) and a search of `review.md`, not line by line.
- The "as if recreated" shares (3 / 23 / 47 / 27%) are an estimate from a stratified sample of 99 slides.
