# E114 s-02 (business plan, contents): notes

Files: `E114.opf.json`, `render/s.png`, `compare/s-02.png`, `E114.pptx`, `draft.json`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title | Bebas Neue Bold (Type3) | Bebas Neue (bundled) |
| List | Source Sans Pro Regular | Source Sans 3 |

Colors: background #0C0020, white labels, numerals and bars #4F6D7C.

## What OPF made easy

A numbered `items` block with `columns: 2` gives the two-column split 5/4 and exports native PowerPoint auto-numbering (buAutoNum arabicPeriod, startAt per item).

## Gaps

- G12 (F): no numeral without suffix, no marker color, no bar separator.
- G43 (F): list is top-anchored; the middle cell centers it but shrinks it to 21 px (`opf/text-shrunk`); line pitch not settable.
- G41-like (F): column insets not settable.
