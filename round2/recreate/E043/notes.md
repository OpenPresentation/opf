# E043 (project proposal): recreation notes, round 2

Slide: s-08 (nested goal circles beside a sketch). Deck `E043.opf.yaml`, compare `compare/s-08.png`, PPTX `E043.pptx`. Self-grade: close-visible (curved labels).

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title | Roboto Black 41 pt, #FFCA5F | Roboto Bold (no black weight), run size 41.2 pt |
| Subtitle | Roboto Regular 16.9 pt, #333 | Roboto Regular |
| Ring labels | Roboto Bold 12 pt | Roboto Bold 12 pt |

Colors: rings #EEA285, #EC7352, core #FFCA5F, white 4.5 px outlines; white background. The title color fails contrast in the original too (warning kept).

## What OPF made easy

- One composed `ellipse` shape block (id `rings`) plus two overlays `at: {block: rings, edge: center, width: 0.684/0.347}` gives exact concentric rings that follow the block; labels are overlays `at` the block's top edge with negative offsets. Native ellipses in the PPTX.

## Gaps

- Labels along the ring curve (arch text) cannot be said (new: text warp / text on a path).
- Ring size and center are composition's choice (466 vs 478 px; x 377 vs 405) (G44).
- No black weight (G08); headings ~25 px lower (new: slide padding).

## Techniques worth reusing

- Concentric or nested figures: one composed shape block as the anchor, inner shapes as overlays `at` its center with fractional sizes.
