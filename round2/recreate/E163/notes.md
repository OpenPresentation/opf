# E163 s-10 (three round pictures): notes

Files: `E163.opf.json`, `assets/c1-3.png`, `render/s.png`, `compare/s-10.png`, `E163.pptx`, `draft.json`, `validate.json`, `pptx.json`.

## Fonts and colors
- Original (measured): Bebas Neue Bold (title), Source Sans Pro Regular (subtitle, labels).
- Used: Bebas Neue and Source Sans 3 (bundled; the same designs).
- Colors: mint #B8E3DE background, black title and labels, dark gray subtitle (drawn near black).

## What OPF made easy
- Three groups (ellipse-masked picture over a label) in a row; the column spacing matched at once.

## Gaps (all on s-10)
- G44 picture size: needs group padding 0.2 (the maximum) and weights to get near the original's size; raises `render/small-cell`.
- New: heading spacing (title lower, subtitle farther). G08 subtitle color.
