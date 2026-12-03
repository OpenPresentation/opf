# E182 recreation notes (s-03)

Deck `E182.opf.json` (`tools2/rc/g3/e182.py`), `render/s.png`, `compare/s-03.png`, `E182.pptx`, `draft.json`. Placeholders `assets/wide-blue.png`, `square-light.png`, `square-orange.png` (`tools2/rc/g3/e182_assets.py`).

## Fonts and colors
| | Original | Used |
| --- | --- | --- |
| All text | Space Grotesk Regular / SemiBold | Red Hat Display Regular / Bold |
| Colors | white, ink #292920, gray #5A5A4C, bullet blue #2F50FF | same (bullets drawn in the text color by the engine) |

## What OPF made easy
- `items` with `description` and runs (`bold`, `fontSize: 27` / `17.2`, gray) give the label-over-description entries; a group with a column composition holding an image and a row group of two images gives the mosaic with thin gaps, all native pictures.

## Gaps (all on s-03)
- G12 blue dot bullets, G43 items not spread over the height and mosaic inset, G50 layout nesting limit (worked around with groups); a four-level layout made `opf validate` exit with internal-error (G48).

## Techniques worth reusing
- When a layout would need a fourth level, put a group with its own `composition` (column, then a row group) in one region.
- Start-aligned text in shapes: one borderless overlay per run or line (`fill: none`, `stroke: none`, `style: none`, zero padding), its width measured from the bundled font file with Pillow (`tools2/rc/g3/common.py` `tbox`), so the centered text reads start-aligned. Give the box about 2.2 times the font size in height: at 1.6 times the engine reports text-overflow and draws the run smaller.
- Icons anywhere: the Lucide path data from `@openpresentation/gallery/dist/icons/lucide.icons.json` as an overlay `path: {d, viewBox: "0 0 24 24"}` with `fill: none` and a colored stroke (native custGeom in PPTX).
- `composition.padding` on the slide or a custom layout (0.045 to 0.055) moves the heading up to where these designs put it.
