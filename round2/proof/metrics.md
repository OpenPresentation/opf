# Round 2 proof: metrics of the seven decks against the plan's targets

Every number below is **measured** by `round1/tools/metrics.py` (unchanged) on the seven PDFs in `pdf/` (rendered by the
published OPF 0.37.1 CLI). Gates and dataset columns are copied from section 2 of `out2/rec/defaults-plan.md`; family
ranges from `out2/patterns/standard.md` section 1. Built by `tools2/proof2/metrics_compare.py`; raw output in
`metrics/metrics.json` and `metrics/metrics-raw.md`. **x** = outside the gate. Sentences outside the tables are marked.

The seven decks carry the same ten slides and the same words (median 18 per slide); only records differ (the `default` deck has no
`design` and uses the built-in layouts that the six themes copy).

## Target table (T1-T13)

| id | metric | dataset median (p10-p90) | gate | default | studio | duet | night | gazette | plain | tonal |
|---|---|---|---|---|---|---|---|---|---|---|
| T1 | background luminance SD | 0.35 (0.09-0.44) | at least 0.25 | 0.044 **x** | 0.391 | 0.404 | 0.202 **x** | 0.361 | 0.249 **x** | 0.36 |
| T2 | dark/light switches | 4 (0-8) | at least 3 | 0 **x** | 4 | 6 | 2 **x** | 4 | 1 **x** | 4 |
| T3 | background colors | 3 (2-5) | 3-5 | 3 | 3 | 3 | 2 **x** | 2 **x** | 3 | 3 |
| -- | dark share | 0.26 (family ranges below) |  | 1 | 0.3 | 0.4 | 0.9 | 0.3 | 0.1 | 0.3 |
| T4 | body contrast (median) | 9.3 (4-14.9) |  | 17.5 | 11.0 | 10.7 | 12.4 | 8.95 | 7.32 | 8.14 |
| T4 | text under WCAG AA (char share) | 0.048 | at most 0 | 0 | 0 | 0.003 **x** | 0 | 0 | 0.002 **x** | 0.003 **x** |
| T5 | slides with a picture | 0.53 (0.33-0.78) | at least 0.4 | 0.2 **x** | 0.2 **x** | 0.2 **x** | 0.2 **x** | 0.2 **x** | 0.3 **x** | 0.2 **x** |
| T5 | mean picture area | 0.20 (0.08-0.42) | at least 0.15 | 0.09 **x** | 0.09 **x** | 0.09 **x** | 0.09 **x** | 0.09 **x** | 0.19 | 0.09 **x** |
| T5 | full-bleed pictures | 2 (1-6) | at least 2 | 2 | 2 | 2 | 2 | 2 | 3 | 2 |
| T6 | page-number recurrence | 0.07 (0-0.12) | at most 0.12 | 0.1 | 0.1 | 0.1 | 0.1 | 0.1 | 1 **x** | 0.1 |
| T6 | fixed eyebrow recurrence | 0.08 (0-0.17) | at most 0.17 | 0 | 0 | 0 | 0 | 0.3 **x** | 0 | 0 |
| T7 | bottom margin pt | 94 (55-132) | at least 55 | 125.7 | 104.4 | 103.5 | 119.6 | 102.9 | 21.8 **x** | 113.7 |
| T7 | top margin pt | 35.6 (33-82) | 33-60 | 52.6 | 51.6 | 51.5 | 52.5 | 50.9 | 51.6 | 53.3 |
| T7 | left margin pt | 59 (37.5-124) | 48-100 | 43.2 **x** | 43.2 **x** | 43.2 **x** | 43.2 **x** | 43.2 **x** | 43.2 **x** | 43.2 **x** |
| T7 | content title y pt | 31 (25-110) | at most 50 | 45.7 | 45.2 | 44.5 | 42.5 | 69.0 **x** | 46.0 | 41.2 |
| T8 | title x SD | 134 (67-200) | at least 67 | 0.3 **x** | 0.2 **x** | 0.4 **x** | 0.3 **x** | 0.5 **x** | 0.2 **x** | 0 **x** |
| T8 | title y SD | 73 (37-114) | at least 37 | 118.7 | 118.5 | 117.6 | 118.0 | 112.4 | 114.6 | 117.1 |
| T8 | same title box share | 0.26 (0.11-0.75) | at most 0.5 | 0.75 **x** | 0.75 **x** | 0.75 **x** | 0.75 **x** | 0.38 | 0.75 **x** | 0.75 **x** |
| T9 | body pt | 17 (14-19) | 15-19 | 28.0 **x** | 28.0 **x** | 28.0 **x** | 21.0 **x** | 28.0 **x** | 21.0 **x** | 21.0 **x** |
| T9 | title pt (content) | 37.5 (30-40.2) | 34-41 | 40.5 | 40.5 | 40.5 | 40.5 | 40.5 | 40.5 | 40.5 |
| T9 | title/body | 2.08 (1.67-2.78) | 1.9-2.6 | 1.45 **x** | 1.45 **x** | 1.45 **x** | 1.93 | 1.45 **x** | 1.93 | 1.93 |
| T9 | size steps | 11 (8-13) | at least 8 | 9 | 10 | 9 | 10 | 9 | 10 | 9 |
| T9 | caps tracking em | 0 (-0.03-0.03) | at most 0.03 | n/a | n/a | n/a | n/a | 0.08 **x** | n/a | n/a |
| T10 | words per slide | 24.5 (15-36.5) | 15-36 | 18.0 | 18.0 | 18.0 | 18.0 | 18.0 | 19.0 | 18.0 |
| T10 | text blocks per slide | 7.75 (3.5-10.5) | 4-10 | 3 **x** | 3 **x** | 3 **x** | 3 **x** | 3.5 **x** | 4 | 3 **x** |
| T10 | empty area (boxes) | 0.61 (0.42-0.77) | 0.45-0.75 | 0.794 **x** | 0.782 **x** | 0.443 **x** | 0.785 **x** | 0.794 **x** | 0.789 **x** | 0.432 **x** |
| T11 | shape colors | 9 (6-13) | 6-10 | 8 | 5 **x** | 7 | 6 | 6 | 4 **x** | 6 |
| T11 | text colors | 4 (3-6) | 3-5 | 2 **x** | 4 | 5 | 4 | 5 | 4 | 5 |
| T11 | text colors per slide | 2 (1-2) | at most 2 | 1 | 1 | 1 | 1 | 1.5 | 2 | 1 |
| T12 | corner radius pt | 4.7 (2.2-17.6) |  | 6 | 6 | 6 | 6 | 6 | 6 | 6 |
| T13 | cover title pt (4 words or fewer) | 60-110 seen | at least 60 | 42.0 **x** | 42.0 **x** | 40.5 **x** | 42.0 **x** | 40.5 **x** | 42.0 **x** | 42.0 **x** |
| T13 | big numeral pt | 37.5 (28.5-84) | at least 84 | 86.7 | 86.7 | 57.0 **x** | 86.7 | 86.7 | 86.7 | 57.0 **x** |
| -- | families / faces | 2 / 3 |  | 2 / 3 | 1 / 2 | 2 / 3 | 2 / 3 | 2 / 3 | 1 / 2 | 2 / 3 |
| -- | bold share | 0.17 (no Type 3) |  | 0.278 | 0.326 | 0.326 | 0.326 | 0.341 | 0.323 | 0.327 |

## Family gates (DD-07 "done when": dark share and body contrast inside the family's p25-p75)

| theme | family gate | dark share | in? | body contrast | in? | switches | in? |
|---|---|---|---|---|---|---|---|
| studio | A+B (plan: dark 0.10-0.25, contrast 9-11): dark 0.1-0.25, contrast 9-11, switches 3-5 | 0.3 | **no** | 11.0 | yes | 4 | yes |
| duet | B: dark 0.25-0.41, contrast 7-13, switches 5-8 | 0.4 | yes | 10.7 | yes | 6 | yes |
| night | C: dark 0.81-0.97, contrast 11.9-15.3, switches 0.5-5 | 0.9 | yes | 12.4 | yes | 2 | yes |
| gazette | E (plan: contrast 8-10): dark 0.02-0.32, contrast 8-10, switches 0-6 | 0.3 | yes | 8.95 | yes | 4 | yes |
| plain | I: dark 0.07-0.31, contrast 6.3-8.6, switches 1.5-5 | 0.1 | yes | 7.32 | yes | 1 | **no** |
| tonal | G (plan: contrast 6.7-9, dark about 0.3): dark 0.27-0.39, contrast 6.7-9, switches 3-7 | 0.3 | yes | 8.14 | yes | 4 | yes |

## Ground per slide (measured background color; D = dark under luminance 0.179)

Slides: 1 cover, 2 agenda, 3 section, 4 statement, 5 ruled rows, 6 three cards, 7 chart, 8 metrics, 9 picture + text, 10 closing.

| deck | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| default | #001741 D | #001741 D | #2873a6 D | #000000 D | #001741 D | #001741 D | #001741 D | #001741 D | #001741 D | #000000 D |
| studio | #12252e D | #f6f5f0 L | #0d6a6a D | #e1eceb L | #f6f5f0 L | #f5f5f0 L | #f6f5f0 L | #f6f5f0 L | #f6f5f0 L | #13252f D |
| duet | #291621 D | #f4f1ec L | #2a1621 D | #f2e6d0 L | #f1e5d0 L | #f4f1ec L | #f1e5d0 L | #3c2933 D | #f4f1ec L | #2a1621 D |
| night | #1b1b18 D | #1b1b18 D | #2a2926 D | #ddd8cc L | #1b1b18 D | #1b1b18 D | #1b1b18 D | #1b1b18 D | #1b1b18 D | #2a2926 D |
| gazette | #2e4933 D | #f4eee1 L | #2e4933 D | #e8dec6 L | #f4eee1 L | #f4eee1 L | #f4eee1 L | #f4eee1 L | #f4eee1 L | #2e4933 D |
| plain | #f9f9f8 L | #f9f9f8 L | #c5c0b4 L | #ecebe6 L | #f9f9f8 L | #f9f9f8 L | #f9f9f8 L | #f9f9f8 L | #f9f9f8 L | #19535c D |
| tonal | #1b225d D | #f5f5fa L | #3f4abf D | #e2e5f4 L | #e2e5f4 L | #e2e5f4 L | #e2e5f4 L | #e2e5f4 L | #f5f5fa L | #1c235d D |

## Reading the gaps

What the themes close (measured, against `default`):

- **Tone by role (T1-T3)**: background luminance SD 0.044 to 0.36-0.40 (studio, duet, gazette, tonal); switches 0 to 4-6; every theme has 2-3 grounds where the default is navy on 9 of 10 slides. Night (0.20, one tone) is the plan's exempt dark theme; plain (0.249, 1 switch) sits just under the T1 gate.
- **Body contrast (T4)**: 17.5:1 to 7.3-12.4:1, each theme inside its family range after one round of tuning (first pass: night 11.2, gazette 11.1, plain 10.7 were outside; the hex values were moved, see notes).
- **Colors (T11)**: 4-5 text colors and 4-7 shape colors instead of 2 and 8.

What no theme closes, because the cause is in the engine or the layout records, not in the theme (measured; cause **inferred** from the renders):

| Gate | Measured on all seven | Cause | Plan step |
| --- | --- | --- | --- |
| T7 left margin 48-100 | 43.2 pt everywhere | slide padding is an engine default; no theme or layout key for margins | DD-20 |
| T8 title x SD at least 67, same title box at most 0.5 | 0-0.5 pt; 0.75 (gazette 0.38 only because tags move titles) | every copied layout puts the title top-start; no record used changes title placement | DD-09, L3 |
| T9 body 15-19, title/body 1.9-2.6 | body 21-28 pt; ratio 1.45-1.93 | short bodies grow (agenda entries, section subtitle and closing text at 27.8 pt) | DD-12 content, LH-195..199; P0.4 |
| T10 text blocks 4-10, empty area 0.45-0.75 | 3-4 blocks; empty 0.78-0.79 (duet, tonal 0.43-0.44 because cards fill the box) | the content set is lean (18 words per slide, inside T10's word gate) and cards stretch | content; DD-30 |
| T13 cover title at least 60 pt | 40.5-42 pt | cover title role size; no key | DD-24 |
| T13 lone numeral at least 84 pt | 86.7 pt, but 57 pt on duet and tonal | theme `contentBox: true` puts each metric in a card, which caps the value | DD-24, DD-30 |
| T5 pictures (0.40 of slides, 0.15 area) | 0.2-0.3; 0.09 (plain 0.19 with the full-bleed closing) | the brief's ten slides have two picture slides; a content-set limit, not a theme result | DD-10, DD-11 |

Theme-specific misses (measured):

- **studio** dark share 0.30 against the plan's 0.10-0.25: cover, section (accent teal, luminance 0.12, counts as dark) and closing are 3 of 10. The plan's own rhythm gives 0.30 at ten slides; at 12-14 slides it gives 0.21-0.25 (**inferred**).
- **duet, tonal** text under AA 0.3%: the agenda's numerals are drawn in `light1` on the `light1`/`light2` card at 1.12-1.16:1 because the numbered badges disappear when the theme sets `contentBox: true` (render defect, **seen** and **measured**; `opf validate` reports nothing).
- **plain** text under AA 0.2%: the footer page number is drawn over the bled cover and picture halves (1.86:1). Page-number recurrence 1.0 and bottom margin 21.8 pt are plain's chosen mark (T6 exempts it).
- **gazette** fixed eyebrow 0.3 and caps tracking 0.08: the three tags are drawn as tracked capitals in the same box; the plan allows tracked labels as gazette's choice, the metric still counts them. T3 2: the two creams (`#F4EEE1`, `#E8DEC6`) are merged by the metric's color clustering (**inferred**).
- **night** T2 2 and T3 2: one light break slide as the plan asks; the section's one-step-lighter ground `#2A2926` is merged with the charcoal by the metric.
