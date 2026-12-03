# E078 (employee benefits): round 2 recreation, s-09

Files: `E078.opf.json` (1 slide), `render/s.png`, `compare/s-09.png`, `E078.pptx`, `pptx.json`, `validate.json`, `draft.json`. Validate: 0 errors, 1 warning (the gray note color #8E979C is 2.98:1 on white, as in the original), 1 info.

## Fonts and colors
- Original: Raleway ExtraBold, SemiBold, Regular. Used: Raleway (bundled 400/700): title bold, body regular.
- Colors (seen): gold #A67F18 title and circle, orange #FFA300 glyph, slate #46535A text, gray #8E979C note, navy note lead. Same values used.

## What OPF made easy
- Column composition (main row, note line) with the note start-aligned under the circle; an ellipse shape block with `aspectRatio: 1` as the medallion; glyph and coin as overlays anchored to it.

## Gaps
- G09: the heading over the bullets became the group's eyebrow (caps, tracked), even with `bold: false`.
- G43: the heading and bullets sit at the top of their column instead of centered beside the circle.
- G44: the medallion's size is its cell's.
- G15: glyph on a shape needs an overlay.
- new: no solid (filled) icon style; the outline Lucide path was filled and loses the slot.
- G12: bullet dots small and thin, entries regular instead of semibold.
