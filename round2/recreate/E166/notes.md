# E166 s-18 (road timeline): recreation notes

Deck `E166.opf.json` (built by `tools2/rc/g8/e166_build.py`), `render/s.png`, `compare/s-18.png`, `E166.pptx`, `draft.json`.

## Fonts and colors

| | Original (measured) | Used |
| --- | --- | --- |
| Title, labels | Schibsted Grotesk ExtraBold 33.8 pt, labels 14.2 pt | Work Sans Bold |
| Subtitle | Schibsted Grotesk Regular 18.8 pt | Work Sans Regular, #CCCCCC |
| Colors | black, road #858585 (26 px), center dashes #B8B8B8, stops #5CB1C2 with black ring, rule #5CB1C2 | same |

## What OPF made easy

- One SVG path with four arcs in a 1280 x 720 viewBox draws the road exactly; the same path again with a thin custom dash draws the center line. Arcs export as cubic Beziers in custGeom.
- Stroke width is in reference px at a 720 px short edge (26 = the original's 26 px).

## Gaps

- G38 (F, essential): no stops-along-a-path construct; road, stops and labels are overlays.
- G10 (F, visible): the three-line label is centered with loose leading.
- G11 (F): title rule below the title is an overlay.
- G45 (R): a run fontSize 14.2 in an overlay drew at 16 px until the box was made larger.
- New (F, minor): slide padding is one number, so x and y of the heading cannot both match.
