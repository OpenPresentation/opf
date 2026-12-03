# OPF defaults against a designed standard, second edition

Report 2 of 2 · existing assets, the theme proof and the upgrade plan · 2026-12-03 · OPF 0.37.1 as published on npm ·
200 dataset decks (round 1 had 17)

Marks: **measured** = a script or a command produced the number (source file named); **seen** = someone looked at the
picture (the reviewers, the second reviewer in `out2/patterns/verify.md`, or I in `proof2/review.md`); **inferred** =
a reading, not tested. Sizes are points on a slide 540 pt high. Dataset cells are the median over 200 decks with
p10-p90 in brackets. Dataset decks and slides are named by id only; nothing from them is shown. Every picture this
report points to is OPF's own render. Paths are relative to the study folder `C:/opf-work/decks-study`.
Counts: the 200 PDFs hold 2,833 pages (the count `standard.md` and `comparison.md` use); the study set is 2,755
slides, 198 from round 1 and 2,557 from round 2, after 79 repeated closing slides were excluded.

---

## 1. The answer

**Yes, OPF's defaults can reach this standard, and the format does not have to change for the first half of the way.
The second half needs four named format items. Today the defaults are far from it, in the same places round 1 found,
measured now on 200 decks.**

How far today (**measured**, `out2/metrics/comparison.md`; OPF = the 101 gallery examples unless noted):

| What | 200 designed decks | OPF 0.37.1 | Reading |
| --- | --- | --- | --- |
| Background tones per deck; dark/light switches | 3 (2-5); 4 (0-8) | 1; 0 | the largest gap that needs no new asset |
| Background luminance SD | 0.35 (0.09-0.44) | 0.001 | same gap as a number |
| Body contrast | 9.3:1 (4-14.9) | 16.3 (samples 18.4) | pure black on pure white in all 14 schemes |
| Slides with a picture; mean picture area; full-bleed per deck | 0.53; 0.20; 2 | 0.17; 0.003; 0 | no photograph anywhere |
| Page number on a slide; fixed label on a slide | 0.07; 0.08 | 1.0; 0.83 | furniture on every slide |
| Bottom margin; title y | 94; 31 | 22.5; 60 | crowded edges, late start |
| Title x SD; same title box share | 134; 0.26 | 23; 0.5 | one composition |
| Body size; title/body (layout samples) | 17; 2.08 | 28; 1.45 | samples and starter only; gallery decks are 16 and 2.53 |
| Cover title; lone numeral | 60-110 (**seen**); p90 84 | 56 cap; 54-57 | display sizes stop early |
| Themes for ten families of looks | 10 families | 3 themes | 91 of 200 decks sit in a family with no OPF counterpart |
| Words per slide; empty area | 24.5; 0.61 | 36; 0.645 | **close**: OPF is slightly wordy, not under-filled |

What the proof showed (section 4): six themes built from catalog records alone, on one invented ten-slide deck, move
tone rhythm from 0 switches to 4-6, luminance SD from 0.044 to 0.36-0.40 and body contrast from 17.5 to 7.3-12.4, each
inside its family's range (**measured**, `proof2/metrics.md`). They do not move margins, title placement, body size,
cover size, chips, surfaces or weights: those are engine defaults or keys that do not exist yet. By eye, two of the six
reach their family's look today, three get part of the way, one does not (**seen**, `proof2/review.md`).

What it takes:

1. **Ten decisions (Phase 0, section 5).** The ones that unblock work at once: photographs yes (about 60, public
   domain or CC0, own package, with a manifest); a light one-accent theme with a two-ground rhythm becomes the default;
   nine themes in two waves and the three old ones go; no default scheme keeps `#000000` or `#FFFFFF`; a default look
   must come from records, never from overlays.
2. **First steps, no format change**: schemes (DD-01), pairings (DD-02), role variants on `cover`, `closing`, `quote`
   (DD-05), furniture off (DD-06), then `gazette`, `night` and `studio` as the first three themes, one showcase deck
   each, and the metric check in CI (DD-15).
3. **Four format items decide the rest of the look** (ids from `out2/rec/format-engine.md`): **F4** marker and chip
   style, **F1** a surface on a block or region, **F6** a rule under the heading, **F3** display titles keep their
   size; with **F19** (per-side margins) and **F5** (weights) next. All six are already in phase 1 of the format list.

---

## 2. The standard, second edition

### 2.1 Ten families of looks

Counts after the second reviewer's ten corrections (**seen** on 96 of 200 contact sheets; 94% of assignments
confirmed). The family medians in `standard.md` were computed before the corrections and were not re-run; E, I and J
are small, so one or two decks can move their medians.

| Family | Decks before / after | What defines it (**measured** median, **seen** look) | OPF 0.37.1 counterpart | Planned theme |
| --- | --- | --- | --- | --- |
| A. Light business, one accent | 39 / 40 | dark share 0.08, 70% empty, left margin 75, gray text at 6.4:1; one sans, one accent with one tint, often no surfaces at all | `classic` in structure; the finish differs | `studio` |
| B. Two-ground rhythm | 35 / 39 | dark share 0.38, 7 switches; two grounds by slide role, fills invert with the ground | none (variants exist, unused) | `studio`, `duet` |
| C. Dark, flat and quiet | 19 / 19 | dark share 0.89, contrast 13.5; charcoal or near-black, one accent, cards one step off the ground | `minimal` (navy only), partly | `night` |
| D. Dark with glow or neon, tiles | 17 / 17 | picture area 0.33, 5 full-bleeds; corner glow in 6 of 10 checked, neon accents in the rest | none | `glow` (wave 2) |
| E. Editorial serif | 22 / 18 | cream or muted grounds, regular weights, hairlines, serif numerals | none | `gazette` |
| F. Color blocks, many accents | 30 / 32 | 4 background colors, 10 shape colors; one color per item | `bold` and four schemes, partly | `blocks` (wave 2) |
| G. One hue, tonal | 12 / 12 | 4 grounds of one hue, text in its dark shade at 6.7:1, tint ramps | three schemes, no theme | `tonal` |
| H. Tile boards | 9 / 9 | 38% empty, gutter 11 pt, label above value | layouts only, no tile style | a board style inside themes |
| I. Neutral, picture-carried | 8 / 7 (six independent) | pictures on 70% of slides, 7 shape colors, titles never heavy | two schemes, no theme, no photograph | `plain` |
| J. Soft pastel | 9 / 7 | dark share 0, grounds differ in hue not lightness, radius 7.5 pt | none | `pastel` (wave 2) |

Corrections worth knowing (**seen**, `verify.md`):

- **E was assigned by face, and the face is not the family.** A serif or slab display face crosses families (about 30
  decks). The look "cream, hairlines, regular weights" is nearer 14 to 16 decks. Three decks left E for A and F.
- **D's name fits six of ten checked decks**; the others are dark with neon accents and no glow.
- **C's "accent as a line only" holds for the quietest two of eleven**; in the rest the accent is also a fill.
- **B's "data slides are light" holds in four of ten**; what holds in all is that cover, statements and dividers
  leave the content ground.
- Three threads are options inside a theme, not families: a serif or slab display face, a monospace voice (13 decks),
  tile boards (32 notes).

One caveat (**inferred** from **measured** values): title size 37.5 pt, top margin 35.6 pt and a left margin of
37.5 pt in 80 decks are the same in deck after deck. The decks came from one tool, so those few numbers are its
defaults and not 200 design decisions. What varies between decks is where the standard lies.

### 2.2 Ten principles, as sharpened by the pictures

All ten hold; four are kept as written and six are sharpened (**seen**, `verify.md` section 3). Numbers **measured**.

| # | Principle, second edition | Evidence | OPF 0.37.1 |
| --- | --- | --- | --- |
| 1 | One idea and one structure per slide, in few words | 24.5 words (15-36.5), 7.75 text blocks, 61% empty | close; 36 words, slightly dense |
| 2 | Clean edges and **one small mark, the same on every slide, never a band** (a corner logo, an edge bar or rule, a tip line or a small page number) | page number recurs on 7%, fixed label on 8%; bottom margin 94 | breaks: footer, number and label on every slide; bottom 22.5 |
| 3 | A small type system; weight and face do the contrast. **Capitals are a theme voice (about one deck in ten) and are never tracked wide** | title 37.5, body 17, ratio 2.08, 11 steps; light titles in 59 notes | gallery follows; samples and starter break; labels tracked +0.08 em |
| 4 | **Cover, dividers, statements and quotes leave the content ground.** "Data slides are light" is true only of mostly light decks; a divider can also be a picture half with one word | covers dark or accent on 67% of decks, sections 74%, statements 61% | breaks: 1 ground, 0 switches |
| 5 | **One accent per slide; a second accent only with a job of its own;** order is a ramp of one hue | 4 text colors, 9 shape colors per deck; about a quarter of "one accent" decks carry a second | breaks: six saturated accents in order; `highlight` mutes to a fixed gray |
| 6 | The composition changes from slide to slide; sizes, margins, gutter, radius and accent do not | title x SD 134, y SD 73; same title box on 26% | breaks: 23 and 0; 50-100% |
| 7 | Pictures are architecture (a band, a half, a full ground, one cut per deck). **A plate under a title on a photo is the safer default; as many covers set the title on a dimmed photo** | 53% of slides; 35% of pictures bleed; rectangles 383 slides, rounded 171, circles 143 | breaks on amount; the structures exist |
| 8 | One surface style and one icon style per deck, both bolder than a faint card with a small chip (a deck may carry two icon styles with separate jobs) | flat fills, no shadows, one radius (4.7 pt); solid chips in 39 notes, bare glyphs in 22 | breaks: one card, one chip, neither set by the theme |
| 9 | Data says one thing: one highlight and the takeaway beside the chart (the best supported device in the study). **Small legends still exist** | chart is the most frequent kind (326 slides) | partly: `chart-beside`, `highlight` exist; full chart furniture by default |
| 10 | Openers, dividers, statements and closings are their own slides; dividers are not always solid fields | cover titles 60-110 pt; lone numerals to p90 84 pt | partly: records exist; 56 pt cap |

One warning about the evidence itself: of 51 example slides picked for these devices, 31 were right as written or with
a small fix (61%); all eight picked from notes without the picture were off (**seen**, `verify.md`). Slide numbers
cited from notes cannot be trusted without the picture. The principles do not depend on them; a later reader of
`picks.json` should use `picks-corrections.json`.

### 2.3 Slide-kind playbook, in short

The 12 most frequent kinds (**measured**, slide rows of both rounds) with the treatments that recur (**seen**). OPF has
a record for every kind; it lacks the second and third treatment of each.

| Kind (slides) | Treatments | OPF record today |
| --- | --- | --- |
| chart (326) | chart with a takeaway panel; two to four thick bars with the value inside; one annotated line | `chart-beside` yes; panel surface, axis-free look, ring and bracket no |
| list (236) | heading column beside the list; hairline-ruled rows; icon list | ruled rows yes (`listStyle: rows`); side title no; chip fixed |
| metrics (236) | tile board with label above value; bare numbers under one rule; a share as ring, pictogram or dots; one number | bare numbers yes; tile style, ring, pictogram no |
| picture-text (209) | half split, alternating sides; three columns; an icon at picture size | yes, except the icon size |
| cards (203) | icon row without cards; tinted cards in a ramp; bento with pictures | `pillars` draws boxes and a small chip; no ramp; no spans |
| title (200) | half split; title on a plate over a photo; color field with a heavy title | structure yes; 56 pt cap; no plate option |
| diagram (199) | quiet figure with one accent; thin-ring cycle or hub; funnel with side notes | every node filled; no emphasis; no side notes |
| timeline (135) | stems on alternating sides; gantt with labels inside | alternating labels yes in 0.37.1; stems, end caps, inside labels no |
| closing (128) | mirror of the cover; half picture, half field | yes |
| statement (117) | sentence with one accent phrase; beside a picture; lead-in and punch line | yes; sizes fixed |
| process (102) | chevrons with the last one lit; growing arrows | one fill, no emphasis; arrows no |
| agenda (92) | numeral and hairline bar; beside a picture; badges | badges yes; marker style not an option; no media region |

### 2.4 Fonts and pairings

What the decks use (**measured**, `out2/fonts/fonts.md`; 92 text families): Roboto 50 decks, Source Sans 42, Lato 21,
DM Sans 16, Montserrat 16, Inter 14, Playfair Display 10, Raleway 9. One sans for everything in about 100 decks, two
sans families in about 40, a serif or slab display over a sans in about 30, a mono voice in 13 (**seen**). Weights
500 and 600 are in wide use (Source Sans 600 in 18 decks, Montserrat 500/600 in 7 and 8, Inter 500/600 in 7 and 6).

What OPF has (**measured**): 22 vendored families plus peers, all under verified open licenses; the packs are mostly
400 and 700. 93 font schemes, 29 of them Latin: every one names one family for heading and body or a display cut of
it; **none pairs a serif heading with a sans body, none has a mono voice, none can say a heading weight.** Of 200
decks, 27 have a pair with an exact OPF scheme.

Pairings to add, all from bundled faces (heading / body; **inferred** fit): Playfair Display / Source Sans 3; Lora or
EB Garamond / Figtree; Bitter / Roboto; Libre Caslon Text / Work Sans; Montserrat / Source Sans 3; Bebas Neue /
Source Sans 3; Anton or Archivo Narrow / Work Sans; Red Hat Display / Red Hat Text; Raleway / Source Sans 3;
Poppins / Open Sans; Roboto Mono with Roboto; Figtree and Roboto as one-family schemes with weight contrast.

Licenses as verified on 2026-12-03 (`out2/fonts/licenses-web.md`):

| Family | License | Source | Bundle? |
| --- | --- | --- | --- |
| Inter | OFL-1.1, Reserved Font Name | primary (the family's own repository and license page) | yes |
| DM Sans, Sora, Manrope | OFL-1.1 | primary | yes |
| Lato | OFL-1.1, Reserved Font Name | secondary listing | yes, after reading the license file in the bundling PR |
| Roboto Slab | Apache-2.0 | secondary | same |
| Space Grotesk, Space Mono, Epilogue, Geist, Schibsted Grotesk, Jost | OFL-1.1 | secondary | same |
| Satoshi, Cabinet Grotesk | not one of OPF's four licenses (**inferred**) | | never |

`standard.md` and `fonts.md` still mark these as unverified; `licenses-web.md` is later and wins.

---

## 3. Existing assets

### 3.1 What OPF has, against the standard

Counts **measured** in the repository checkout at 0.37.1 on 2026-12-03 (directory listings) and in
`round1/out/assets-inventory.md`.

| Asset | What there is | Against the standard |
| --- | --- | --- |
| Themes | 3: `minimal` (engine default, navy), `classic` (white), `bold` (white, condensed heading). A record holds a ground slot, a scheme, a font scheme and four variants; none sets the `design` block the schema allows | 3 themes for 10 families. No theme sets a surface, chip, mark, radius, margin or weight, because no such keys exist |
| Color schemes | 14, each with `#000000`, `#FFFFFF` and six accents; two are the same six grays | body contrast 16.3-18.4 against 9.3; no tinted neutral; "one accent with tints" only by accident (`deep-purple`) |
| Font schemes | 93 (29 Latin) | no serif over sans, no mono voice, no weight |
| Fonts | 22 vendored families, 66 packages, 197 faces, all open | the dataset's 500 and 600 cuts and three of its top six families are missing |
| Layouts | 38 records with one preview each | a record for each of the 12 kinds; no side-title content layouts, no board; samples measure body 28 pt, ratio 1.45, 3 size steps, 0 pictures |
| Examples | 161 decks (101 gallery, 60 technical) and 3 Markdown decks; 100 of the 101 gallery decks are one generated skeleton | 1 ground, 0 switches, furniture on every slide; 0 photographs |
| Starter (`opf create`, MCP editor) | one slide, two words, title and body at 56 pt on navy | 93% empty; the first thing a new user and a model see is the look of none of the ten families |
| Docs and skills | `docs/slide-design-principles.md` asks for 24-28 pt body | the dataset's body is 17 pt |
| pptx.gallery | presents the published package; theme cards are drawn mock-ups | no real deck is shown per theme |
| Layout harvest | 199 items, most done | measured against one tool's output on generated content; no item for themes, schemes, pairings, pictures or rhythm |

### 3.2 What changed since round 1

- **Catalog: nothing.** 0.37.1 changed no catalog record. On `main` today there are still 38 layouts, 3 themes, 14
  color schemes, 93 font schemes, 2 icon sets, 161 example decks and 22 vendored font folders (**measured**). No theme
  record carries a `design` block.
- **Layout harvest: no new rows.** The burndown still ends at LH-199. The items this plan leans on are unchanged:
  LH-188, LH-189 and LH-101 (display growth) in progress; LH-190 and LH-191 open; LH-16 in review.
- **New on `main` since 0.37.0** (none of it design defaults): the PowerPoint driver for `pnpm native powerpoint` and
  its first baseline of known differences (NT-16); the FR-07 row closed (table color scale and the half gauge shipped
  in 0.37.0); a fix for native body alignment, weight and color in PPTX export; a Keynote reader for native testing;
  two MCP viewer changes. Useful here: the PowerPoint pass that every DD step asks for now has one command.
- **Measured again, not changed**: the OPF columns of the comparison are the same at 0.37.1 as at 0.37.0. The
  default deck with no `design` draws no footer, page number or label (**measured** in the proof), so the furniture
  gap belongs to the examples and the generator, not to the engine.
- **One thing found that round 1 did not know**: a theme record can carry a dark default ground by its ground slot
  alone, and the PPTX master follows it (`night` in the proof, **measured** from the XML). One fewer format need.

---

## 4. The theme proof

Question: can the six wave 1 themes be built from records alone in OPF 0.37.1? Seven decks carry the same ten slides
and the same words on an invented subject (18 words a slide); only records differ. No overlays, no run styling, no
per-slide design except the role variant. All validate with 0 errors and 0 warnings; the PPTX files hold native
charts and pictures (**measured** from the XML; not opened in an application). Builder's notes: `proof2/notes.md`;
numbers: `proof2/metrics.md`; my review: `proof2/review.md`.

Pictures: `proof2/overview-default.png` (the untouched default), `proof2/overview-<theme>.png` for each theme, and
`proof2/compare/01-cover.png` to `10-closing.png` (all seven side by side, slide by slide).

| Theme (picture) | Family | Verdict (**seen**) | What it proves | What blocked it | Record fix or format item |
| --- | --- | --- | --- | --- | --- |
| `gazette` (`proof2/overview-gazette.png`) | E | reaches it, nearly; the best of the six | cream and a deep green, serif over sans, hairline rows and a one-highlight chart come from records; serif numerals in metrics already work | old-style figures in the heading face; the label replaces the rule and moves the title | record fix now: the quieter serif pairing as the default; a numeral-style key later (not in the format list) |
| `night` (`proof2/overview-night.png`) | C | mostly | a theme record alone gives a dark deck, its light break slide and a dark PPTX master | too much accent: solid discs and every large value in citron; divider ground too near the charcoal | F4 (ring or bare-glyph markers), F7 (metric value color); record fix now for the divider ground |
| `studio` (`proof2/overview-studio.png`) | A + B | partly: a recolored default | tone by role works from records: 4 switches, contrast 11.0 | no mark on six of ten slides (the rule draws above the title, on role layouts only); 42 pt cover; default chips and margins | F6, then F3, F4, F19 |
| `tonal` (`proof2/overview-tonal.png`) | G | partly | grounds of one hue; the only chart whose muted bars are tints of the scheme | theme `contentBox` cards everything, hides the agenda badges, caps metric values at 57 pt; no stepped tints | record fix now: drop `contentBox`; F1 and the ramp rule (DD-35). **The indigo colorway is too close to one dataset deck by eye; do not lead with it** |
| `duet` (`proof2/overview-duet.png`) | B | partly | the strongest rhythm: 6 switches, dark share 0.40 | same-tone cards where the family uses opposite-tone tiles; `contentBox` breaks the agenda | record fix now: drop `contentBox`; F1 with a variant on the surface |
| `plain` (`proof2/overview-plain.png`) | I | no | the neutral palette and the full-bleed closing | a picture-carried look with two pictures; titles drawn at 700; a page number too small to read, drawn over pictures | content: the picture set (DD-10); then F5 and the 500 cut, F20 |

What every theme closes against the default (**measured**): luminance SD 0.044 to 0.36-0.40 (night 0.20 and plain
0.25 by design); switches 0 to 4-6; body contrast 17.5 to 7.3-12.4, each inside its family's range after one tuning
pass; 4-5 text colors instead of 2.

The metrics left, on all seven decks, with the cause (**measured**; cause **inferred** from the renders):

| Gate | Measured | Cause | Item |
| --- | --- | --- | --- |
| Left margin 48-100 | 43.2 everywhere | engine default; no key | F19, DD-20 |
| Title x SD at least 67; same title box at most 0.5 | under 1 pt; 0.75 | every layout puts the title top-start | L3, DD-09 |
| Body 15-19; title/body 1.9-2.6 | 21-28; 1.45-1.93 | short bodies grow | see P0.4 in section 5 |
| Cover title at least 60 pt | 40.5-42 | cover title size; no key | F3, DD-24 |
| Lone numeral at least 84 pt | 86.7; 57 on duet and tonal | `contentBox` caps the value | F1, DD-24 |
| Corner radius is the theme's | 6 pt everywhere | no key | F1 |
| Heading weight | 700 everywhere | no key; 500 and 600 cuts not bundled | F5, DD-03 |
| Pictures on 0.40 of slides | 0.2-0.3 | the content set has two picture slides | not a theme result |

What the proof changes in the plan:

- **"Six themes buildable from records today" is three.** `gazette`, `night` and `studio` can ship from records with
  the fixes named; `duet` and `tonal` wait for F1 to be their families; `plain` waits for the picture set.
- **`contentBox` as a theme default is harmful** (agenda numerals at 1.12-1.16:1 with no validation finding). The plan
  named it as the stopgap for `duet` and `tonal`; drop it.
- **A rule key exists** (on a layout record's title region). It draws above the title, only on the four role layouts,
  and a label replaces it. The plan's "the rule needs F6" stands, for a different reason than the plan gave.
- **`studio`'s dark share range (0.10-0.25) contradicts its own role map**, which gives 0.30 at ten slides. Change the
  range.
- **Hue distance was checked only between the six themes.** The check against each dataset deck (DD-01) was not run,
  and by eye one colorway fails it.

---

## 5. The plan

The plan is `out2/rec/defaults-plan.md` (35 steps, DD-01 to DD-39, with targets, evidence, effort and "done when");
`out2/rec/index.md` places them beside the 65 format and engine items. This section presents it and marks where the
proof review changes it.

### Phase 0: decisions for the owner

**P0.1 Photographs in the default catalog and examples**

- **A. About 60 photographs, public domain or CC0 only, in their own package** (recommended)
  Pictures are the largest numeric gap (0.53 of slides against 0.17) and two families cannot exist without them; each file gets a manifest record like a bundled font.
- **B. Generated artwork only**
  No license work; the picture-carried and documentary looks stay out of reach (the proof's `plain` shows it).
- **C. Artwork now, photographs when ready**
  Starts at once; costs a second pass over every showcase deck.

**P0.2 The engine default theme**

- **A. `studio`: light, one accent, two-ground rhythm** (recommended)
  Families A and B are 79 of 200 decks; navy on one tone is the look of none of the ten. Ship it knowing it is a recolored default until F6 and F3 land.
- **B. Keep `minimal` and add themes beside it**
  No change for callers; every new user and model still starts outside the standard.
- **C. An editorial serif default**
  The proof's best theme, but a serif default is a stronger taste statement than a default should make.

**P0.3 How many themes, and the three there are**

- **A. Nine in two waves; `minimal`, `classic`, `bold` replaced by successors** (recommended, with one change)
  Three themes leave 91 decks' looks uncovered. Change from the proof: wave 1 lands in the order `gazette`, `night`, `studio`; `duet` and `tonal` after F1; `plain` after the picture set.
- **B. Nine, and the old three stay**
  Twelve themes with three below the standard on the same page.
- **C. Four themes**
  Less work; covers 116 decks.

**P0.4 Type scale of the designed defaults**

- **A. Body 16-18, title 36-40, ratio 1.9-2.6; no "talk" density** (recommended)
  The dataset body is 17 and the gallery decks already measure 16 and 2.53.
- **B. Round 1's version with a larger "talk" density**
  A second set of gates for a need the dataset does not show.
- **Open point from the proof (yours to judge from a picture)**: the plan says the gap is only thin sample content. The proof deck has the dataset's word count and still measures 21-28 pt body, because short bodies grow. Either a body ceiling near 20 pt on ordinary content slides (statements and lone numbers keep growing), or the gate is widened. I recommend the ceiling as a theme choice, shown as a before/after sheet first (**inferred**).

**P0.5 Furniture**

- **A. Off by default; each theme names one small mark** (recommended)
  100% against 7% page-number recurrence; the pictures show one small recurring mark as the norm and never a band.
- **B. Off, no mark at all**
  Simplest; loses the device most themes need to look finished (the proof's `studio`).
- **C. Keep today's footer, number, label and logo tile**
  Fails the edge and furniture gates on every slide.

**P0.6 Soft text and tinted neutrals in every default scheme**

- **A. No default scheme has `#000000` or `#FFFFFF`; contrast 7-13:1 on light, 11-15:1 on dark, never under AA** (recommended)
  All 14 schemes measure 16.3-18.4 against 9.3; the proof reached every family range in one tuning pass.
- **B. Only the new themes' schemes**
  Smaller; the old schemes stay below the standard on the color page.

**P0.7 Fonts to add**

- **A. The 500 and 600 cuts of bundled faces first, then Inter, DM Sans and Lato** (recommended)
  Every proof heading was drawn at 700 where the theme asked for 500 or 600; the three families are 51 decks' faces and are open (Lato to confirm from its license file).
- **B. Weights only**
  Enough for the nine themes.
- **C. Everything open in the top 20**
  Widest coverage; pack size and tracker work for faces used by 3-6 decks each.

**P0.8 Where the showcase lives**

- **A. `examples/showcase/<theme>/`, one deck per theme, first everywhere; the generated corpus stays as coverage** (recommended)
  One generated skeleton against ten families and 12 kinds.
- **B. Replace the corpus**
  Cleaner; loses test coverage.

**P0.9 Which program**

- **A. A new program "Design defaults" (DD)** (recommended)
  Layout harvest has no item for themes, schemes, pairings, pictures or rhythm. One thing to settle: the format list also proposes a DD program, for engine default changes; make it one program with one burndown.
- **B. Fold into layout harvest**
  One program fewer; mixes records and content with composition work.

**P0.10 A default look comes from records**

- **A. Showcase, starter and samples use records and composition only; everything exports native** (recommended)
  27% of dataset slides are reachable only by drawing (**inferred** from 99 **measured** recreations); a showcase drawn with overlays shows a standard nobody reaches by naming a theme. The proof held to this.
- **B. Allow overlays where a format item is missing**
  Better pictures sooner; the gap between showcase and theme returns.

### Phase 1: records and content, no format change

| Step | What | Depends on |
| --- | --- | --- |
| DD-01 | Color schemes as tinted neutrals, one accent, tints and a ramp: one per theme; the 14 reworked or retired | P0.6 |
| DD-02 | Twelve serif-over-sans, display and mono pairings from bundled faces; two one-family schemes | DD-03 for 500/600 |
| DD-03 | 500 and 600 cuts for five bundled families, light and black cuts, then Inter, DM Sans, Lato | P0.7; F5 to ask for a weight |
| DD-04 | `studio`, the new default; replaces `classic` | P0.2, P0.3, DD-01, DD-02, DD-05 |
| DD-05 | Tone follows role: dark variant on `cover` and `closing`, tint on `quote`; generator and examples use the role layouts | none |
| DD-06 | Furniture off in generator, starter and examples; one mark per theme | P0.5; F6 for a rule under the title |
| DD-07 | Wave 1 themes. **Changed order**: `gazette`, `night` now; `duet`, `tonal` after F1; `plain` after DD-10 | DD-01, DD-02, DD-04 |
| DD-08 | Starter deck: seven slides on `studio` for `opf create`, the MCP editor and the first-deck guide | DD-04, DD-10 |
| DD-09 | Second treatments as records: `list-beside`, `metrics-beside`, `cover-split`, `section-picture`, `agenda-beside`, `numbers` | none |
| DD-10 | Picture set, manifest and license check | P0.1 |
| DD-11 | One showcase deck per theme, 12-14 slides, records only | DD-04 to DD-10 |
| DD-12 | Layout samples with real content on `studio` | DD-04, DD-10 |
| DD-13 | Gallery corpus on the new themes with fewer words; slide-kind galleries | DD-04 to DD-10 |
| DD-14 | The design standard for authors and models (skill reference, docs, MCP prompt) | DD-04, DD-11 |
| DD-15 | `check:defaults-metrics` with the targets file | DD-11 |
| DD-16 | Review sheet and PowerPoint pass for every theme, sample and showcase PR | none |
| DD-17 | pptx.gallery, openpresentation.org and the README lead with the showcase | the release with DD-04 to DD-13 |

Added by the proof review, inside DD-01: run the hue-distance check against every dataset deck before any hex is
final, and pick `tonal`'s lead hue after it.

### Phase 2: engine defaults

| Step | What | Depends on |
| --- | --- | --- |
| DD-20 | Clean edges with no furniture: no reserved bottom band, title at the top margin, wider side margins | DD-06; F19 for per-side values |
| DD-21 | The label above a title is untracked by default; tracked capitals only when the theme says so | F5 for the style keys |
| DD-22 | Charts say one thing by default: fewer axis titles and gridlines; `highlight` mutes to a tint of the scheme, not a fixed gray; pale authored tints are not darkened | F8, F9 |
| DD-23 | Tables: hairlines, tall rows, a soft header | F13 |
| DD-24 | Display sizes: short cover titles reach 60 pt and more, a lone numeral 84 pt and more | F3; LH-188, LH-101 in progress |
| DD-25 | Quiet arrangements: pale or outlined nodes, one in the accent | L2 for per-node style |
| DD-26 | The contrast check judges text against the panel or card it sits on | none |
| DD-27 | Info findings for one background tone over eight slides, one title box on most slides, over 40 words | none |

Added by the proof review: the validator is silent on text drawn at 1.12:1 inside a theme card (the agenda numerals);
that belongs with DD-26.

### Phase 3: theme work that waits for a format item

| Step | What it gives | Depends on |
| --- | --- | --- |
| DD-30 | A theme style block: surface, chip, marker, title mark, label voice, picture cut, metric style, heading weight, set once | F1, F4, F5, F6, F7 |
| DD-31 | Icon styles: large solid chip, bare picture-size glyph, outline ring, one color per item | F4 |
| DD-32 | Metric treatments: label above value on a tile, change pill, ring, pictogram row | F7, F23 |
| DD-33 | Tile boards: unequal spans, one dominant tile, title in a tile | F11, F1, F17 |
| DD-34 | Takeaway surface: a full-height panel or tall card beside a chart; a foot band | F1 on a region |
| DD-35 | Tint ramps across sibling cards, bars and steps | F1 plus an engine rule |
| DD-36 | Timeline looks: stems, edge-to-edge axis, end caps; gantt labels inside bars | L4 |
| DD-37 | Wave 2 themes: `blocks`, `pastel`, `glow` | a role-to-ground map in the theme; F15; DD-30 |
| DD-38 | Picture architecture: thin margins on chosen sides, a plate under a cover title, one treatment per theme | F10 |
| DD-39 | Quote and logo stages | F16 |

Order inside the format list that serves the defaults best (**inferred** from the proof): F6 and F3 first (they finish
the default theme), then F4 (it changes agenda, list and card slides in every theme), then F1 (it unblocks `duet`,
`tonal` and the takeaway panel), then F19 and F5.

### Keeping the standard

| Check | What it does |
| --- | --- |
| `check:defaults-metrics` | measures every showcase deck, the starter, the samples and the corpus medians against the targets file, with each theme's family ranges; fails outside a gate; runs as a CI leg when examples, the gallery or the composition engine change |
| Targets file is owner-gated | a change to the targets needs the owner's approval in the PR |
| `check:scheme-structure` | no `#000000` or `#FFFFFF` in a default scheme; contrast inside the gate; ramp steps |
| `check:picture-licenses` | every bundled picture has an allowed license record |
| `check:showcase-native` | showcase and starter validate with no warnings, use no overlay-drawn structure and export native |
| Goldens | showcase decks join the render goldens, regenerated only through the golden workflow |
| Review sheet | every new or changed theme, sample or showcase slide: render, principle, numbers, "resembles a dataset slide?", verdict; attached to the PR, never in `main` |
| PowerPoint pass | `pnpm native powerpoint` on every showcase deck and the starter before merge; Keynote and Impress at release |
| Model-written decks | five fixed briefs through the MCP prompt, measured with the same check, at each release |
| Re-measuring | the dataset stays in the study folder; only numeric ranges enter the repository |

Content and picture policy, unchanged: an invented organization and subject per deck, outside the dataset's topics;
only public domain or CC0 photographs with a manifest record, commissioned photographs, or artwork generated by
scripts in the repository; invented logos; a "yes" to "resembles a dataset slide?" blocks the merge.

---

## 6. What round 1 got wrong about defaults

Round 1 read 17 decks, and they were the busier, more decorated end of the 200 (**measured**).

| Round 1 said | 200 decks say | Consequence |
| --- | --- | --- |
| G10: OPF slides are under-filled; the dataset is half empty with 35 words | 61% empty and 24.5 words; OPF gallery decks are 64.5% empty with 36 words | **Wrong for gallery examples.** They match on air and carry too many words. Only samples and the starter look bare, for another reason: few large blocks |
| G15: pictures are square-cut and untreated; round them | plain rectangles 383 slides, rounded 171, circles 143 | **Square corners are not a defect.** What remains: one cut and one treatment per deck |
| Pictures on 60% of slides at 22% of the area; about 80 photographs | 53% of slides, median area 6%, mean 20% | targets and the picture set shrink (about 60) |
| Body 15 pt, title/body 2.5; add a "talk" density | 17 pt and 2.08 | G09 holds only for samples and technical decks; no second density |
| Left margin 37.5 pt is the anchor | 59 pt (37.5-124); 37.5 is the floor | OPF's 43.7 is now on the small side |
| 12 fill colors as a target | 9 | the structure matters (tinted neutrals, one accent, a ramp), not the count |
| Titles are capped too low in general | OPF's 40.5 pt title is above the dataset's p90 | only covers, statements and lone numbers are capped |
| Four themes | ten families | nine themes in two waves |
| Letterspaced capitals are an error | a dozen decks track small labels | a theme choice, off by default |
| Furniture off | one small mark is the norm | each theme names one mark |
| Phase 3 is "referenced only" | a default look must come from records | Phase 3 is theme work with named format needs |
| The round 1 proof: an editorial look reached from records | confirmed: `gazette` is again the closest | and the plan's "serif numerals need a format item" was wrong; they work, only lining figures are missing |

And three things the second edition's own first draft got wrong, caught by the pictures: "one accent" for six families
(a quarter carry a second), "data slides are light" (only in light decks), "titles never on a scrim" (as many are).

What round 1 got right and 200 decks made stronger: one background tone (G02), one composition (G04), furniture
(G05), one skeleton for 100 examples (G06), maximal contrast (G07), one card and one chip (G11), no pairing (G12),
crowded edges (G13), charts with full furniture (G14).

---

## 7. Limits

- **The proof is ten slides, one content set, six themes, one pass.** It was reviewed from overview and compare
  sheets at reduced size; no per-slide render, PDF or PPTX was opened by the reviewer, and nothing was opened in
  PowerPoint, Keynote or LibreOffice Impress. PPTX claims are XML-level.
- **"Too close to a dataset deck" was judged by eye against ten contact sheets**, not measured against 200 palettes.
  The one finding (`tonal` in indigo) and the two to check (`duet`'s dark ground, `tonal` in moss) need the DD-01
  distance check.
- **Family corrections cover 96 of 200 decks**; the other 104 rest on notes. Family medians were not re-run after the
  corrections, so the per-family gates for E, I and J are provisional.
- **Font-name metrics are unreliable for 80 decks** (unnamed font programs); families, faces and bold share use the
  120 clean decks. Charts and tables are not scored by the metric script.
- **Licenses**: Inter, DM Sans, Sora and Manrope from primary sources; Lato and seven others from a secondary listing;
  Satoshi and Cabinet Grotesk **inferred** as not bundleable. No photograph source was checked.
- **Not checked**: whether the engines draw a 500 or 600 cut when the file exists; whether Lora draws lining figures
  in the bundled cut; why the rule does not draw on content layouts; the live sites.
- **Source files disagree in places** (which one this report follows):
  - slide totals: 2,833 (`standard.md`, `comparison.md`), 2,755 (`format-engine.md`, `index.md`), 2,557 round 2 rows; each is a different count and none is labeled as such where it is used;
  - family counts: `standard.md` has the counts before corrections (and "58, 51, 91 decks" by counterpart from them), the plan the counts after; this report gives both;
  - the title rule: the plan and `standard.md` say a theme rule "needs F6" or is "one fixed rule on some layouts"; the proof found a `rule` key on layout title regions (above the title, role layouts only), as `format-engine.md` describes; this report follows the proof;
  - lining figures are cited as "round 1's F4"; F4 now means chips, and no second-edition item covers numeral style;
  - `plain`: the plan's row says white and near-black text; P0.6 forbids `#FFFFFF` and family I's contrast needs a dark gray; the proof followed P0.6;
  - the plan files Phase 2 steps as layout-harvest items; `index.md` lists DD-20 to DD-27 under DD; and `format-engine.md` proposes a DD program of its own for engine defaults;
  - `proof2/notes.md` says every theme beats the default on T1-T4 and T11; `proof2/metrics.md` shows five exceptions; and its ground table lists the card tint as the ground on four slides of `duet` and `tonal`.
- **This report used read-only access** to the study folder and the repository checkout. One slip against the brief:
  two read-only `git log` commands were run in the checkout to see what is new on `main`; nothing was changed.
- Nothing from the dataset is reproduced here or proposed for OPF: no palette, picture, wording, decoration or
  composition. Only numeric ranges and structures seen in many decks.
