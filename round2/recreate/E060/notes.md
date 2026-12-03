# E060 s-13: recreation notes

Files: `E060.opf.json` (built by `tools2/rc/g5/build_E060.py`), `render/`, `compare/`, `E060.pptx`, `validate.json`, `render-convert.json`, `pptx-convert.json`, `draft.json`. Validation: `opf validate` exit 0; PPTX export prints only `pptx/typeface-not-office-safe` (info).

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Type | Darker Grotesque ExtraBold / Regular | Figtree Bold (Red Hat Display Bold tried: lighter) |
| Colors | white, navy #0E1A47, salmon bullets #FFAFA2, logo navy #0D2481 | same |

## What OPF made easy

- Picture beside a list is one `composition: {mode: row, weights: [0.6, 0.4]}`; the list middle-anchors beside the picture.
- Bold bullets as runs export as native runs (`b="1"`).

## Gaps

- G12 (s-13): bullet color cannot be set; salmon dots become dark glyphs. `listBullet: none` plus a colored "•" run would lose the hanging indent.
- G21: not needed here because the laptop and screen are one placeholder picture (generated, neutral interface).
- G08: ExtraBold weight.
- new: title sits lower than the original (heading top inset).

## Techniques worth reusing

- A device mockup that is a single picture (device plus screen) needs no frame construct; generate it with a transparent background and `fit: contain`.
