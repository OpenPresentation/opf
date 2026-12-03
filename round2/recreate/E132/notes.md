# E132 s-01 (cover): recreation notes

Deck `E132.opf.json`, placeholder photo by `tools2/rc/g8/e132_assets.py`, `render/s.png`, `compare/s-01.png`, `E132.pptx`, `draft.json`.

## Fonts and colors

| | Original (measured) | Used |
| --- | --- | --- |
| Title | Source Sans Pro Black 56 pt | Source Sans 3 Bold 56 pt (no 900 bundled) |
| Eyebrow, company line | Space Mono Regular 12.8 / 16.8 pt | Roboto Mono (font scheme accent role; subtitle run fontFamily) |
| Colors | slide #36453B, gray text #9BA29D, hairline #4B584F, title white | same |

## What OPF made easy

- Custom row layout (inset spacer, middle-anchored title region, media region) with `composition.padding` 0.07 places the title column and the framed photo.
- 0.37.1: tag runs honor `color`, `fontSize` and `bold: false`, so the small gray mono eyebrow is reachable (a 3.9:1 contrast warning remains; without runs the tag falls back to white because the gray primary is under 4.5:1).
- Title run `fontSize` 56 honored for two lines.

## Gaps

- G11 (F, visible): the hairline between title and subtitle is an overlay; the subtitle follows the title directly, so the gap is tighter than the original.
- G08 (F, minor): no Black weight; the engine breaks the title after the first word.

## Techniques worth reusing

- Tag as runs for any eyebrow style; accent font role for a mono eyebrow.
