# E041 (construction company): round 2 recreation, s-16

Files: `E041.opf.json` (1 slide), `render/s.png`, `compare/s-16.png`, `E041.pptx`, `pptx.json`, `validate.json`, `draft.json`. Validate: 0 errors, 1 warning (no title, as in the original), 1 info.

## Fonts and colors
- Original: DM Sans Bold, Regular, Black, SemiBold. Used: Figtree Bold (DM Sans is not bundled; Figtree is the closest geometric sans with a bold).
- Colors (seen): near-black #0B0F1A ground; bubbles sand #D3CBB8, slate blue #99A8C8, brick #D65A45; dark text #2B2B2B, white on brick. Same values used.

## What OPF made easy
- The whole slide is one row composition: an image block (aspectRatio 0.558, cover) and a column of three shape blocks with custom paths (rectangle plus tail, aspectRatio 4.11) and rich text. Positions land within a few pixels of the original with `padding: 0.069` and gaps.
- Everything is native in PPTX (a:custGeom with text inside).

## Gaps
- G10: text in shapes is centered; the original starts the quote at the start edge and sets the attribution at the end edge.
- G51: no quote-in-callout construct, no hanging quote marks.
- G08: leading of the two-line quotes looser.
- G49: untitled slide warns.

## Techniques worth reusing
- A speech bubble as a shape block with `path: "M0 0 H1 V0.845 H0.15 L0.09 1 V0.845 H0 Z"` and `padding: {bottom}` that keeps the text off the tail; `aspectRatio` on shape blocks sizes them in a column.
