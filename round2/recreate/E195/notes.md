# E195 s-07, s-11: recreation notes

Deck `E195.opf.json` (built by `tools2/rc/g8/e195_build.py`, then edited in place), assets by `e195_assets.py` (9 neutral marks, 4 grayscale placeholders), `render/s-1.png` (s-07), `render/s-2.png` (s-11), `compare/`, `E195.pptx`, `draft.json`.

## Fonts and colors

| | Original (measured) | Used |
| --- | --- | --- |
| Text | Inter SemiBold 37.5 pt titles, Medium 15 pt body, SemiBold 18 pt tier names | Roboto Bold / Regular (Inter is not in OPF's font policy) |
| Colors | black, white, gray #CCCCCC body, bullets #21AAED, white tiles | black, white; bullets white |

## What OPF made easy

- s-07: a two-region row layout (title middle-anchored, image region `flow: grid` max 9) gives the 3 x 3 wall; nine back-layer white rects anchored `at` each image block (`edge: center`, width 1, height 1) make tiles that follow the blocks.
- s-11: `recolor: grayscale`, `aspectRatio`, run-in headings from a short first line, native bullets.

## Gaps

- G43 (F, visible): four column groups in a row stagger (picture size and top differ per group); fixed by a picture row region plus a text row region, losing one group per tier.
- G12 (F, visible): bullets cannot take the accent color.
- G08 (F, minor): tier name not larger than the description; gap before the list too large.
- New (F, minor): body text grew to 30 px; `composition.maxFontSizePx: 20` was needed.
- G01 (F, minor, s-07): tile fill is an overlay, not a style.
