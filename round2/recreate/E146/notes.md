# E146 (research results): recreation notes, round 2

Slide: s-09 (three small outlined pictures with captions, note at the foot). Deck `E146.opf.yaml`, compare `compare/s-09.png`, PPTX `E146.pptx`. Self-grade: close-minor.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| All text | Lato Bold (title 30 pt), Regular (captions 15.7/13 pt, note 15.1 pt) | Carlito (bundled, Lato-derived) with runs ~10% larger to match Lato's size |

Colors (sampled): slate #282E40 background, blues #005BFB, #44A2F6, #5CCCE9 for the outlines and title rule, gray #9497A0 for secondary text.

## What OPF made easy

- Image blocks with `shape: roundRect`, `adjust`, `aspectRatio: 1`, `fit: cover` and a per-picture `stroke` color: exact picture treatment, native in PPTX.
- A caption as one text block with two runs (white heading, gray line) avoids the automatic group eyebrow (G09).
- `emphasis: false` keeps the closing line plain instead of a foot band.

## Gaps

- Rule under the title is an overlay at fractions; the heading `rule` draws above only (G11).
- Picture size and vertical centering steered indirectly with an empty spacer region and group weights (122 vs 150 px) (G43/G44).
- Title slightly lower (new: padding).

## Techniques worth reusing

- A column layout `title / spacer (empty keep) / body / aside (anchor bottom)` to center a card row and pin a note to the foot.
