# E111 (product walkthrough): recreation notes, round 2

Slide: s-10 (heading beside a desktop monitor holding a screenshot). Deck `E111.opf.yaml`, compare `compare/s-10.png`, PPTX `E111.pptx`. Self-grade: close-drawn (the frame is drawn).

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Eyebrow, title, footer | SF Pro Display Bold / Text (Type3) | Intos (bundled, Inter-like) |

Colors: white background, coral #ED5754 eyebrow, near-black #040402 title; monitor black bezel, silver chin #A3A4A8-#DCDDDE.

Measured (inventory): in the original the monitor is one picture (1208 x 1002 px, soft mask) and the screenshot a second picture placed inside it.

## What OPF made easy

- A custom row layout (title column 0.41, media 0.40, empty 0.19) sizes the screenshot like the original; footer `start.image` (an Asset with alt) and `end.text: "{{slide.number}}"` give the mark and a native slide-number field.
- Five back-layer overlays `at` the screenshot block draw a credible monitor that follows the picture: `round2SameRect` bezel, chin with a linear gradient (`flip: vertical`), `trapezoid` neck, rounded base, camera dot; all native in PPTX (two gradFill).

## Gaps

- No device-frame construct, and a picture cannot be placed over another picture, so the original's frame artwork cannot be used (G21, G17).
- Overlays `at` an image block use its composed box, not the visible frame: with `fit: contain` the bezel took the region's full height and one part fell outside the slide (finding); `aspectRatio: 1.778` with `fit: cover` fixed it (new, R).
- The screen (not the device) is centered, so the monitor sits ~70 px lower (G43). Tag tracked, 22 px, and darkened to black unless given a run color (G08).

## Techniques worth reusing

- Device frames as back-layer overlays `at` the screen block with fractional widths and pixel offsets; give the image an `aspectRatio` so the block box equals the frame.
