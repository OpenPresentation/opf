# E116 s-01 and s-10 (pastel portfolio: frosted cover, axis-less bar chart)

Deck `E116.opf.yaml`, comparisons `compare/s-01.png`, `compare/s-10.png`, export `E116.pptx`. Self-grades: s-01 close-visible, s-10 close-visible.

## Fonts and colors
- Original (measured): Forum (display serif caps title), Cormorant Medium (chart labels), Manrope (small lines). Used: EB Garamond (headings, and the chart labels through a slide font scheme) and Figtree.
- Colors: olive gray #6A6951 text on the cover, #4F4F4E on s-10 (measured); pale pink bars, warm off-white background (seen, about #FCC5BA, #F6F1EE).

## What OPF made easy
- Picture background with `overlay: false`, back-layer translucent `roundRect` panels, title in runs with `bold: false`.
- s-10: image `placement: {edge: start, size: 0.344}` gives the photo band; a native bar chart beside it; `{{slide.number}}` in the footer; a slide-level `fontScheme` override makes the chart labels serif.

## Gaps
- s-01: G20 no blur behind the panel; G06 the 75 pt two-line title is drawn at about 57 pt (sz=5694); G08 the small top line can only be the tag (bold, tracked caps); G11 the hairline is an overlay.
- s-10: G24 (R) the pale bar color is darkened to #A8837C for 3:1; G28 value axis or data labels always shown, bar gap and label size fixed.
