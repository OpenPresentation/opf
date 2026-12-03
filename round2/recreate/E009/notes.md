# E009 s-14 (team of three on dark)

Deck `E009.opf.yaml`, comparison `compare/s-14.png`, export `E009.pptx`. Self-grade: close-minor.

## Fonts and colors
- Original (measured): Inter Bold/SemiBold/Medium. Used: font scheme `aptos`, drawn with the bundled Intos (derived from Inter), so the look is very close; the PPTX names Aptos.
- Colors: background deep teal (seen, about #0E2324), white text (measured #FFFFFF), mint outline (seen, about #8AF5B0). Used as dark1 and accent1.

## What OPF made easy
- `layout: team` with three person groups; `portrait: top`, `aspectRatio: 1`, `shape: roundRect` with a small `adj` and `stroke: {color: accent1, width: 3}` gives the outlined square portraits natively.
- `composition: {gap: 0.1, padding: 0.1}` on the slide shrinks the portraits to the original size.

## Gaps
- G43 the text block keeps its own cell: a 60 px gap between portrait and name.
- G46 (R) a one-entry `items` person keeps its names start-aligned with `contentAlignment: center`; a text block centers.
- G42 title lower than the original; G08 the name/line hierarchy needs run sizes.

## Techniques worth reusing
- Person = picture + one text block with runs `[{name, bold, fontSize 18}, {"\nrole\nline", fontSize 15}]`: centered and sized like the original.
