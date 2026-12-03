# E026 (quarterly business review): recreation notes, round 2

Slides: s-04 (lead paragraph and three icon columns), s-18 (closing: statement over a rounded photo, Q&A card, contact list). Deck `E026.opf.yaml`, renders `render/s-1.png`, `render/s-2.png`, compares in `compare/`, PPTX `E026.pptx`. Self-grades: s-04 close-visible, s-18 close-visible.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Headings, lead, statement | Chivo Bold / Medium (grotesque) | Work Sans (bundled) bold / regular; no medium weight |
| Small card line | Lato Regular | Carlito (run `fontFamily`; validator notes it is outside the scheme) |
| Icons | Material Symbols Outlined (Type3) | Lucide `chart-area`, `sparkles`, `star`, `mail-open`, `phone-call` |

Colors (sampled): navy #091C32 background, card #123356 (original #123356), red #E4202D icons, white text, light gray body text #D8DEE6.

## What OPF made easy

- s-04: a text block with a 31.5 pt run plus a row group of three icon groups; `maxFontSizePx: 20` on the row stopped the engine growing the column text; run-in bold headings are plain runs in one paragraph.
- s-18: `ImageBackground` with `overlay` darkens the photo; a custom layout puts the statement in a two-thirds lead region and the title/subtitle/body in the right column; the "label over statement" is two runs of one text block.

## Gaps

- s-04: icon chips are filled circles, not chipless outline glyphs, and icon size is fixed (G13). The subtitle did not honor a 31.5 pt run (drawn ~26 px), so the lead is a text block (G06). No medium weight (G08). Column measure cannot be narrowed inside its track (G43). Left inset 58 px vs 80 px (new: slide padding).
- s-18: text cannot be composed on an image block, so the picture is the slide background and a full-slide back-layer path with a rounded hole frames it (G02, picture surface). The Q&A card is a back-layer overlay at fractions and the column needed an empty gutter region for its inset (G01/G14). Contact icons on circles, not rounded-square tiles (G13). The validator warns that the title sits on the picture although frame and card cover it (G04). A long e-mail address in a narrow column was broken mid-word ("...example.c / om") before `maxFontSizePx` and a shorter address were used (R, seen; not in the final).

## Techniques worth reusing

- "Picture panel with rounded corners and composed text on it": slide background picture + one back-layer `path` `M0 0 H1 V1 H0 Z` plus a reversed rounded-rectangle subpath (built by `tools2/rc/g1/e026_frame.py`). Exports as one custGeom with two subpaths.
- Empty `accepts: [image]` regions with `empty: keep` as gutters to inset a column from a card edge.
