# E081 (campaign brief): recreation notes, round 2

Slide: s-01 (photo cover, headings top left). Deck `E081.opf.yaml`, compare `compare/s-01.png`, PPTX `E081.pptx`. Self-grade: close-minor.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Eyebrow, title | DM Sans Bold (eyebrow 20.7 pt #FA5F20, title 64 pt) | Figtree Bold (bundled), title run 64 pt |
| Date line | DM Mono Regular 24.3 pt | Roboto Mono (run `fontFamily`) 24.3 pt |

Colors: grayscale photo, orange #FA5F20, black text.

## What OPF made easy

- Picture background with `overlay: false` (no scrim) and `appearance: light`; a two-line 64 pt title was honored at the top of a custom column layout (title and subtitle `size: auto`, an empty kept region below).

## Gaps

- The catalog cover anchors the title at the bottom and adds a rule; a top variant needed a custom layout (G50).
- The tag is capitals, tracked and 22 px (original untracked 28 px), and without a run color it drew black instead of the primary on the light photo (G08; contrast fallback silently replaces the author's primary).
- Heading group ~20 px lower (new: slide padding).

## Techniques worth reusing

- Cover with headings at the top: layout `direction: column`, `title` and `subtitle` at `size: auto`, then `{name: rest, accepts: [image], empty: keep}`.
