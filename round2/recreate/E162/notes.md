# E162 s-02: recreation notes

Files: `E162.opf.json` (built by `tools2/rc/g5/build_E162.py`), `render/`, `compare/`, `E162.pptx`, `validate.json`, `render-convert.json`, `pptx-convert.json`, `draft.json`. Validation: `opf validate` exit 0; PPTX export prints only `pptx/typeface-not-office-safe` (info).

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Type | Euclid Circular A Medium / SemiBold / Bold | Figtree Regular / Bold |
| Colors | cream #F6F1EB, ink #2B2A24 / #403F36, pink #FF90AB | same |

## What OPF made easy

- Corner line art as one custom path overlay (13 cubic curves in a 1280 x 720 viewBox, stroke only, back layer): exact and one native custGeom.
- A custom layout with an empty `keep` spacer region indents the list to the original's x position.

## Gaps

- G12 (s-02): no numeral-plus-bar marker; typed as colored runs with `listBullet: none`. Layout `agenda` with six short entries drew a plain bullet list (`probe/agenda-layout-route.png`).
- G08: paragraph spacing (57 px vs 75 px), medium weight. `listStyle: rows` spreads the entries but adds rules (tried).
- new: the corner art repeats on many slides of the deck; it has to be copied into each slide's `shapes`.
- G04: the pink numerals warn on contrast (true of the original).
