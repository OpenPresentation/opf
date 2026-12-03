# E139 s-01, s-08 (quarterly project update): notes

Files: `E139.opf.json`, `render/`, `compare/`, `E139.pptx`, `draft.json`. Placeholders `assets/office-wide.png`, `assets/office-tall.png` (Pillow).

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Titles | Space Mono Regular | Roboto Mono (bold:false) |
| Body, eyebrow, chart | Roboto Regular | Roboto |

Colors: cover #141414 with white text; chart slide #F2F2F2, columns #7A96A8, line #D5DCD9, tab #4F6D86.

## What OPF made easy

- `placement: {edge: start|end, size}` bleeds the photo bands exactly.
- Combo chart (columns + line with markers, bottom legend) native in PPTX.
- A one-region custom layout with `anchor: middle` centers the cover text beside a placed picture.

## Gaps

- G06 (F): three-line 90 px title only as a text block (slide has no title); a 67.5 pt title run drew at about 45 px.
- G43 (F): a cell region on a slide with a placed picture is refused (`opf/image-placement-invalid`).
- G08 (F): eyebrow without tracking; as a tag it is bold primary caps.
- G24 (R): the pale line drawn near black (#3A403E, also in chart1.xml).
- G28 (F): gridlines cannot be turned off; legend marker shape fixed.
- new (F): the subtitle wraps at about half the content width though the original keeps it on one line.
