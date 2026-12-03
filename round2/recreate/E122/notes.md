# E122 s-08: recreation notes

Files: `E122.opf.json` (built by `tools2/rc/g5/build_E122.py`), `render/`, `compare/`, `E122.pptx`, `validate.json`, `render-convert.json`, `pptx-convert.json`, `draft.json`. Validation: `opf validate` exit 0; PPTX export prints only `pptx/typeface-not-office-safe` (info).

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Type | Roboto Regular (body), Roboto Slab Light / Bold (inventory); the big value is a thin weight | Roboto Regular (bundled in 0.37.1; `Roboto Light` is refused: not in the font policy table) |
| Colors | white, black value, beige faces #E8DFCB fading to #F6F3EC, gray line #7F7F7F | same |

## What OPF made easy

- Shape blocks take a `path` with a `viewBox`, so a hand-drawn smiley icon composes in a row group like any block, with `aspectRatio: 1`.
- A stroke `gradient` with a hard stop at 0.5 draws the half-faded face exactly, and exports as a gradient line (`a:ln` with `a:gradFill`).
- A custom layout with empty `keep` regions centers the row and narrows it.

## Gaps

- new (s-08): pictogram chart (icon array with a share highlighted) has no construct; the share is not data.
- G07: the value run asks 112 pt and is drawn at about 85 px in the group row.
- G08: light weight and letter spacing.
- G43: faces sit at the top of the row instead of centered on the value.
- G49: no title.
