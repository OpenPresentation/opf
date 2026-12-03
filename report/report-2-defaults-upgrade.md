# OPF defaults against a designed standard

Report 2 of 2 · existing assets and the upgrade plan · 2026-11-27 · OPF 0.37.0 as published on npm

## The answer

**The engine is close to the standard. The defaults are far from it, and most of that distance can be closed without changing the format.**

- **What already matches (measured):** title size (40.5 pt against 37.5 pt), words per slide (36 against 34.5), two font families and three faces, bold share, left margin. OPF composes slides at the same basic scale as the designed decks.
- **What does not (measured, 17 dataset decks against 202 OPF decks rendered at 0.37.0):**

| | Designed dataset | OPF gallery examples | OPF layout samples |
| --- | ---: | ---: | ---: |
| Slides with a picture | 60% | 17% | 0% |
| Decks with photographs | 16 of 17 | 0 of 101 | 0 of 38 |
| Background tones per deck | 3 | 1 | n/a |
| Dark/light switches per deck | 5 | 0 | n/a |
| Body text contrast | 9.2 : 1 | 16.3 : 1 | 18.4 : 1 |
| Body size (at 540 pt height) | 15 pt | 16 pt | 28 pt |
| Title to body ratio | 2.5 | 2.5 | 1.45 |
| Page number on every slide | 1 deck of 17 | every deck | n/a |
| Rounded shapes per deck | 21 | 0 | 0 |
| Empty slide area | 49% | 65% | 68% |

- **Why:** the three default themes set a palette, a font and a background, and nothing else. All 14 color schemes use pure black and pure white. 100 of the 101 gallery example decks come from one generated skeleton. No example contains a photograph. A deck with no design choices is a white title on navy, and that is what `opf create` and the MCP viewer hand to a new user.
- **The proof (measured):** the same eight slides built three ways show that a designed theme, color scheme, font pairing and existing layouts alone move a deck most of the way: background rhythm from 0 to 4 dark/light switches, contrast from 14 : 1 to 12.5 : 1, pictures from 25% to 38% of slides. What that could not move (body size, title position, letterspaced labels) is hard-coded in the composition engine.

**The first three steps:**

1. **Decide** three things: whether defaults may ship photographs (recommended: about 80 public-domain or CC0 photographs with a license manifest, in a separate package), whether the default theme changes (recommended: yes, a light designed theme; navy stays as a named choice), and how many themes to design first (recommended: four complete ones).
2. **Build the new default** as a complete design system: tinted neutrals and one accent, a serif-over-sans pairing from bundled faces, tone by slide role, and a starter deck of six to eight slides for `opf create` and the MCP viewer.
3. **Build a showcase** of 8 to 10 decks on original subjects that meet measured targets, list them first everywhere a newcomer looks, and guard them with a metrics check in CI.

[[toc]]

## The direction, shown: one deck three ways

A proof deck with original content (an invented dark-sky reserve's season review; nothing from the dataset), rendered with the published 0.37.0 packages. No photographs: the artwork is generated.

![Variant 0: OPF's untouched defaults. Navy on every slide, body text almost as large as the title, no change of rhythm.](~/opf-work/opf-decks-study/proof/compare/overview-0.png)

![Variant A: intended means only. A designed theme, color scheme, font pairing and catalog layouts. No hand-placed shapes, no format change.](~/opf-work/opf-decks-study/proof/compare/overview-A.png)

![Variant B: best today. The same deck pushed as far as 0.37.0 allows with hand-placed overlays: display-weight titles, a full-accent number slide, thin rings and glows, accent bars on cards, styled table cells.](~/opf-work/opf-decks-study/proof/compare/overview-B.png)

| Measure (540 pt slide height) | Dataset median | 0 defaults | A theme only | B best today |
| --- | ---: | ---: | ---: | ---: |
| Body text | 15 pt | 28 pt | 21 pt | 21 pt |
| Title to body ratio | 2.5 | 1.45 | 1.93 | 1.9 |
| Dark/light switches | 5 | 0 | 4 | 6 |
| Background luminance spread (SD) | 0.33 | 0.004 | 0.40 | 0.40 |
| Body contrast | 9.2 : 1 | 14.0 : 1 | 12.5 : 1 | 11.5 : 1 |
| Slides with a picture | 60% | 25% | 38% | 62% |
| Empty slide area | 49% | 64% | 59% | 51% |
| Objects per slide | 18 | 10.5 | 12.5 | 16.5 |

All three validate with no errors or warnings, and A and B export to PowerPoint with every object native (measured from the XML; not opened in PowerPoint).

**What stopped variant A, fixable with better records and defaults alone (D):**

1. Default themes with tinted neutrals plus one accent, in light and dark variants.
2. Font schemes that pair a serif heading with a sans body from bundled faces (the catalog has none).
3. A body default near 15 to 17 pt, not grown to 21 to 28 pt.
4. Picture layouts that bleed and crop to fill by default.
5. A number-beside layout, and a chart layout whose takeaway is a big number beside the chart.
6. Color schemes whose accent is safe for text on light slides, with a brighter accent for dark slides.
7. Card grids with the icon inside the card, height set by content, four in a row when they fit.
8. Quiet table defaults: no solid accent header, hairline rows, the table filling its region, a real minus sign.
9. Display-size cover and closing titles; a readable label under a hero number.
10. Examples with art-directed pictures in one consistent treatment.

**What needed the format (F):** a type scale and heading weight in the theme; card and surface style with text color that follows the surface; decoration set once in the theme, not copied to each slide; metric value color and typeface; small annotation text below 12 pt.

**Renderer problems found on the way (R):** a title size is capped when the title wraps (66 pt asked, 55 pt drawn); on an accent-colored slide the metric value is drawn in the accent itself and disappears (contrast 1 : 1); the table does not center in its region; `composition.columns: 4` was ignored on the card grid; in the vector PDF, transparent glows are drawn opaque.

**Still short of the dataset after B:** body text is 21 pt, not 15; the card grid and the timeline stay plain; title position never moves; and there is no photography.


## Where OPF's defaults fall short: 18 gaps, ranked by how much each changes the look

Each gap: the OPF slide that shows it (copied to `out/report2/gaps/G<nn>-opf.png`, chosen as a fair, typical case after looking at
it; **seen**), a description of a dataset slide that does it better (structure only; no wording, palette or decoration
taken), the measured numbers on both sides (`out/metrics/comparison.md`, **measured** unless marked), and the kind of
fix:

- **D** a better catalog record, theme value, default or example; no format change.
- **E** engine: the composition code hard-codes it (`packages/javascript/src/composition.ts`, `color.ts`); needs a
  renderer/export change, possibly a theme key.
- **F** format: needs a new key (gap cited from `out/opf-capabilities.md`; detailed in Report 1).
- **C** content: needs real assets (licensed photography or illustration).

The ranking is by visual weight (how much of a slide and of a deck the gap changes), guided by the effect size in
`comparison.md` and by looking at both contact-sheet sets. A proof deck (`proof/`:
`deck-0` baseline defaults, `deck-A` a designed theme with schemes and layouts only, `deck-B` best today with overlays)
is quoted where it shows how far D alone goes.

| # | Gap | Kind | Picture |
| --- | --- | --- | --- |
| G01 | Almost no pictures, and none is a photograph | C + D (F minor) | `out/report2/gaps/G01-opf.png` |
| G02 | One background tone from cover to close | D | `out/report2/gaps/G02-opf.png`, `out/report2/gaps/G02-opf-deck.png` |
| G03 | The default theme and the starter: one title on navy | D | `out/report2/gaps/G03-opf.png` |
| G04 | Every slide has the same composition (title band + body) | D + E | `out/report2/gaps/G04-opf.png` |
| G05 | Report-template furniture on every slide | D | `out/report2/gaps/G05-opf.png` |
| G06 | 100 of 101 gallery examples are one generated skeleton | D | `out/report2/gaps/G06-opf.png` |
| G07 | Text contrast is maximal and harsh | D | `out/report2/gaps/G07-opf.png` |
| G08 | Color schemes: pure black and white, six saturated accents, no tints | D | `out/report2/gaps/G08-opf.png` |
| G09 | Flat type hierarchy on layout samples | E + D | `out/report2/gaps/G09-opf.png` |
| G10 | Under-filled slides: a few large blocks in a white field | D + E | `out/report2/gaps/G10-opf.png` |
| G11 | One card style: gray tint, hairline, square feel | F + D | `out/report2/gaps/G11-opf.png` |
| G12 | One face drawn everywhere; no serif/sans pairing | D | `out/report2/gaps/G12-opf.png` |
| G13 | Crowded edges, late start: furniture at the edge, title low | E + D | `out/report2/gaps/G13-opf.png` |
| G14 | Charts carry full furniture and no single highlighted answer | D + E + F | `out/report2/gaps/G14-opf.png` |
| G15 | Pictures are square-cut and untreated | D + F | `out/report2/gaps/G15-opf.png` |
| G16 | Display type is capped below the standard's scale | E + F | `out/report2/gaps/G16-opf.png` |
| G17 | Tables are heavy and do not fill their space | E + F + D | `out/report2/gaps/G17-opf.png` |
| G18 | Letterspaced all-caps labels | E | `out/report2/gaps/G18-opf.png` |

---

### G01. Almost no pictures, and none is a photograph (C + D; F minor)

![G01: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G01-opf.png)


- **OPF slide:** `out/report2/gaps/G01-opf.png` = layout sample `image-beside` (`opf-defaults/png/layouts/image-beside.png`): a
  square-cut generated landscape (flat blue sky, two green waves) beside four lines of text, in a white field. The same
  artwork appears on the `cover`, `hero`, `image` and `gallery` samples (seen).
- **Dataset does it better:** D16 s-03: the right 45% of the slide is two stacked photographs flush to the top, right and
  bottom edges with one thin gap between them; the left 55% is a tinted panel with the title, a subtitle and four lettered
  items. The photographs carry the color of the slide; the text panel stays quiet (seen).
- **Numbers:** slides with a picture 60% (36-79%) vs 17% gallery examples, 0% technical and layout samples (median);
  pictures per deck 10 vs 1; mean picture area 32% vs 0.3%; full-bleed pictures per deck 4 vs 0. Example decks with any
  picture in slide content: 34 of 161; with a photograph: 0 (measured, inventory section 2.4).
- **Fix:** C: a licensed photo set (owner decision, plan Phase 0) or, if photography is declined, richer original
  artwork. D: showcase decks and layout previews that use pictures on at least 40% of slides, with `placement` bleed,
  picture backgrounds and `image-beside`; all of these are expressible today (capabilities, "Dataset device" table:
  full-bleed photo background and split photo half are **Exact**). F (minor): free picture placement and pictures
  overlapping cards (capabilities: "Photo overlapping a card: No", "Photo bleeding partly off: No"), Report 1.
- **Proof:** `deck-B` reaches pictures on 62% of slides and 31% median area with today's format (measured,
  `proof/metrics.md`), using original abstract artwork.

### G02. One background tone from cover to close (D)

![G02: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G02-opf.png)

![G02, one whole gallery example deck at 0.37.0: the same ground from cover to close](../out/report2/gaps/G02-opf-deck.png)


- **OPF slide:** `out/report2/gaps/G02-opf.png` = `investor-relations-update` s-02, and the whole deck as `out/report2/gaps/G02-opf-deck.png`:
  ten slides on the same dark slate, cover and closing included (seen). The typical light gallery deck is the same in
  white (`ex-gallery-01.png`).
- **Dataset does it better:** D07 (whole deck): covers and two content slides on off-white, three slides on deep navy,
  one full field in the accent blue, one in a gradient of it, and the rest on a pale cool gray; the tone changes by the
  role of the slide (opener, evidence, emphasis), nine times in twelve slides (seen; measured 9 switches, 5 background
  colors).
- **Numbers:** background luminance SD within a deck 0.33 vs 0.008 (gallery); background colors 3 vs 1; dark/light
  switches 5 vs 0; dark slides 27% vs 0% (gallery) and 100% (technical median).
- **Fix:** D. Per-slide `design.variant` (light1, light2, dark1, dark2, accent) and layout background variants (LH-01)
  already exist; the defaults and examples do not use them as a rhythm. Themes should define the variants as roles
  (cover dark, section accent, content light, emphasis tint), and the showcase decks and the gallery generator should
  rotate them. Open item: opf#1287 (ground rotation across content slides as a theme variant) would make it automatic (E).
- **Proof:** `deck-A` (theme, schemes and layouts only) measures luminance SD 0.40 and 4 switches (`proof/metrics.md`).

### G03. The default theme and the starter: one title on navy (D)

![G03: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G03-opf.png)


- **OPF slide:** `out/report2/gaps/G03-opf.png` = `opf create` output: one slide, the words of an untitled placeholder in 56 pt white
  on `#011842`, nothing else; 93% of the slide empty (measured). The engine default (`minimal` theme: dark2 slot of
  cool-horizon, Aptos) makes every deck without a `design` white-on-navy (measured, inventory 1.3).
- **Dataset does it better:** D14 s-01: a split cover, a landscape photograph filling the left 48% to three edges, and on
  the right a very large four-line title stacked in one dark color on a light warm ground, with a one-line subtitle
  under it (seen). Every dataset cover is a photo, illustration or full color field with a title of display size (seen).
- **Numbers:** starter: 1 slide, 1 text block, 1 face, body = title, empty 93% vs dataset cover with picture; dataset
  empty 49% on average; title/body 1 vs 2.5.
- **Fix:** D. A new default theme (Phase 0 decision) and a starter deck of 6-8 slides (cover with picture, section,
  content, numbers, chart, closing) produced by `opf create`, the MCP `open_editor` starter and `docs/first-deck/`.

### G04. Every slide has the same composition (D + E)

![G04: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G04-opf.png)


- **OPF slide:** `out/report2/gaps/G04-opf.png` = `investor-relations-update` s-07: centered title at the same place as on every
  other slide, chart left, quote right, a number under it; nine of ten slides of that deck put the title at the same
  box (seen, `G02-opf-deck.png`).
- **Dataset does it better:** D14 (whole deck): the cover's title sits beside a photo; the dashboards put a left-aligned
  title over a tile grid; one slide has no title, only a numeral spanning most of the width; one sets the title in a left
  column beside a table; one puts the heading inside a tile. Sizes and margins stay the same throughout (seen).
- **Numbers:** title y SD within a deck 69 pt vs 0 pt (gallery, technical); title x SD 143 pt vs 23 pt; same title box on
  33% of content slides vs 50-100%.
- **Fix:** D: the catalog already has side-title layouts (`cycle`, `matrix`, `vertical-process` with `titlePosition`,
  `design.titlePosition: start`, `hero`, picture backgrounds, `statement`); examples and the generator do not use them
  (17 layouts appear only in `layout-sampler`, inventory 1.2). Add picture-led and side-title records (open: opf#1284,
  opf#1282). E: nothing in the engine varies composition across a deck; LH-19 only reports four identical layouts in a row.
  Note: the proof's designed decks still measure title SD 0 (`proof/metrics.md`), so records alone do not move this
  number unless the showcase decks choose varied layouts deliberately.

### G05. Report-template furniture on every slide (D)

![G05: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G05-opf.png)


- **OPF slide:** `out/report2/gaps/G05-opf.png` = `athletics-budget-review` s-02: a small section word at the top-left edge, a logo
  tile top right, a footer with organization, draft label and page number along the bottom edge, and four faint rounded
  tiles as a watermark behind the text (seen). All 100 generated gallery decks carry this set (seen on `ex-gallery-*.png`).
- **Dataset does it better:** D16 s-02: no footer, no page number, no logo; the title and a one-line subtitle top left,
  a tall photograph at the left and three tinted cards at the right; the bottom band is empty (seen).
- **Numbers:** fixed eyebrow on 83% of slides vs 8%; page number recurs on 100% of slides vs 8% (one dataset deck uses a
  section number on 75%); top text margin 24 pt vs 36 pt; bottom 22 pt vs 76 pt.
- **Fix:** D: header, footer, logo and watermark are deck design choices; remove them from the generator's defaults and
  the showcase decks; keep them in one example that demonstrates them.

### G06. 100 of 101 gallery examples are one generated skeleton (D)

![G06: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G06-opf.png)


- **OPF slide:** `out/report2/gaps/G06-opf.png` = `branch-modernization-investment-case` s-02: the same second slide with the same
  sentence template that 100 decks share, only the organization and goal swapped in (seen; measured: 100 of 101 share
  slide 2; cover, text, list and chart layouts in all of them).
- **Dataset does it better:** the 17 decks: each has its own subject, ground, accent, type pair and picture subject, and
  10-15 slides of 8-12 kinds (title, metrics, cards, chart, timeline, picture-text, diagram, team, closing) (seen,
  `out/classify/summary-*.md`).
- **Numbers:** gallery layout use: cover, text, chart, list 100 each; table-beside and timeline 80; 17 catalog layouts
  used by no gallery deck; 80 of 81 color-scheme objects override every slot with their own hex; 80 of 81 font schemes
  draw Aptos (inventory 2.1, 1.6).
- **Fix:** D: a showcase set (plan Phase 1) becomes what newcomers see first; the generated decks stay as a coverage
  corpus, moved behind it.

### G07. Text contrast is maximal and harsh (D)

![G07: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G07-opf.png)


- **OPF slide:** `out/report2/gaps/G07-opf.png` = layout sample `text`: pure black text on pure white, title and body (seen; 21:1).
- **Dataset does it better:** D12 s-05: body text is black at 80% opacity on a cream ground, about 11.5:1 (measured
  during the metric check), and D11 sets its text in a soft near-black on cream (deck body contrast 9.2:1, measured).
  Headings stay darker than body; secondary lines are a warm gray (seen).
- **Numbers:** body contrast 9.2:1 (5.5-16.5) vs 16.3 (gallery), 18.4 (layout samples), 17.5 (starter); 10th percentile
  5.2 vs 7.4-17.2. Dataset text under WCAG 4.9% vs OPF 0% (OPF is right here; keep it).
- **Fix:** D: color scheme records with off-white `light1`/`light2` and soft near-black `dark1`/`dark2` (all 14 schemes
  have `#000000` and `#FFFFFF` today, measured). Target 7:1 to 12:1 for body, never below 4.5:1.
- **Proof:** `deck-A` body contrast 12.5:1, `deck-B` 11.5:1, no text under WCAG (`proof/metrics.md`).

### G08. Color schemes: pure black and white, six saturated accents, no tints (D)

![G08: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G08-opf.png)


- **OPF slide:** `out/report2/gaps/G08-opf.png` = `athletics-budget-review` s-03: two saturated series (coral red and royal blue) on a
  near-white ground, a small orange logo tile, gray watermark tiles; no relation between ground, tint and accent (seen).
- **Dataset does it better:** D04 (whole deck): one deep olive and one cream ground, a sand tint for cards, a gray ramp
  for secondary bars, and one warm accent kept for the single highlighted value on each chart (seen; palette not to be
  reused).
- **Numbers:** raster colors per deck 6 vs 4 (gallery), 2 (layouts); fill/stroke colors 12 vs 6 and 2; background share
  60% vs 78-79%. Two catalog schemes share the same six accents (black-and-white, slate-gray; measured).
- **Fix:** D: rebuild the default schemes as ground + two tints + one accent + two text tones, with the remaining accents
  as chart/category colors; the `surface` role and `light2`/`dark2` give the tints. The 12-slot model can hold it.

### G09. Flat type hierarchy on layout samples (E + D)

![G09: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G09-opf.png)


- **OPF slide:** `out/report2/gaps/G09-opf.png` = layout sample `pillars`: title 40.5 pt, card headings 34.5 pt, card text 28 pt
  (540-pt scale): three sizes within 1.45x, so nothing leads (seen, measured).
- **Dataset does it better:** D17 s-04: title about 2.5 times the body; five cards whose headings are one step above the
  body and whose descriptions are body size; an eyebrow a step below the body (seen; deck title/body 2.63, measured).
- **Numbers:** body 28 pt (layout samples), 30 pt (technical) vs 15 pt; title/body 1.45 vs 2.5; size steps 3 vs 12.
  Gallery examples are close (body 16 pt, ratio 2.53, 10 steps) because their content is denser.
- **Fix:** E: role sizes are engine constants (`composition.ts:1824-1828`: prose 28, list 32, lead 32 px at 1280 x 720)
  and short content grows toward them; a theme cannot set a type scale (capabilities section 11; open opf#1422). D: the
  author guidance itself recommends 24-28 pt body (`docs/slide-design-principles.md:55`), which is the room-reading
  convention, not this standard; the owner decides (Phase 0) whether designed defaults follow 15-18 pt.

### G10. Under-filled slides: a few large blocks in a white field (D + E)

![G10: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G10-opf.png)


- **OPF slide:** `out/report2/gaps/G10-opf.png` = layout sample `list`: nine short bullets in three columns in the middle band of a
  white slide; title top left; 78% of the slide empty (measured 0.779).
- **Dataset does it better:** D14 s-02: a title and subtitle above a grid of five tiles of different spans (a small area
  chart, a ring gauge, a big-number tile, a text callout with a small label, and a photo tile), even gutters, about half of
  the slide covered (seen).
- **Numbers:** empty area 49% vs 68% (layout samples), 65% (gallery), 76% (technical); objects per slide 18 vs 10
  (layouts, technical), 17.5 (gallery, close).
- **Fix:** D: showcase and sample content that uses groups, icons, metrics and pictures instead of plain lists; layout
  previews built from richer content. E: LH-101/LH-188 growth rules decide how short content fills a slide.

### G11. One card style: gray tint, hairline (F + D)

![G11: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G11-opf.png)


- **OPF slide:** `out/report2/gaps/G11-opf.png` = layout sample `scorecard`: three equal light-gray cards with a hairline border and
  8 px radius, a big blue number and two small labels in each (seen).
- **Dataset does it better:** D16 s-02: three wide cards in a mint tint of the ground, no border, each with an outlined
  circle icon straddling its left edge; D04 s-06: six outlined cards with one filled dark card as the punch (seen).
- **Numbers:** rounded rectangles per deck 21 vs 0 (gallery median deck); corner radius 7.5 pt vs 6 pt (where OPF draws
  them); fill/stroke colors 12 vs 6.
- **Fix:** F: per-card surface style (fill, stroke, radius), more than one emphasis card per slide, and a theme-level card
  style (capabilities: "Cards in a free grid, different fill per card: Approx, F"; section 11 "Not themeable: card radius
  and style"); Report 1. D meanwhile: the theme's `surface` role gives one tint per deck (D05 recreation: seen to work).

### G12. One face drawn everywhere; no serif/sans pairing (D)

![G12: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G12-opf.png)


- **OPF slide:** `out/report2/gaps/G12-opf.png` = `strategy-offsite-pre-read` s-01: cover title, subtitle and caps eyebrow all in the
  same grotesk (Aptos, drawn as Intos) (seen).
- **Dataset does it better:** D16 s-01: a full-bleed landscape darkened toward the bottom, a very large two-line serif
  title at the lower left and a small sans eyebrow above it (seen). Six of 17 decks pair a serif display face with a sans
  body (seen).
- **Numbers:** families and faces match (2 and 3), but 80 of 101 gallery decks draw Aptos for both roles (measured); 0 of
  93 catalog font schemes pair a Latin serif heading with a sans body (capabilities section 11).
- **Fix:** D: new font-scheme records from bundled OFL faces (EB Garamond, Lora, PT Serif, Playfair Display, Libre Caslon
  Text over Figtree, Work Sans, Source Sans 3, Red Hat Text). Open items: opf#1422, opf#934, opf#1285. No new font needed;
  every face named is already bundled (inventory section 7).

### G13. Crowded edges, late start (E + D)

![G13: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G13-opf.png)


- **OPF slide:** `out/report2/gaps/G13-opf.png` = `investor-relations-update` s-03: a tiny section word 24 pt from the top edge, a
  logo tile in the corner, the footer 22 pt from the bottom edge, and the title starting well below them (seen).
- **Dataset does it better:** D07 s-05: the title starts about 34 pt from the top at the left margin with nothing in the
  top band beside it; the chart and the three tiles end above an empty bottom band (seen).
- **Numbers:** top 24 pt vs 36 pt; bottom 22 pt vs 76 pt; title y 60 pt (gallery) vs 35 pt; main text top 47-53 pt vs
  36 pt.
- **Fix:** D: without furniture (G05) most of this disappears. E: header/footer placement (LH-38, "half a content
  margin") and the title's top offset are engine rules; the bottom band reserved for furniture should go when there is no
  footer.

### G14. Charts carry full furniture and no single highlighted answer (D + E + F)

![G14: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G14-opf.png)


- **OPF slide:** `out/report2/gaps/G14-opf.png` = layout sample `chart`: chart title, both axis titles, a gridline every 20%, a value
  axis, data labels on every bar, all bars in one blue with the last a darker blue (seen).
- **Dataset does it better:** D04 s-05: a column chart with muted bars in a tone of the ground, one bar in the accent, a
  ring around that bar's label, data labels instead of a value axis, faint gridlines, no axis titles (seen).
- **Numbers:** seen only (the metrics script does not score charts). Recreations: 8 of 17 decks (D02, D04, D06, D07, D08,
  D13, D14, D16) had author chart colors moved by the 3:1 contrast rule against the slide, not the card behind the chart.
- **Fix:** D: chart examples and the `chart` preview authored with fewer axis furniture and `highlight`. E: the contrast
  rule should check against the card the chart sits on (R in Report 1) and `highlight` should mute to a scheme tone, not
  a fixed gray. F: per-point colors in one series, highlight color, progress ring (capabilities: "Each bar its own color:
  No", "Rounded progress ring: Approx"); Report 1.

### G15. Pictures are square-cut and untreated (D + F)

![G15: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G15-opf.png)


- **OPF slide:** `out/report2/gaps/G15-opf.png` = layout sample `gallery`: three square-cornered artwork panels edge to edge in a row
  under the title, no treatment (seen).
- **Dataset does it better:** D02 s-11: a photo with rounded corners beside a panel of the same height and radius, one
  tight gutter between them; D05 s-06: a tall portrait with rounded corners, nearly full height, beside the text (seen).
- **Numbers:** pictures with corners cut by a clip 2 per deck vs 0; soft masks 3 vs 1 (gallery), 0 (layouts).
- **Fix:** D: image blocks already take `shape: roundRect`, `ellipse` and other presets, `recolor` grayscale, `stroke`
  (capabilities section 3, "Exact"); showcase decks use one radius per deck. F/E: a theme-level picture corner and matte
  (open opf#1288) so the radius is set once.

### G16. Display type is capped below the standard's scale (E + F)

![G16: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G16-opf.png)


- **OPF slide:** `out/report2/gaps/G16-opf.png` = layout sample `statement`: a one-line message at 56 pt on an accent field with a
  short rule above it and a small subtitle; most of the slide is empty (seen).
- **Dataset does it better:** D14 s-03: one numeral set so large it spans most of the slide width, a thin rule and a small
  label under it, nothing else (seen).
- **Numbers:** big numerals per deck median 43 pt with deck maxima up to 113 pt; OPF median 54-57 pt (not smaller in the
  median). The gap is at the top end: recreation notes for 12 of 17 decks report that a title run's `fontSize` is not
  honored beyond the fitted size, so big covers come out at about 60-75% of the original (measured in recreations).
- **Fix:** E: LH-188 (one-message slides grow by message length) and LH-101 (lone metric grows) are in progress. F: an
  author's display size that wins over the fit (Report 1, "larger display type").

### G17. Tables are heavy and do not fill their space (E + F + D)

![G17: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G17-opf.png)


- **OPF slide:** `out/report2/gaps/G17-opf.png` = layout sample `table`: a full-width table with a saturated blue header band and
  zebra rows, held to its natural height in a thin band, a note under it, empty space below (seen).
- **Dataset does it better:** D04 s-04: a borderless key-value table, labels in a small accent caps, values in body text,
  hairlines between rows, beside a tall photo; D14 s-09: tall rows that fill the right two-thirds of the slide, a dark
  header and pale cells split by hairlines (seen).
- **Numbers:** seen. Recreations (D11, D12, D14) report rows that do not stretch to the region and no table-level style
  (one table took 204 lines of cell styles, D12).
- **Fix:** D: lighter default table look in themes (header tint, hairlines) where it is a derived neutral. E/F: row
  height and fill-the-region, a table style (Report 1; open opf#1294 is the PPTX side).

### G18. Letterspaced all-caps labels (E)

![G18: an OPF 0.37.0 default render that shows the gap](../out/report2/gaps/G18-opf.png)


- **OPF slide:** `out/report2/gaps/G18-opf.png` = `investor-relations-update` s-01: a small caps category word above the cover title,
  tracked wide (+0.08 em), in the accent (seen).
- **Dataset does it better:** D17 (most slides): a small eyebrow above a large title, in a muted gray rather than the
  accent, in caps but at normal spacing (deck caps tracking about 0 em, measured); in most decks eyebrows are not caps at
  all (median eyebrow caps share 0) and appear on about 2 slides per deck (measured). Caps occur on 0.9% of characters and
  are set at -0.005 em (measured).
- **Numbers:** caps tracking +0.08 em vs -0.005 em; letterspaced runs per deck 1 (gallery, up to 12) vs 0.
- **Fix:** E: the tag style is fixed in the engine (`composition.ts:186-202`; LH-32, LH-189 set +8% tracking for caps); a
  theme choice between caps-tracked and sentence-case eyebrows needs an engine default or a theme key. Low visual weight.

---

### Close or equal today (not gaps)

Measured, so the plan does not spend effort here: title size (40.5 vs 37.5 pt), families and faces (2 and 3), bold share
(26% vs 28%), words per slide (36 vs 34.5), left margin (43 vs 37.5 pt), objects per slide in gallery examples (17.5 vs
18), text colors per deck (5 vs 4).




## Upgrade plan: defaults, samples, examples and docs at the dataset's look-and-feel standard

Scope: what OPF ships and shows (catalog records, engine defaults, example decks, starter decks, layout previews, docs,
skills, the MCP starter, pptx.gallery and openpresentation.org). The standard is the set of measured ranges in
`standard.md`; the gaps are `gaps.md` (G01-G18). Nothing from the dataset goes into REPO: not its wording, pictures,
palettes, decoration or slide compositions; only numeric targets and general principles. Sizes: S (days), M (one to two
weeks), L (several weeks). Marks: targets are **measured** ranges from `out/metrics/comparison.md`; effects are
**inferred** unless a proof number is cited (`proof/metrics.md`).

How much D alone buys (measured on the proof deck, eight slides): with only a designed theme, color and font
scheme and catalog layouts (`deck-A`), background luminance SD went from 0.004 to 0.40, dark/light switches from 0 to 4,
body contrast from 14:1 to 12.5:1, pictures from 25% to 38% of slides, empty area from 64% to 59%. What it did not move:
title position SD (0), body size (21 pt), caps tracking (+0.08 em): those are engine rules (E). So Phase 1 is worth doing
first, and Phase 2 is still needed.

---

### Phase 0: decisions for the owner

| # | Decision | Recommendation | Why |
| --- | --- | --- | --- |
| 0.1 | May the default catalog and examples ship photographs? From which source? | **Yes, a curated set of about 80 photographs**, each with a verified license that allows redistribution inside an npm package and commercial use: public domain or CC0 only (for example government and space-agency archives, CC0 items of public collections), or photographs commissioned with a written assignment. Record each file like a bundled font: source URL, author, license, date checked, in a manifest with a check that fails on a missing record. Do not use stock sites whose license forbids redistributing the photos as a collection (to verify per source before use). Ship them in a separate package (`@openpresentation/gallery-photos`, inferred size 15-25 MB at 1600 px JPEG) so the gallery stays small (opf#933 size gate). | Pictures are the largest measured difference (G01: 60% vs 17% of slides). Abstract artwork alone does not reach the documentary look. |
| 0.1b | If photography is declined | Generated original artwork in families (textures, gradients of the theme's palette, simple geometric scenes, grayscale and duotone treatments) from in-repo scripts, MIT, as today, but per theme and with more variety than the one landscape. | Keeps G01's area and rhythm targets reachable; the look stays more abstract than the dataset. |
| 0.2 | Does the engine default theme change? | **Yes.** Replace `minimal`-on-navy as the default with a light, warm, designed theme (Phase 1.1); keep the navy theme as a named choice. Pre-v1, so no migration (owner rule); decks that embed their records are not restyled. | The first thing every user and every model sees is a title on navy (G03). |
| 0.3 | How many themes to design? | **Four complete design systems now** (the new default plus three), each with its own palette, font pairing, variant roles, picture treatment and eyebrow choice; grow to six to eight later (opf#1285 asks for five on open fonts). | Four is enough for real variety in the showcase and on pptx.gallery; more dilutes quality. |
| 0.4 | Body size of the designed defaults | **Body 16-18 pt at 540 pt height (21-24 px at 1280 x 720), title/body at least 2.3**; keep today's larger sizes as a "talk" density for rooms. Update `docs/slide-design-principles.md` (it recommends 24-28 pt body today). | The dataset sets body at 15 pt (designed for screens and sharing); OPF's layout samples at 28 pt look flat (G09). 16-18 pt is a safe middle for projection. |
| 0.5 | Furniture by default | **Off**: no footer, page number, logo tile or watermark in the defaults, starters and showcase; one technical example keeps them. | G05 and G13: 100% page-number recurrence vs 8%. |
| 0.6 | Where the showcase lives and what is first | `examples/showcase/` in REPO, listed first by `opf catalog examples`, MCP `list_examples` and `docs/examples.md`; a "Decks" section on pptx.gallery's home before themes; first on openpresentation.org `/examples`. The 100 generated decks stay as a coverage corpus, listed after the showcase. | G06: the generated skeleton is what newcomers meet first. |
| 0.7 | Which program carries this | **A new program, "Design defaults" (branches `codex/dd-<nn>-<slug>`, PR titles `DD-<nn>: `)**, for the D and C items (themes, schemes, pictures, showcase, starter, previews, docs, skills, sites, the metrics check). Engine items (E) as new LH items; format items (F) as format requests for 0.38. | Layout harvest is a composition-engine program measured against one tool's output on generated content; none of its items covers theme, palette, pairing, pictures or rhythm (inventory section 5). |

---

### Phase 1: the biggest visible improvement with no format change (D, plus C for pictures)

| # | What to build | Where it shows | Done when (checkable) | Program | Size | Depends on |
| --- | --- | --- | --- | --- | --- | --- |
| 1.1 | **New default theme as a complete design system**: a light warm ground (not `#FFFFFF`), soft near-black text, one accent, two tints; variants assigned by role (cover and closing dark or picture, section on accent, content light, emphasis on a tint); a serif or display heading over a sans body from bundled faces; `design` defaults set (`titlePosition`, `contentBox`, `listStyle`, `imageFit`). Becomes `spec/reference/engine-defaults.json`. | gallery themes, every deck without `design`, `opf create`, MCP starter, pptx.gallery themes | A 10-slide showcase deck that names only this theme measures: body contrast 7:1-12:1 and no run under 4.5:1; at least 3 background tones and 3 dark/light switches; background luminance SD at least 0.25; 2 families, 3 faces. | DD (new) | M | 0.2, 0.3, 1.3, 1.4 |
| 1.2 | **Three more themes**, each a full system with its own identity, chosen not to resemble any dataset deck: for example an editorial serif on paper tones, a deep-ground technical theme with one bright accent, a bright color-field theme with white cards. | gallery themes, pptx.gallery themes page, showcase | Same measured targets as 1.1 for each theme's showcase deck; no two themes share a ground or accent hue within 30 degrees (inferred threshold); `check:` palette discipline (LH-36) passes. | DD | M each | 1.1 |
| 1.3 | **Color schemes rebuilt as ground + tints + accent**: `light1`/`light2` off-white and a tint, `dark1`/`dark2` soft near-black and a deep ground, accent1 the one accent, accents 2-6 a chart and category set with lightness steps. Rework the 14 (pre-v1) or add new and retire the duplicate black-and-white/slate-gray pair. | gallery color schemes, every chart, pptx.gallery colors | No scheme has `dark1 #000000` or `light1 #FFFFFF`; derived body text on `light1` and on `dark2` is between 7:1 and 12:1; chart series pass the existing lightness-step rule (`color.ts`); a showcase deck has 4-7 raster colors and 8-14 fill colors (dataset 6 and 12). | DD | M | 0.2 |
| 1.4 | **Font pairings** from bundled OFL faces: four to six Latin schemes pairing a display face (EB Garamond, Playfair Display, Lora, PT Serif, Libre Caslon Text, Red Hat Display) with a text sans (Figtree, Work Sans, Source Sans 3, Red Hat Text); each drawn as itself, never by look-alike. Closes opf#1422 (pairing part), opf#934. | gallery font schemes, themes, PPTX font names | Each scheme renders with no font substitution in a bare install with the vendored pack (add the faces to the vendored set if needed); `pnpm check:font-hotlinks` passes; every face has its recorded OFL license. | DD (with Font fidelity for the vendoring) | S-M | none |
| 1.5 | **Picture set** per decision 0.1: about 80 photographs (or artwork families) in subject groups (places, work, nature, objects, people at a distance), each in landscape, portrait and square crops with a focus point; a license manifest and a check. | showcase decks, layout previews, starters, pptx.gallery | Every file has source, author, license and date in the manifest; the check fails on a missing or non-allowed license; total size within the budget decided in 0.1. | DD | L | 0.1 |
| 1.6 | **Showcase set**: 8-10 decks of 10-14 slides at 16:9, each with its own invented subject, organization, palette (from 1.1-1.3) and picture subject; slide kinds mixed (cover, section, statement, numbers, chart, table, timeline, cards, picture-text, team or quote, closing); each deck uses at least 8 catalog layouts and per-slide variants as a rhythm. | `examples/showcase/`, `opf catalog examples` (first), MCP `list_examples`, pptx.gallery home, openpresentation.org, README picture strip (`docs/images/`) | Per deck, measured by the metrics check (1.12): pictures on at least 40% of slides (dataset median 60%) and mean picture area at least 20%; at least 3 background tones, at least 3 dark/light switches; body 15-19 pt and title/body at least 2.3; at least 8 size steps; empty area 40-60%; 14-27 objects per slide (median); body contrast 7-12:1, 0% under WCAG; title y SD at least 30 pt; page number on at most 25% of slides; one card radius; `opf validate` with no warnings; PPTX export all native (no picture fallbacks except photos); reviewed slide by slide on the review sheet (1.13). | DD | L | 1.1-1.5, 1.7 |
| 1.7 | **Picture-led and side-title layout records**: quote beside a picture, statement over a picture, split photo cover, half hero, title in a start column beside body (opf#1284, opf#1282), and a "numbers" record with one display numeral. Structures, not copies of any dataset slide. | gallery layouts and previews, showcase | Each record has a preview, passes the composition goldens and the layout-harvest test matrix (1-6 blocks, short and long content); used by at least two showcase decks. | DD (records), LH test method | M | 1.5 |
| 1.8 | **Starter deck**: `opf create` writes a 6-8 slide starter on the new default theme (cover with picture, section, text, numbers, chart, picture-text, closing) with placeholder words that say what goes where; the MCP `open_editor` starter and `docs/first-deck/` follow it. | CLI, MCP viewer, docs | The starter measures the 1.6 targets that apply to 6-8 slides (tones, contrast, pictures on at least 3 slides, body size, no page numbers); its first slide is not a lone title on a flat ground. | DD | S | 1.1, 1.5 |
| 1.9 | **Layout previews** regenerated from showcase-quality content on the new default theme (`packages/gallery/scripts/editorial-previews.mjs`), with real pictures in picture layouts and richer content (groups, icons, metrics) in text layouts. | gallery previews, pptx.gallery `/layouts`, `layout-sampler` | All 38+ previews: empty area at most 60%; body/title within targets; picture layouts show a licensed photo or theme artwork; `check:previews` updated through the workflow. | DD (with LH for sampler) | M | 1.1, 1.5 |
| 1.10 | **Design rules for authors and models**: a `design-standard` reference in `skills/opf-author/references/` (the principles in `standard.md` with their numbers), deck rhythm (opener, sections, emphasis, closing; tone by role; vary layouts), pictures (when, how big, bleed, one treatment, licensed sources), palette and pairing; the MCP `author_deck` prompt and `start_here` point to it and suggest the new themes and the showcase. Update `docs/slide-design-principles.md` per 0.4. | skills, MCP prompts, docs | A model run (the existing skill eval method) writing three decks from short briefs, with the new prompt, produces decks that meet at least 8 of the 12 showcase targets in 1.6 (measured with 1.12). | DD | S-M | 0.4, 1.1 |
| 1.11 | **Gallery generator and examples clean-up**: turn off furniture defaults, use the new themes, vary variants and layouts per deck, use the picture set; keep the generated decks as the coverage corpus after the showcase. | `examples/gallery/`, `scripts/gallery-artwork.mjs` | Gallery corpus medians move toward targets: page-number recurrence at most 25%; background luminance SD at least 0.2; pictures on at least 30% of slides; 16:9 for all decks except deliberate paper sizes. | DD | M | 1.1-1.5 |
| 1.12 | **Metrics check**: port `tools/metrics.py` (study folder, Python + PyMuPDF over PDF renders) into REPO as `pnpm check:showcase-metrics`, measuring the showcase and starter renders against a targets file (`scripts/showcase-targets.json`) with the ranges above; Node, working on the composed slide model and the PNG raster for empty area and contrast. | CI (runs when examples, gallery or engine change), nightly | The check reports each target per deck and fails on a showcase deck out of range; it reproduces the study's numbers on the same decks within 5% (measured once against the study run). | DD | M | 1.6 |
| 1.13 | **Slide-by-slide review sheet** for every showcase deck, as layout harvest does: each slide's render beside a written description of the principle it shows, the measured numbers, and the reviewer's verdict; sheets attached to the PR (evidence stays out of main). | PRs of the DD program | Every showcase slide has a reviewed row before merge; the owner signs off the first deck's sheet. | DD | S per deck | 1.6 |
| 1.14 | **Sites**: pptx.gallery home shows the showcase decks and real rendered theme cards (replacing the drawn mocks); openpresentation.org `/examples` leads with the showcase; README shows a strip of showcase slides. | pptx.gallery, openpresentation.org, README | The first screen of each site shows at least one rendered showcase slide with a picture; sites bumped by `bump-sites.yml` after the release that ships 1.1-1.6. | DD (site repos) | M | 1.6, release |

Order inside Phase 1: decisions → 1.3, 1.4, 1.5 in parallel → 1.1 → 1.2, 1.7, 1.8, 1.10 → 1.6, 1.9, 1.11 → 1.12, 1.13
throughout → 1.14 after the release. 1.1 + 1.3 + 1.4 + 1.8 alone change what every new user sees (inferred: the largest
visible step for the least work).

---

### Phase 2: engine items (E)

Each is a new LH item unless noted (highest existing number is LH-199; numbers are left to the program).

| # | What to build | Where it shows | Done when | Program | Size | Depends on |
| --- | --- | --- | --- | --- | --- | --- |
| 2.1 | **Theme-driven type scale**: role sizes (prose, list, lead, table, caption, eyebrow) read from the theme instead of the constants in `composition.ts:1824-1828`, with today's values as the "talk" density; designed themes use 16-18 pt body. Needs a theme key (format side: opf#1422 asks for theme-level type). | every slide | Layout samples on a designed theme: body 15-19 pt, title/body at least 2.3, at least 6 size steps (today 28 pt, 1.45, 3). | new LH item + FR (theme key) | L | 0.4 |
| 2.2 | **Eyebrow style choice**: sentence case or caps, muted or accent, tracking 0 or +8%, from the theme (today fixed: `composition.ts:186-202`, LH-32, LH-189). | covers, sections, tags | A theme can produce an untracked, muted eyebrow; caps tracking on the showcase at most 0.02 em when the theme says so. | new LH item (with LH-189) | S | 2.1 |
| 2.3 | **Edges without furniture**: when no header/footer is set, the title moves up to the top margin and the bottom band is not reserved (LH-38 follow-up). | every slide | Showcase: top text margin 30-45 pt, title y at most 45 pt, main bottom margin 60-100 pt (dataset 36, 35, 80). | new LH item | S | 0.5 |
| 2.4 | **Composition rhythm helpers**: an info finding and an editor suggestion when a deck repeats the same title box on most slides or never changes variant (extends LH-19); automatic ground rotation as a theme option (opf#1287). | validator, editor, themes | The finding fires on the current generated gallery decks and not on the showcase; a theme with rotation gives background SD at least 0.2 with no per-slide variants. | new LH item; opf#1287 | M | 1.1 |
| 2.5 | **Chart defaults**: series contrast checked against the card or panel the chart sits on, not the slide; `highlight` mutes the other values to a scheme tone instead of a fixed gray; lighter default furniture (no axis title when the categories say it, fewer gridlines). | charts everywhere | Recreated chart slides keep authored colors on panels (no `opf/chart-colors-adjusted` where contrast against the card passes); the `chart` preview has no axis titles by default. | new LH item (R items of Report 1) | M | 1.3 |
| 2.6 | **Tables that fill and stay light**: rows stretch to the region when the table is the main block; a lighter derived header (tint) and hairline rows as the default look. | tables everywhere | The `table` sample covers at least 60% of the body height with 2-5 rows; header contrast passes; no per-cell styling needed for the showcase tables. | new LH item | M | 1.3 |
| 2.7 | **Display growth**: finish LH-188 (one-message slides grow by length) and LH-101 (lone metric grows). | statement, quote, numbers, covers | A lone numeral of up to 4 characters spans at least 50% of the slide width; cover titles of up to 4 words reach at least 10% of the slide height. | LH-188, LH-101 | M | none |
| 2.8 | **Contrast check sees back-layer panels** (text on a panel drawn behind it is checked against the panel), so designed decks validate clean. | validator | No false `opf/text-contrast` warnings on the showcase (the D06 recreation drew 16 such false warnings). | new LH item (R in Report 1) | S | none |

---

### Phase 3: format items (F), from Report 1

Referenced only; Report 1 gives the keys, the schema places and the export mapping. Each is a format request for the next
format release (0.38), in the format-requests program (new FR items after FR-11) or format audit where it renames
existing keys.

| # | Format item (Report 1) | Gaps it closes here | Program |
| --- | --- | --- | --- |
| 3.1 | Per-card surface style (fill, stroke, radius, more than one emphasis per slide) and a theme-level card style | G11, G10 | FR (new) |
| 3.2 | Free picture placement (pictures as overlays, partial bleed, layering over cards) | G01, G15 | FR (new) |
| 3.3 | Text alignment in shapes and overlay text (start, center, end) | G10, G11 | FR (new) |
| 3.4 | Chart point colors, highlight color, progress ring and donut center label | G14 | FR (new); chart follow-ups opf#1306 |
| 3.5 | Larger display type: an author's display size that wins over the fit | G16 | FR (new), with LH-188 |
| 3.6 | Theme-level picture corner and matte; theme-level type options | G15, G09 | opf#1288, opf#1422 |

---

### Keeping the standard from eroding

- **The check** (1.12) runs in CI whenever `examples/showcase/`, `packages/gallery/` or the engine changes, and nightly
  on the full corpus with a trend table; a showcase deck out of range fails `verify` (a new leg in `scripts/ci-scope.mjs`,
  as the repository's CI contract requires). Targets live in one JSON file; changing a target needs the owner's approval
  in the PR.
- **The review sheet** (1.13) is the human half, the same method as the layout-harvest comparisons: each new or changed
  showcase slide is reviewed beside its principle and numbers before merge. Sheets are evidence and stay out of `main`.
- **Goldens**: showcase decks join the render goldens (regenerated only through `golden.yml`), so an engine change that
  moves them shows up as a diff.
- **Model-written decks**: a small fixed set of briefs is authored by a model through the MCP prompt each release and
  measured with the same check; the pass rate is reported in the release readiness note.
- **Re-measuring the standard itself**: the dataset stays in the study folder; only the numeric ranges enter REPO.

### Original content only

- **Subjects**: each showcase deck gets an invented organization and topic outside the 17 dataset topics (for example a
  public library renovation, a coastal research station's season, a regional rail timetable change, a craft bakery
  opening a second site, a school robotics league, a museum's lending program, a city tree census, a small design
  studio's portfolio). Words, numbers and names are written for OPF.
- **Palettes and identities**: each theme's hues are chosen for OPF and checked against the dataset's measured palettes
  (`out/D*` color notes in the recreations) so that no theme's ground and accent pair is within a small color distance
  (CIE76 under 15, inferred threshold) of any dataset deck's pair.
- **Decoration**: none of the signature devices listed in `standard.md` ("must not be taken"); decoration in the showcase
  is limited to the system (rules, tints, radius, picture treatment) unless an OPF theme defines its own motif.
- **Pictures**: only from the licensed set of 1.5 (or generated artwork); no picture, portrait or icon from the decks;
  licenses verified and recorded per file before merge.
- **Review**: the 1.13 sheet has a column "resembles a dataset slide?" answered by the reviewer; a yes blocks the merge.

### Dependencies in one line

0.1-0.7 → 1.3, 1.4, 1.5 → 1.1 → 1.2, 1.7, 1.8, 1.10 → 1.6, 1.9, 1.11 (+1.12, 1.13) → release → 1.14; Phase 2 can start
with 2.3, 2.7, 2.8 at once and 2.1 after 0.4; Phase 3 follows Report 1's schedule.




## Existing assets: defaults, samples, examples and docs in OPF 0.37.0

Condensed from `out/assets-inventory.md` (all counts **measured** there with the named scripts and commands) and from
the 0.37.0 renders in `opf-defaults/png/` and their contact sheets `out/sheets-opf/` (quality phrases **seen**). REPO is
the checkout at the 0.37.0 release commit. "First seen" = what a newcomer meets first in that family.

### Catalog (`packages/gallery/catalog/`, released as `@openpresentation/gallery`)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| Layouts (`catalog/layouts/<id>.json`) with one SVG preview each (`previews/layouts/`) | 38 | Sound composition engine work (199 layout-harvest items); previews all use one fictional "pilot" story, white ground, one blue, generated landscape artwork; tidy but plain, half or more of each slide empty (`layouts-01.png`) | pptx.gallery `/layouts` previews |
| Themes (`catalog/themes/`) | 3: minimal (engine default, navy ground), classic (white), bold (white, orange) | A theme is a background slot + color scheme id + font scheme id + four variants; none sets `design`; no type, radius, card, picture or rhythm choices. Reads as three palettes, not three design systems | `minimal`: every deck with no `design` is white text on `#011842` |
| Color schemes | 14 | Office-style six-accent sets; every one has `dark1 #000000` and `light1 #FFFFFF`; two share the same six accents (black-and-white, slate-gray); saturated accents used in order for chart series | `cool-horizon` (engine default) |
| Font schemes | 93 (29 Latin, 48 complex script, 16 East Asian) | Broad script coverage; 30 draw as themselves, 63 through an open look-alike; no Latin serif-heading/sans-body pair; 64 named by no example | `aptos` (drawn as Intos) |
| Narratives / audiences / purposes / tones | 50 / 16 / 9 / 7 | Intent vocabulary, no visual effect | not shown in renders |
| Icon sets | 2 (lucide, tabler) | Usable; examples rarely put icons on slides (seen on contact sheets) | none |
| Engine defaults that decide the look | `spec/reference/engine-defaults.json`; sizes, radii, card style, eyebrow, rule in `packages/javascript/src/composition.ts:186-202, 1824-1842, 2170-2338`, neutrals in `color.ts` | Not themeable: type scale, card radius/style, tag style, title accent rule (80 x 5 px), metric sizes | invisible, but every slide shows them |

### Examples (`examples/`)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| Gallery examples (`examples/gallery/<category>/*.opf.json`) | 101 decks, 736 slides; 7 categories | 100 generated from one skeleton (cover, "why this matters" text, chart, list, table, timeline...; same sentence template), the same furniture on every slide (section label, logo tile, footer, page number, faint tile watermark), one background per deck, mixed page sizes (29 of 101 are 16:9); 80 draw Aptos only; no photographs (`ex-gallery-01..11.png`). One hand-made deck (`design-and-media/data-story-academy-corporate-programs`, 16 slides) is the best-looking example | `opf catalog examples` lists `compliance-readiness-review` first |
| Technical examples (`examples/technical/`) | 60 decks (59 rendered; `multilingual-slides` needs optional script fonts) | Feature demonstrations; most on dark navy (median deck 100% dark), large body text (30 pt at 540 height), 3 size steps; useful as tests, not as showpieces (`ex-technical-01..06.png`) | README and `examples/technical/README.md` point to `full-feature-tour` (11 slides) and `layout-sampler` (52 slides) |
| Markdown examples (`examples/markdown/`) | 3 | Small, plain | linked from docs |
| Pictures in examples | 34 of 161 decks put a picture in slide content; 0 photographs | All artwork generated in-repo (`scripts/gallery-artwork.mjs`, `scripts/generate-technical-example-assets.mjs`), MIT: abstract landscapes, brand marks, watermarks | the green-wave landscape on cover, hero, image samples |

### Docs and skills guidance

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| `README.md` | 212 lines | No slide picture at all (badges only) | the repository front page |
| Slide pictures in `docs/` | 17 diagram SVGs, 1 first-deck SVG, 4 brand SVGs, 5 PNGs of a historical partner demo | No document shows a rendered example deck | `docs/examples.md` |
| `docs/first-deck/` | 6 slides (fictional coffee roaster), theme classic, Roboto, one drawn SVG | The friendliest starter; plain white template look | the runnable first deck |
| `docs/slide-design-principles.md` | one page | Good review loop; its starting values (title 36-44 pt, body 24-28 pt, one family, neutral ground + one accent) describe a room-readable talk, not the denser designed look of the dataset (body 15 pt, two families) | read by authors who look for design rules |
| Skills (`skills/opf-*`) | 6 skills, 1,579 lines; 2 starter assets (decision-brief 2 slides, roadmap-status 1 slide) | Strong on structure, density and fitting; nothing on choosing or sourcing pictures, deck rhythm (opener, sections, closing, tone alternation), mixing layouts, palettes, type pairing or brand | `opf-author/SKILL.md` |

### MCP starter (`packages/mcp`)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| `start_here` | 8 steps | Orientation only; suggests themes minimal and classic and the technical examples | the first tool a model calls |
| Prompts | 4 (`learn_opf`, `author_deck`, `fix_validation_findings`, `choose_layout`) | `author_deck` carries the format card and the opf-author skill; no type, color, picture or rhythm rules | what a model writes from |
| `open_editor` starter | 2 slides ("Untitled deck") | Same default theme as `opf create` | the viewer in Claude and other MCP App hosts |
| `list_examples` | 161 in REPO (149 in the server connected during the inventory, an older build) | Gallery first, alphabetical: generated decks lead | |

### Sites (local checkouts at 0.34.1; live sites not fetched)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| pptx.gallery (`~/Source/pptx-gallery`) | 40 layouts, 3 themes, 14 color schemes, 89 font schemes, plus overlay kinds (6 backgrounds, 32 content blocks, 10 headers-footers, 15 image treatments, 78 how-to articles) | Catalog browser; previews are the package's SVGs and the site's own 40 layout example documents ("all people and figures are illustrative"); theme cards on the home page are drawn mocks; no gallery of finished decks, no photographs | home: hero, then themes, color schemes, type, layouts |
| openpresentation.org (`~/Source/openpresentation-site`) | `/examples` (starts with the 3-slide `minimal` fixture), `public/showcase` (1 deck), `homepage-details` demo decks | Technical, fixture-first | the examples page |
| pptx.dev | not read beyond its folder list | not determined | |

### Fonts (`packages/render/fonts`, `BUNDLED_FONT_MANIFEST`)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| Bundled families / faces | 66 packages, 197 faces, all OFL-1.1; 22 vendored (28 MB), the rest optional `@expo-google-fonts/*` peers | Enough for good pairings today: serifs EB Garamond, Lora, PT Serif, Playfair Display, Libre Caslon Text, Bitter; sans Figtree, Work Sans, Source Sans 3, Red Hat Display/Text, Montserrat, Poppins, Barlow; mono Cousine, Roboto Mono. A bare install cannot draw PNG until the optional packages are added (measured in this study); Roboto, the first deck's font, is one of them | Aptos drawn as Intos in almost every render |
| Font tracker | 169 families (as of 2026-10-02) | 67 open families drawn as themselves; 9 metric-compatible stand-ins (Aptos, Arial, Calibri, ...); the rest look-alikes that can reflow in PowerPoint | |

### Layout harvest program (`docs/programs/layout-harvest/`)

| What | How many | Quality today | First seen |
| --- | ---: | --- | --- |
| Items | 199 rows (LH-01 to LH-199); 171 catalog rows done; open or in progress: LH-10, 16, 34, 41, 101, 106, 110, 121, 144, 159, 167, 177, 178, 183, 188-192 | A composition-engine program: it compares OPF slides with one external design tool on generated content, slide by slide; almost none of its items is about theme, palette, font pairing, pictures or deck rhythm (exceptions LH-01, LH-02, LH-24, LH-188, LH-189) | not visible to users; its effect is in every layout |
| Method assets | `layout-sampler` (52 slides), a 1,035-slide generated corpus in 22 batches, composition goldens (30 layouts x 1-6 blocks), review sheets | The right machinery to keep a standard from eroding; it has no look-and-feel target yet | |

### What a newcomer sees first, in order (seen)

1. `opf create`: one slide, an untitled title in white on navy (`out/report2/gaps/G03-opf.png`).
2. The first example in catalog order: a generated 10-slide report deck with furniture on every slide.
3. pptx.gallery: drawn theme mocks and layout previews on the "pilot" story.
4. The README: no slide picture.




## What makes the dataset look good, concretely

Basis: `tools/metrics.py` run unchanged on the 17 dataset PDFs (198 slides) and on 202 OPF 0.37.0 decks rendered with the
published CLI (1,049 slides): `out/metrics/dataset-metrics.md`, `opf-metrics.md`, `comparison.md`. Lengths are points on a
slide 540 pt high (16:9 is 960 x 540). Dataset numbers are the median of the 17 deck values (range in brackets). OPF numbers
are given for the 101 gallery examples (the decks that look most like real presentations), the 38 one-slide layout samples
(built with the gallery's own preview code) and, where it matters, the 62 technical examples and the `opf create` starter.
Marks: **measured** (the script), **seen** (looked at the pictures: `out/sheets/Dxx.png`, `out/sheets-opf/`), **inferred**.

### 1. Type scale and weights

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| One title size per deck, about 7% of the slide height, the same on every content slide. | title 37.5 pt (30-41), 6.9% of height; 37.5 pt exactly in 12 of 17 decks | 40.5 pt (7.5%) in gallery examples, technical examples and layout samples; cover, section, statement and closing 56 pt; starter 56 pt | measured |
| Body text is small and the title clearly leads: title about 2.5 times the body. | body 15 pt (15-19); title/body 2.5 (1.97-2.75) | gallery 16 pt, ratio 2.53 (close); gallery 16:9 subset 23 pt, ratio 1.76; layout samples 28 pt, ratio 1.45; technical 30 pt, ratio 1.4; starter has only a title | measured |
| A dense text range plus a few display sizes: many close steps (caption, label, body, lead, subtitle) and one or two big jumps (title, numerals). | 12 size steps per deck (8-15); captions 10.5 pt (9-12); subtitle 19.5 pt; big numerals 43 pt (22-113) | gallery 10 steps; layout samples and technical examples 3 steps; captions 12 pt; big numerals 54-57 pt | measured |
| Sizes sit on a 1.5 pt grid (2 px at 1280 wide). | every deck | engine sizes come from a ratio (28/16)^(1/4) per step (`composition.ts:2852`), not a grid | measured / read in code |
| Two families, three faces; weight contrast does the work. | 2 families (1-4), 3 faces (2-6); 54% of characters regular, 21% medium, 10% semibold, 15% bold; bold share 28% | 2 families, 3 faces, bold share 26% (gallery); but 80 of 101 gallery decks draw one family (Aptos, previewed by Intos) whatever the font-scheme id says; no medium or semibold in the drawn text | measured |
| A serif display face over a sans body is common; display text is set slightly tight. | serif titles in D04, D07, D09, D10, D11, D16 (6 of 17); display tracking down to -0.03 em | no Latin font scheme pairs a serif heading with a sans body (93 schemes); display tracking -1.5% (engine) | seen / measured |
| All caps are rare and not letterspaced. | 0.9% of characters in caps; caps tracking -0.005 em; one letterspaced run in the whole dataset | caps share 0.9% (gallery) but tracked +0.08 em, on every cover eyebrow | measured |

### 2. Line length

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| Body copy is set in narrow columns or cards, not across the slide. | body lines median 21 characters, p90 48; wrapped lines median 29.5 | gallery 15 / p90 27 (many two- and three-word table and chart labels); layout samples 25 / p90 32; wrapped lines 32 (gallery), 26 (layouts) | measured |
| A slide carries about 35 words; the busiest about 70. | 34.5 words/slide (22-55); busiest slide 67 | gallery 36; layout samples 30; technical 16 | measured |

Line length is close to the standard in OPF already; it is not a gap (measured).

### 3. Margins and grid

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| Text is anchored top-left: a fixed left margin of about 4% of the width and a top margin of the same size. | left 37.5 pt (exactly that in 9 of 17), top 36 pt | left 43 pt (close); top 24 pt in gallery examples (a small section label at the edge), main text starts at 47-53 pt | measured |
| The right and bottom are looser than the left and top: columns end early and the bottom band stays empty. | right 90 pt, bottom 76 pt | gallery right 44 pt and bottom 22 pt (page number and footer sit in the corners); layout samples right 90 pt, bottom 22 pt (the "illustrative example" footer) | measured |
| The title sits high. | title top y 35 pt | 60 pt (gallery), 46 pt (layout samples) | measured |
| A column grid: about 4-5 shared left edges per slide, gutters around 38 pt. | 4.5 left edges; gutter 38 pt (8-120: tight tile gaps in some decks, wide column gaps in others) | gallery 6 edges, gutter 26 pt; layout samples 3 edges, gutter 18 pt | measured |

### 4. Density

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| About half of every slide is empty, and the other half is many small aligned pieces. | empty area 49% (boxes) / 51% (raster); 10 text blocks and 18 objects per slide | gallery empty 65% / 72%, 17.5 objects (objects close); layout samples 68% empty, 10 objects; technical 76% empty, 9.5 objects; starter 93% empty, 1 object | measured |
| One idea per slide, carried by a big numeral, a chart, a picture or a small group of cards. | seen on every deck; metrics-led and chart-led slides about a third of the dataset (summary A) | layout samples carry one idea, but as a few large text blocks in a white field (seen, `layouts-01.png`) | seen |

### 5. Color

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| A small palette: a ground, one or two tints of it, one accent, and text colors. | 4 text colors per deck (2 per slide); 6 raster colors outside pictures (3 per slide); 12 fill/stroke colors including tints and chart series; background takes 60% of the pixels | gallery 5 text colors, 4 raster colors, 6 fill colors, background 78%; layout samples 2 text, 2 raster, 2 fill colors, background 79% | measured |
| Text is soft, not maximal: warm near-black on off-white, off-white on deep color. | body contrast 9.2:1 (5.5-16.5); median run 10.8:1; 10th percentile 5.2:1 | body 16.3:1 (gallery), 18.4:1 (layout samples), 17.5:1 (starter); all 14 catalog color schemes have `dark1` #000000 and `light1` #FFFFFF | measured |
| Contrast still stays readable. | 4.9% of characters under the WCAG minimum (small labels on tints, text over photos) | 0% | measured. The standard to adopt is the dataset's softness **above** the WCAG floor, not its 4.9% failures. |
| Grounds are not white and not navy: cream, warm gray, pale tints, deep green, plum, maroon, charcoal. | seen in all 17 decks (`out/classify/summary-*.md`) | white or near-white (classic, bold), `#011842` navy (minimal, the engine default) | seen / measured |
| Tone rhythm: dark, light and color grounds alternate through the deck. | 27% of slides dark; 5 dark/light switches per deck (0-9); 3 background colors (2-6); background luminance SD 0.33 | gallery: one background per deck (SD 0.008, 1 color, 0 switches); technical examples 100% dark (median deck); layout samples mostly white | measured |
| One accent at a time; extra category colors only in charts and icons. | seen (summary A, B, C: "one accent set of 1-4 flat colors") | catalog schemes have six saturated accents used in order for chart series (seen on gallery charts: red against blue, purple against gold) | seen |

### 6. Picture treatment

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| Pictures are on most slides and they are large. | 60% of slides (36-79%); median 22% of the slide, mean 32%; 10 pictures per deck | gallery 17% of slides, 1 per deck, 0.3% of the area (median deck); technical and layout samples 0% (median); no photograph in any example (all artwork is generated abstract landscapes or SVG) | measured |
| Pictures bleed: a photo half, a strip or a full-bleed cover. | 4 full-bleed pictures per deck | 0 (gallery median) | measured |
| Pictures are shaped and softened: rounded rectangles, circles, inset with a thin margin, grayscale or tinted to the palette. | 2 per deck with corners cut by a clip, 3 with a soft mask; grayscale photos in D01, D07 (seen) | 0 clipped; the `cover`, `hero`, `image-beside` and `gallery` samples are square-cut landscapes (seen) | measured / seen |
| Subjects are documentary and specific (architecture, people at work, landscapes), never a generic graphic. | seen | the only "photo" asset in the gallery generator is one abstract landscape reused across decks (seen) | seen |

### 7. Chart and table styling

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| Charts are directly labeled; legends and axis titles are rare. | "All charts directly labeled; legends are rare" (summary B); D01 s-11 column chart with no axis numbers | the `chart` sample draws a chart title, axis title on both axes, gridlines at every 20% and data labels (seen, `layouts/chart.png`) | seen |
| One highlighted value in the accent, the rest in a quiet tone of the palette; often a ring callout on that point. | D04 s-05 and s-09, D05 s-05, D10 s-04, D14 s-06 | `highlight` exists (LH-03) but paints the rest a fixed gray; per-point colors in one series are not sayable; author series colors are moved to 3:1 against the slide, not the card (reported by 8 of 17 recreation teams) | seen / measured in recreations |
| Ring gauges, donuts with a centered value, and big two-size labels sit inside tiles. | D09 s-03, D10 s-09, D14 s-02, s-05, D16 s-08 | `metric.gauge` is a half arc; no progress ring | seen |
| Tables are light: hairlines or tints, a soft header, rows that fill the region. | D04 s-04 (borderless key-value with hairlines), D14 s-09 (tinted header, tall rows) | full-width dark header band, zebra rows, table kept at its natural height in a band (seen, `layouts/table.png`); rows cannot stretch (recreations D11, D12, D14) | seen |

### 8. Title and section rhythm

| Rule | Dataset | OPF defaults | Mark |
| --- | --- | --- | --- |
| The composition changes from slide to slide: title beside a photo, title over a picture, title in a column, no title on a numeral slide. | title x SD 143 pt, y SD 69 pt within a deck; the same title box on 33% of content slides | gallery x SD 23 pt, y SD 0 pt; technical SD 0; the same title box on 50-100% of slides | measured |
| Covers, section breaks and closings are made from pictures or color fields, and the title is large. | all 17 covers have a photo, illustration or full color field (seen); D14 s-01 four-line stacked title over half the slide | `cover` sample: title 56 pt beside a landscape artwork; starter: one 56 pt title on navy (seen); recreation notes for 12 of 17 decks (D02, D04-D07, D09, D10, D12-D16) report that the cover title could not reach the original's size | seen / measured |
| Almost no chrome: no footer, no page number, no logo tile; an eyebrow on a couple of slides only. | page number recurs on 8% of slides (one deck uses a section number on 75%); eyebrow on 2 slides per deck, at a fixed place on 8% | gallery: section label at a fixed place on 83% of slides, footer with page number on every slide, logo tile top right (seen) | measured / seen |

### 9. Consistency across a deck

Consistency in the dataset comes from type sizes, margins and palette, not from repeated furniture (measured: the title
size is the same on all slides of 12 decks while the title position moves; recurring furniture is near zero). Every deck
keeps one accent, one card radius (7.5 pt median, 21 rounded rectangles per deck), one gutter, one picture treatment
(seen). OPF's gallery decks are consistent the other way: the same title box, label, footer and background on every
slide, which reads as a report template (inferred from the measured recurrence numbers and seen on `ex-gallery-*.png`).

### Principles to adopt (transferable, not owned by anyone)

1. **Lead with one thing.** Title about 2.5 times the body; a big numeral, a chart or a picture as the hero of the slide; body 15-18 pt at 540 pt height on a designed deck.
2. **Many close sizes, few big jumps.** A caption, label, body, lead and subtitle step a little apart; title and numerals a lot apart; sizes on a small grid.
3. **Anchor top-left, leave the bottom empty.** Equal top and left margins (about 36 pt), looser right and bottom, the title high.
4. **Half empty, half content.** Aim at about 50% empty area, built from many small aligned pieces on a 4-6 edge grid with one gutter.
5. **Restraint in color.** One ground, one or two tints of it, one accent, two text tones; soft text contrast between 7:1 and 12:1, never below 4.5:1.
6. **Rhythm in tone.** Alternate light, dark and color grounds by role (cover, section, emphasis, content); at least three background tones per deck.
7. **Pictures carry the deck.** Pictures on most slides, often bleeding off an edge, shaped consistently (one radius), treated to the palette (grayscale, tint).
8. **Vary composition, keep the system.** Change the arrangement slide to slide; keep sizes, margins, radius, gutter and accent constant.
9. **No chrome.** No footer, no page number and no logo on content slides by default; an eyebrow only where it adds a section cue.
10. **Charts say one thing.** Direct labels, no legend when avoidable, one highlighted value in the accent, the rest quiet.
11. **Pair faces with contrast.** A display face (often a serif) over a plain sans; regular and medium for text, bold for emphasis; caps rarely and untracked.

### Things that must not be taken

- Any deck's palette as a set (for example a dark maroon ground with a red accent, an olive ground with copper, a deep green with mint): OPF's schemes get their own hues, chosen to meet the measured ranges.
- Signature decoration: striped curved ribbons, orbit lines with dots, interlocking open rings as a motif, mosaics of geometric masks holding portraits, diagonal translucent wedges over photos, winding road paths, mascot characters, hand-drawn doodles and blobs.
- Illustration and picture styles that identify a deck (cute characters, line-art over offset rectangles, 3D renders of glowing bars).
- Any wording, headings, numbers, names or invented company names from the decks.
- Any picture, portrait, screenshot or icon from the decks (nothing is extracted for reuse).
- Logos, brand marks, and the name of the product the decks were exported from.
- Exact layouts of individual slides as records (a record may generalize a structure seen in several decks, such as a split photo cover or a bento of tiles, never one deck's composition with its proportions and decoration).




## Not done, and what to know

- **Native applications:** no slide was opened in PowerPoint, Keynote or LibreOffice. Export claims come from the `.pptx` XML.
- **Charts and tables are not scored by the metrics script.** Gaps G14 and G17 rest on looking and on the recreation notes.
- **Sites:** only local checkouts were read, and they are at 0.34.1. The live pptx.gallery, openpresentation.org and pptx.dev were not fetched; pptx.dev was not read beyond its folder list.
- **Photo licensing:** no photo source was checked. The plan names license kinds; each source's terms must be verified before use. The size of a photo package is an estimate (inferred).
- **Some thresholds are proposals,** not measurements: hue distance between themes, color distance from the dataset's palettes, the 5% agreement of the ported check. They are marked inferred.
- **Fonts:** the default Aptos is not on this Mac; the renderer drew its metric-compatible stand-in, so sizes, line breaks and geometry compare fairly and only letter shapes differ. One technical example (`multilingual-slides`) was not rendered: its script fonts are optional packages.
- **61 of the 101 gallery examples are not 16:9.** Every page was scaled to 540 pt high for comparison; the 16:9 subset is shown separately where it matters.
- **The example count is 161,** not 152 (101 gallery, 60 technical; the CLI and `docs/examples.md` agree).
- **Program numbers:** new items are not numbered here. The highest in use are LH-199, FR-11, SH-27 and FA-38.
- **The proof deck is a direction, not a design.** Its palette, pairing and subject were chosen to be unlike any dataset deck; the real themes need their own design pass and your sign-off.
- Nothing was changed in the repository; no issue or pull request was filed.

Work folder: `~/opf-work/opf-decks-study/` (`proof/` the three variants with decks, renders and notes; `out/report2/` gap pictures and drafts; `out/metrics/` every number, with `tools/metrics.py` to rerun; `opf-defaults/` the 0.37.0 renders of 202 OPF decks; `report/` this report's Markdown source).
