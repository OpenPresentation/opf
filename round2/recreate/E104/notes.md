# E104 s-09 (metric board): recreation notes

Deck `E104.opf.json` (69 lines), `render/s.png`, `compare/s-09.png`, `E104.pptx`, `draft.json`. Tried variants are in `tools2/rc/g8/e104_v2.py`, `e104_v3.py` (black overlays instead of cards; worse, reverted).

## Fonts and colors

| | Original (measured) | Used |
| --- | --- | --- |
| Title, labels, values | Apercu Bold 40 pt / Medium 19.5 pt, values 68 pt (Type 3) | Figtree Bold / Regular (bundled) |
| Colors | slide #202026, tiles #000000, values #FF7557, text white | slide dark2 #202026, primary #FF7557; tiles are the theme card (dark gray, hairline) |

## What OPF made easy

- A custom layout (row: title region at 0.33 middle-anchored; column of tile regions with a two-region row in the middle) plus `metrics: "tile"` gives label-above-value, start-aligned tiles in about 40 lines; `contentBox: true` draws the cards. Nearly the slide.

## Gaps

- G01 (F, visible): card fill and outline cannot be set; black overlays under the cards are hidden by the card, and without cards regions sit too close for overlay cards (composition gap on the slide had almost no effect between layout regions).
- G05 (F, minor): value size and label-to-value gap fixed.
- G48 (R): an invalid layout (region named `top`, reserved) made `opf validate` exit with `internal-error` instead of a finding.
- The small logo in the bottom corner was left out (no brands).

## Techniques worth reusing

- `Region.metrics: "tile"` for label-over-value tiles; nested row inside a column of regions for bento rows.
