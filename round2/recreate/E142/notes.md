# E142 (property development): round 2 recreation, s-12

Files: `E142.opf.json` (1 slide), `render/s.png`, `compare/s-12.png`, `E142.pptx`, `pptx.json`, `validate.json`, `draft.json`. Validate: 0 errors, 2 warnings (both chart colors adjusted).

## Fonts and colors
- Original: DM Sans Light, Regular, Medium, SemiBold, Bold. Used: Figtree (bundled 400/700); title regular.
- Colors (seen): blush #E3AFA7 and sand #EDD5C5 bars, gray frame #D9D9D9, black text. Colors set; drawn darker (see gaps).

## What OPF made easy
- Two chart blocks in a row; `caption: { text: runs, position: "above", align: "center" }` gives the heading above each plot with a bold lead (the round 1 gap G27 is covered by this key); `dataLabels: false` brings the value axes back on the small charts; a different number format per chart keeps each chart's own value axis.
- Frame: one overlay rect with an inside stroke; slide number: footer end text.

## Gaps
- G24: pale colors darkened to 3:1 with no opt-out (preview and PPTX).
- G28: bar gap width, rounded bar tops, axis label size.
- G47: sibling charts share an axis unless their formats differ (worked around).
