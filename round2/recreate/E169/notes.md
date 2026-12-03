# E169 s-19 (title and paragraph at the start, five-picture collage)

Deck `E169.opf.yaml`, comparison `compare/s-19.png`, export `E169.pptx`. Self-grade: close-visible.

## Fonts and colors
- Original (measured): Roboto Light 30 pt title, Roboto Slab 18.8 pt paragraph, white/#F1F1F1 on black. Used: Roboto regular (Light cannot be named), Bitter (bundled slab serif) at the same sizes.

## What OPF made easy
- `titlePosition: start` with the paragraph as the subtitle puts both in the start column; the collage is three nested groups with `weights` (scaled under 100) and `gap: 0.014`; all five pictures cover-crop natively.

## Gaps
- G42 the start column is fixed at 2/5, so the collage is narrower and further right.
- G43 the collage fills the body height; no spans (nested groups instead).
- G08 light weight and title leading.
- G55/X the two-line title is exported as two text boxes, not the Title placeholder (pptx/native-body-fallback warning).
- Composition `padding` on the slide made the collage larger, not smaller (it did not inset the body); reverted.
