# Review of the theme proof (round 2)

Reviewer: the design lead for Report 2, second edition. Everything here is **seen** unless a number is quoted from
`metrics.md` or `notes.md` (then **measured**, by the builder) or I say **inferred**.

What I opened: all seven `overview-<deck>.png`, all ten `compare/NN-<slide>.png`, and ten dataset contact sheets for
the family looks (`px/sheets/`): E111 (A), E126 and E074 (B), E056 and E081 (C), E123 (E), E103 and E110 (I), E015 and
E102 (G). I did not open a per-slide render at full size, a PDF or a PPTX, and no application.

## The short version

| Theme | Family | Reaches the family's look? | The one thing that holds it back | Kind | Too close to one dataset deck? |
| --- | --- | --- | --- | --- | --- |
| `gazette` | E | **Yes, nearly.** The best of the six | Old-style figures in the heading face (in a title and in all metric values) | Record fix now (change the pairing); a numeral-style key later | No |
| `night` | C | **Yes, mostly** | The accent is drawn as solid discs and as every large value; the family uses it as a line | Format: F4 (marker and chip style), then F7 (metric value color) | No |
| `studio` | A + B | **Partly.** Clean, but it reads as the old default in new colors | No mark and no display size: the rule is above the title and only on four role slides; the cover title is 42 pt | Format: F6 (rule under the heading), with F3 (display titles) right behind | No |
| `tonal` | G | **Partly.** Grounds and chart yes, surfaces no | One faint card around every body; no stepped tints; agenda badges lost | Record fix now (drop the theme's `contentBox`); then format F1 (surface) and DD-35 (ramp) | **Yes, by eye: the indigo colorway** (see below) |
| `duet` | B | **Partly.** The two-ground rhythm yes, the inverted tiles no | The stopgap `contentBox` puts same-tone cards around everything | Record fix now (drop `contentBox`); then format F1 (a surface with a `variant`) | Dark ground to be checked (see below) |
| `plain` | I | **No** | It is a picture-carried look with two pictures; and its titles are heavy | Content: the picture set (DD-10) and picture layouts; then F5 (weights) | No |

Order by how convincing each is today: gazette, night, studio, tonal, duet, plain.

All six are clearly better than the untouched default (`overview-default.png`): the default is navy on nine of ten
slides with a black statement and closing, and no slide in it tells a reader what kind of slide it is. In every theme
the cover, the divider, the statement and the closing can be told apart from the content slides at thumbnail size. That
is the proof's main result and it is real.

## What all six share (not a theme problem)

These show on every overview and no theme record can change them. They decide more of the picture than any hex value.

1. **The cover is timid.** A 42 pt title sits low in a narrow color column beside the picture; family covers set
   60 to 110 pt (**measured** in the standard). Format/engine: **F3** (display titles keep their asked size), DD-24.
2. **Every content slide has the same skeleton**: title top-start, body under it. Title x SD is under 1 pt
   (**measured**). Records: L3 and the plan's DD-09 second treatments (heading column beside the body).
3. **Short bodies grow too large.** On the picture slide the paragraph is nearly as large as the title, and the agenda
   and closing lines are 28 pt (**measured** 21 to 28 pt body against a 15 to 19 gate). The content has 18 words a
   slide, inside the dataset's range, so this is not thin sample content. It is an engine default (see the P0.4 remark
   in the report).
4. **The three cards float.** Small cards with a tiny tinted chip above each sit in the upper middle and leave the
   lower half of the slide empty, on all seven decks. The chip is the fixed default (**F4**); the cards do not take
   the body height (LH-165 says icon cards should; `pillars` does not here).
5. **The margins are the engine's** (left 43.2 pt everywhere, **measured**): **F19**, DD-20.
6. **Headings are all drawn at 700** (**measured** by the builder): **F5** plus the 500 and 600 cuts (DD-03).
7. The cover subtitle breaks so that the second line starts with the separator dot (default, studio, night, plain,
   tonal): E10.

## Per theme

### `gazette` (family E): reaches it

- **What works**: cream and a deep green, a brick accent used once per slide, a high-contrast serif over a plain
  sans, hairline rows, a small label over three titles, the brick bar in a chart of warm gray bars. Next to the E123
  sheet it has the same kind of calm (cream grounds, serif numerals, regular rhythm) without that deck's palette or
  devices. The rows slide and the chart slide are the two best slides in the whole proof.
- **Holds it back**: the heading face draws old-style figures. In the chart title and in the metric values the digits
  sit at uneven heights and read as a defect at display size. **Record fix now**: make the quieter serif pairing (the
  plan's variant, Lora over a sans) the default and keep Playfair as the variant; whether Lora draws lining figures in
  the bundled cut is **inferred**, check it on a sheet. The lasting answer is a numeral-style key, which the
  second-edition format list does not carry (the builder cites "round 1's F4"; F4 is now chips).
- **Also**: the label above a title removes the rule and moves the title down, so three slides differ from the other
  three content slides (title y 69 pt, **measured**); either every content slide gets a label or none does. The cards
  want square corners (radius is not a theme key: F1). The divider and closing are the same flat green field; one of
  them should carry a picture half (a record, `section-picture` in DD-09).
- **Too close?** No. Cream with a serif is the family; the green and brick pair and the compositions are OPF's.

### `night` (family C): mostly reaches it

- **What works**: a warm charcoal, off-white text, one citron accent, one light stone break slide, hairline rows, a
  gray picture, cards one step off the ground. It sits well beside the E056 and E081 sheets (dark, flat, one accent, a
  short rule) and shares no hue with them.
- **Holds it back**: the amount of accent. Four solid citron discs on the agenda, three solid chips on the cards, three
  large citron values on the metrics slide and a citron value beside the chart. The family (and the plan's own row)
  uses the accent as a line, a dot, a glyph and a numeral. **Format: F4** (an outline ring or a bare glyph as the marker
  and chip style); then **F7** (metric values in the text color with one in the accent).
- **Record fixes now**: the divider and closing ground is one small step from the charcoal and cannot be told from it
  (the metric merges them too); move `dark2` further, or put the divider on the light stone. Secondary text (the row
  descriptions) is small and dim; it is the smallest text in the proof.
- **Too close?** No.

### `studio` (families A + B, the proposed default): partly

- **What works**: a warm off-white, a blue-black ink, one teal; cover and closing on ink, divider on teal, statement on
  a pale tint. The rhythm is right (4 switches, **measured**) and nothing is harsh.
- **Holds it back**: it has no finish of its own. Family A is air, a wide margin, one small mark on every slide and
  large bare glyphs (the E111 sheet: an empty page, a small label, big line icons, one accent word). `studio` has the
  default's margins, the default's chips and no mark on six of ten slides: the rule draws above the title and only on
  cover, divider, statement and closing, and on the ink slides it falls back to the text color. **Format: F6** (rule
  under the heading, as a theme choice), then **F3** for the cover and **F4** for bare glyphs. Until those land,
  `studio` is a recolored default; that is still a large step up, and it is honest to ship it as such.
- **Record fixes now**: the muted chart bars are a neutral gray that belongs to no slot of the scheme (engine, DD-22),
  but the secondary text and the card tint can be tuned now; three cool grounds (ink, teal, pale teal) with a teal
  picture make the deck one temperature, so use the scheme's warm neutral for the statement ground.
- **The plan's range**: dark share 0.30 against the plan's 0.10 to 0.25 (**measured**). The teal divider counts as
  dark. Change the plan's range, not the theme: at ten slides the role map gives 0.30.
- **Too close?** No.

### `tonal` (family G): partly, and the colorway needs a second look

- **What works**: the grounds (deep, full, pale, near-white of one hue) and the chart, whose muted bars are tints of
  the hue. It is the only theme whose chart looks designed rather than grayed out.
- **Holds it back**: the theme's `contentBox` draws one faint card around every body: the agenda loses its numbered
  badges and its numerals vanish (1.16:1, **measured**), the rows, the picture paragraph and the closing lines sit in
  boxes, the metric values are capped at 57 pt, and on the tinted slides the cards are almost invisible. Family G is
  tiles in three or four steps of the hue with the key one saturated (the E015 and E102 sheets). **Record fix now**:
  drop `contentBox` from the theme. **Format**: F1 (surface) and the ramp rule (DD-35).
- **Also**: body text in the hue on a tint of the hue is the lowest-contrast body in the proof by eye (8.1:1
  **measured**, so it passes; it still reads soft at small sizes).
- **Too close?** **Yes, for this hue.** Indigo with a pale lavender ground and a deep navy shade is, by eye, the same
  hue region and the same three-step structure as the one-hue blue deck E015. The compositions and devices are not
  that deck's, but the palette as a set is close enough that I would not lead with it. The plan ships `tonal` in three
  hues; lead with the clay one, and run the DD-01 distance check (not run in the proof, by the builder's own note)
  before any of the three is fixed. The moss hue has the same risk against E102 (**inferred** from that sheet).

### `duet` (family B): partly

- **What works**: the alternation. Plum-black cover, divider, metrics and closing against off-white and a pale amber
  tint; six switches (**measured**). On the overview it has the strongest rhythm of the six, as the E126 and E074
  sheets do.
- **Holds it back**: the same `contentBox` problem as `tonal`, and here it also contradicts the family. Family B puts
  tiles in the opposite tone to the slide; `duet` puts amber-tint cards on off-white and slightly lighter plum cards on
  plum, which is family C's surface. The agenda badges are gone, the chart and its takeaway sit in two boxes, the
  metric values shrink to 57 pt inside tall empty cards. **Record fix now**: drop `contentBox`; `duet` is then a
  two-ground deck with no surfaces, which is acceptable. **Format: F1** with a `variant` on the surface.
- **Also**: picture sides do not alternate (a per-slide `mirror`, not used in the proof); the bright amber on dark has
  to be repeated on every dark slide (no theme rule).
- **Too close?** The accent pair is OPF's own. The plum-black ground alone is near the dark ground of E074 by eye; the
  accent there is a different hue, so the pair does not identify that deck, but include it in the DD-01 check.

### `plain` (family I): does not reach it

- **What works**: the neutral palette, the stone divider, the full-bleed closing, which is the best closing in the
  proof.
- **Holds it back**: family I is carried by pictures: 70% of slides, mosaics, rows of three to five, one picture and
  one sentence (the E103 and E110 sheets). With two picture slides `plain` is a gray deck with heavy titles, solid
  dark-gray agenda discs and a gray bar chart; it looks unfinished, not restrained. **Content, not format**: the
  picture set (DD-10) and a showcase that uses picture layouts on most slides. Then **F5** and DD-03 (the family's
  titles are never heavy; Work Sans has no 500 cut in the pack and everything is drawn at 700), F4 (no chips, bare
  gray glyphs) and F11 spans for mosaics.
- **Also**: the page number is too small to read and is drawn over the pictures (1.86:1, **measured**); the hairline
  above it cannot be said (F20 footer furniture style). As drawn, the mark is not a mark.
- **Too close?** No.

## Is any theme too close to a single dataset deck?

- **Compositions**: no. All seven decks use OPF's built-in layouts; no slide reproduces a dataset slide.
- **Decoration**: none taken. The only marks are OPF's rule, label and page number.
- **Palettes**: `tonal` in indigo is too close to E015 by eye and should not be the lead hue; `duet`'s dark ground and
  `tonal`'s moss hue go into the distance check. `studio`, `night`, `gazette` and `plain` are clear by eye against the
  ten sheets I opened. That is ten of 200 decks: the measured check in DD-01 (each theme's ground and accent pair
  against every dataset deck) still has to run before a hex value is final.

## What I would change in the proof's own files

- `notes.md`, first paragraph: "every theme beats the untouched default on T1-T4 and T11" is too round. `night` and
  `plain` miss the T1 and T2 gates, `duet`, `plain` and `tonal` have text under AA where the default has none, and
  `studio` and `plain` fall under the T11 shape-color gate (**measured**, `metrics.md`).
- `metrics.md`, ground table: for `duet` and `tonal` the rows and chart slides are listed with the tint as the ground.
  On the renders the ground is the near-white and the tint is the card. `notes.md` repeats it for `tonal` ("rows,
  cards, chart, metrics on `light2`"); only cards and metrics are.
- The family gates use `standard.md`'s medians from before the ten family corrections; E, I and J were not re-run.

## Verdict

Wave 1 as "six themes from records today" is three themes today: `gazette`, `night` and `studio` can ship from records
once the record fixes above are made, with their named format items as follow-ups. `duet` and `tonal` should drop
`contentBox` and wait for F1 before they are shown as their families. `plain` should wait for the picture set. The
four items that would move the whole set furthest are F3 (covers), F6 (the mark), F4 (chips and markers) and F1
(surfaces), in that order for the default theme.
