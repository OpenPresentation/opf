---
type: fixed
packages: [opf]
---
DD-26: `opf/text-contrast` judges text on a `layer: "back"` shape against the shape. A solid, gradient or pattern fill that covers the text is its backdrop (composited over the slide by its alpha and opacity), so light text on a dark back panel no longer warns at 1.00:1 and dark default text on the same panel now does; a shape the text only partly overlaps counts both colors, and a fill the check cannot read (a picture, an unresolvable color) is not judged. Transparent fills are composited, never judged as opaque. The numerals of step badges are checked against the primary, and the backdrop is resolved through one list of sources (emphasis surface, card, back-layer shape, slide), the place FR-14's `surface` plugs into.
