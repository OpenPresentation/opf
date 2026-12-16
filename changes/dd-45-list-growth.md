---
type: fixed
packages: [opf]
---
DD-45: a lone list on a slide with its own dark background (its `design` sets a `variant` or `background`) grows as it does on a light slide unless check tiles (LH-137) draw it. LH-102 held back the growth of every lone list on such a slide, but check tiles draw only some lists (`bullets` or `items` of two to six one-level entries of at most 90 characters, no description, numbering, icons or `listBullet`, no surface, and entries that fit their tiles), so a numbered list or a list the tiles refused sat at its list size (37 px) in an empty slide where the same list on a light slide grows to 56 px. Core now asks one predicate in both places (`checkTileList`, and `tileGrid` for the fit): the list keeps its size only when check tiles may draw it and its tiles fit; every other list grows. A slide that check tiles draw is unchanged.
