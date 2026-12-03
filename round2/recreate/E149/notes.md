# E149 recreation notes (s-07)

Deck `E149.opf.json` (`tools2/rc/g3/e149.py`), `render/s.png`, `compare/s-07.png`, `E149.pptx`, `draft.json`; intended probe in `probe-intended/`.

## Fonts and colors
| | Original | Used |
| --- | --- | --- |
| Title, prices | Funnel Display Medium | Red Hat Display (Bold title by the heading role, Regular prices) |
| Tier names, features, foot | Host Grotesk Regular / SemiBold | Red Hat Text Regular / Bold |
| Colors | plum #1F0C38, cards #F5EDF6, middle #E745A7 with #FF6160 outline, black and white text | same |

## What OPF made easy
- With every card drawn, centered shape text is exactly what a pricing card wants; prices at 48 pt are honored in overlays.

## Gaps (all on s-07)
- G01 per-card fill and outline, G03 text color per card, G43 raised middle card, G08 line spacing and medium weight, new: a full-width composed foot line wraps at about 80 characters.
- Intended probe: three groups (tier text, metric, bullets) drew no card surfaces on the dark slide, the "(recommended)" tier was not featured, and the foot text became a fourth column.

## Techniques worth reusing
- Start-aligned text in shapes: one borderless overlay per run or line (`fill: none`, `stroke: none`, `style: none`, zero padding), its width measured from the bundled font file with Pillow (`tools2/rc/g3/common.py` `tbox`), so the centered text reads start-aligned. Give the box about 2.2 times the font size in height: at 1.6 times the engine reports text-overflow and draws the run smaller.
- Icons anywhere: the Lucide path data from `@openpresentation/gallery/dist/icons/lucide.icons.json` as an overlay `path: {d, viewBox: "0 0 24 24"}` with `fill: none` and a colored stroke (native custGeom in PPTX).
- `composition.padding` on the slide or a custom layout (0.045 to 0.055) moves the heading up to where these designs put it.
