# Where OPF's defaults fall short: 18 gaps, ranked by how much each changes the look

Each gap: the OPF slide that shows it (copied to `gaps/G<nn>-opf.png`, chosen as a fair, typical case after looking at
it; **seen**), a description of a dataset slide that does it better (structure only; no wording, palette or decoration
taken), the measured numbers on both sides (`out/metrics/comparison.md`, **measured** unless marked), and the kind of
fix:

- **D** a better catalog record, theme value, default or example; no format change.
- **E** engine: the composition code hard-codes it (`packages/javascript/src/composition.ts`, `color.ts`); needs a
  renderer/export change, possibly a theme key.
- **F** format: needs a new key (gap cited from `out/opf-capabilities.md`; detailed in Report 1).
- **C** content: needs real assets (licensed photography or illustration).

The ranking is by visual weight (how much of a slide and of a deck the gap changes), guided by the effect size in
`comparison.md` and by looking at both contact-sheet sets. A first proof built by another agent (`proof/`, in progress:
`deck-0` baseline defaults, `deck-A` a designed theme with schemes and layouts only, `deck-B` best today with overlays)
is quoted where it shows how far D alone goes; its `notes.md` and `principles.md` did not exist when this was written.

| # | Gap | Kind | Picture |
| --- | --- | --- | --- |
| G01 | Almost no pictures, and none is a photograph | C + D (F minor) | `gaps/G01-opf.png` |
| G02 | One background tone from cover to close | D | `gaps/G02-opf.png`, `gaps/G02-opf-deck.png` |
| G03 | The default theme and the starter: one title on navy | D | `gaps/G03-opf.png` |
| G04 | Every slide has the same composition (title band + body) | D + E | `gaps/G04-opf.png` |
| G05 | Report-template furniture on every slide | D | `gaps/G05-opf.png` |
| G06 | 100 of 101 gallery examples are one generated skeleton | D | `gaps/G06-opf.png` |
| G07 | Text contrast is maximal and harsh | D | `gaps/G07-opf.png` |
| G08 | Color schemes: pure black and white, six saturated accents, no tints | D | `gaps/G08-opf.png` |
| G09 | Flat type hierarchy on layout samples | E + D | `gaps/G09-opf.png` |
| G10 | Under-filled slides: a few large blocks in a white field | D + E | `gaps/G10-opf.png` |
| G11 | One card style: gray tint, hairline, square feel | F + D | `gaps/G11-opf.png` |
| G12 | One face drawn everywhere; no serif/sans pairing | D | `gaps/G12-opf.png` |
| G13 | Crowded edges, late start: furniture at the edge, title low | E + D | `gaps/G13-opf.png` |
| G14 | Charts carry full furniture and no single highlighted answer | D + E + F | `gaps/G14-opf.png` |
| G15 | Pictures are square-cut and untreated | D + F | `gaps/G15-opf.png` |
| G16 | Display type is capped below the standard's scale | E + F | `gaps/G16-opf.png` |
| G17 | Tables are heavy and do not fill their space | E + F + D | `gaps/G17-opf.png` |
| G18 | Letterspaced all-caps labels | E | `gaps/G18-opf.png` |

---

## G01. Almost no pictures, and none is a photograph (C + D; F minor)

- **OPF slide:** `gaps/G01-opf.png` = layout sample `image-beside` (`opf-defaults/png/layouts/image-beside.png`): a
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

## G02. One background tone from cover to close (D)

- **OPF slide:** `gaps/G02-opf.png` = `investor-relations-update` s-02, and the whole deck as `gaps/G02-opf-deck.png`:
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

## G03. The default theme and the starter: one title on navy (D)

- **OPF slide:** `gaps/G03-opf.png` = `opf create` output: one slide, the words of an untitled placeholder in 56 pt white
  on `#011842`, nothing else; 93% of the slide empty (measured). The engine default (`minimal` theme: dark2 slot of
  cool-horizon, Aptos) makes every deck without a `design` white-on-navy (measured, inventory 1.3).
- **Dataset does it better:** D14 s-01: a split cover, a landscape photograph filling the left 48% to three edges, and on
  the right a very large four-line title stacked in one dark color on a light warm ground, with a one-line subtitle
  under it (seen). Every dataset cover is a photo, illustration or full color field with a title of display size (seen).
- **Numbers:** starter: 1 slide, 1 text block, 1 face, body = title, empty 93% vs dataset cover with picture; dataset
  empty 49% on average; title/body 1 vs 2.5.
- **Fix:** D. A new default theme (Phase 0 decision) and a starter deck of 6-8 slides (cover with picture, section,
  content, numbers, chart, closing) produced by `opf create`, the MCP `open_editor` starter and `docs/first-deck/`.

## G04. Every slide has the same composition (D + E)

- **OPF slide:** `gaps/G04-opf.png` = `investor-relations-update` s-07: centered title at the same place as on every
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

## G05. Report-template furniture on every slide (D)

- **OPF slide:** `gaps/G05-opf.png` = `athletics-budget-review` s-02: a small section word at the top-left edge, a logo
  tile top right, a footer with organization, draft label and page number along the bottom edge, and four faint rounded
  tiles as a watermark behind the text (seen). All 100 generated gallery decks carry this set (seen on `ex-gallery-*.png`).
- **Dataset does it better:** D16 s-02: no footer, no page number, no logo; the title and a one-line subtitle top left,
  a tall photograph at the left and three tinted cards at the right; the bottom band is empty (seen).
- **Numbers:** fixed eyebrow on 83% of slides vs 8%; page number recurs on 100% of slides vs 8% (one dataset deck uses a
  section number on 75%); top text margin 24 pt vs 36 pt; bottom 22 pt vs 76 pt.
- **Fix:** D: header, footer, logo and watermark are deck design choices; remove them from the generator's defaults and
  the showcase decks; keep them in one example that demonstrates them.

## G06. 100 of 101 gallery examples are one generated skeleton (D)

- **OPF slide:** `gaps/G06-opf.png` = `branch-modernization-investment-case` s-02: the same second slide with the same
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

## G07. Text contrast is maximal and harsh (D)

- **OPF slide:** `gaps/G07-opf.png` = layout sample `text`: pure black text on pure white, title and body (seen; 21:1).
- **Dataset does it better:** D12 s-05: body text is black at 80% opacity on a cream ground, about 11.5:1 (measured
  during the metric check), and D11 sets its text in a soft near-black on cream (deck body contrast 9.2:1, measured).
  Headings stay darker than body; secondary lines are a warm gray (seen).
- **Numbers:** body contrast 9.2:1 (5.5-16.5) vs 16.3 (gallery), 18.4 (layout samples), 17.5 (starter); 10th percentile
  5.2 vs 7.4-17.2. Dataset text under WCAG 4.9% vs OPF 0% (OPF is right here; keep it).
- **Fix:** D: color scheme records with off-white `light1`/`light2` and soft near-black `dark1`/`dark2` (all 14 schemes
  have `#000000` and `#FFFFFF` today, measured). Target 7:1 to 12:1 for body, never below 4.5:1.
- **Proof:** `deck-A` body contrast 12.5:1, `deck-B` 11.5:1, no text under WCAG (`proof/metrics.md`).

## G08. Color schemes: pure black and white, six saturated accents, no tints (D)

- **OPF slide:** `gaps/G08-opf.png` = `athletics-budget-review` s-03: two saturated series (coral red and royal blue) on a
  near-white ground, a small orange logo tile, gray watermark tiles; no relation between ground, tint and accent (seen).
- **Dataset does it better:** D04 (whole deck): one deep olive and one cream ground, a sand tint for cards, a gray ramp
  for secondary bars, and one warm accent kept for the single highlighted value on each chart (seen; palette not to be
  reused).
- **Numbers:** raster colors per deck 6 vs 4 (gallery), 2 (layouts); fill/stroke colors 12 vs 6 and 2; background share
  60% vs 78-79%. Two catalog schemes share the same six accents (black-and-white, slate-gray; measured).
- **Fix:** D: rebuild the default schemes as ground + two tints + one accent + two text tones, with the remaining accents
  as chart/category colors; the `surface` role and `light2`/`dark2` give the tints. The 12-slot model can hold it.

## G09. Flat type hierarchy on layout samples (E + D)

- **OPF slide:** `gaps/G09-opf.png` = layout sample `pillars`: title 40.5 pt, card headings 34.5 pt, card text 28 pt
  (540-pt scale): three sizes within 1.45x, so nothing leads (seen, measured).
- **Dataset does it better:** D17 s-04: title about 2.5 times the body; five cards whose headings are one step above the
  body and whose descriptions are body size; an eyebrow a step below the body (seen; deck title/body 2.63, measured).
- **Numbers:** body 28 pt (layout samples), 30 pt (technical) vs 15 pt; title/body 1.45 vs 2.5; size steps 3 vs 12.
  Gallery examples are close (body 16 pt, ratio 2.53, 10 steps) because their content is denser.
- **Fix:** E: role sizes are engine constants (`composition.ts:1824-1828`: prose 28, list 32, lead 32 px at 1280 x 720)
  and short content grows toward them; a theme cannot set a type scale (capabilities section 11; open opf#1422). D: the
  author guidance itself recommends 24-28 pt body (`docs/slide-design-principles.md:55`), which is the room-reading
  convention, not this standard; the owner decides (Phase 0) whether designed defaults follow 15-18 pt.

## G10. Under-filled slides: a few large blocks in a white field (D + E)

- **OPF slide:** `gaps/G10-opf.png` = layout sample `list`: nine short bullets in three columns in the middle band of a
  white slide; title top left; 78% of the slide empty (measured 0.779).
- **Dataset does it better:** D14 s-02: a title and subtitle above a grid of five tiles of different spans (a small area
  chart, a ring gauge, a big-number tile, a text callout with a small label, and a photo tile), even gutters, about half of
  the slide covered (seen).
- **Numbers:** empty area 49% vs 68% (layout samples), 65% (gallery), 76% (technical); objects per slide 18 vs 10
  (layouts, technical), 17.5 (gallery, close).
- **Fix:** D: showcase and sample content that uses groups, icons, metrics and pictures instead of plain lists; layout
  previews built from richer content. E: LH-101/LH-188 growth rules decide how short content fills a slide.

## G11. One card style: gray tint, hairline (F + D)

- **OPF slide:** `gaps/G11-opf.png` = layout sample `scorecard`: three equal light-gray cards with a hairline border and
  8 px radius, a big blue number and two small labels in each (seen).
- **Dataset does it better:** D16 s-02: three wide cards in a mint tint of the ground, no border, each with an outlined
  circle icon straddling its left edge; D04 s-06: six outlined cards with one filled dark card as the punch (seen).
- **Numbers:** rounded rectangles per deck 21 vs 0 (gallery median deck); corner radius 7.5 pt vs 6 pt (where OPF draws
  them); fill/stroke colors 12 vs 6.
- **Fix:** F: per-card surface style (fill, stroke, radius), more than one emphasis card per slide, and a theme-level card
  style (capabilities: "Cards in a free grid, different fill per card: Approx, F"; section 11 "Not themeable: card radius
  and style"); Report 1. D meanwhile: the theme's `surface` role gives one tint per deck (D05 recreation: seen to work).

## G12. One face drawn everywhere; no serif/sans pairing (D)

- **OPF slide:** `gaps/G12-opf.png` = `strategy-offsite-pre-read` s-01: cover title, subtitle and caps eyebrow all in the
  same grotesk (Aptos, drawn as Intos) (seen).
- **Dataset does it better:** D16 s-01: a full-bleed landscape darkened toward the bottom, a very large two-line serif
  title at the lower left and a small sans eyebrow above it (seen). Six of 17 decks pair a serif display face with a sans
  body (seen).
- **Numbers:** families and faces match (2 and 3), but 80 of 101 gallery decks draw Aptos for both roles (measured); 0 of
  93 catalog font schemes pair a Latin serif heading with a sans body (capabilities section 11).
- **Fix:** D: new font-scheme records from bundled OFL faces (EB Garamond, Lora, PT Serif, Playfair Display, Libre Caslon
  Text over Figtree, Work Sans, Source Sans 3, Red Hat Text). Open items: opf#1422, opf#934, opf#1285. No new font needed;
  every face named is already bundled (inventory section 7).

## G13. Crowded edges, late start (E + D)

- **OPF slide:** `gaps/G13-opf.png` = `investor-relations-update` s-03: a tiny section word 24 pt from the top edge, a
  logo tile in the corner, the footer 22 pt from the bottom edge, and the title starting well below them (seen).
- **Dataset does it better:** D07 s-05: the title starts about 34 pt from the top at the left margin with nothing in the
  top band beside it; the chart and the three tiles end above an empty bottom band (seen).
- **Numbers:** top 24 pt vs 36 pt; bottom 22 pt vs 76 pt; title y 60 pt (gallery) vs 35 pt; main text top 47-53 pt vs
  36 pt.
- **Fix:** D: without furniture (G05) most of this disappears. E: header/footer placement (LH-38, "half a content
  margin") and the title's top offset are engine rules; the bottom band reserved for furniture should go when there is no
  footer.

## G14. Charts carry full furniture and no single highlighted answer (D + E + F)

- **OPF slide:** `gaps/G14-opf.png` = layout sample `chart`: chart title, both axis titles, a gridline every 20%, a value
  axis, data labels on every bar, all bars in one blue with the last a darker blue (seen).
- **Dataset does it better:** D04 s-05: a column chart with muted bars in a tone of the ground, one bar in the accent, a
  ring around that bar's label, data labels instead of a value axis, faint gridlines, no axis titles (seen).
- **Numbers:** seen only (the metrics script does not score charts). Recreations: 8 of 17 decks (D02, D04, D06, D07, D08,
  D13, D14, D16) had author chart colors moved by the 3:1 contrast rule against the slide, not the card behind the chart.
- **Fix:** D: chart examples and the `chart` preview authored with fewer axis furniture and `highlight`. E: the contrast
  rule should check against the card the chart sits on (R in Report 1) and `highlight` should mute to a scheme tone, not
  a fixed gray. F: per-point colors in one series, highlight color, progress ring (capabilities: "Each bar its own color:
  No", "Rounded progress ring: Approx"); Report 1.

## G15. Pictures are square-cut and untreated (D + F)

- **OPF slide:** `gaps/G15-opf.png` = layout sample `gallery`: three square-cornered artwork panels edge to edge in a row
  under the title, no treatment (seen).
- **Dataset does it better:** D02 s-11: a photo with rounded corners beside a panel of the same height and radius, one
  tight gutter between them; D05 s-06: a tall portrait with rounded corners, nearly full height, beside the text (seen).
- **Numbers:** pictures with corners cut by a clip 2 per deck vs 0; soft masks 3 vs 1 (gallery), 0 (layouts).
- **Fix:** D: image blocks already take `shape: roundRect`, `ellipse` and other presets, `recolor` grayscale, `stroke`
  (capabilities section 3, "Exact"); showcase decks use one radius per deck. F/E: a theme-level picture corner and matte
  (open opf#1288) so the radius is set once.

## G16. Display type is capped below the standard's scale (E + F)

- **OPF slide:** `gaps/G16-opf.png` = layout sample `statement`: a one-line message at 56 pt on an accent field with a
  short rule above it and a small subtitle; most of the slide is empty (seen).
- **Dataset does it better:** D14 s-03: one numeral set so large it spans most of the slide width, a thin rule and a small
  label under it, nothing else (seen).
- **Numbers:** big numerals per deck median 43 pt with deck maxima up to 113 pt; OPF median 54-57 pt (not smaller in the
  median). The gap is at the top end: recreation notes for 12 of 17 decks report that a title run's `fontSize` is not
  honored beyond the fitted size, so big covers come out at about 60-75% of the original (measured in recreations).
- **Fix:** E: LH-188 (one-message slides grow by message length) and LH-101 (lone metric grows) are in progress. F: an
  author's display size that wins over the fit (Report 1, "larger display type").

## G17. Tables are heavy and do not fill their space (E + F + D)

- **OPF slide:** `gaps/G17-opf.png` = layout sample `table`: a full-width table with a saturated blue header band and
  zebra rows, held to its natural height in a thin band, a note under it, empty space below (seen).
- **Dataset does it better:** D04 s-04: a borderless key-value table, labels in a small accent caps, values in body text,
  hairlines between rows, beside a tall photo; D14 s-09: tall rows that fill the right two-thirds of the slide, a dark
  header and pale cells split by hairlines (seen).
- **Numbers:** seen. Recreations (D11, D12, D14) report rows that do not stretch to the region and no table-level style
  (one table took 204 lines of cell styles, D12).
- **Fix:** D: lighter default table look in themes (header tint, hairlines) where it is a derived neutral. E/F: row
  height and fill-the-region, a table style (Report 1; open opf#1294 is the PPTX side).

## G18. Letterspaced all-caps labels (E)

- **OPF slide:** `gaps/G18-opf.png` = `investor-relations-update` s-01: a small caps category word above the cover title,
  tracked wide (+0.08 em), in the accent (seen).
- **Dataset does it better:** D17 (most slides): a small eyebrow above a large title, in a muted gray rather than the
  accent, in caps but at normal spacing (deck caps tracking about 0 em, measured); in most decks eyebrows are not caps at
  all (median eyebrow caps share 0) and appear on about 2 slides per deck (measured). Caps occur on 0.9% of characters and
  are set at -0.005 em (measured).
- **Numbers:** caps tracking +0.08 em vs -0.005 em; letterspaced runs per deck 1 (gallery, up to 12) vs 0.
- **Fix:** E: the tag style is fixed in the engine (`composition.ts:186-202`; LH-32, LH-189 set +8% tracking for caps); a
  theme choice between caps-tracked and sentence-case eyebrows needs an engine default or a theme key. Low visual weight.

---

## Close or equal today (not gaps)

Measured, so the plan does not spend effort here: title size (40.5 vs 37.5 pt), families and faces (2 and 3), bold share
(26% vs 28%), words per slide (36 vs 34.5), left margin (43 vs 37.5 pt), objects per slide in gallery examples (17.5 vs
18), text colors per deck (5 vs 4).
