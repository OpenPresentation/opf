# E010 (home rental onboarding): round 2 recreation, s-10

Files: `E010.opf.json` (1 slide), `render/s.png`, `compare/s-10.png`, `E010.pptx`, `pptx.json`, `validate.json`, `draft.json`. Validate: 0 errors, 1 info (tag on a picture background).

## Fonts and colors
- Original (inventory): a geometric brand sans in Bold, Medium and Book. Used: Figtree (bundled, 400/700), bold title.
- Colors (seen): text #484848 on a white plate, white matte and mark over a pale beach photo. Used the same; placeholder photo generated with Pillow (pale sky, beige band, sand).

## What OPF made easy
- Picture background with `overlay: false`, `appearance: light` and `textPlacement: "middle-center"` put the heading group in the middle of the photo; one custom layout record (title region, anchor middle, no rule) replaced the bottom-anchored `section` layout.
- The white plate, the matte (full-slide rect, inside stroke) and the corner glyph (Lucide `house` as an overlay path with a viewBox) are native shapes in PPTX.

## Gaps
- G02: the plate is a hand-placed back-layer overlay; the heading group has no surface or padding.
- G08: the tag is bold, tracked capitals; the original label is medium and untracked.
- G50: a custom layout plus `textPlacement` were needed to center the heading on a picture section.
- G18: a background picture cannot keep a white matte; drawn as an overlay stroke.

## Techniques worth reusing
- `ImageBackground.textPlacement` decides where a cover/section heading sits on a picture; without it the engine moves it to the bottom.
- A tag given as runs (`[{text, color, fontSize}]`) takes its own color and size.
