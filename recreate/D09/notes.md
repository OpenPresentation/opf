# D09 (donor impact report): hand recreation in OPF 0.37.0

Files: `D09.opf.yaml` (7 slides: s-01, 02, 03, 04, 07, 10, 11), `render/`, `compare/`, `D09.pptx` (+ `pptx-xml/`), `grades.json`, `validate.json`, `pptx.json`. (`assets/quote.png` and `assets/where.png` are unused placeholders.)

## Fonts and colors
- Original (measured): Noto Serif Bold, SemiBold and Medium for everything.
- Used: PT Serif (bundled, regular and bold). Noto Serif is not bundled; PT Serif is narrower, so lines break differently.
- Colors (seen): slate #2B333E and #39424F, warm light #ECE9E3, gray panel #E0DDD5, yellow #F0CB00, blue #0098FF, teal #00D4BE, orange #FF5F00.

## What worked well
- Split cover in three lines: `variant: accent1` + image `placement: start, size: 0.49` (s-01).
- `metric.gauge` and nested groups with weights got the bento structure of s-03 with little effort; gauges export as native blockArc shapes.
- Closing layout with eyebrow, centered title and three icon groups (s-11), icons exported as vector shapes.
- Custom paths in a slide-size viewBox (`viewBox: "0 0 1280 720"`) made the ribbon diagram of s-04 easy to draw exactly from measured coordinates.

## Gaps (slide that showed it)
1. Doughnut labels outside the ring with category and percent: s-02 (labels forced inside, category dropped in PPTX). (F)
2. Chart heading above a chart: s-02. (F)
3. Ring gauge with the value in the center: s-03 (OPF draws a half dial). (F)
4. Per-tile fills in a bento, label above the value, value color: s-03. (F)
5. Hub-and-bands diagram: s-04 drawn. (F)
6. Table spacing, row height, rounded cells: s-07. (F)
7. Per-region alignment and vertical distribution: s-10. (F)
8. Title sizes of cover and closing are well under the original display sizes (s-01, s-10, s-11). (F/R)

## Predicted grades for slides not recreated
- s-05 (photo at the left, giant quote on yellow, attribution under a rule): close: `quote` layout with a picture block; quote size and the rule above the attribution differ.
- s-06 (icon chip, title and paragraph at the left, doughnut with outside labels and leader lines): close: outside doughnut labels not possible.
- s-08 (photo at the left, two numbered lists side by side with small yellow number circles): close: two-column lists with numbering work; circle badges style differs.
- s-09 (curved dotted path with four icon nodes and labels): close, by drawing (timeline is straight).

Totals: recreated 7 = 0 exact, 7 close (1 drawn), 0 not possible. Predicted 4 = 0 exact, 4 close.
