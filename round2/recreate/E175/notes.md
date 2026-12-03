# E175 (software requirements): round 2 recreation, s-03

Files: `E175.opf.json` (1 slide), `render/s.png`, `compare/s-03.png`, `E175.pptx`, `pptx.json`, `validate.json`, `draft.json`. Validate: 0 errors, 1 warning (`opf/reading-order`, caused by the spacer blocks), 1 info.

## Fonts and colors
- Original: Raleway Regular (SemiBold, Italic once). Used: Raleway (bundled), title regular.
- Colors (seen): teal #A8DCD9 edge bar and picture outlines, black title, #3F3F3F descriptions. Same values used; vintage-toned placeholder squares.

## What OPF made easy
- Three groups in a row, each picture with a native 1.5 pt outline (`stroke`) and centered text; the edge bar is one overlay.

## Gaps
- G44: no picture size; spacer shape blocks around each picture made it small (they export as empty shapes and trigger a reading-order warning).
- G43: with fixed row weights the columns line up but picture, label and description float in their rows (gaps about twice the original's); without weights the groups center and the pictures do not line up.
- G08: descriptions grow to about 24 px.
- new: the edge bar is per-slide decoration; no deck-level decoration.
