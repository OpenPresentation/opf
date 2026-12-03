# E029 s-09: recreation notes

Files: `E029.opf.json` (built by `tools2/rc/g5/build_E029.py`), `render/`, `compare/`, `E029.pptx`, `validate.json`, `render-convert.json`, `pptx-convert.json`, `draft.json`. Validation: `opf validate` exit 0; PPTX export prints only `pptx/typeface-not-office-safe` (info).

## Fonts and colors

| | Original (measured: inventory `fonts_pages`, pixel picks) | Used |
| --- | --- | --- |
| Type | DM Sans Bold / Regular | Figtree Bold / Regular (bundled) |
| Colors | white, peach #FFC5B0, orange #FF6F3B, ink ~#26251F | same, as one deck color scheme |

## What OPF made easy

- The photo band: an image block with `placement {edge: end, size: 0.305}` takes the end of the slide and the heading composes beside it.
- `rightArrow` with `adjust {adj1: 0.82, adj2: 0.73}` matches the banner proportions exactly.

## Gaps

- G37/G44 (s-09): arrows of growing length are overlays; the block route (three shape blocks with different `aspectRatio` in a column group, tried) centers them, changes their height and centers the text (render kept in `probe/blocks-route.png`).
- G10 (s-09): start-aligned label in each arrow = a second text box sized to the text.
- G18 (s-09): the picture cannot keep a 10 px margin; bleed or full padding only.
- new (s-09): the heading group cannot move closer to the top edge.
- G08: medium weight.

## Techniques worth reusing

- A slide whose only body block is a placed picture is not composed like a cover when the drawn content is overlays: the heading stays at the top start.
- For start-aligned text over a shape, a borderless rect text box sized to about the text width (characters x 0.6 em) reads as start-aligned.
