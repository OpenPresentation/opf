# D15 recreation notes (sales pitch look)

Deck: `D15.opf.yaml` (8 slides: s-01, 02, 03, 05, 06, 07, 09, 10). Renders `render/`, side by sides `compare/`, PPTX `D15.pptx`. `opf validate`: 0 errors, 3 warnings (s-10 no title; two contrast warnings because text sits on back-layer cards the checker does not see), 2 info (tight spacing on the inset s-10, as designed).

## Fonts and colors
- Original: Funnel Display Medium (headings), Cabinet Grotesk Regular/Bold/Black (body). Used: Red Hat Display (headings), Figtree (body).
- Colors (measured): plum canvas #351E43, yellow #F8C14D, orange #FF5B36, pink #E6AEDB, deep plum text #430521, tail shades #EFA509 / #E82B00 / #D474C1, cover gradient #FE7A5E to #E6AEDB.

## What worked well
- Custom color scheme with a dark default variant; light slides by `variant: light1` plus a gradient background with `appearance: light`.
- Transparent cut-out placeholder bled with the cover layout (s-01).
- Overlay arrows with custom-path ribbon tails (s-03) and the six-icon hub (s-05) match closely; Lucide path data with a 24 viewBox works as overlay geometry; connectors with oval ends export natively.
- Chart point anchors place bubbles on scatter points (s-07) and the circled peak (s-09).
- `emphasis: true` on a group gives the yellow figure panel on a dark slide (s-09).
- Everything exported natively (gauges as blockArc shapes, charts as chart parts).

## Gaps (slide that showed it)
- Display title size cap (s-01). F.
- Gauge is a half arc with min/max ticks; no full ring and no per-metric color (s-02). F.
- No list arrangement for growing arrows; shape text cannot be left-aligned (s-03). F.
- No radial arrangement; no icon key on overlay shapes; multi-line overlay labels shrink (s-05). F/R.
- Timeline with descriptions loses alternation and stems; no two-color period label (s-06). F.
- No bubble chart; no axis arrows, tick labels cannot be hidden (s-07). F.
- No smoothed line; no value-axis min; metric label position and dividers fixed (s-09). F.
- No per-block card fill; the cards are fixed back overlays so text has no inner padding, and contrast is checked against the slide instead of the card (s-10). F/R.

## Predicted grades for slides not recreated
- s-04 product screenshot in a laptop frame + three starred feature items: close — `image-beside` with list icons works; no device frame (picture in a laptop mockup) and star chips differ.
- s-08 management team (three square portraits on colored backdrops, name and role): close — `team` layout draws it, with cards and its own picture proportions.
