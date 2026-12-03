# E005 s-13 (case study: statement card on a picture, facts with icon tiles)

Deck `E005.opf.yaml`, render `render/s.png`, comparison `compare/s-13.png`, export `E005.pptx`. Self-grade: close-visible.

## Fonts and colors
- Original (measured, inventory): Proxima Nova Bold/Semibold/Regular. Used: Figtree (bundled; closest geometric-humanist sans).
- Original colors (measured): navy #090D2A statement, gray #7F8091 (seen) rest of statement, white #FFFAFA labels, #EFEFEF lines; coral background (seen, about #F0674A). Used: the same hex values; background through `variant: dark2` with dark2 = coral so the list text turns white.

## What OPF made easy
- Picture in a rounded rectangle at the start with `shape: roundRect`, `fit: cover`; the row split with `composition.weights`.
- A white statement card centered on the picture: one overlay `at: {block: pic, edge: center, width: 0.625, height: 0.71}` with two colored runs and `padding` in reference px. Overlay text at 37.5 pt is honored (sz=3750 in the PPTX).
- A list of entries with icons and descriptions in one `items` block.

## Gaps
- G13 icon chips: white rounded-square tiles are not expressible; on the coral `dark2` variant the icons are bare white glyphs (on `accent1` they are pale circles with coral glyphs and the text turns dark).
- G43 the four facts cannot be spread over the height or centered.
- G14/G11 the rule and the client mark inside the card are separate overlays at slide fractions.
- G08 line spacing and semibold labels.
- new: an entry's description cannot carry its own small bullets.
- G49 no title: warning.

## Techniques worth reusing
- To get white text on a saturated background without per-run colors, put that color into `dark2` and use `variant: dark2`.
- Overlay `padding` is in reference px (`{top: 6, left: 30, right: 30}`), not fractions; fractions silently give no inset.
