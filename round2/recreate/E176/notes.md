# E176 (product portfolio): recreation notes, round 2

Slide: s-06 (heading beside two staggered phone screens with shadows). Deck `E176.opf.yaml`, compare `compare/s-06.png`, PPTX `E176.pptx`. Self-grade: close-minor.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title | Roboto Light 30 pt, #1C1E23 | Roboto Regular (`bold: false`, no light weight), 30 pt |
| Lines | Roboto Regular 18.8 pt, gray | Roboto Regular 18.8 pt, #666666 |

Colors: #F9F9F9 background, black phone outlines, periwinkle #5B72F0 in the placeholder screens.

Measured (inventory): the original's two phones are one picture (586 x 466 pt, soft mask). The recreation uses two image blocks, the structure an author would build in OPF; a single transparent picture would trivially match.

## What OPF made easy

- Each phone is an image block with `shape: roundRect`, `aspectRatio: 0.518` and a black `stroke`; the stagger comes from nested column splits with empty spacer regions (first phone above a 0.22 spacer, second below one).
- Soft shadows: back-layer `roundRect` twins `at` each picture with `shadow` (native a:outerShdw).

## Gaps

- Pictures take no effects; the shadow needs a twin shape (new; deliberate in the format).
- No block offset or stagger key (G43); no light weight (G08).

## Techniques worth reusing

- Staggered pictures: two column splits of the same width with mirrored spacer regions.
