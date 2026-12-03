# E147 s-01 (retro marketing plan cover): notes

Files: `E147.opf.json` (built by `tools2/rc/g2/e147.py`, mode `text`), `render/s.png`, `compare/s-01.png`, `E147.pptx`, `draft.json`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title | Soulway (Type3), a heavy soft retro serif | Bitter Bold |
| Subtitle | Source Serif 4 | Gelasio |
| Bracket line | Manrope Medium | Figtree |

Colors: background #254026, title #F4E9D7, lines #E8D7B5, rule #ECA295, flower #E0622A with a cream center.

## What OPF made easy

- Bottom-only bleed: a layout region with `bleed: true` that touches only the content box's bottom edge (spacer regions above and beside it) bleeds on that side only, and `round2SameRect` keeps the top corners rounded. This is the G18 case solved with existing keys.
- Custom path flower (8 lobes, polar curve) as a native custGeom.

## Gaps

- G06 (F): heavy three-line title at 69 px only as a text block; as a slide title (51.6 pt) it drew at 44 px.
- G11 (F): rule under the title is an overlay plus a blank spacer line in the text.
- G14 (F): the flower cannot attach to the picture corner.
- G08 (F): no tracking on the bracket line.
