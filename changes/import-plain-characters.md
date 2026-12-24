---
type: fixed
packages: [pptx]
---
`fromPptx` reads two kinds of indirectly written characters as what they show: numeric references (`&#8217;`, written by some tools instead of ’) came in as that literal text, and the arrows and other symbols PowerPoint's AutoCorrect sets in Wingdings within a line of ordinary text came in as private-use codes no font can draw.
