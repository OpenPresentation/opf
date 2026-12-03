# E082 s-06 (creator campaign, Venn): notes

Files: `E082.opf.json`, `render/s.png`, `compare/s-06.png`, `E082.pptx`, `draft.json`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title, labels, note | Source Sans Pro SemiBold / Regular | Source Sans 3 |

Colors: background #F2F0EE, title #071023, note #444, circles pale coral with a darker coral outline. accent1 #F2C4B8 drives the Venn fills.

## What OPF made easy

19 lines: layout `venn`, `titlePosition: start`, three short items; translucent overlapping circles in the deck color, native ellipses in PPTX.

## Gaps

- G44 (F): set sizes and positions fixed (three equal circles); the original's different sizes and small overlaps are lost.
- G39 (F): node outline color and label weight not settable (white outline, regular labels).
- G42 (F): heading column fixed at 2/5 and the note uses the subtitle size (smaller than the original's 25 px).
- PPTX: venn as native shapes, not SmartArt (`pptx/smartart-unavailable`).
