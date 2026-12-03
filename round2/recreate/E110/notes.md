# E110 (property listing): round 2 recreation, s-07

Files: `E110.opf.json` (1 slide), `render/s.png`, `compare/s-07.png`, `E110.pptx`, `pptx.json`, `validate.json`, `draft.json`. Validate: 0 errors, 1 info.

## Fonts and colors
- Original: Space Grotesk Regular and SemiBold. Used: Red Hat Display (bundled; Space Grotesk is not), bold for headings.
- Colors (seen): off-white #F5F7F3 ground, charcoal #23231F, gray #55554F text, sage #A8C08A bullets, pale sage #DDE5CC badges. Same values used.

## What OPF made easy
- Title, a two-column row (list, picture with aspectRatio 1.27) and native bullet paragraphs; the picture lands at the original's place.

## Gaps
- new: `numbering` numbers every level (1., then 1.-5. under it); a numbered first level over plain bulleted sub-items cannot be said. Tried `items` and `bullets` with `numbering`: both number the nested entries.
- G12: number badges are hand-placed overlay ellipses over the first-level bullets; sub-item markers are dashes in the text color, not sage dots.
- G08: headings smaller and not semibold.

## Techniques worth reusing
- First-level entries as bold runs (`text: [{text, bold, fontSize}]`) in a `bullets` block read as section headings with nested items.
