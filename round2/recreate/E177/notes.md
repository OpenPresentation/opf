# E177 s-14 (fitness software pitch, stepped market sizing): notes

Files: `E177.opf.json` (built by `tools2/rc/g2/e177.py`), `render/s.png`, `compare/s-14.png`, `E177.pptx`, `draft.json`.

## Fonts and colors

| | Original | Used |
| --- | --- | --- |
| Title | Roboto Light | Roboto (Light not in the render manifest) |
| Blocks, notes, foot | Roboto Regular / Bold | Roboto |

Colors: background #081725, blocks #A8DADC with dark text, notes white bold lead + gray rest, eyebrow pale teal, foot note #ACB1B5.

## What OPF made easy

Rows of groups with `weights` and hidden spacer shape blocks reproduce the stagger; `aspectRatio` sizes each step; bold-led notes are two runs.

## Gaps

- G37 (F): no stepped-blocks arrangement (pyramid draws a triangle).
- G44 (F): shape blocks take no width; aspectRatio inside a weighted cell makes them about 15% smaller.
- G43 (F): notes top-anchored in their row.
- G45 (R): same run size draws 24 px and 28 px in sibling blocks.
- G08 (F): eyebrow bold tracked caps; no light weight; no per-block centered foot note.
