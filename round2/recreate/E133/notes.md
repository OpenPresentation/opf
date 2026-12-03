# E133 s-07 (three duotone circular portraits on a gradient)

Deck `E133.opf.yaml`, comparison `compare/s-07.png`, export `E133.pptx`. Self-grade: close-minor.

## Fonts and colors
- Original (measured): Satoshi Black (title, labels), DM Mono (lines). Used: Montserrat Bold (the bundled Black face cannot be named: 'Montserrat Black' is not in the font policy) and Roboto Mono.
- Colors: text #252525 and black (measured); blue #4FA8F5 to lavender to orchid #EE9AF5 gradient (seen).

## What OPF made easy
- Linear gradient background with three stops; `layout: team` with `shape: ellipse`, `fit: cover`, `stroke` black 3 px and `recolor: {dark, light}` duotone, all native (a:duotone) in the PPTX. Ellipse with `portrait: top` now works (G46's round-1 ellipse defect did not show).

## Gaps
- G08 no black weight; G43 portrait-to-name gap; G42 title lower.
