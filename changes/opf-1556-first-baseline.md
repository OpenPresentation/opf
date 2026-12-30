---
type: changed
packages: [opf, render]
native: [coverage-text#1]
---
The preview now draws text at the height PowerPoint draws it, 1 to 6 px higher than before for most fonts. PowerPoint places a line by its font, so the font policy records the first baseline of 145 families (`firstBaseline`), and pictures, PDF and the editor use it. The layout of a slide and its PowerPoint text do not move. Labels inside charts stay where they were.
