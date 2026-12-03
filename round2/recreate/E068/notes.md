# E068 s-09 (type specimen): notes

Files: `E068.opf.json`, `render/s.png`, `compare/s-09.png`, `E068.pptx`, `draft.json`, `validate.json`, `pptx.json`.

## Fonts and colors
- Original (measured): Roboto Bold for everything on this slide (Lato elsewhere in the deck).
- Used: Roboto Bold (bundled, the same family).
- Colors: solid #A258FF background, white names and letters, black numerals and note.

## What OPF made easy
- Pinning two text blocks to slide-grid cells (`top:start+center`, `bottom:start+center`) keeps them start-aligned at the left margin.
- A 210 pt run in an overlay is honored (letters within about 5% of the original's size); run sizes 21 and 52 pt in text blocks are honored.

## Gaps (all on s-09)
- G43 a pinned block sits at the top of its cell (no vertical anchor), so the second specimen is about 40 px high.
- G14/free placement: the giant letters and note are overlays placed by hand.
- G49 title-less design warns. G45 minor: the note overlay written 18 pt in PPTX for a 21 pt run.

## Techniques worth reusing
- Slide-grid cell names combine columns with `+` (`top:start+center`), which gives a two-thirds-wide cell.
